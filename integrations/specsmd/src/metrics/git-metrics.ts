// EN: Git metrics: classification of merge and record commits by subject, attribution to intents, branches and worktrees.
// RU: Метрики git: классификация коммитов слияний и записей по теме, отнесение к интентам, ветки и рабочие каталоги.
import { resolve } from "node:path";
import type { LogCommit } from "./git-history.js";
import type { IntentDoc } from "./intent-data.js";
import { okMetric, round4, unavailableMetric } from "./metric.js";
import type { Metric } from "./types.js";

export type MergeKind = "integrate" | "sync" | "pr" | "other";

export interface Attribution {
  readonly intent: string;
  readonly kind: "merge" | "record";
  /** EN: Set for a merge. RU: Задано для слияния. */
  readonly merge?: MergeKind;
}

export interface Counts {
  readonly integrate: number;
  readonly sync: number;
  readonly pr: number;
  readonly other: number;
  readonly records: number;
}

// EN: Branches that never name an intent topic.
// RU: Ветки, которые никогда не являются веткой topic интента.
const BASE_BRANCHES: ReadonlySet<string> = new Set(["dev", "main", "master"]);
const BRANCH_NAME = /^[\w./-]+$/;
const CONSTRUCTION_MARKER = "--construction--";
const TOPIC_PLACEHOLDER = "topic";

const SCOPED_MERGE = /^merge\(([^()\s]+)\): (.*)$/;
const PULL_REQUEST = /^Merge pull request #\d+ from (\S+)\s*$/;
const BRANCH_MERGE = /^Merge branch '([^']+)' into (\S+)\s*$/;
const RECORD_COMMIT =
  /^docs\(([^()\s]+)\): record integration of (bolt|stage) (\S+)\s*$/;

const isBranch = (name: string): boolean =>
  BRANCH_NAME.test(name) && !BASE_BRANCHES.has(name);

// EN: Verb of a scoped merge subject: integration of a bolt or stage, a sync with the base or topic, or anything else.
// RU: Глагол темы слияния с областью: интеграция болта или стадии, синхронизация с базой или topic, либо прочее.
function mergeKindOf(rest: string): MergeKind {
  if (/^integrate (bolt|stage|inception)\b/.test(rest)) {
    return "integrate";
  }
  if (
    /^integrate dev\b/.test(rest) ||
    /^integrate \S+ with\b/.test(rest) ||
    /^integrate topic (branch )?(into|with)\b/.test(rest) ||
    /^merge \S+ into\b/.test(rest)
  ) {
    return "sync";
  }
  return "other";
}

// EN: Branch names that a scoped merge subject mentions.
// RU: Имена веток, упомянутые в теме слияния с областью.
function branchesOfScopedMerge(rest: string): string[] {
  const names: string[] = [];
  const merged = /^merge (\S+) into (\S+)/.exec(rest);
  if (merged !== null) {
    names.push(merged[1] ?? "", merged[2] ?? "");
  }
  // EN: The word after `integrate` in `integrate <x> with` names a branch unless it is the placeholder `topic`.
  // RU: Слово после `integrate` в `integrate <x> with` называет ветку, если это не заполнитель `topic`.
  const integrated = /^integrate (\S+) with\b/.exec(rest);
  if (integrated !== null && integrated[1] !== TOPIC_PLACEHOLDER) {
    names.push(integrated[1] ?? "");
  }
  return names.filter(isBranch);
}

// EN: Branch of a pull request subject `owner/branch`: the owner is the part before the first slash.
// RU: Ветка из темы pull request `owner/branch`: владелец - часть до первого слэша.
function pullRequestBranch(source: string): string {
  const slash = source.indexOf("/");
  return slash === -1 ? source : source.slice(slash + 1);
}

export interface IntentBranches {
  /** EN: Names from the `git:` block, the bolts and the git events rows. RU: Имена из блока `git:`, болтов и строк событий git. */
  readonly declared: ReadonlySet<string>;
  /** EN: Names that merge subjects mention. RU: Имена, упомянутые в темах слияний. */
  readonly mentioned: ReadonlySet<string>;
}

// EN: Topic branch implied by a bolt work branch `<topic>--construction--<unit>--<intent>`.
// RU: Ветка topic, следующая из рабочей ветки болта `<topic>--construction--<unit>--<intent>`.
function topicOfWorkBranch(branch: string): string | null {
  const at = branch.indexOf(CONSTRUCTION_MARKER);
  return at > 0 ? branch.slice(0, at) : null;
}

function declaredBranches(intent: IntentDoc): Set<string> {
  const names = new Set<string>();
  const add = (name: string | null | undefined): void => {
    if (name !== null && name !== undefined && name !== "") {
      names.add(name);
    }
  };
  add(intent.git?.topic_branch);
  add(intent.git?.inception_branch);
  add(intent.git?.operations_branch);
  for (const bolt of intent.bolts) {
    add(bolt.work_branch);
    add(bolt.git_branch);
  }
  for (const event of intent.events) {
    if (event.event === "branch-created") {
      add(event.branch);
    }
  }
  return names;
}

// EN: Declared worktree paths as absolute paths resolved against the work tree root, so two spellings of one path count once.
// RU: Объявленные пути рабочих каталогов как абсолютные пути относительно корня дерева: два написания одного пути считаются один раз.
function declaredWorktrees(intent: IntentDoc, root: string): Set<string> {
  const paths = new Set<string>();
  const add = (path: string | null | undefined): void => {
    if (path !== null && path !== undefined && path !== "") {
      paths.add(resolve(root, path));
    }
  };
  add(intent.git?.topic_worktree);
  for (const bolt of intent.bolts) {
    add(bolt.git_worktree);
  }
  for (const event of intent.events) {
    add(event.worktree);
  }
  return paths;
}

export interface Attributed {
  readonly attributions: readonly Attribution[];
  readonly branches: ReadonlyMap<string, IntentBranches>;
}

/**
 * EN: Attributes every merge and record commit of the log to an intent. Scoped merges (`merge(<intent>): ...`) belong to
 * EN: their scope; pull requests and `Merge branch` subjects to the intent that owns the branch; record commits to the
 * EN: intent of the bolt they name, or to the intent named as scope for a stage.
 * RU: Относит каждый коммит слияния и записи из журнала к интенту. Слияния с областью (`merge(<intent>): ...`)
 * RU: принадлежат своей области; pull request и темы `Merge branch` - интенту, которому принадлежит ветка; коммиты записи -
 * RU: интенту названного болта либо интенту из области для стадии.
 */
export function attributeCommits(
  log: readonly LogCommit[],
  intents: readonly IntentDoc[],
): Attributed {
  const ids = new Set(intents.map((intent) => intent.id));
  const mentioned = new Map<string, Set<string>>(
    intents.map((intent) => [intent.id, new Set<string>()]),
  );
  for (const commit of log) {
    const scoped = SCOPED_MERGE.exec(commit.subject);
    if (
      commit.parents >= 2 &&
      scoped?.[1] !== undefined &&
      ids.has(scoped[1])
    ) {
      for (const name of branchesOfScopedMerge(scoped[2] ?? "")) {
        mentioned.get(scoped[1])?.add(name);
      }
    }
  }
  // EN: Owner of a branch name: the first intent in id order that declares it or whose subjects mention it as topic.
  // RU: Владелец имени ветки: первый по порядку идентификаторов интент, объявляющий ее либо упоминающий как topic.
  const owner = new Map<string, string>();
  const claim = (name: string, intent: string): void => {
    if (isBranch(name) && !owner.has(name)) {
      owner.set(name, intent);
    }
  };
  const declared = new Map<string, Set<string>>();
  for (const intent of [...intents].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const names = declaredBranches(intent);
    declared.set(intent.id, names);
    for (const name of names) {
      claim(name, intent.id);
      const topic = topicOfWorkBranch(name);
      if (topic !== null) {
        claim(topic, intent.id);
      }
    }
    for (const name of mentioned.get(intent.id) ?? []) {
      claim(name, intent.id);
    }
  }
  const boltOwner = new Map<string, string>();
  for (const intent of intents) {
    for (const bolt of intent.bolts) {
      boltOwner.set(bolt.id, intent.id);
    }
  }
  const attributions: Attribution[] = [];
  const prBranches = new Map<string, Set<string>>();
  for (const commit of log) {
    const record = RECORD_COMMIT.exec(commit.subject);
    if (record !== null) {
      const target =
        record[2] === "bolt"
          ? boltOwner.get(record[3] ?? "")
          : ids.has(record[1] ?? "")
            ? record[1]
            : undefined;
      if (target !== undefined) {
        attributions.push({ intent: target, kind: "record" });
      }
      continue;
    }
    if (commit.parents < 2) {
      continue;
    }
    const scoped = SCOPED_MERGE.exec(commit.subject);
    // EN: A merge that carries the trailer `Bolt: <id>` of a known bolt is an integration of it, whatever its subject.
    // RU: Слияние с трейлером `Bolt: <id>` известного болта есть его интеграция независимо от темы.
    const trailerOwner =
      commit.bolt === null ? undefined : boltOwner.get(commit.bolt);
    if (
      trailerOwner !== undefined &&
      !(scoped?.[1] !== undefined && ids.has(scoped[1]))
    ) {
      attributions.push({
        intent: trailerOwner,
        kind: "merge",
        merge: "integrate",
      });
      continue;
    }
    if (scoped?.[1] !== undefined) {
      if (ids.has(scoped[1])) {
        attributions.push({
          intent: scoped[1],
          kind: "merge",
          merge: mergeKindOf(scoped[2] ?? ""),
        });
      }
      continue;
    }
    const pull = PULL_REQUEST.exec(commit.subject);
    if (pull?.[1] !== undefined) {
      const branch = pullRequestBranch(pull[1]);
      const target = owner.get(branch);
      if (target !== undefined) {
        attributions.push({ intent: target, kind: "merge", merge: "pr" });
        const set = prBranches.get(target) ?? new Set<string>();
        set.add(branch);
        prBranches.set(target, set);
      }
      continue;
    }
    const branchMerge = BRANCH_MERGE.exec(commit.subject);
    if (branchMerge !== null) {
      const target =
        owner.get(branchMerge[2] ?? "") ?? owner.get(branchMerge[1] ?? "");
      if (target !== undefined) {
        attributions.push({ intent: target, kind: "merge", merge: "sync" });
        for (const name of [branchMerge[1] ?? "", branchMerge[2] ?? ""]) {
          if (owner.get(name) === target) {
            mentioned.get(target)?.add(name);
          }
        }
      }
    }
  }
  const branches = new Map<string, IntentBranches>();
  for (const intent of intents) {
    branches.set(intent.id, {
      declared: declared.get(intent.id) ?? new Set<string>(),
      mentioned: new Set([
        ...(mentioned.get(intent.id) ?? []),
        ...(prBranches.get(intent.id) ?? []),
      ]),
    });
  }
  return { attributions, branches };
}

/**
 * EN: Counts of the attributions of one intent, or of all intents when `intent` is `null`.
 * RU: Счетчики отнесений одного интента либо всех интентов, если `intent` равен `null`.
 */
export function countAttributions(
  attributions: readonly Attribution[],
  intent: string | null,
): Counts {
  const own = attributions.filter(
    (item) => intent === null || item.intent === intent,
  );
  const merges = (kind: MergeKind): number =>
    own.filter((item) => item.kind === "merge" && item.merge === kind).length;
  return {
    integrate: merges("integrate"),
    sync: merges("sync"),
    pr: merges("pr"),
    other: merges("other"),
    records: own.filter((item) => item.kind === "record").length,
  };
}

/**
 * EN: Merge and record commit metrics from the counts; `bolts` is the number of bolts of the intent, `null` for a range.
 * RU: Метрики коммитов слияний и записей по счетчикам; `bolts` - число болтов интента, `null` для диапазона.
 */
export function commitMetrics(counts: Counts, bolts: number | null): Metric[] {
  const merges = counts.integrate + counts.sync + counts.pr + counts.other;
  const metrics: Metric[] = [
    okMetric("git.merge_commits", merges, "count", "git-log"),
    okMetric(
      "git.merge_commits.integrate",
      counts.integrate,
      "count",
      "git-log",
    ),
    okMetric("git.merge_commits.sync", counts.sync, "count", "git-log"),
    okMetric("git.merge_commits.pr", counts.pr, "count", "git-log"),
    okMetric("git.merge_commits.other", counts.other, "count", "git-log"),
    okMetric("git.record_commits", counts.records, "count", "git-log"),
    counts.integrate === 0
      ? unavailableMetric(
          "git.record_commits_per_integration",
          "ratio",
          "git-log",
          "no integrations",
        )
      : okMetric(
          "git.record_commits_per_integration",
          round4(counts.records / counts.integrate),
          "ratio",
          "git-log",
        ),
  ];
  if (bolts !== null) {
    metrics.push(
      bolts === 0
        ? unavailableMetric(
            "git.merge_commits_per_bolt",
            "ratio",
            "git-log",
            "no bolts",
          )
        : okMetric(
            "git.merge_commits_per_bolt",
            round4(merges / bolts),
            "ratio",
            "git-log",
          ),
    );
  }
  return metrics;
}

/**
 * EN: Branch and worktree metrics of one intent from its documents and the names its merge subjects mention; relative
 * EN: worktree paths are resolved against the work tree `root`.
 * RU: Метрики веток и рабочих каталогов одного интента по его документам и именам из тем слияний; относительные пути
 * RU: рабочих каталогов разрешаются относительно корня дерева `root`.
 */
export function layoutMetrics(
  intent: IntentDoc,
  branches: IntentBranches,
  root: string,
): Metric[] {
  const names = new Set([...branches.declared, ...branches.mentioned]);
  const worktrees = declaredWorktrees(intent, root);
  const hasSource = intent.git !== null || intent.events.length > 0;
  const metrics: Metric[] = [
    okMetric("git.branches", names.size, "count", "git-block"),
    names.size === 0
      ? unavailableMetric(
          "git.branch_name_max_length",
          "chars",
          "git-block",
          "no branch names",
        )
      : okMetric(
          "git.branch_name_max_length",
          Math.max(...[...names].map((name) => name.length)),
          "chars",
          "git-block",
        ),
    hasSource
      ? okMetric("git.worktrees", worktrees.size, "count", "git-events")
      : unavailableMetric(
          "git.worktrees",
          "count",
          "git-events",
          `no git: block in memory-bank/intents/${intent.id}/requirements.md and no git events table below memory-bank/intents/${intent.id}/`,
        ),
  ];
  return metrics;
}
