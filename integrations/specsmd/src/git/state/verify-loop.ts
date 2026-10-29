import { readFile, readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { formatError } from "../../shared/errors.js";
import { FrontmatterDocument } from "../../shared/frontmatter.js";
import { FINAL_PHASES, PHASES } from "../../gate/loop/types.js";
import { RefusalError } from "../errors.js";
import { parseIntentId } from "../ids/ids.js";
import { listGitWorktrees } from "../worktree/git-provider.js";
import { defaultGitRun } from "../worktree/git-run.js";
import { parseGitBlock } from "./git-state.js";

// EN: Active verify loops of the bolts of an intent, read from `memory-bank/bolts/<bolt-id>/verification/state.json` in
// EN: the topic worktree, in the recorded worktree of the bolt or at the tip of its recorded branch.
// RU: Активные циклы проверки болтов интента, читаемые из `memory-bank/bolts/<bolt-id>/verification/state.json` в
// RU: worktree topic, в записанном worktree болта или на вершине его записанной ветки.

/**
 * EN: A bolt whose verify loop is in a phase other than `complete` or `aborted`.
 * RU: Болт, цикл проверки которого находится в фазе, отличной от `complete` и `aborted`.
 */
export interface ActiveVerifyLoop {
  readonly bolt: string;
  readonly phase: string;
  /** EN: Where the state file was read. RU: Где был прочитан файл состояния. */
  readonly source: string;
}

/**
 * EN: A bolt of the intent as the topic worktree plans it.
 * RU: Болт интента, как его планирует worktree topic.
 */
export interface VerifyLoopBolt {
  readonly id: string;
  /** EN: `git.branch` of its `bolt.md` in the topic worktree. RU: `git.branch` его `bolt.md` в worktree topic. */
  readonly branch: string | undefined;
  /** EN: True when the recorded branch is the topic branch. RU: Истина, если записанная ветка - ветка topic. */
  readonly session: boolean;
}

export interface VerifyLoopOptions {
  /** EN: Bolts to read; every bolt of the intent by default. RU: Читаемые болты; по умолчанию все болты интента. */
  readonly select?: (bolt: VerifyLoopBolt) => boolean;
}

/**
 * EN: Repository-relative path of the verify loop state file of a bolt.
 * RU: Путь файла состояния цикла проверки болта относительно корня репозитория.
 */
export function verifyStatePath(bolt: string): string {
  return `memory-bank/bolts/${bolt}/verification/state.json`;
}

const BOLT_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const KNOWN: readonly string[] = PHASES;
const FINAL: readonly string[] = FINAL_PHASES;

const filled = (value: string | null | undefined): string | undefined =>
  value === undefined || value === null || value === "" ? undefined : value;

// EN: Text of a file; undefined when it does not exist; any other read failure is refused naming the file.
// RU: Текст файла; undefined, если его нет; любой другой сбой чтения - отказ с указанием файла.
async function optionalText(
  file: string,
  label: string,
): Promise<string | undefined> {
  try {
    return await readFile(file, "utf8");
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "ENOTDIR") {
      return undefined;
    }
    throw new RefusalError(`cannot read ${label}: ${formatError(error)}`, {
      cause: error,
    });
  }
}

// EN: The `git.branch` recorded in a `bolt.md` text; undefined for a missing or unreadable record.
// RU: `git.branch`, записанная в тексте `bolt.md`; undefined для отсутствующей или нечитаемой записи.
function recordedBranch(text: string | undefined): string | undefined {
  if (text === undefined) {
    return undefined;
  }
  try {
    return filled(
      parseGitBlock(FrontmatterDocument.parse(text).get("git"))?.["branch"],
    );
  } catch {
    return undefined;
  }
}

// EN: Hash of a bolt id of the form `<unit-slug>-<bolt-slug>-<hash>`.
// RU: Хеш идентификатора болта вида `<unit-slug>-<bolt-slug>-<hash>`.
const HASHED_BOLT = /^.+-([0-9a-f]{8})$/;

// EN: The bolts whose `bolt.md` in the topic worktree names the intent. The scan fails closed, like the session check
// EN: of `bolt start`: a record that cannot be read or parsed, or whose `intent` is not a string, and a bolt directory
// EN: whose `bolt.md` is missing while its `verification/state.json` exists, are refused (exit 3) naming the file,
// EN: since they may be an active bolt of the intent. Such a record is skipped only when its bolt id positively belongs
// EN: to another intent: it ends with an 8-hex hash other than the hash of the intent (for an intent without a hash,
// EN: any 8-hex hash).
// RU: Болты, чей `bolt.md` в worktree topic указывает интент. Проверка отказывает при сомнении, как проверка сессии
// RU: в `bolt start`: запись, которую нельзя прочитать или разобрать или чей `intent` не строка, и каталог болта, где
// RU: `bolt.md` нет, а `verification/state.json` есть, отклоняются (код 3) с указанием файла, так как это может быть
// RU: активный болт интента. Такая запись пропускается, только если id болта заведомо принадлежит другому интенту:
// RU: оканчивается 8-значным hex-хешем, отличным от хеша интента (для интента без хеша - любым 8-значным hex-хешем).
async function intentBolts(
  root: string,
  intent: string,
  topic: string | undefined,
): Promise<VerifyLoopBolt[]> {
  const directory = join(root, "memory-bank", "bolts");
  let names: string[];
  try {
    names = await readdir(directory);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    throw new RefusalError(
      `cannot list ${directory} to find the bolts of intent ${intent}: ${formatError(error)}`,
      { cause: error },
    );
  }
  const parsed = parseIntentId(intent);
  const hash = "legacy" in parsed ? undefined : parsed.hash;
  const foreign = (id: string): boolean => {
    const own = HASHED_BOLT.exec(id)?.[1];
    return own !== undefined && own !== hash;
  };
  const unreadable = (file: string, id: string, error: unknown): never => {
    throw new RefusalError(
      `bolt ${id} of intent ${intent} has a record that cannot be read or parsed (${file}: ${formatError(error)}), so its verify loop state cannot be decided; repair the record of ${id} first`,
      { cause: error },
    );
  };
  const bolts: VerifyLoopBolt[] = [];
  for (const id of names.sort()) {
    if (!BOLT_ID.test(id)) {
      continue;
    }
    const file = join(directory, id, "bolt.md");
    const other = foreign(id);
    let text: string;
    try {
      text = await readFile(file, "utf8");
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (other) {
        continue;
      }
      if (code !== "ENOENT" && code !== "ENOTDIR") {
        return unreadable(file, id, error);
      }
      const state = join(directory, id, "verification", "state.json");
      if ((await optionalText(state, state)) === undefined) {
        continue;
      }
      return unreadable(
        file,
        id,
        new Error(`the record is missing while ${state} exists`),
      );
    }
    let document: FrontmatterDocument;
    try {
      document = FrontmatterDocument.parse(text);
    } catch (error) {
      if (other) {
        continue;
      }
      return unreadable(file, id, error);
    }
    const recordedIntent = document.get("intent");
    if (recordedIntent !== intent) {
      if (typeof recordedIntent === "string" || other) {
        continue;
      }
      return unreadable(
        file,
        id,
        new Error(
          `the intent key is ${recordedIntent === undefined ? "missing" : "not a string"}`,
        ),
      );
    }
    const branch = recordedBranch(text);
    bolts.push({
      id,
      branch,
      session: branch !== undefined && branch === topic,
    });
  }
  return bolts;
}

// EN: The phase of a state file text; invalid JSON, a missing phase or an unknown phase is refused naming the file.
// RU: Фаза текста файла состояния; неверный JSON, отсутствующая или неизвестная фаза - отказ с указанием файла.
function phaseOf(text: string, label: string): string {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new RefusalError(
      `${label} is not valid JSON (${formatError(error)}); the verify loop state cannot be decided`,
      { cause: error },
    );
  }
  const phase =
    typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)["phase"]
      : undefined;
  if (typeof phase !== "string" || !KNOWN.includes(phase)) {
    throw new RefusalError(
      `${label} has ${typeof phase === "string" ? `the unknown phase "${phase}"` : "no phase"}; known phases are ${KNOWN.join(", ")}`,
    );
  }
  return phase;
}

async function currentBranchOf(root: string): Promise<string | undefined> {
  const result = await defaultGitRun(
    ["symbolic-ref", "--quiet", "--short", "HEAD"],
    { cwd: root },
  );
  const name = result.stdout.trim();
  return result.status === 0 && name !== "" ? name : undefined;
}

// EN: True when the directory of a registered worktree exists; a worktree whose directory is gone (not yet pruned)
// EN: holds no state, so the state of its branch is read at the branch tip. Any other failure is refused naming it.
// RU: Истина, если каталог зарегистрированного worktree существует; worktree, чей каталог исчез (еще не удален через
// RU: prune), не хранит состояния, поэтому состояние его ветки читается на вершине ветки. Любой другой сбой - отказ с
// RU: указанием каталога.
async function worktreePresent(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory();
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "ENOTDIR") {
      return false;
    }
    throw new RefusalError(
      `cannot check the worktree directory ${path}: ${formatError(error)}`,
      { cause: error },
    );
  }
}

interface StateSource {
  readonly label: string;
  readonly text: string;
}

// EN: The state files of a bolt: in the topic worktree, in every other worktree whose directory exists and that has the
// EN: branch of the bolt checked out (its `bolt.md` there records that branch, or the branch is `bolt/<bolt-id>`), and
// EN: at the tip of the recorded branch or of `bolt/<bolt-id>` when no existing worktree has it.
// RU: Файлы состояния болта: в worktree topic, в каждом другом worktree, чей каталог существует и в котором выбрана
// RU: ветка болта (его `bolt.md` там записывает эту ветку, либо ветка - `bolt/<bolt-id>`), и на вершине записанной
// RU: ветки или `bolt/<bolt-id>`, если ни один существующий worktree ее не выбрал.
async function stateSources(
  root: string,
  bolt: VerifyLoopBolt,
  topic: string | undefined,
  worktrees: readonly { path: string; branch: string | null }[],
): Promise<StateSource[]> {
  const path = verifyStatePath(bolt.id);
  const sources: StateSource[] = [];
  const own = await optionalText(
    join(root, path),
    `${path} in the topic worktree ${root}`,
  );
  if (own !== undefined) {
    sources.push({ label: `${path} in the topic worktree ${root}`, text: own });
  }
  const checkedOut = new Set<string>();
  const built = `bolt/${bolt.id}`;
  for (const entry of worktrees) {
    const branch = entry.branch;
    if (
      branch === null ||
      branch === topic ||
      !(await worktreePresent(entry.path))
    ) {
      continue;
    }
    const recorded =
      branch === built ||
      branch === bolt.branch ||
      recordedBranch(
        await optionalText(
          join(entry.path, "memory-bank", "bolts", bolt.id, "bolt.md"),
          `the bolt record in ${entry.path}`,
        ).catch(() => undefined),
      ) === branch;
    if (!recorded) {
      continue;
    }
    checkedOut.add(branch);
    const label = `${path} in the worktree ${entry.path} of ${branch}`;
    const text = await optionalText(join(entry.path, path), label);
    if (text !== undefined) {
      sources.push({ label, text });
    }
  }
  const branches = [bolt.branch, built].filter(
    (branch): branch is string =>
      branch !== undefined && branch !== topic && !checkedOut.has(branch),
  );
  for (const branch of new Set(branches)) {
    const shown = await defaultGitRun(
      ["show", `refs/heads/${branch}:${path}`],
      { cwd: root },
    );
    if (shown.status === 0) {
      sources.push({
        label: `${path} at the tip of ${branch}`,
        text: shown.stdout,
      });
    }
  }
  return sources;
}

/**
 * EN: The active verify loops of the bolts of `intent`; a state file that cannot be read, is not valid JSON or has an
 * EN: unknown phase is refused (exit 3) naming the file.
 * RU: Активные циклы проверки болтов интента `intent`; файл состояния, который нельзя прочитать, который не является
 * RU: корректным JSON или имеет неизвестную фазу, отклоняется (код 3) с указанием файла.
 */
export async function activeVerifyLoops(
  root: string,
  intent: string,
  options: VerifyLoopOptions = {},
): Promise<ActiveVerifyLoop[]> {
  const topic = await currentBranchOf(root);
  const bolts = (await intentBolts(root, intent, topic)).filter(
    (bolt) => options.select?.(bolt) ?? true,
  );
  if (bolts.length === 0) {
    return [];
  }
  const worktrees = await listGitWorktrees(defaultGitRun, root);
  const active: ActiveVerifyLoop[] = [];
  for (const bolt of bolts) {
    for (const source of await stateSources(root, bolt, topic, worktrees)) {
      const phase = phaseOf(source.text, source.label);
      if (!FINAL.includes(phase)) {
        active.push({ bolt: bolt.id, phase, source: source.label });
      }
    }
  }
  return active;
}

/**
 * EN: One line per active loop: the bolt, its phase and where the state was read.
 * RU: Одна строка на активный цикл: болт, его фаза и где прочитано состояние.
 */
export function describeLoops(loops: readonly ActiveVerifyLoop[]): string {
  return loops
    .map((loop) => `bolt ${loop.bolt} in phase ${loop.phase} (${loop.source})`)
    .join("; ");
}
