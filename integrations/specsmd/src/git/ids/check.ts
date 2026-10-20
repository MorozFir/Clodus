import { readFile, readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { exec, type ExecResult } from "../../shared/exec.js";
import { GitError, UsageError, formatError } from "../../shared/errors.js";
import { FrontmatterDocument } from "../../shared/frontmatter.js";
import type { GitConfig } from "../config/config.js";
import { fetchRemote, staleRemoteWarning } from "../fetch.js";
import { buildBranchName } from "../rules/branch-names.js";
import { assertIdentifier, parseIntentId } from "./ids.js";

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

// EN: A hashed bolt id and an `--intent` with another hash cannot belong together: usage error naming both hashes.
// RU: Id болта с хешем и `--intent` с другим хешем не могут относиться друг к другу: ошибка использования с обоими хешами.
function assertBoltIntentHash(id: string, intent: string | undefined): void {
  const boltHash = HASHED_BOLT.exec(id)?.[2];
  if (intent === undefined || boltHash === undefined) {
    return;
  }
  const parsed = parseIntentId(assertIdentifier(intent, "intent id"));
  if (!("legacy" in parsed) && parsed.hash !== boltHash) {
    throw new UsageError(
      `bolt ${id} carries hash ${boltHash}, intent ${intent} has hash ${parsed.hash}: the bolt does not belong to the intent`,
    );
  }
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
    case "bolt": {
      assertBoltIntentHash(id, options.intent);
      return {
        path: `memory-bank/bolts/${id}`,
        directory: true,
        inBranchTrees: false,
      };
    }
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

// EN: A branch name matches a plain id when one of its segments equals the id. A bolt matches its branch
// EN: `bolt/<bolt-id>` built from the id; a hashed bolt also matches its old work branch
// EN: `<topic>--construction--<segment>--<intent>` (segment = bolt id without hash, intent ending with the bolt hash,
// EN: or equal to `--intent`), or a branch recorded in a `git:` block of the bolt. The old work branch is recognised by
// EN: building it with `buildBranchName` from the bolt id and each candidate topic and intent around the built marker
// EN: `--construction--<segment>--` and comparing the built name with the branch; no part is read as an id.
// RU: Имя ветки совпадает с обычным id, если один из ее сегментов равен id. Болт совпадает со своей веткой
// RU: `bolt/<bolt-id>`, построенной по id; болт с хешем также совпадает со своей старой рабочей веткой
// RU: `<topic>--construction--<segment>--<intent>` (сегмент - id болта без хеша, интент оканчивается хешем болта либо
// RU: равен `--intent`) или с веткой, записанной в блоке `git:` болта. Старая рабочая ветка распознается построением
// RU: через `buildBranchName` по id болта и каждой паре topic и интента вокруг построенного маркера
// RU: `--construction--<segment>--` и сравнением построенного имени с веткой; ни одна часть не читается как id.
function matcherOf(
  options: CheckIdOptions,
  recorded: ReadonlySet<string>,
): Matcher {
  const { kind, id } = options;
  const hashed = kind === "bolt" ? HASHED_BOLT.exec(id) : null;
  const slug = hashed?.[1];
  const hash = hashed?.[2];
  const boltBranch = kind === "bolt" ? `bolt/${id}` : undefined;
  // EN: The length limit applies to new names only; an existing branch is matched whatever its length.
  // RU: Ограничение длины действует только для новых имен; существующая ветка сопоставляется при любой длине.
  const config: GitConfig = {
    ...options.config,
    name_max_length: Number.MAX_SAFE_INTEGER,
  };
  const builtEquals = (branch: string, topic: string, intent: string) => {
    try {
      return (
        buildBranchName(
          { topic, stage: "construction", intent, bolt: id },
          config,
        ) === branch
      );
    } catch {
      return false;
    }
  };
  return {
    matches: (branch) => {
      if (recorded.has(branch) || branch === boltBranch) {
        return true;
      }
      if (slug === undefined || hash === undefined) {
        return segmentsOf(branch).includes(id);
      }
      const marker = `--construction--${slug}--`;
      for (
        let at = branch.indexOf(marker);
        at > 0;
        at = branch.indexOf(marker, at + 1)
      ) {
        const topic = branch.slice(0, at);
        const intent = branch.slice(at + marker.length);
        const owned =
          options.intent === undefined
            ? intent.endsWith(`-${hash}`)
            : intent === options.intent;
        if (owned && builtEquals(branch, topic, intent)) {
          return true;
        }
      }
      return false;
    },
  };
}

// EN: Branch names recorded in `git.branch` of the `bolt.md` of the bolt in the work tree and in the tree of every ref.
// RU: Имена веток, записанные в `git.branch` файла `bolt.md` болта в рабочем дереве и в дереве каждой ссылки.
async function recordedBranches(
  root: string,
  id: string,
  refs: readonly Ref[],
  warnings: string[],
): Promise<{ names: Set<string>; unreadable: boolean }> {
  const path = `memory-bank/bolts/${id}/bolt.md`;
  const sources: { label: string; text: string }[] = [];
  try {
    sources.push({
      label: `${path} of the work tree`,
      text: await readFile(join(root, path), "utf8"),
    });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "ENOENT" && code !== "ENOTDIR") {
      throw error;
    }
  }
  for (const ref of refs) {
    const shown = await exec(["git", "show", `${ref.full}:${path}`], {
      cwd: root,
      env: GIT_ENV,
    });
    if (shown.status === 0) {
      sources.push({ label: `${path} of ${ref.short}`, text: shown.stdout });
    }
  }
  const names = new Set<string>();
  let unreadable = false;
  for (const source of sources) {
    try {
      const block: unknown = FrontmatterDocument.parse(source.text).get("git");
      const branch =
        typeof block === "object" && block !== null
          ? (block as Record<string, unknown>)["branch"]
          : undefined;
      if (typeof branch === "string" && branch !== "") {
        names.add(branch);
      }
    } catch (error) {
      unreadable = true;
      warnings.push(
        `cannot read the git block of ${source.label}: ${formatError(error)}`,
      );
    }
  }
  return { names, unreadable };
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

/**
 * EN: Reports whether `id` is free, taken (with every location) or not fully checked.
 * RU: Сообщает, свободен ли `id`, занят (со всеми местами) или проверен не полностью.
 */
export async function checkId(options: CheckIdOptions): Promise<CheckIdResult> {
  const target = targetOf(options);
  const { root, config, kind } = options;
  const warnings: string[] = [];
  const locations: string[] = [];
  let incomplete = false;

  if (options.fetch === false) {
    warnings.push(staleRemoteWarning(config.remote, "skipped (--no-fetch)"));
  } else {
    const failure = await fetchRemote(root, config.remote);
    if (failure !== undefined) {
      incomplete = true;
      warnings.push(staleRemoteWarning(config.remote, `failed (${failure})`));
    }
  }

  locations.push(...(await treeLocations(root, target)));

  const baseRef = `${config.remote}/${config.target_branch}`;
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
    // EN: A recorded bolt.md that cannot be parsed leaves the recorded branch names unknown: the check is incomplete.
    // RU: Записанный bolt.md, который не разбирается, оставляет имена веток неизвестными: проверка неполная.
    const recorded =
      kind === "bolt"
        ? await recordedBranches(root, options.id, refs, warnings)
        : { names: new Set<string>(), unreadable: false };
    if (recorded.unreadable) {
      incomplete = true;
    }
    const matcher = matcherOf(options, recorded.names);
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
