import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { exec, type ExecResult } from "../../shared/exec.js";
import { GitError, UsageError } from "../../shared/errors.js";
import type { GitConfig } from "../config/config.js";
import { assertIdentifier, boltSegment, parseIntentId } from "./ids.js";

// EN: Uniqueness check of ids against the work tree, the remote base branch, branch names and worktrees.
// RU: Проверка уникальности идентификаторов по рабочему дереву, удаленной базовой ветке, именам веток и worktree.

export type IdKind = "intent" | "unit" | "bolt" | "story";

export interface CheckIdOptions {
  readonly root: string;
  readonly kind: IdKind;
  readonly id: string;
  readonly intent?: string;
  readonly unit?: string;
  readonly config: GitConfig;
  /** EN: Run `git fetch --prune` first; default true. RU: Сначала выполнить `git fetch --prune`; по умолчанию true. */
  readonly fetch?: boolean;
}

export interface CheckIdResult {
  readonly status: "free" | "taken" | "incomplete";
  readonly locations: string[];
  readonly warnings: string[];
}

const GIT_ENV: Record<string, string> = {
  GIT_OPTIONAL_LOCKS: "0",
  GIT_TERMINAL_PROMPT: "0",
  LC_ALL: "C",
};
const HASHED_BOLT = /^(.+)-([0-9a-f]{8})$/;
const FETCH_TIMEOUT_MS = 60_000;

async function git(
  root: string,
  args: readonly string[],
  timeoutMs?: number,
): Promise<ExecResult> {
  const argv = ["git", "-c", "core.quotepath=off", ...args];
  const result = await exec(argv, {
    cwd: root,
    env: GIT_ENV,
    ...(timeoutMs === undefined ? {} : { timeoutMs }),
  });
  if (result.status !== 0) {
    throw new GitError(argv, result.status, result.stderr);
  }
  return result;
}

// EN: What a kind searches inside `memory-bank`: a path relative to the root, and whether it is a directory.
// RU: Что вид ищет внутри `memory-bank`: путь относительно корня и признак каталога.
interface Target {
  readonly path: string;
  readonly directory: boolean;
  /** EN: Search branch trees (unit, story) or branch names (intent, bolt). RU: Искать в деревьях веток (unit, story) или в именах веток (intent, bolt). */
  readonly inBranchTrees: boolean;
}

function targetOf(options: CheckIdOptions): Target {
  const { kind, id } = options;
  assertIdentifier(id, `${kind} id`);
  const intent = (): string => {
    if (options.intent === undefined) {
      throw new UsageError(`--intent is required for --kind ${kind}`);
    }
    return assertIdentifier(options.intent, "intent id");
  };
  switch (kind) {
    case "intent":
      return {
        path: `memory-bank/intents/${id}`,
        directory: true,
        inBranchTrees: false,
      };
    case "bolt":
      return {
        path: `memory-bank/bolts/${id}`,
        directory: true,
        inBranchTrees: false,
      };
    case "unit":
      return {
        path: `memory-bank/intents/${intent()}/units/${id}`,
        directory: true,
        inBranchTrees: true,
      };
    case "story": {
      if (options.unit === undefined) {
        throw new UsageError("--unit is required for --kind story");
      }
      const unit = assertIdentifier(options.unit, "unit id");
      return {
        path: `memory-bank/intents/${intent()}/units/${unit}/stories/${id}.md`,
        directory: false,
        inBranchTrees: true,
      };
    }
  }
}

// EN: Paths found in the work tree for the target: its direct children for a directory, itself for a file.
// RU: Пути, найденные в рабочем дереве для цели: прямые потомки каталога либо сам файл.
async function treeLocations(root: string, target: Target): Promise<string[]> {
  const absolute = join(root, target.path);
  try {
    const info = await stat(absolute);
    if (!info.isDirectory()) {
      return [target.path];
    }
    const children = (await readdir(absolute)).sort();
    return children.length === 0
      ? [target.path]
      : children.map((child) => `${target.path}/${child}`);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "ENOTDIR") {
      return [];
    }
    throw error;
  }
}

// EN: Paths found in the tree of a ref (`git ls-tree`); a directory is listed through its trailing slash.
// RU: Пути, найденные в дереве ссылки (`git ls-tree`); каталог перечисляется через завершающий слэш.
async function refLocations(
  root: string,
  ref: string,
  target: Target,
): Promise<string[]> {
  const { stdout } = await git(root, [
    "ls-tree",
    "-z",
    "--name-only",
    ref,
    "--",
    target.directory ? `${target.path}/` : target.path,
  ]);
  return stdout.split("\0").filter((path) => path !== "");
}

function segmentsOf(branch: string): string[] {
  return branch.split("/").flatMap((part) => part.split("--"));
}

interface Matcher {
  matches(branch: string): boolean;
}

// EN: A branch name matches when one of its segments equals the id; a hashed bolt also matches the work branch
// EN: whose bolt segment is the bolt id without hash and whose last segment is the owning intent.
// RU: Имя ветки совпадает, если один из ее сегментов равен id; болт с хешем также совпадает с рабочей веткой,
// RU: у которой сегмент болта - id болта без хеша, а последний сегмент - владеющий интент.
function matcherOf(options: CheckIdOptions): Matcher {
  const { kind, id } = options;
  const intent = options.intent;
  return {
    matches: (branch) => {
      const segments = segmentsOf(branch);
      if (segments.includes(id)) {
        return true;
      }
      if (kind !== "bolt") {
        return false;
      }
      if (intent === undefined) {
        // EN: Without --intent the hash of a hashed bolt id identifies the owning intent.
        // RU: Без --intent хеш id болта с хешем определяет владеющий интент.
        const hashed = HASHED_BOLT.exec(id);
        const last = segments.at(-1) ?? "";
        return (
          hashed?.[1] !== undefined &&
          hashed[2] !== undefined &&
          segments.includes(hashed[1]) &&
          last.endsWith(`-${hashed[2]}`)
        );
      }
      const parsed = parseIntentId(intent);
      if ("legacy" in parsed) {
        return false;
      }
      return (
        segments.at(-1) === intent && segments.includes(boltSegment(id, intent))
      );
    },
  };
}

interface Ref {
  readonly full: string;
  readonly short: string;
  readonly remote: boolean;
}

async function listRefs(root: string): Promise<Ref[]> {
  const { stdout } = await git(root, [
    "for-each-ref",
    "--format=%(refname)",
    "refs/heads",
    "refs/remotes",
  ]);
  const refs: Ref[] = [];
  for (const full of stdout.split("\n").filter((line) => line !== "")) {
    if (full.startsWith("refs/heads/")) {
      refs.push({
        full,
        short: full.slice("refs/heads/".length),
        remote: false,
      });
    } else if (full.startsWith("refs/remotes/") && !full.endsWith("/HEAD")) {
      refs.push({
        full,
        short: full.slice("refs/remotes/".length),
        remote: true,
      });
    }
  }
  return refs;
}

interface Worktree {
  readonly path: string;
  readonly branch: string;
}

async function listWorktrees(root: string): Promise<Worktree[]> {
  const { stdout } = await git(root, ["worktree", "list", "--porcelain"]);
  const result: Worktree[] = [];
  for (const block of stdout.split("\n\n")) {
    let path = "";
    let branch = "";
    for (const line of block.split("\n")) {
      if (line.startsWith("worktree ")) {
        path = line.slice("worktree ".length);
      } else if (line.startsWith("branch refs/heads/")) {
        branch = line.slice("branch refs/heads/".length);
      }
    }
    if (path !== "" && branch !== "") {
      result.push({ path, branch });
    }
  }
  return result;
}

// EN: Runs `git fetch --prune`; returns the reason of a failure or `undefined` on success.
// RU: Выполняет `git fetch --prune`; возвращает причину сбоя либо `undefined` при успехе.
async function fetchRemote(
  root: string,
  remote: string,
): Promise<string | undefined> {
  try {
    const result = await exec(["git", "fetch", "--prune", "--", remote], {
      cwd: root,
      env: GIT_ENV,
      timeoutMs: FETCH_TIMEOUT_MS,
    });
    return result.status === 0
      ? undefined
      : (result.stderr.trim().split("\n").at(-1) ?? "unknown error");
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

/**
 * EN: Reports whether `id` is free, taken (with every location) or not fully checked.
 * RU: Сообщает, свободен ли `id`, занят (со всеми местами) или проверен не полностью.
 */
export async function checkId(options: CheckIdOptions): Promise<CheckIdResult> {
  const target = targetOf(options);
  const { root, config } = options;
  const warnings: string[] = [];
  const locations: string[] = [];
  let incomplete = false;

  if (options.fetch !== false) {
    const failure = await fetchRemote(root, config.remote);
    if (failure !== undefined) {
      incomplete = true;
      warnings.push(
        `git fetch --prune ${config.remote} failed, remote state may be stale: ${failure}`,
      );
    }
  }

  locations.push(...(await treeLocations(root, target)));

  const baseRef = `${config.remote}/${config.base_branch}`;
  const baseFull = `refs/remotes/${baseRef}`;
  const refs = await listRefs(root);
  if (refs.some((ref) => ref.full === baseFull)) {
    for (const path of await refLocations(root, baseFull, target)) {
      locations.push(`${baseRef}:${path}`);
    }
  } else {
    incomplete = true;
    warnings.push(`base branch ${baseRef} is not available locally`);
  }

  if (target.inBranchTrees) {
    for (const ref of refs.filter((candidate) => candidate.full !== baseFull)) {
      for (const path of await refLocations(root, ref.full, target)) {
        locations.push(`${ref.short}:${path}`);
      }
    }
  } else {
    const matcher = matcherOf(options);
    for (const ref of refs) {
      if (
        matcher.matches(
          ref.remote ? ref.short.slice(ref.short.indexOf("/") + 1) : ref.short,
        )
      ) {
        locations.push(
          `${ref.remote ? "remote" : "local"} branch ${ref.short}`,
        );
      }
    }
    for (const worktree of await listWorktrees(root)) {
      if (matcher.matches(worktree.branch)) {
        locations.push(`worktree ${worktree.path} (branch ${worktree.branch})`);
      }
    }
  }

  const unique = [...new Set(locations)];
  return {
    status: unique.length > 0 ? "taken" : incomplete ? "incomplete" : "free",
    locations: unique,
    warnings,
  };
}
