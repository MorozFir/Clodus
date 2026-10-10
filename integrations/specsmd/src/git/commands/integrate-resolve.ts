import { realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import { RefusalError } from "../errors.js";
import type { IntegrationTarget } from "../messages/templates.js";
import { buildBranchName, type Stage } from "../rules/branch-names.js";
import { readGitBlock, type GitBlock } from "../state/git-state.js";
import { listGitWorktrees } from "../worktree/git-provider.js";
import { branchExists, defaultGitRun } from "../worktree/git-run.js";
import type { ProviderName } from "../worktree/types.js";
import { readBoltRecord } from "./commit-files.js";
import { readIntentGit, type StartEnvironment } from "./start-context.js";

// EN: Resolution of the work branch, its worktree and the topic worktree of an integration.
// RU: Определение рабочей ветки, ее worktree и worktree ветки topic для интеграции.

const HEX_COMMIT = /^[0-9a-f]{7,64}$/i;

export interface ResolvedWork {
  readonly target: IntegrationTarget;
  readonly intent: string;
  /** EN: Unit of a bolt. RU: Модуль болта. */
  readonly unit?: string;
  readonly branch: string;
  readonly worktree: string;
  readonly provider: ProviderName;
  /** EN: Commit the branch started from, as recorded; empty when none is recorded. RU: Коммит, от которого начата ветка, как он записан; пусто, если записи нет. */
  readonly baseCommit: string;
  /** EN: True when the branch is recorded in a `git:` block, false when it is built from the ids. RU: Истина, если ветка записана в блоке `git:`, ложь, если она построена по идентификаторам. */
  readonly recorded: boolean;
}

export interface ResolvedTopic {
  readonly topic: string;
  readonly worktree: string;
}

function realPath(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return resolve(path);
  }
}

const filled = (value: string | null | undefined): string | undefined =>
  value === undefined || value === null || value === "" ? undefined : value;

/**
 * EN: The recorded topic branch and its worktree, checked against `git worktree list`; refuses (exit 3) otherwise.
 * RU: Записанная ветка topic и ее worktree, сверенные с `git worktree list`; иначе отказ (код 3).
 */
export async function resolveTopicWorktree(
  environment: StartEnvironment,
  intent: string,
): Promise<ResolvedTopic> {
  const { block, topic } = await readIntentGit(environment, intent);
  if (environment.config.protected_branches.includes(topic)) {
    throw new RefusalError(
      `topic branch ${topic} of intent ${intent} is protected; nothing merged`,
    );
  }
  const recorded = filled(block["topic_worktree"]);
  if (recorded === undefined) {
    throw new RefusalError(
      `intent ${intent}: the git block of requirements.md has no topic_worktree for topic branch ${topic}`,
    );
  }
  const entries = await listGitWorktrees(defaultGitRun, environment.root);
  const same = entries.find(
    (entry) => realPath(entry.path) === realPath(recorded),
  );
  if (same === undefined) {
    throw new RefusalError(
      `topic worktree ${recorded} of topic branch ${topic} is not registered in git worktree list; nothing merged`,
    );
  }
  if (same.branch !== topic) {
    throw new RefusalError(
      `topic worktree ${recorded} has ${same.branch ?? "a detached HEAD"} checked out, not topic branch ${topic}; nothing merged`,
    );
  }
  return { topic, worktree: same.path };
}

/**
 * EN: The `integrated_commit` (`<stage>_integrated_commit` for a stage) recorded in the topic worktree, when the topic
 * EN: branch contains that commit; null otherwise.
 * RU: Записанный в worktree topic `integrated_commit` (`<stage>_integrated_commit` для стадии), если ветка topic
 * RU: содержит этот коммит; иначе null.
 */
export async function recordedIntegration(
  intent: string,
  target: IntegrationTarget,
  topic: ResolvedTopic,
): Promise<string | null> {
  let commit: string | undefined;
  if (target.kind === "bolt") {
    const record = await readBoltRecord(topic.worktree, target.id);
    commit = filled(record?.git?.["integrated_commit"]);
  } else {
    const block = await readGitBlock(
      join(topic.worktree, "memory-bank", "intents", intent, "requirements.md"),
    );
    commit = filled(block?.[`${target.id}_integrated_commit`]);
  }
  if (commit === undefined || !HEX_COMMIT.test(commit)) {
    return null;
  }
  const result = await defaultGitRun(
    ["merge-base", "--is-ancestor", commit, `refs/heads/${topic.topic}`],
    { cwd: topic.worktree },
  );
  return result.status === 0 ? commit : null;
}

function providerOf(...blocks: (GitBlock | undefined)[]): ProviderName {
  for (const block of blocks) {
    const value = filled(block?.["provider"]);
    if (value === undefined) {
      continue;
    }
    if (value !== "git" && value !== "orca") {
      throw new RefusalError(
        `recorded worktree provider "${value}" is neither git nor orca`,
      );
    }
    return value;
  }
  return "git";
}

/**
 * EN: The work branch of the target and the worktree that has it checked out (`git worktree list`); refuses (exit 3)
 * EN: when the branch or its worktree is missing or the bolt belongs to another intent.
 * RU: Рабочая ветка цели и worktree, в котором она выбрана (`git worktree list`); отказывает (код 3), если ветки или
 * RU: ее worktree нет либо болт принадлежит другому интенту.
 */
export async function resolveWorkBranch(
  environment: StartEnvironment,
  intent: string,
  target: IntegrationTarget,
  topic: ResolvedTopic,
): Promise<ResolvedWork> {
  const { root, config } = environment;
  const { block } = await readIntentGit(environment, intent);
  let unit: string | undefined;
  let recordedBranch: string | undefined;
  if (target.kind === "bolt") {
    const record =
      (await readBoltRecord(root, target.id)) ??
      (await readBoltRecord(topic.worktree, target.id));
    if (record === undefined) {
      throw new RefusalError(
        `bolt ${target.id} not found: memory-bank/bolts/${target.id}/bolt.md does not exist in ${root} or in ${topic.worktree}`,
      );
    }
    if (record.intent !== intent) {
      throw new RefusalError(
        `bolt ${target.id} belongs to intent ${record.intent}, not to intent ${intent}`,
      );
    }
    unit = record.unit;
    recordedBranch = filled(record.git?.["branch"]);
  } else {
    recordedBranch = filled(block[`${target.id}_branch`]);
  }
  const branch =
    recordedBranch ??
    buildBranchName(
      {
        topic: topic.topic,
        stage: target.kind === "bolt" ? "construction" : (target.id as Stage),
        intent,
        ...(target.kind === "bolt" ? { bolt: target.id } : {}),
      },
      config,
    );
  if (!(await branchExists(defaultGitRun, root, branch))) {
    const integrated = await recordedIntegration(intent, target, topic);
    throw new RefusalError(
      integrated === null
        ? `work branch ${branch} of ${target.kind} ${target.id} does not exist; nothing merged`
        : `${target.kind} ${target.id} is already integrated (commit ${integrated}); work branch ${branch} no longer exists`,
    );
  }
  const entry = (await listGitWorktrees(defaultGitRun, root)).find(
    (item) => item.branch === branch,
  );
  if (entry === undefined) {
    throw new RefusalError(
      `work branch ${branch} has no worktree in git worktree list; nothing merged`,
    );
  }
  let own: GitBlock | undefined;
  if (target.kind === "bolt") {
    own = (await readBoltRecord(entry.path, target.id).catch(() => undefined))
      ?.git;
  } else {
    own = await readGitBlock(
      join(entry.path, "memory-bank", "intents", intent, "requirements.md"),
    ).catch(() => undefined);
  }
  const stageProvider = (
    source: GitBlock | undefined,
  ): GitBlock | undefined => {
    const value = filled(source?.[`${target.id}_provider`]);
    return value === undefined ? source : { provider: value };
  };
  const provider =
    target.kind === "bolt"
      ? providerOf(own, (await readBoltRecord(root, target.id))?.git)
      : providerOf(stageProvider(block), stageProvider(own));
  return {
    target,
    intent,
    ...(unit === undefined ? {} : { unit }),
    branch,
    worktree: entry.path,
    provider,
    baseCommit: filled(own?.["base_commit"]) ?? "",
    recorded: recordedBranch !== undefined,
  };
}
