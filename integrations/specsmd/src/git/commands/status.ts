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
import { assertIdentifier, parseIntentId } from "../ids/ids.js";
import { buildBranchName, classifyBranchName } from "../rules/branch-names.js";
import { parseGitEvents } from "../state/git-events.js";
import { parseGitBlock, type GitBlock } from "../state/git-state.js";
import { commitOf, defaultGitRun } from "../worktree/git-run.js";
import { refusing, repositoryRoot } from "./common.js";
import { mergeBlocks, SourceReader, type Source } from "./status-sources.js";

// EN: Command `status`: where the work of an intent lives and what is merged. The records come from the current tree,
// EN: from every worktree of `git worktree list` and from the tips of the work branches, in that order of precedence.
// RU: Команда `status`: где находится работа интента и что слито. Записи берутся из текущего дерева, из каждого worktree
// RU: `git worktree list` и из вершин рабочих веток в таком порядке приоритета.

type State = "integrated" | "unmerged" | "missing" | "legacy" | "unknown";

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
  readonly integrated_commit: string | null;
  readonly state: State;
}

interface IntentEntry {
  readonly intent: string;
  readonly legacy: boolean;
  readonly topic: BranchEntry | null;
  readonly inception: BranchEntry | null;
  readonly operations: BranchEntry | null;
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

type Stage = "topic" | "inception" | "operations";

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

// EN: Work branches of the intent among the local branches, and the topic branch.
// RU: Рабочие ветки интента среди локальных веток и ветка topic.
function relatedBranches(
  collected: Collected,
  intent: string,
  topic: string | null,
): string[] {
  return collected.branches.filter((branch) => {
    if (branch === topic) {
      return true;
    }
    const classified = classifyBranchName(branch, collected.config);
    return classified.kind === "work" && classified.intent === intent;
  });
}

// EN: Id of the bolt of a construction branch name, or undefined for any other branch.
// RU: Идентификатор болта по имени ветки construction либо undefined для любой другой ветки.
function boltIdOfBranch(
  collected: Collected,
  intent: string,
  branch: string,
): string | undefined {
  const classified = classifyBranchName(branch, collected.config);
  if (
    classified.kind !== "work" ||
    classified.intent !== intent ||
    classified.stage !== "construction" ||
    classified.segment === undefined
  ) {
    return undefined;
  }
  const parsed = parseIntentId(intent);
  return "legacy" in parsed
    ? classified.segment
    : `${classified.segment}-${parsed.hash}`;
}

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
  stage: Stage,
  branch: string,
  worktree: string | null,
  target: { readonly ref: string; readonly label: string } | undefined,
): Promise<State> {
  const { root, warn } = collected;
  if (worktree !== null && !existsSync(worktree)) {
    return "missing";
  }
  if (!collected.branches.includes(branch)) {
    return "missing";
  }
  if (
    target === undefined ||
    (await commitOf(defaultGitRun, root, target.ref)) === undefined
  ) {
    warn(
      `${stage} branch ${branch}: the merge target ${target?.label ?? "(none recorded)"} is missing or unreadable; the state is unknown`,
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
      `${stage} branch ${branch}: cannot decide whether it is merged into ${target.label} (${merged.reason}); the state is unknown`,
    );
    return "unknown";
  }
  return merged.kind === "merged" ? "integrated" : "unmerged";
}

async function entryOf(
  collected: Collected,
  intent: string,
  block: GitBlock,
  stage: Stage,
): Promise<BranchEntry | null> {
  const branch = value(block, `${stage}_branch`);
  if (branch === null) {
    return null;
  }
  const worktree =
    value(block, `${stage}_worktree`) ??
    collected.reader.worktrees.find((entry) => entry.branch === branch)?.path ??
    null;
  const provider =
    // EN: Each entry has its own provider key; blocks without it fall back to `provider`.
    // RU: У каждой записи свой ключ провайдера; блоки без него используют `provider`.
    (stage === "topic" ? null : value(block, `${stage}_provider`)) ??
    value(block, "provider");
  const topic = value(block, "topic_branch");
  // EN: Stage branches are integrated into the topic branch, the topic branch into the remote base.
  // RU: Ветки стадий интегрируются в ветку topic, ветка topic - в удаленную базу.
  const base = `${collected.config.remote}/${value(block, "base_branch") ?? collected.config.base_branch}`;
  const target =
    stage === "topic"
      ? { ref: `refs/remotes/${base}`, label: base }
      : topic === null
        ? undefined
        : { ref: `refs/heads/${topic}`, label: topic };
  const integrated =
    stage === "topic" ? null : value(block, `${stage}_integrated_commit`);
  return {
    branch,
    worktree,
    provider,
    state:
      integrated !== null
        ? "integrated"
        : await branchState(collected, intent, stage, branch, worktree, target),
  };
}

// EN: The bolts of the intent with the records of every source, in the order current tree, worktrees, branch tips.
// RU: Болты интента с записями из каждого источника в порядке: текущее дерево, worktree, вершины веток.
async function boltRecords(
  collected: Collected,
  intent: string,
  related: readonly string[],
): Promise<BoltRecords[]> {
  const { reader } = collected;
  const ids = new Set(await reader.boltIds());
  const tipsOf = new Map<string, Source[]>();
  for (const branch of related) {
    const id = boltIdOfBranch(collected, intent, branch);
    if (id !== undefined) {
      ids.add(id);
      tipsOf.set(id, [...(tipsOf.get(id) ?? []), { kind: "tip", branch }]);
    }
  }
  const records: BoltRecords[] = [];
  for (const id of [...ids].sort()) {
    const current = await reader.document(
      reader.trees[0] ?? { kind: "tree" },
      boltFileOf(id),
    );
    if (current !== undefined && current.get("intent") !== intent) {
      continue;
    }
    const blocks: (GitBlock | undefined)[] = [];
    let found = false;
    for (const source of [...reader.trees, ...(tipsOf.get(id) ?? [])]) {
      const document = await reader.document(source, boltFileOf(id));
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

function boltEntry(
  collected: Collected,
  intent: string,
  topic: string | null,
  record: BoltRecords,
): BoltEntry | undefined {
  const merged = mergeBlocks(record.blocks);
  let branch = merged === undefined ? null : value(merged, "branch");
  if (branch === null && topic !== null) {
    try {
      const built = buildBranchName(
        { topic, stage: "construction", intent, bolt: record.id },
        collected.config,
      );
      branch = collected.branches.includes(built) ? built : null;
    } catch {
      branch = null;
    }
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
  const integrated = value(block, "integrated_commit");
  const live =
    branch !== null &&
    (worktree === null || existsSync(worktree)) &&
    collected.branches.includes(branch);
  return {
    bolt: record.id,
    provider: value(block, "provider"),
    branch,
    worktree,
    base_commit: value(block, "base_commit"),
    integrated_commit: integrated,
    state: integrated !== null ? "integrated" : live ? "unmerged" : "missing",
  };
}

async function intentEntry(
  collected: Collected,
  intent: string,
): Promise<IntentEntry> {
  const { reader } = collected;
  const file = requirementsOf(intent);
  const treeBlocks: (GitBlock | undefined)[] = [];
  for (const source of reader.trees) {
    treeBlocks.push(await reader.block(source, file));
  }
  let first = mergeBlocks(treeBlocks);
  if (first === undefined) {
    // EN: No tree holds the record: the topic branch is looked up on the tips of the local branches, so an intent
    // EN: that exists only on the tip of its topic branch is not reported as legacy.
    // RU: Ни одно дерево не хранит запись: ветка topic ищется среди вершин локальных веток, поэтому интент, который
    // RU: есть только в вершине своей ветки topic, не считается устаревшим.
    const anyTip: (GitBlock | undefined)[] = [];
    for (const branch of collected.branches) {
      anyTip.push(await reader.block({ kind: "tip", branch }, file));
    }
    first = mergeBlocks(anyTip);
  }
  const related = relatedBranches(
    collected,
    intent,
    first === undefined ? null : value(first, "topic_branch"),
  );
  const tipBlocks: (GitBlock | undefined)[] = [];
  for (const branch of related) {
    tipBlocks.push(await reader.block({ kind: "tip", branch }, file));
  }
  const block = mergeBlocks([...treeBlocks, ...tipBlocks]);
  const records = await boltRecords(collected, intent, related);
  if (block === undefined) {
    return {
      intent,
      legacy: true,
      topic: null,
      inception: null,
      operations: null,
      bolts: records.map((record) => ({
        bolt: record.id,
        provider: null,
        branch: null,
        worktree: null,
        base_commit: null,
        integrated_commit: null,
        state: "legacy",
      })),
    };
  }
  const topic = value(block, "topic_branch");
  const bolts: BoltEntry[] = [];
  for (const record of records) {
    const entry = boltEntry(collected, intent, topic, record);
    if (entry !== undefined) {
      bolts.push(entry);
    }
  }
  return {
    intent,
    legacy: false,
    topic: await entryOf(collected, intent, block, "topic"),
    inception: await entryOf(collected, intent, block, "inception"),
    operations: await entryOf(collected, intent, block, "operations"),
    bolts,
  };
}

const cell = (item: string | null): string => item ?? "-";

function textOf(entries: readonly IntentEntry[]): string {
  const lines: string[] = [];
  for (const intent of entries) {
    lines.push(`intent ${intent.intent}${intent.legacy ? " (legacy)" : ""}`);
    for (const [stage, entry] of [
      ["topic", intent.topic],
      ["inception", intent.inception],
      ["operations", intent.operations],
    ] as const) {
      if (entry !== null) {
        lines.push(
          `  ${stage} ${entry.state} ${cell(entry.provider)} ${entry.branch} ${cell(entry.worktree)}`,
        );
      }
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
