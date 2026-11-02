import { realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import { formatError } from "../../shared/errors.js";
import { RefusalError } from "../errors.js";
import type { IntegrationTarget } from "../messages/templates.js";
import { buildBranchName, type Stage } from "../rules/branch-names.js";
import {
  isStateV2,
  readGitBlock,
  type GitBlock,
} from "../state/git-state.js";
import { integrationOf } from "../state/integration.js";
import { listGitWorktrees } from "../worktree/git-provider.js";
import { branchExists, defaultGitRun } from "../worktree/git-run.js";
import type { ProviderName } from "../worktree/types.js";
import { readBoltRecord } from "./commit-files.js";
import { orderHolders } from "./status-sources.js";
import { readIntentGit, type StartEnvironment } from "./start-context.js";

// EN: Resolution of the work branch, its worktree and the topic worktree of an integration.
// RU: Определение рабочей ветки, ее worktree и worktree ветки topic для интеграции.

export interface ResolvedWork {
  readonly target: IntegrationTarget;
  readonly intent: string;
  /** EN: Unit of a bolt. RU: Модуль болта. */
  readonly unit?: string;
  readonly branch: string;
  /** EN: Undefined when the branch has no registered worktree (a half-done removal). RU: Не задан, если у ветки нет зарегистрированного worktree (неполное удаление). */
  readonly worktree: string | undefined;
  readonly provider: ProviderName;
  /** EN: Commit the branch started from, as recorded; empty when none is recorded. RU: Коммит, от которого начата ветка, как он записан; пусто, если записи нет. */
  readonly baseCommit: string;
  /** EN: True when the branch is recorded in a `git:` block, false when it is built from the ids. RU: Истина, если ветка записана в блоке `git:`, ложь, если она построена по идентификаторам. */
  readonly recorded: boolean;
}

/**
 * EN: A target whose work branch no longer exists although its integration is recorded in the topic branch: the state
 * EN: after a completed integration; nothing is left to merge or remove.
 * RU: Цель, рабочей ветки которой уже нет, хотя интеграция записана в ветке topic: состояние после завершенной
 * RU: интеграции; сливать и удалять больше нечего.
 */
export interface IntegratedWork {
  readonly state: "branch-gone";
  readonly branch: string;
  /** EN: The integration merge found in the topic branch. RU: Слияние интеграции, найденное в ветке topic. */
  readonly integratedCommit: string;
}

export interface ResolvedTopic {
  readonly topic: string;
  readonly worktree: string;
  /** EN: Worktrees with an unreadable record that the search of the intent record skipped. RU: Worktree с нечитаемой записью, пропущенные при поиске записи интента. */
  readonly skipped: readonly string[];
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
 * EN: The intent git block and topic branch. The current tree is read first; when it has no usable record (topic start
 * EN: leaves the record only in the stage worktree), the other registered worktrees are searched, preferring one that
 * EN: records the branch of the integrated stage. A candidate passes the same schema check as the current tree (a block
 * EN: of schema `aidlc-git-state/v2`). The error of the current tree is raised when no worktree has it.
 * RU: Блок git интента и ветка topic. Сначала читается текущее дерево; если в нем нет пригодной записи (topic start
 * RU: оставляет запись только в worktree стадии), просматриваются остальные зарегистрированные worktree, предпочитая
 * RU: тот, где записана ветка integrated стадии. Кандидат проходит ту же проверку схемы, что и текущее дерево (блок
 * RU: схемы `aidlc-git-state/v2`). Если записи нет нигде, поднимается ошибка текущего дерева.
 */
export async function readIntegrationIntent(
  environment: StartEnvironment,
  intent: string,
  target: IntegrationTarget,
): Promise<{ block: GitBlock; topic: string; skipped: string[] }> {
  try {
    return { ...(await readIntentGit(environment, intent)), skipped: [] };
  } catch (error) {
    if (!(error instanceof RefusalError)) {
      throw error;
    }
    const found: {
      block: GitBlock;
      topic: string;
      path: string;
      branch: string | null;
    }[] = [];
    const skipped: string[] = [];
    const entries = await listGitWorktrees(defaultGitRun, environment.root);
    for (const entry of entries) {
      if (realPath(entry.path) === realPath(environment.root)) {
        continue;
      }
      try {
        found.push({
          ...(await readIntentGit(
            { ...environment, root: entry.path },
            intent,
          )),
          path: entry.path,
          branch: entry.branch,
        });
      } catch (inner) {
        // EN: A worktree whose record cannot be read is skipped and named when no record is found.
        // RU: Worktree с нечитаемой записью пропускается и называется, если запись не найдена.
        if (!(inner instanceof RefusalError)) {
          skipped.push(`${entry.path} (${formatError(inner)})`);
        }
      }
    }
    const key = `${target.id}_branch`;
    // EN: The candidates are ordered by the content of their records (the worktree named by the record, then the
    // EN: path), never by the order of `git worktree list`.
    // RU: Кандидаты упорядочиваются по содержимому записей (worktree, названный записью, затем путь), а не по порядку
    // RU: `git worktree list`.
    const ordered = orderHolders(found, isStateV2);
    const chosen =
      target.kind === "stage"
        ? (ordered.find((item) => filled(item.block[key]) !== undefined) ??
          ordered[0])
        : ordered[0];
    if (chosen === undefined) {
      throw skipped.length === 0
        ? error
        : new RefusalError(
            `${error.message}; skipped worktrees with an unreadable record: ${skipped.join("; ")}`,
            { cause: error },
          );
    }
    return { block: chosen.block, topic: chosen.topic, skipped };
  }
}

/**
 * EN: The recorded topic branch and its worktree, checked against `git worktree list`; refuses (exit 3) otherwise.
 * RU: Записанная ветка topic и ее worktree, сверенные с `git worktree list`; иначе отказ (код 3).
 */
export async function resolveTopicWorktree(
  environment: StartEnvironment,
  intent: string,
  target: IntegrationTarget,
): Promise<ResolvedTopic> {
  const { block, topic, skipped } = await readIntegrationIntent(
    environment,
    intent,
    target,
  );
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
  return { topic, worktree: same.path, skipped };
}

/**
 * EN: The integration merge of a bolt target in the topic branch: the newest commit reachable from the topic branch
 * EN: whose `Bolt` trailer names the bolt (or with its historical subject), when it is a merge commit; null otherwise.
 * EN: A plain commit with the trailer (the completion commit of the bolt reached through a fast-forward or a merge
 * EN: committed by hand) is no integration merge. A stage target has none.
 * RU: Слияние интеграции цели-болта в ветке topic: самый новый коммит, достижимый из ветки topic, трейлер `Bolt`
 * RU: которого называет болт (или с его историческим заголовком), если это merge-коммит; иначе null. Обычный коммит с
 * RU: трейлером (коммит завершения болта, попавший через fast-forward или слияние, закоммиченное вручную) - не слияние
 * RU: интеграции. У цели-стадии его нет.
 */
export async function integrationMerge(
  intent: string,
  target: IntegrationTarget,
  topic: ResolvedTopic,
): Promise<string | null> {
  if (target.kind !== "bolt") {
    return null;
  }
  const found = await integrationOf(
    topic.worktree,
    target.id,
    intent,
    topic.topic,
  );
  return found?.merge === true ? found.commit : null;
}

/**
 * EN: True when the tip of `branch` is contained in the topic branch.
 * RU: Истина, если вершина `branch` содержится в ветке topic.
 */
export async function containedInTopic(
  topic: ResolvedTopic,
  branch: string,
): Promise<boolean> {
  const result = await defaultGitRun(
    [
      "merge-base",
      "--is-ancestor",
      `refs/heads/${branch}`,
      `refs/heads/${topic.topic}`,
    ],
    { cwd: topic.worktree },
  );
  return result.status === 0;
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

// EN: Refuses (exit 3) a recorded branch that is not the work branch of this target: `bolt/<bolt-id>` built from the id
// EN: of a bolt target, or the old work branch name built by `buildBranchName` from the topic branch, the stage, the
// EN: intent and (for a bolt) the bolt id; names are built and compared, never parsed.
// RU: Отказывает (код 3), если записанная ветка не является рабочей веткой этой цели: `bolt/<bolt-id>`, построенная по
// RU: id цели-болта, либо старое имя рабочей ветки, построенное `buildBranchName` по ветке topic, стадии, интенту и (для
// RU: болта) id болта; имена строятся и сравниваются, но не разбираются.
function assertOwnWorkBranch(
  recorded: string,
  target: IntegrationTarget,
  intent: string,
  topic: string,
  environment: StartEnvironment,
): void {
  if (target.kind === "bolt" && recorded === `bolt/${target.id}`) {
    return;
  }
  const expected = oldWorkBranch(target, intent, topic, environment);
  if (recorded === expected) {
    return;
  }
  throw new RefusalError(
    `recorded branch ${recorded} of ${target.kind} ${target.id} is not the work branch of this ${target.kind}; expected ${target.kind === "bolt" ? `bolt/${target.id} or ` : ""}${expected}; nothing merged or removed`,
  );
}

// EN: The work branch name of the previous branch model, built without the length limit (it names an existing branch).
// RU: Имя рабочей ветки прежней модели веток, построенное без ограничения длины (оно называет существующую ветку).
function oldWorkBranch(
  target: IntegrationTarget,
  intent: string,
  topic: string,
  environment: StartEnvironment,
): string {
  try {
    return buildBranchName(
      {
        topic,
        stage: target.kind === "bolt" ? "construction" : (target.id as Stage),
        intent,
        ...(target.kind === "bolt" ? { bolt: target.id } : {}),
      },
      { ...environment.config, name_max_length: Number.MAX_SAFE_INTEGER },
    );
  } catch (error) {
    throw new RefusalError(
      `the work branch of ${target.kind} ${target.id} cannot be built from topic ${topic} and intent ${intent}: ${formatError(error)}`,
      { cause: error },
    );
  }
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
): Promise<ResolvedWork | IntegratedWork> {
  const { root, config } = environment;
  const { block } = await readIntegrationIntent(environment, intent, target);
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
  // EN: Without a record in the current tree the branch is built from the ids: `bolt/<bolt-id>` of an isolated bolt
  // EN: when it exists, otherwise the old work branch name.
  // RU: Без записи в текущем дереве ветка строится по идентификаторам: `bolt/<bolt-id>` изолированного болта, если
  // RU: она существует, иначе старое имя рабочей ветки.
  const isolated =
    target.kind === "bolt" &&
    recordedBranch === undefined &&
    (await branchExists(defaultGitRun, root, `bolt/${target.id}`))
      ? `bolt/${target.id}`
      : undefined;
  const branch =
    recordedBranch ??
    isolated ??
    buildBranchName(
      {
        topic: topic.topic,
        stage: target.kind === "bolt" ? "construction" : (target.id as Stage),
        intent,
        ...(target.kind === "bolt" ? { bolt: target.id } : {}),
      },
      config,
    );
  if (branch === topic.topic || config.protected_branches.includes(branch)) {
    throw new RefusalError(
      `work branch ${branch} of ${target.kind} ${target.id} is ${branch === topic.topic ? "the topic branch" : "a protected branch"}; it is never merged or removed`,
    );
  }
  if (recordedBranch !== undefined) {
    assertOwnWorkBranch(
      recordedBranch,
      target,
      intent,
      topic.topic,
      environment,
    );
  }
  if (!(await branchExists(defaultGitRun, root, branch))) {
    const integrated = await integrationMerge(intent, target, topic);
    if (integrated === null) {
      throw new RefusalError(
        `work branch ${branch} of ${target.kind} ${target.id} does not exist; nothing merged`,
      );
    }
    return { state: "branch-gone", branch, integratedCommit: integrated };
  }
  const entry = (await listGitWorktrees(defaultGitRun, root)).find(
    (item) => item.branch === branch,
  );
  if (entry === undefined) {
    // EN: An integration merge in the topic branch with a present, contained branch and no worktree is the state of
    // EN: a removal that stopped half way: the caller finishes it by deleting the branch.
    // RU: Слияние интеграции в ветке topic при существующей и содержащейся ветке и отсутствии worktree - состояние
    // RU: остановленного на половине удаления: вызывающий код завершает его удалением ветки.
    if (
      (await integrationMerge(intent, target, topic)) !== null &&
      (await containedInTopic(topic, branch))
    ) {
      return {
        target,
        intent,
        ...(unit === undefined ? {} : { unit }),
        branch,
        worktree: undefined,
        provider: "git",
        baseCommit: "",
        recorded: recordedBranch !== undefined,
      };
    }
    throw new RefusalError(
      `work branch ${branch} has no worktree in git worktree list; nothing merged`,
    );
  }
  // EN: A missing record means no record; an unreadable or malformed one refuses, naming the file and the cause.
  // RU: Отсутствующий файл означает отсутствие записи; нечитаемый или неверный файл - отказ с именем файла и причиной.
  let own: GitBlock | undefined;
  if (target.kind === "bolt") {
    own = (await readBoltRecord(entry.path, target.id))?.git;
  } else {
    const requirements = join(
      entry.path,
      "memory-bank",
      "intents",
      intent,
      "requirements.md",
    );
    try {
      own = await readGitBlock(requirements);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        throw new RefusalError(
          `cannot read ${requirements}: ${formatError(error)}`,
          { cause: error },
        );
      }
    }
  }
  // EN: A stage provider is the `<stage>_provider` of the work worktree, then of the current tree; the generic
  // EN: `provider` (the topic provider) is used only when no source records the stage provider.
  // RU: Провайдер стадии - `<stage>_provider` из worktree работы, затем из текущего дерева; общий `provider`
  // RU: (провайдер topic) используется, только если ни один источник не записал провайдера стадии.
  const stageOnly = (source: GitBlock | undefined): GitBlock | undefined => {
    const value = filled(source?.[`${target.id}_provider`]);
    return value === undefined ? undefined : { provider: value };
  };
  const provider =
    target.kind === "bolt"
      ? providerOf(own, (await readBoltRecord(root, target.id))?.git)
      : providerOf(stageOnly(own), stageOnly(block), own, block);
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
