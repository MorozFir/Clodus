// EN: Trusted source of the autonomy level for a decision taken in a bolt worktree (branch `bolt/<id>`): the topic branch
// EN: and topic worktree come from `requirements.md` at the gate state's `base_commit`, the level from the topic worktree
// EN: (when checked out on the topic branch) or from the topic branch itself; files of the bolt worktree are ignored.
// EN: Any inconsistency fails closed.
// RU: Доверенный источник уровня автономии для решения в рабочем дереве болта (ветка `bolt/<id>`): тематическая ветка и
// RU: тематическое рабочее дерево берутся из `requirements.md` на `base_commit` состояния ворот, уровень - из
// RU: тематического рабочего дерева (если в нем выгружена тематическая ветка) или из самой тематической ветки; файлы
// RU: рабочего дерева болта игнорируются. Любое несоответствие приводит к отказу в безопасную сторону.
import { readFile, realpath, stat } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { boltPaths } from "../gate/loop/paths.js";
import { readLoopState } from "../gate/loop/state.js";
import { AidlcError } from "../shared/errors.js";
import { exec } from "../shared/exec.js";
import { FrontmatterDocument } from "../shared/frontmatter.js";
import {
  assertIntentId,
  levelOf,
  parseProjectFile,
  parseRequirements,
  PROJECT_FILE,
  resolveLevel,
} from "./level.js";
import type { AutonomyLevel } from "./rules.js";

export type TrustedLevel =
  | {
      readonly status: "trusted";
      readonly level: AutonomyLevel;
      // EN: Where the level was read (work tree path or `<branch>:<file>`).
      // RU: Откуда прочитан уровень (путь рабочего дерева или `<branch>:<file>`).
      readonly source: string;
      // EN: Coordinator work tree for the event log, or `null` when no existing topic worktree is named.
      // RU: Рабочее дерево координатора для журнала событий либо `null`, если существующее тематическое дерево не названо.
      readonly coordinatorRoot: string | null;
    }
  | {
      readonly status: "fail-closed";
      // EN: Names the source that could not be read or did not match.
      // RU: Называет источник, который не удалось прочитать или который не совпал.
      readonly reason: string;
    };

// EN: Branch prefix of a bolt worktree.
// RU: Префикс ветки рабочего дерева болта.
export const BOLT_BRANCH_PREFIX = "bolt/";

const BOLT_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const COMMIT_ID = /^[0-9a-f]{7,64}$/;
const BRANCH_NAME = /^(?!-)[A-Za-z0-9._/-]+$/;
const GIT_TIMEOUT_MS = 10_000;
const GIT_ENV: Readonly<Record<string, string>> = {
  GIT_OPTIONAL_LOCKS: "0",
  GIT_TERMINAL_PROMPT: "0",
  LC_ALL: "C",
};

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

interface GitOutput {
  readonly ok: boolean;
  readonly stdout: string;
}

// EN: Runs git in `root`; a failed start, a timeout or a non-zero status is `ok: false`.
// RU: Запускает git в `root`; сбой запуска, тайм-аут или ненулевой статус - `ok: false`.
async function git(root: string, args: readonly string[]): Promise<GitOutput> {
  try {
    const result = await exec(["git", ...args], {
      cwd: root,
      env: GIT_ENV,
      timeoutMs: GIT_TIMEOUT_MS,
    });
    return { ok: result.status === 0, stdout: result.stdout };
  } catch (error) {
    if (error instanceof AidlcError) {
      return { ok: false, stdout: "" };
    }
    throw error;
  }
}

// EN: What a work tree is for the trusted level: a bolt worktree, any other work tree, or not known (fail closed).
// RU: Чем является рабочее дерево для доверенного уровня: рабочее дерево болта, любое другое или неизвестно (отказ).
export type WorktreeKind =
  | { readonly kind: "bolt"; readonly bolt: string }
  | { readonly kind: "other" }
  | { readonly kind: "unknown"; readonly reason: string };

const SYMBOLIC_HEAD = /^ref:\s*refs\/heads\/(\S+)\s*$/;
// EN: Placeholder branch of `HEAD` in a reftable repository; the real branch is read through git.
// RU: Ветка-заполнитель `HEAD` в репозитории reftable; настоящая ветка читается через git.
const REFTABLE_PLACEHOLDER = ".invalid";

// EN: The branch named by `HEAD` (`null`: detached), read from the file; `HEAD` of a linked work tree lives in the
// EN: directory its `.git` file names. Throws when the files cannot be read.
// RU: Ветка, названная `HEAD` (`null`: отсоединен), прочитанная из файла; `HEAD` связанного рабочего дерева лежит в
// RU: каталоге, названном его файлом `.git`. Бросает исключение, если файлы нельзя прочитать.
async function headBranch(
  root: string,
  dotGit: string,
  linked: boolean,
): Promise<string | null> {
  let admin = dotGit;
  if (linked) {
    const gitdir = /^gitdir:\s*(.+)$/m.exec(
      await readFile(dotGit, "utf8"),
    )?.[1];
    if (gitdir === undefined) {
      throw new Error(`${dotGit} names no gitdir`);
    }
    admin = resolve(root, gitdir.trim());
  }
  const head = (await readFile(join(admin, "HEAD"), "utf8")).trim();
  const branch = SYMBOLIC_HEAD.exec(head)?.[1] ?? null;
  if (branch !== REFTABLE_PLACEHOLDER) {
    return branch;
  }
  const result = await git(root, ["symbolic-ref", "--quiet", "HEAD"]);
  const ref = result.stdout.trim();
  if (result.ok && ref.startsWith("refs/heads/")) {
    return ref.slice("refs/heads/".length);
  }
  throw new Error("git cannot name the branch of HEAD");
}

/**
 * EN: Kind of the work tree `root`: `bolt` for the branch `bolt/<id>` with a kebab-case id, `other` for any other branch
 * EN: or a directory that is not a git work tree, `unknown` when `HEAD` cannot be read, names an invalid bolt id, or is
 * EN: detached in a linked work tree (it may be a bolt worktree). `HEAD` is read from the files, so a failing or slow
 * EN: git process cannot turn a bolt worktree into another work tree.
 * RU: Вид рабочего дерева `root`: `bolt` для ветки `bolt/<id>` с идентификатором kebab-case, `other` для любой другой
 * RU: ветки или каталога, не являющегося рабочим деревом git, `unknown`, если `HEAD` нельзя прочитать, он называет
 * RU: неверный идентификатор болта или отсоединен в связанном рабочем дереве (оно может быть рабочим деревом болта).
 * RU: `HEAD` читается из файлов, поэтому сбойный или медленный процесс git не превращает рабочее дерево болта в другое.
 */
export async function worktreeKind(root: string): Promise<WorktreeKind> {
  const dotGit = join(root, ".git");
  let linked: boolean;
  try {
    linked = !(await stat(dotGit)).isDirectory();
  } catch {
    return { kind: "other" };
  }
  let branch: string | null;
  try {
    branch = await headBranch(root, dotGit, linked);
  } catch (error) {
    return {
      kind: "unknown",
      reason: `the branch of the work tree ${root} cannot be read (${messageOf(error)}), so it may be a bolt worktree`,
    };
  }
  if (branch === null) {
    return linked
      ? {
          kind: "unknown",
          reason: `HEAD of the linked work tree ${root} is detached, so it may be a bolt worktree`,
        }
      : { kind: "other" };
  }
  if (!branch.startsWith(BOLT_BRANCH_PREFIX)) {
    return { kind: "other" };
  }
  const bolt = branch.slice(BOLT_BRANCH_PREFIX.length);
  return BOLT_ID.test(bolt)
    ? { kind: "bolt", bolt }
    : {
        kind: "unknown",
        reason: `the branch ${branch} of ${root} does not name a valid bolt id`,
      };
}

// EN: One entry of `git worktree list --porcelain`; `branch` is the full ref or `null` (detached, bare).
// RU: Одна запись `git worktree list --porcelain`; `branch` - полная ссылка или `null` (отсоединенная, bare).
export interface WorktreeEntry {
  readonly path: string;
  readonly branch: string | null;
}

/**
 * EN: Work trees of the repository of `root`; empty when git cannot list them.
 * RU: Рабочие деревья репозитория `root`; пусто, если git не может их перечислить.
 */
export async function listWorktrees(root: string): Promise<WorktreeEntry[]> {
  const result = await git(root, ["worktree", "list", "--porcelain"]);
  if (!result.ok) {
    return [];
  }
  const entries: WorktreeEntry[] = [];
  for (const block of result.stdout.split(/\n\s*\n/)) {
    const lines = block.split("\n");
    const path = lines
      .find((line) => line.startsWith("worktree "))
      ?.slice("worktree ".length);
    if (path === undefined || path === "") {
      continue;
    }
    const branch =
      lines
        .find((line) => line.startsWith("branch "))
        ?.slice("branch ".length) ?? null;
    entries.push({ path, branch });
  }
  return entries;
}

/**
 * EN: Main work tree of the repository of `root` (the first entry of `git worktree list`), or `null`.
 * RU: Главное рабочее дерево репозитория `root` (первая запись `git worktree list`) либо `null`.
 */
export async function mainWorktree(root: string): Promise<string | null> {
  const [main] = await listWorktrees(root);
  return main === undefined ? null : canonical(main.path);
}

/**
 * EN: The real path of `path`, or the resolved path when it does not exist.
 * RU: Реальный путь `path` либо разрешенный путь, если его нет.
 */
export async function canonical(path: string): Promise<string> {
  try {
    return await realpath(path);
  } catch {
    return resolve(path);
  }
}

/**
 * EN: Whether `path` equals `dir` or lies below it, decided by the relative path from `dir` to `path`, so a sibling
 * EN: whose name shares a prefix with `dir` is outside. Both arguments are compared as given: pass real paths
 * EN: (`canonical`) to see through symlinks and `..` segments.
 * RU: Совпадает ли `path` с `dir` или лежит ли внутри него; решается по относительному пути от `dir` к `path`, поэтому
 * RU: соседний каталог с общим префиксом имени лежит снаружи. Аргументы сравниваются как есть: передайте реальные пути
 * RU: (`canonical`), чтобы учесть символические ссылки и сегменты `..`.
 */
export function isWithinPath(path: string, dir: string): boolean {
  const rel = relative(dir, path);
  return (
    rel === "" ||
    (rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel))
  );
}

async function isDirectory(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
}

// EN: A string value of the `git` mapping of a frontmatter, or `null`.
// RU: Строковое значение отображения `git` во frontmatter либо `null`.
function gitKey(
  document: FrontmatterDocument | null,
  key: string,
): string | null {
  const block: unknown = document?.get("git");
  if (block === null || typeof block !== "object" || Array.isArray(block)) {
    return null;
  }
  const value = (block as Record<string, unknown>)[key];
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

class FailClosed extends Error {}

// EN: Throws the fail-closed outcome with `reason`. RU: Бросает исход с отказом и причиной `reason`.
function failClosed(reason: string): never {
  throw new FailClosed(reason);
}

async function showText(
  root: string,
  rev: string,
  path: string,
): Promise<string | null> {
  const result = await git(root, ["show", `${rev}:${path}`]);
  return result.ok ? result.stdout : null;
}

// EN: The level of a bolt worktree read from the topic, as described in the module header.
// RU: Уровень рабочего дерева болта, прочитанный из темы, как описано в заголовке модуля.
async function topicLevel(
  root: string,
  bolt: string,
  intent: string,
): Promise<TrustedLevel> {
  const paths = boltPaths(root, bolt);
  const stateFile = `memory-bank/bolts/${bolt}/verification/state.json`;
  let base: string;
  try {
    base = (await readLoopState(paths.statePath)).base_commit;
  } catch (error) {
    return failClosed(
      `the gate state ${stateFile} of bolt ${bolt} cannot be read (${messageOf(error)}), so its base_commit is unknown`,
    );
  }
  if (!COMMIT_ID.test(base)) {
    return failClosed(
      `base_commit ${JSON.stringify(base)} of ${stateFile} is not a commit id`,
    );
  }
  if (!(await git(root, ["cat-file", "-e", `${base}^{commit}`])).ok) {
    return failClosed(
      `base_commit ${base} of ${stateFile} is not a commit of this repository`,
    );
  }
  const boltFile = `memory-bank/bolts/${bolt}/bolt.md`;
  const boltText = await showText(root, base, boltFile);
  let boltIntent: unknown;
  try {
    boltIntent =
      boltText === null
        ? undefined
        : FrontmatterDocument.parse(Buffer.from(boltText, "utf8"), {
            allowMissing: true,
          }).get("intent");
  } catch (error) {
    return failClosed(
      `${boltFile} at base_commit ${base} cannot be parsed (${messageOf(error)})`,
    );
  }
  if (boltIntent !== intent) {
    return failClosed(
      `${boltFile} at base_commit ${base} does not name intent ${intent}`,
    );
  }
  const requirementsFile = `memory-bank/intents/${intent}/requirements.md`;
  const atBase = await showText(root, base, requirementsFile);
  if (atBase === null) {
    return failClosed(
      `${requirementsFile} does not exist at base_commit ${base}`,
    );
  }
  let document: FrontmatterDocument | null;
  try {
    document = parseRequirements(
      Buffer.from(atBase, "utf8"),
      requirementsFile,
      `${base}:${requirementsFile}`,
    ).document;
  } catch (error) {
    return failClosed(messageOf(error));
  }
  const topicBranch = gitKey(document, "topic_branch");
  if (topicBranch === null || !BRANCH_NAME.test(topicBranch)) {
    return failClosed(
      `${requirementsFile} at base_commit ${base} names no valid git.topic_branch`,
    );
  }
  const named = gitKey(document, "topic_worktree");
  const topicWorktree =
    named !== null && (await isDirectory(resolve(root, named)))
      ? await canonical(resolve(root, named))
      : null;
  if (topicWorktree !== null) {
    // EN: A topic worktree that resolves to the bolt worktree or inside it is a tree the worker controls, whatever the
    // EN: lexical form of `git.topic_worktree`; it is refused before the work tree list is consulted.
    // RU: Тематическое рабочее дерево, которое разрешается в рабочее дерево болта или внутрь него, контролирует рабочий,
    // RU: какой бы ни была лексическая форма `git.topic_worktree`; оно отклоняется до обращения к списку рабочих деревьев.
    const own = await canonical(root);
    if (isWithinPath(topicWorktree, own)) {
      return failClosed(
        `git.topic_worktree ${JSON.stringify(named)} of ${requirementsFile} at base_commit ${base} resolves to ${topicWorktree}, which is the bolt worktree ${own} or lies inside it`,
      );
    }
  }
  const ref = `refs/heads/${topicBranch}`;
  if (topicWorktree !== null) {
    for (const entry of await listWorktrees(root)) {
      if (
        entry.branch === ref &&
        (await canonical(entry.path)) === topicWorktree
      ) {
        try {
          const { level } = await resolveLevel(topicWorktree, intent);
          return {
            status: "trusted",
            level,
            source: topicWorktree,
            coordinatorRoot: topicWorktree,
          };
        } catch (error) {
          return failClosed(
            `the level of intent ${intent} cannot be read in the topic worktree ${topicWorktree} (${messageOf(error)})`,
          );
        }
      }
    }
  }
  const onTopic = await showText(root, ref, requirementsFile);
  if (onTopic === null) {
    return failClosed(
      `the topic branch ${topicBranch} cannot be read: ${requirementsFile} is not on it`,
    );
  }
  try {
    const projectText = await showText(root, ref, PROJECT_FILE);
    const { level } = levelOf(
      parseRequirements(
        Buffer.from(onTopic, "utf8"),
        requirementsFile,
        `${topicBranch}:${requirementsFile}`,
      ),
      projectText === null
        ? null
        : parseProjectFile(projectText, `${topicBranch}:${PROJECT_FILE}`),
    );
    return {
      status: "trusted",
      level,
      source: `${topicBranch}:${requirementsFile}`,
      coordinatorRoot: topicWorktree,
    };
  } catch (error) {
    return failClosed(
      `the level of intent ${intent} cannot be read on the topic branch ${topicBranch} (${messageOf(error)})`,
    );
  }
}

/**
 * EN: Trusted level of `intent` for a decision taken in the work tree `root`. In a bolt worktree the level comes from the
 * EN: topic (see the module header) and every inconsistency is `fail-closed` with a reason naming the source, as is a
 * EN: work tree of `unknown` kind (`worktreeKind`); in any other work tree it is the level resolved in `root`
 * EN: (`resolveLevel`, whose errors propagate).
 * RU: Доверенный уровень намерения `intent` для решения, принимаемого в рабочем дереве `root`. В рабочем дереве болта
 * RU: уровень берется из темы (см. заголовок модуля), и любое несоответствие - `fail-closed` с причиной, называющей
 * RU: источник, как и рабочее дерево вида `unknown` (`worktreeKind`); в любом другом рабочем дереве это уровень,
 * RU: разрешенный в `root` (`resolveLevel`, ошибки которого передаются дальше).
 */
export async function resolveTrustedLevel(
  root: string,
  intent: string,
): Promise<TrustedLevel> {
  assertIntentId(intent);
  const kind = await worktreeKind(root);
  if (kind.kind === "other") {
    const { level } = await resolveLevel(root, intent);
    return { status: "trusted", level, source: root, coordinatorRoot: root };
  }
  if (kind.kind === "unknown") {
    return { status: "fail-closed", reason: kind.reason };
  }
  try {
    return await topicLevel(root, kind.bolt, intent);
  } catch (error) {
    if (error instanceof FailClosed) {
      return { status: "fail-closed", reason: error.message };
    }
    throw error;
  }
}
