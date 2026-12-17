import { existsSync } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import type {
  CommandContext,
  CommandOutcome,
  CommandSpec,
} from "../../shared/cli.js";
import { loadGitConfig, type GitConfig } from "../config/config.js";
import { RefusalError } from "../errors.js";
import { formatError } from "../../shared/errors.js";
import { assertIdentifier } from "../ids/ids.js";
import { buildBranchName } from "../rules/branch-names.js";
import { parseGitEvents } from "../state/git-events.js";
import {
  isStateV2,
  parseGitBlock,
  unconvertedIntentMessage,
  type GitBlock,
} from "../state/git-state.js";
import {
  IntegrationHistory,
  referenceRef,
  type Integration,
} from "../state/integration.js";
import { commitOf, defaultGitRun } from "../worktree/git-run.js";
import { refusing, repositoryRoot } from "./common.js";
import {
  mergeBlocks,
  orderHolders,
  SourceReader,
  type RecordHolder,
} from "./status-sources.js";

// EN: Command `status`: where the work of an intent lives and what is merged. The records come from the current tree,
// EN: from every worktree of `git worktree list` and from the tips of the branches the records name (and of
// EN: `bolt/<bolt-id>` built from each known bolt id), in that order of precedence; no id is read out of a branch name.
// EN: Whether a bolt is integrated is read from the history of the topic branch (`Bolt` trailer or historical subject).
// RU: Команда `status`: где находится работа интента и что слито. Записи берутся из текущего дерева, из каждого worktree
// RU: `git worktree list` и из вершин веток, названных записями (и `bolt/<bolt-id>`, построенной по каждому известному
// RU: id болта), в таком порядке приоритета; id из имени ветки не извлекается. Интегрирован ли болт, читается из
// RU: истории ветки topic (трейлер `Bolt` или исторический заголовок).

type State = "integrated" | "unmerged" | "missing" | "unknown";

interface BranchEntry {
  readonly branch: string;
  readonly worktree: string | null;
  readonly provider: string | null;
  readonly state: State;
}

interface BoltEntry {
  readonly bolt: string;
  readonly provider: string | null;
  readonly branch: string | null;
  readonly worktree: string | null;
  readonly base_commit: string | null;
  /** EN: The integration commit found in the topic history for an integrated bolt. RU: Коммит интеграции, найденный в истории topic для интегрированного болта. */
  readonly merge_commit: string | null;
  readonly state: State;
}

interface IntentEntry {
  readonly intent: string;
  readonly topic: BranchEntry | null;
  readonly bolts: BoltEntry[];
}

interface Collected {
  readonly root: string;
  readonly config: GitConfig;
  readonly reader: SourceReader;
  readonly branches: readonly string[];
  readonly warn: (text: string) => void;
}

interface BoltRecords {
  readonly id: string;
  readonly blocks: (GitBlock | undefined)[];
}

async function directories(path: string): Promise<string[]> {
  let names: string[];
  try {
    names = await readdir(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    throw error;
  }
  const result: string[] = [];
  for (const name of names.sort()) {
    if ((await stat(join(path, name))).isDirectory()) {
      result.push(name);
    }
  }
  return result;
}

function value(block: GitBlock, key: string): string | null {
  const item = block[key];
  return item === undefined || item === "" ? null : item;
}

const requirementsOf = (intent: string): string =>
  join("memory-bank", "intents", intent, "requirements.md");

const boltFileOf = (id: string): string =>
  join("memory-bank", "bolts", id, "bolt.md");

// EN: Start commit of a branch, from the `branch-created` row of the stage logs of the intent.
// RU: Начальный коммит ветки по строке `branch-created` журналов стадий интента.
async function startCommit(
  collected: Collected,
  intent: string,
  branch: string,
): Promise<string | undefined> {
  for (const source of collected.reader.trees) {
    for (const log of ["inception-log.md", "operations-log.md"]) {
      const text = await collected.reader.text(
        source,
        join("memory-bank", "intents", intent, log),
      );
      const row = parseGitEvents(text ?? "").find(
        (event) => event.event === "branch-created" && event.branch === branch,
      );
      if (row !== undefined) {
        return row.commit;
      }
    }
  }
  return undefined;
}

type Merged =
  | { readonly kind: "merged" | "open" }
  | { readonly kind: "failed"; readonly reason: string };

// EN: Decides whether the tip of `branch` is merged into `target` by a merge commit: the tip is a parent other than the
// EN: first one of a merge commit reachable from `target`. A fast-forward or a rebase leaves no such commit.
// RU: Определяет, влита ли вершина `branch` в `target` merge-коммитом: вершина - не первый родитель merge-коммита,
// RU: достижимого из `target`. Fast-forward и rebase такого коммита не оставляют.
async function mergedBy(
  root: string,
  branch: string,
  target: string,
): Promise<Merged> {
  const tip = await defaultGitRun(
    ["rev-parse", "--verify", "--quiet", `refs/heads/${branch}`],
    { cwd: root },
  );
  if (tip.status !== 0) {
    return { kind: "failed", reason: "the tip of the branch cannot be read" };
  }
  const merges = await defaultGitRun(
    ["rev-list", "--merges", "--parents", target],
    { cwd: root },
  );
  if (merges.status !== 0) {
    return {
      kind: "failed",
      reason: `git rev-list --merges --parents ${target} failed: ${merges.stderr.trim()}`,
    };
  }
  const commit = tip.stdout.trim();
  return merges.stdout
    .split("\n")
    .some((line) => line.split(" ").slice(2).includes(commit))
    ? { kind: "merged" }
    : { kind: "open" };
}

// EN: `missing` when the recorded worktree or branch is gone; `unknown` (with a warning) when the merge target cannot be
// EN: read or the revision walk fails; `integrated` when the integration target contains the tip through a merge
// EN: commit; otherwise `unmerged`. A branch without own commits is `unmerged`.
// RU: `missing`, если записанный worktree или ветка исчезли; `unknown` (с предупреждением), если целевую ветку нельзя
// RU: прочитать или обход ревизий не удался; `integrated`, если целевая ветка интеграции содержит вершину через
// RU: merge-коммит; иначе `unmerged`. Ветка без собственных коммитов - `unmerged`.
async function branchState(
  collected: Collected,
  intent: string,
  branch: string,
  worktree: string | null,
  target: { readonly ref: string; readonly label: string },
): Promise<State> {
  const { root, warn } = collected;
  if (worktree !== null && !existsSync(worktree)) {
    return "missing";
  }
  if (!collected.branches.includes(branch)) {
    return "missing";
  }
  if ((await commitOf(defaultGitRun, root, target.ref)) === undefined) {
    warn(
      `topic branch ${branch}: the merge target ${target.label} is missing or unreadable; the state is unknown`,
    );
    return "unknown";
  }
  const start = await startCommit(collected, intent, branch);
  const tip = await commitOf(defaultGitRun, root, `refs/heads/${branch}`);
  if (start !== undefined && tip !== undefined && tip.startsWith(start)) {
    return "unmerged";
  }
  const merged = await mergedBy(root, branch, target.ref);
  if (merged.kind === "failed") {
    warn(
      `topic branch ${branch}: cannot decide whether it is merged into ${target.label} (${merged.reason}); the state is unknown`,
    );
    return "unknown";
  }
  return merged.kind === "merged" ? "integrated" : "unmerged";
}

// EN: The topic entry of the intent: the recorded topic branch, its worktree and its merge state against the remote
// EN: target branch (`target_branch` of the block, otherwise the project `target_branch`). Stage branches no longer
// EN: exist; old stage keys of the block are not reported.
// RU: Запись topic интента: записанная ветка topic, ее worktree и состояние слияния относительно удаленной целевой
// RU: ветки (`target_branch` блока, иначе `target_branch` проекта). Веток стадий больше нет; старые ключи стадий блока
// RU: не выводятся.
async function topicEntry(
  collected: Collected,
  intent: string,
  block: GitBlock,
): Promise<BranchEntry | null> {
  const branch = value(block, "topic_branch");
  if (branch === null) {
    return null;
  }
  const worktree =
    value(block, "topic_worktree") ??
    collected.reader.worktrees.find((entry) => entry.branch === branch)?.path ??
    null;
  const base = `${collected.config.remote}/${value(block, "target_branch") ?? collected.config.target_branch}`;
  return {
    branch,
    worktree,
    provider: value(block, "provider"),
    state: await branchState(collected, intent, branch, worktree, {
      ref: `refs/remotes/${base}`,
      label: base,
    }),
  };
}

// EN: The old work branch of a bolt, built from the topic branch, the intent and the bolt id; undefined when it cannot
// EN: be built.
// RU: Старая рабочая ветка болта, построенная по ветке topic, интенту и id болта; undefined, если ее нельзя построить.
function oldWorkBranch(
  collected: Collected,
  topic: string | null,
  intent: string,
  id: string,
): string | undefined {
  if (topic === null) {
    return undefined;
  }
  try {
    return buildBranchName(
      { topic, stage: "construction", intent, bolt: id },
      { ...collected.config, name_max_length: Number.MAX_SAFE_INTEGER },
    );
  } catch {
    return undefined;
  }
}

// EN: The bolts of the intent with the records of every source, in the order current tree, worktrees, branch tips. The
// EN: tips read are those of the branches recorded in `git.branch` of the trees, of `bolt/<bolt-id>` and of the old work
// EN: branch, both built from the ids.
// RU: Болты интента с записями из каждого источника в порядке: текущее дерево, worktree, вершины веток. Читаются
// RU: вершины веток, записанных в `git.branch` деревьев, `bolt/<bolt-id>` и старой рабочей ветки, обе построены по
// RU: идентификаторам.
async function boltRecords(
  collected: Collected,
  intent: string,
  topic: string | null,
): Promise<BoltRecords[]> {
  const { reader } = collected;
  const records: BoltRecords[] = [];
  for (const id of [...new Set(await reader.boltIds())].sort()) {
    const current = await reader.document(
      reader.trees[0] ?? { kind: "tree" },
      boltFileOf(id),
    );
    if (current !== undefined && current.get("intent") !== intent) {
      continue;
    }
    const blocks: (GitBlock | undefined)[] = [];
    const branches: string[] = [];
    let found = false;
    for (const source of reader.trees) {
      const document = await reader.document(source, boltFileOf(id));
      if (document !== undefined && document.get("intent") === intent) {
        found = true;
        const block = parseGitBlock(document.get("git"));
        blocks.push(block);
        const recorded = block === undefined ? null : value(block, "branch");
        if (recorded !== null) {
          branches.push(recorded);
        }
      }
    }
    branches.push(`bolt/${id}`);
    const old = oldWorkBranch(collected, topic, intent, id);
    if (old !== undefined) {
      branches.push(old);
    }
    for (const branch of new Set(branches)) {
      if (!collected.branches.includes(branch)) {
        continue;
      }
      const document = await reader.document(
        { kind: "tip", branch },
        boltFileOf(id),
      );
      if (document !== undefined && document.get("intent") === intent) {
        found = true;
        blocks.push(parseGitBlock(document.get("git")));
      }
    }
    if (found) {
      records.push({ id, blocks });
    }
  }
  return records;
}

// EN: The history of the topic branch of an intent (`HEAD` when the branch is absent or not recorded), read once; a
// EN: failed walk is kept as its reason so that every bolt reports `unknown`.
// RU: История ветки topic интента (`HEAD`, если ветки нет или она не записана), прочитанная один раз; неудачный обход
// RU: сохраняется как причина, чтобы каждый болт сообщал `unknown`.
interface TopicHistory {
  readonly ref: string;
  readonly history: IntegrationHistory | undefined;
  readonly failure: string | undefined;
}

async function topicHistory(
  collected: Collected,
  topic: string | null,
): Promise<TopicHistory> {
  const ref =
    topic === null ? "HEAD" : await referenceRef(collected.root, topic);
  try {
    return {
      ref,
      history: await IntegrationHistory.read(collected.root, ref),
      failure: undefined,
    };
  } catch (error) {
    return { ref, history: undefined, failure: formatError(error) };
  }
}

// EN: True when the tip of `branch` is contained in `ref`; undefined when git cannot decide.
// RU: Истина, если вершина `branch` содержится в `ref`; undefined, если git не может решить.
async function containedIn(
  root: string,
  branch: string,
  ref: string,
): Promise<boolean | undefined> {
  const result = await defaultGitRun(
    ["merge-base", "--is-ancestor", `refs/heads/${branch}`, ref],
    { cwd: root },
  );
  return result.status === 0 ? true : result.status === 1 ? false : undefined;
}

// EN: `integrated` when the topic history has the integration commit of the bolt and its branch is absent, is the topic
// EN: branch or is contained in it; `unmerged` for a branch with commits after it or a live branch without it;
// EN: `missing` when neither the integration nor the branch exists; `unknown` (with a warning) when git cannot decide.
// RU: `integrated`, если в истории topic есть коммит интеграции болта и его ветки нет, она - ветка topic или содержится
// RU: в ней; `unmerged` для ветки с коммитами после него или живой ветки без него; `missing`, если нет ни интеграции,
// RU: ни ветки; `unknown` (с предупреждением), если git не может решить.
async function boltEntry(
  collected: Collected,
  intent: string,
  topic: string | null,
  history: TopicHistory | undefined,
  record: BoltRecords,
): Promise<BoltEntry | undefined> {
  const merged = mergeBlocks(record.blocks);
  let branch = merged === undefined ? null : value(merged, "branch");
  if (branch === null) {
    const isolated = `bolt/${record.id}`;
    branch = collected.branches.includes(isolated) ? isolated : null;
  }
  if (branch === null) {
    const built = oldWorkBranch(collected, topic, intent, record.id);
    branch =
      built !== undefined && collected.branches.includes(built) ? built : null;
  }
  if (merged === undefined && branch === null) {
    return undefined;
  }
  const block = merged ?? {};
  const worktree =
    value(block, "worktree") ??
    (branch === null
      ? null
      : (collected.reader.worktrees.find((entry) => entry.branch === branch)
          ?.path ?? null));
  const present = branch !== null && collected.branches.includes(branch);
  const live = present && (worktree === null || existsSync(worktree));
  let state: State = live ? "unmerged" : "missing";
  let found: Integration | null = null;
  if (history !== undefined) {
    if (history.history === undefined) {
      collected.warn(
        `bolt ${record.id}: the history of ${history.ref} cannot be walked (${history.failure ?? "unknown error"}); the state is unknown`,
      );
      state = "unknown";
    } else {
      found = history.history.find(record.id, intent);
      if (found !== null) {
        if (!present || branch === null || branch === topic) {
          state = "integrated";
        } else {
          const contained = await containedIn(
            collected.root,
            branch,
            history.ref,
          );
          if (contained === undefined) {
            collected.warn(
              `bolt ${record.id}: cannot decide whether ${branch} is contained in ${history.ref}; the state is unknown`,
            );
            state = "unknown";
          } else {
            state = contained ? "integrated" : "unmerged";
          }
        }
      }
    }
  }
  return {
    bolt: record.id,
    provider: value(block, "provider"),
    branch,
    worktree,
    base_commit: value(block, "base_commit"),
    merge_commit: state === "integrated" ? (found?.commit ?? null) : null,
    state,
  };
}

// EN: The `git:` block of an intent. The record that decides is the `requirements.md` of the first source that holds
// EN: one: the current tree, then the other worktrees, then the tips of the local branches. Without a block of schema
// EN: `aidlc-git-state/v2` there the intent is refused (exit 3) with the instruction to convert its git block. The
// EN: v2 blocks of the trees and of the tip of the recorded topic branch are merged key by key.
// RU: Блок `git:` интента. Решает запись `requirements.md` первого источника, в котором она есть: текущее дерево,
// RU: затем остальные worktree, затем вершины локальных веток. Без блока схемы `aidlc-git-state/v2` в ней интент
// RU: отклоняется (код 3) с указанием преобразовать его блок git. Блоки v2 деревьев и вершины записанной ветки
// RU: topic объединяются по ключам.
async function intentBlock(
  collected: Collected,
  intent: string,
): Promise<GitBlock> {
  const { reader } = collected;
  const file = requirementsOf(intent);
  const holders: RecordHolder[] = [];
  for (const source of reader.trees) {
    const document = await reader.document(source, file);
    if (document === undefined) {
      continue;
    }
    const directory = source.directory ?? "";
    holders.push({
      path: directory,
      branch: reader.branchOfTree(directory),
      block: parseGitBlock(document.get("git")),
    });
  }
  // EN: The current tree decides when it holds the record; otherwise the holders are ordered by the content of their
  // EN: records, not by the order of `git worktree list`.
  // RU: Текущее дерево решает, если хранит запись; иначе хранители упорядочиваются по содержимому записей, а не по
  // RU: порядку `git worktree list`.
  const [first, ...rest] = holders;
  const ordered =
    first === undefined
      ? []
      : first.path === reader.trees[0]?.directory
        ? [first, ...orderHolders(rest, isStateV2)]
        : orderHolders(holders, isStateV2);
  const blocks: (GitBlock | undefined)[] = ordered.map((item) => item.block);
  const held = ordered.length > 0;
  let decisive: GitBlock | undefined = blocks[0];
  if (!held) {
    // EN: No tree holds the record: an intent that exists only on the tip of a branch is read there.
    // RU: Ни одно дерево не хранит запись: интент, который есть только в вершине ветки, читается там.
    for (const branch of collected.branches) {
      const document = await reader.document({ kind: "tip", branch }, file);
      if (document !== undefined) {
        decisive = parseGitBlock(document.get("git"));
        break;
      }
    }
  }
  if (!isStateV2(decisive)) {
    // EN: A record that could not be read or parsed is named with its error, so the cause is not hidden behind the
    // EN: instruction to convert.
    // RU: Запись, которую не удалось прочитать или разобрать, называется вместе с ошибкой, чтобы причина не пряталась
    // RU: за указанием преобразовать.
    const problems = reader.problemsOf(file);
    throw new RefusalError(
      problems.length === 0
        ? unconvertedIntentMessage(intent)
        : `${unconvertedIntentMessage(intent)}; ${problems.join("; ")}`,
    );
  }
  // EN: The decisive block comes first: it is the first tree block when a tree holds the record.
  // RU: Решающий блок идет первым: это первый блок дерева, если запись хранит дерево.
  const merged = held ? blocks.filter(isStateV2) : [decisive];
  const topic = value(mergeBlocks(merged) ?? decisive, "topic_branch");
  if (topic !== null && collected.branches.includes(topic)) {
    const tip = await reader.block({ kind: "tip", branch: topic }, file);
    if (isStateV2(tip)) {
      merged.push(tip);
    }
  }
  return mergeBlocks(merged) ?? decisive;
}

// EN: The entry of an intent: its topic branch and its bolts. A block with `topic_branch: null` (an intent finished
// EN: before topic branches were recorded) has no topic entry, and its bolts are looked up in the history of `HEAD`.
// RU: Запись интента: его ветка topic и его болты. У блока с `topic_branch: null` (интент, завершенный до записи веток
// RU: topic) нет записи topic, а его болты ищутся в истории `HEAD`.
async function intentEntry(
  collected: Collected,
  intent: string,
): Promise<IntentEntry> {
  const block = await intentBlock(collected, intent);
  const topic = value(block, "topic_branch");
  const records = await boltRecords(collected, intent, topic);
  const history =
    records.length === 0 ? undefined : await topicHistory(collected, topic);
  const bolts: BoltEntry[] = [];
  for (const record of records) {
    const entry = await boltEntry(collected, intent, topic, history, record);
    if (entry !== undefined) {
      bolts.push(entry);
    }
  }
  return {
    intent,
    topic: await topicEntry(collected, intent, block),
    bolts,
  };
}

const cell = (item: string | null): string => item ?? "-";

function textOf(entries: readonly IntentEntry[]): string {
  const lines: string[] = [];
  for (const intent of entries) {
    lines.push(`intent ${intent.intent}`);
    const topic = intent.topic;
    if (topic !== null) {
      lines.push(
        `  topic ${topic.state} ${cell(topic.provider)} ${topic.branch} ${cell(topic.worktree)}`,
      );
    }
    for (const bolt of intent.bolts) {
      lines.push(
        `  bolt ${bolt.bolt} ${bolt.state} ${cell(bolt.provider)} ${cell(bolt.branch)} ${cell(bolt.worktree)}`,
      );
    }
  }
  return lines.join("\n");
}

// EN: Whether the intent is known outside the current tree: its directory exists in another registered worktree or its
// EN: requirements file exists on the tip of a local branch.
// RU: Известен ли интент вне текущего дерева: его каталог есть в другом зарегистрированном worktree либо файл требований
// RU: есть в вершине локальной ветки.
async function existsElsewhere(
  collected: Collected,
  intent: string,
): Promise<boolean> {
  for (const source of collected.reader.trees) {
    if (
      source.directory !== undefined &&
      existsSync(join(source.directory, "memory-bank", "intents", intent))
    ) {
      return true;
    }
  }
  for (const branch of collected.branches) {
    const text = await collected.reader.text(
      { kind: "tip", branch },
      requirementsOf(intent),
    );
    if (text !== undefined) {
      return true;
    }
  }
  return false;
}

async function runStatus(context: CommandContext): Promise<CommandOutcome> {
  const requested = context.getString("intent");
  if (requested !== undefined) {
    assertIdentifier(requested, "intent id");
  }
  return refusing(context, async () => {
    const root = await repositoryRoot(context);
    const config = await loadGitConfig(root);
    const intentsDirectory = join(root, "memory-bank", "intents");
    const known = await directories(intentsDirectory);
    const warnings = new Set<string>();
    const warn = (text: string): void => {
      warnings.add(text);
    };
    const reader = await SourceReader.open(root, warn);
    const collected: Collected = {
      root,
      config,
      reader,
      branches: await reader.localBranches(),
      warn,
    };
    if (
      requested !== undefined &&
      !known.includes(requested) &&
      !(await existsElsewhere(collected, requested))
    ) {
      throw new RefusalError(
        `intent ${requested} not found: ${join(intentsDirectory, requested)} does not exist in the current tree, in any worktree or on any local branch`,
      );
    }
    const intents: IntentEntry[] = [];
    for (const intent of requested === undefined ? known : [requested]) {
      intents.push(await intentEntry(collected, intent));
    }
    for (const text of warnings) {
      context.logger.warn(text);
    }
    return {
      result: { result: { intents, warnings: [...warnings] } },
      text: textOf(intents),
    };
  });
}

export function createStatusCommand(): CommandSpec {
  return {
    name: "status",
    summary: "Report the branches, worktrees and merge state of intents",
    options: {
      intent: {
        type: "string",
        description: "Intent id; every intent of the current tree when absent",
        valueName: "intent-id",
      },
    },
    run: runStatus,
  };
}
