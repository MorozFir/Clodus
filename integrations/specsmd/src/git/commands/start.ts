import { readdir } from "node:fs/promises";
import { join } from "node:path";
import type {
  CommandContext,
  CommandOutcome,
  CommandSpec,
} from "../../shared/cli.js";
import { formatError, UsageError } from "../../shared/errors.js";
import {
  FrontmatterDocument,
  readFrontmatter,
} from "../../shared/frontmatter.js";
import type { GitConfig } from "../config/config.js";
import { RefusalError } from "../errors.js";
import {
  assertIdentifier,
  boltSegment,
  parseIntentId,
  validateSlug,
} from "../ids/ids.js";
import {
  buildBoltBranchName,
  classifyBranchName,
} from "../rules/branch-names.js";
import { appendGitEvent } from "../state/git-events.js";
import { IntegrationHistory, integrationOf } from "../state/integration.js";
import {
  GIT_STATE_V2,
  assertNotSymlink,
  isStateV2,
  parseGitBlock,
  readGitBlock,
  unconvertedIntentMessage,
  writeGitBlock,
  type GitBlock,
} from "../state/git-state.js";
import { listGitWorktrees } from "../worktree/git-provider.js";
import { commitOf, defaultGitRun } from "../worktree/git-run.js";
import { assertRefName } from "../worktree/refs.js";
import type { WorktreeRecord } from "../worktree/types.js";
import { currentBranch, gitOutput, readBoltRecord } from "./commit-files.js";
import { refusing } from "./common.js";
import {
  ProviderSession,
  branchTaken,
  eventTimestamp,
  openEnvironment,
  readIntentGit,
  refExists,
  stageBranchesRemoved,
  type GitCliDeps,
  type StartEnvironment,
} from "./start-context.js";

// EN: Commands `intent start` and `bolt start`, and the removed forms `topic start` and `stage start` that answer with
// EN: guidance.
// RU: Команды `intent start` и `bolt start`, а также удаленные формы `topic start` и `stage start`, отвечающие
// RU: подсказкой.

const TOPIC_TYPES: readonly string[] = ["feature", "fix", "hotfix"];
const RELEASE_BRANCH = "main";
const HASHED_BOLT = /^.+-([0-9a-f]{8})$/;
const BOLT_DIRECTORY = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const ACCEPTED_TOPICS = "feature/<name>, fix/<name> or hotfix/<name>";
const CREATE_OPTIONS = "--type feature|fix|hotfix --name <kebab-name>";

// EN: Directory of an intent below the root of a work tree.
// RU: Каталог интента внутри корня рабочего дерева.
const intentDirectory = (tree: string, intent: string): string =>
  join(tree, "memory-bank", "intents", intent);

const requirementsPath = (tree: string, intent: string): string =>
  join(intentDirectory(tree, intent), "requirements.md");

const filled = (value: string | null | undefined): string | undefined =>
  value === undefined || value === null || value === "" ? undefined : value;

// EN: Path of the worktree that has `branch` checked out, from `git worktree list`; undefined when there is none.
// RU: Путь worktree, в котором выбрана `branch`, по `git worktree list`; undefined, если такого нет.
async function worktreeOfBranch(
  root: string,
  branch: string,
): Promise<string | undefined> {
  return (await listGitWorktrees(defaultGitRun, root)).find(
    (entry) => entry.branch === branch,
  )?.path;
}

// ---------------------------------------------------------------------------------------------------------------------
// EN: intent start
// RU: intent start
// ---------------------------------------------------------------------------------------------------------------------

// EN: A ref name given on the command line that git refuses is a usage error (exit 2) naming the value.
// RU: Имя ссылки из командной строки, которое отвергает git, - ошибка использования (код 2) с названием значения.
async function usageRefName(value: string, what: string): Promise<string> {
  try {
    return await assertRefName(value, what);
  } catch (error) {
    if (error instanceof RefusalError) {
      throw new UsageError(error.message, { cause: error });
    }
    throw error;
  }
}

// EN: Why the current branch cannot be adopted as a topic branch, with the accepted forms.
// RU: Почему текущую ветку нельзя принять как ветку topic, с допустимыми формами.
function notATopic(branch: string, config: GitConfig): string {
  const found = classifyBranchName(branch, config);
  const reason =
    found.kind === "bolt"
      ? `the current branch ${branch} is a bolt branch; a bolt branch cannot be a topic branch`
      : found.kind === "work"
        ? `the current branch ${branch} is a work branch; a work branch cannot be a topic branch`
        : found.kind === "release"
          ? `the current branch ${branch} is a release branch; release branches are started by the release command`
          : `the current branch ${branch} is not a topic branch name (${(found.problems ?? []).join("; ")})`;
  return `${reason}; accepted topic branches are ${ACCEPTED_TOPICS}, or run on a protected branch with ${CREATE_OPTIONS}`;
}

// EN: The target branch of a new intent: `--target`, otherwise `main` for a hotfix topic and the project
// EN: `target_branch` for any other topic. It must differ from the topic branch, must not be a bolt branch and must exist
// EN: locally or on the remote (exit 3 otherwise).
// RU: Целевая ветка нового интента: `--target`, иначе `main` для topic вида hotfix и `target_branch` проекта для любой
// RU: другой topic. Она должна отличаться от ветки topic, не должна быть веткой болта и должна существовать локально
// RU: или на remote (иначе код 3).
async function resolveTarget(
  environment: StartEnvironment,
  topic: string,
  option: string | undefined,
): Promise<string> {
  const { root, config } = environment;
  const target =
    option ??
    (classifyBranchName(topic, config).kind === "hotfix"
      ? RELEASE_BRANCH
      : config.target_branch);
  if (target === topic) {
    throw new RefusalError(
      `target branch equals the topic branch ${topic}; choose another target with --target or target_branch in memory-bank/git.yaml`,
    );
  }
  if (classifyBranchName(target, config).kind === "bolt") {
    throw new RefusalError(
      `target branch ${target} is a bolt branch; a bolt branch cannot be a target`,
    );
  }
  const remote = `refs/remotes/${config.remote}/${target}`;
  if (
    !(await refExists(root, `refs/heads/${target}`)) &&
    !(await refExists(root, remote))
  ) {
    throw new RefusalError(
      `target branch ${target} does not exist: neither refs/heads/${target} nor ${remote} is present`,
    );
  }
  return target;
}

interface IntentStartArgs {
  readonly intent: string;
  readonly type: string | undefined;
  readonly name: string | undefined;
  readonly target: string | undefined;
}

async function intentStart(
  context: CommandContext,
  deps: GitCliDeps,
  args: IntentStartArgs,
): Promise<CommandOutcome> {
  const environment = await openEnvironment(context, deps);
  const { root, config } = environment;
  const { intent } = args;
  const current = await currentBranch(defaultGitRun, root);
  if (current === undefined) {
    throw new RefusalError(
      `HEAD of ${root} is detached; check out a topic branch (${ACCEPTED_TOPICS}) or a protected branch and pass ${CREATE_OPTIONS}`,
    );
  }
  const kind = classifyBranchName(current, config).kind;
  const adoptable = kind === "topic" || kind === "hotfix";
  if (adoptable && (args.type !== undefined || args.name !== undefined)) {
    throw new UsageError(
      `the current branch ${current} is adopted as the topic branch; --type and --name apply only on a protected branch`,
    );
  }
  const file = requirementsPath(root, intent);
  await assertNotSymlink(file);
  let recorded: GitBlock | undefined;
  try {
    recorded = await readGitBlock(file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }
  // EN: A block of another schema is never adopted or extended: there is one schema and no silent fallback.
  // RU: Блок другой схемы никогда не принимается и не дополняется: схема одна, тихого перехода нет.
  if (recorded !== undefined && !isStateV2(recorded)) {
    throw new RefusalError(unconvertedIntentMessage(intent));
  }
  const recordedTopic = filled(recorded?.["topic_branch"]);
  if (recordedTopic !== undefined) {
    if (recordedTopic !== current) {
      throw new RefusalError(
        `intent ${intent} is already started on topic branch ${recordedTopic}; the current branch is ${current}`,
      );
    }
    return {
      result: {
        result: {
          intent,
          already_started: true,
          topic_branch: recordedTopic,
          target_branch: filled(recorded?.["target_branch"]) ?? null,
          topic_worktree: filled(recorded?.["topic_worktree"]) ?? null,
        },
      },
      text: `intent ${intent} already started on topic branch ${recordedTopic}`,
    };
  }
  let topic: string;
  let created = false;
  if (kind === "protected") {
    if (args.type === undefined || args.name === undefined) {
      throw new UsageError(
        `the current branch ${current} is protected: pass ${CREATE_OPTIONS} to create the topic branch, or check out a topic branch to adopt it`,
      );
    }
    if (args.type === "hotfix" && current !== RELEASE_BRANCH) {
      throw new RefusalError(
        `hotfix branches start from ${RELEASE_BRANCH}; check out ${RELEASE_BRANCH} instead of ${current}`,
      );
    }
    topic = await assertRefName(`${args.type}/${args.name}`, "topic branch");
    if (await branchTaken(environment, topic)) {
      throw new RefusalError(`branch ${topic} already exists`);
    }
    created = true;
  } else if (adoptable) {
    topic = current;
  } else {
    throw new RefusalError(notATopic(current, config));
  }
  const target = await resolveTarget(environment, topic, args.target);
  if (created) {
    // EN: The topic branch is created in the current work tree, so the terminal is on it afterwards; local changes
    // EN: are carried over by `git switch`.
    // RU: Ветка topic создается в текущем рабочем дереве, поэтому терминал после этого находится на ней; локальные
    // RU: изменения переносятся `git switch`.
    const switched = await defaultGitRun(["switch", "-c", topic], {
      cwd: root,
    });
    if (switched.status !== 0) {
      throw new RefusalError(
        `git switch -c ${topic} failed: ${gitOutput(switched)}`,
      );
    }
  }
  await writeGitBlock(
    file,
    {
      schema: GIT_STATE_V2,
      topic_branch: topic,
      target_branch: target,
      topic_worktree: root,
    },
    { replace: true },
  );
  return {
    result: {
      result: {
        intent,
        already_started: false,
        created,
        topic_branch: topic,
        target_branch: target,
        topic_worktree: root,
      },
    },
    text: `intent ${intent} started on topic branch ${topic} (target ${target}, worktree ${root})`,
  };
}

async function runIntentStart(
  context: CommandContext,
  deps: GitCliDeps,
): Promise<CommandOutcome> {
  const intent = assertIdentifier(context.requireString("intent"), "intent id");
  const type = context.getString("type");
  const name = context.getString("name");
  const target = context.getString("target");
  if (type !== undefined && !TOPIC_TYPES.includes(type)) {
    throw new UsageError(
      `invalid --type "${type}": expected feature, fix or hotfix (release branches are created by the release command)`,
    );
  }
  if (name !== undefined) {
    validateSlug(name, "topic name");
  }
  if (target !== undefined) {
    await usageRefName(target, "target branch");
  }
  return refusing(context, () =>
    intentStart(context, deps, { intent, type, name, target }),
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// EN: bolt start
// RU: bolt start
// ---------------------------------------------------------------------------------------------------------------------

// EN: Writes the creation of a branch into the git events table of `log`.
// RU: Записывает создание ветки в таблицу событий git файла `log`.
async function recordCreation(
  environment: StartEnvironment,
  log: string,
  record: WorktreeRecord,
): Promise<void> {
  await appendGitEvent(log, {
    timestamp: eventTimestamp(environment),
    event: "branch-created",
    branch: record.branch,
    worktree: record.worktree,
    commit: record.base_commit,
  });
}

// EN: Text of `path` at the tip of the topic branch, or undefined when the tip has no such file.
// RU: Текст файла `path` на вершине ветки topic либо undefined, если на вершине такого файла нет.
async function readAtTip(
  root: string,
  topic: string,
  path: string,
): Promise<string | undefined> {
  const result = await defaultGitRun(["show", `refs/heads/${topic}:${path}`], {
    cwd: root,
  });
  return result.status === 0 ? result.stdout : undefined;
}

const boltPath = (id: string): string => `memory-bank/bolts/${id}/bolt.md`;

// EN: The `requires_bolts` list of a bolt; any shape other than a list of strings is refused (exit 3).
// RU: Список `requires_bolts` болта; любая форма, кроме списка строк, отклоняется (код 3).
function requiredBolts(value: unknown, id: string): string[] {
  if (value === undefined || value === null) {
    return [];
  }
  if (
    !Array.isArray(value) ||
    !value.every((item): item is string => typeof item === "string")
  ) {
    throw new RefusalError(
      `bolt ${id}: requires_bolts must be a list of bolt ids`,
    );
  }
  return value;
}

// EN: The required bolts that are not integrated into the topic branch: no commit reachable from the topic branch
// EN: carries the trailer `Bolt: <id>` or the historical subject `merge(<intent>): integrate bolt <id>`, where the intent
// EN: is the one of the `bolt.md` of the required bolt at the topic tip (the intent of the starting bolt otherwise). A
// EN: leftover `integrated_commit` is ignored; a failed history walk is refused (exit 3).
// RU: Требуемые болты, не интегрированные в ветку topic: ни один коммит, достижимый из ветки topic, не несет трейлер
// RU: `Bolt: <id>` или исторический заголовок `merge(<intent>): integrate bolt <id>`, где интент - интент `bolt.md`
// RU: требуемого болта на вершине topic (иначе интент запускаемого болта). Оставшийся `integrated_commit`
// RU: игнорируется; неудачный обход истории - отказ (код 3).
async function notIntegrated(
  environment: StartEnvironment,
  required: readonly string[],
  bolt: PlannedBolt,
): Promise<string[]> {
  const missing: string[] = [];
  if (required.length === 0) {
    return missing;
  }
  const history = await IntegrationHistory.read(
    environment.root,
    `refs/heads/${bolt.topic}`,
  );
  for (const id of required) {
    assertIdentifier(id, "required bolt id");
    const text = await readAtTip(environment.root, bolt.topic, boltPath(id));
    const recorded =
      text === undefined
        ? undefined
        : FrontmatterDocument.parse(text, { file: boltPath(id) }).get("intent");
    const intent = typeof recorded === "string" ? recorded : bolt.intent;
    if (history.find(id, intent) === null) {
      missing.push(id);
    }
  }
  return missing;
}

interface PlannedBolt {
  readonly id: string;
  readonly intent: string;
  readonly unit: string;
  readonly topic: string;
  readonly intentBlock: GitBlock;
  readonly planned: FrontmatterDocument;
}

// EN: The bolt as planned at the tip of the topic branch of its intent; the intent is named by the `bolt.md` of the
// EN: current tree.
// RU: Болт в том виде, как он запланирован на вершине ветки topic его интента; интент называет `bolt.md` текущего
// RU: дерева.
async function readPlannedBolt(
  environment: StartEnvironment,
  id: string,
): Promise<PlannedBolt> {
  const { root } = environment;
  const boltFile = join(root, boltPath(id));
  let document: Awaited<ReturnType<typeof readFrontmatter>>;
  try {
    document = await readFrontmatter(boltFile);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      throw new RefusalError(
        `bolt ${id} not found: ${boltFile} does not exist`,
        {
          cause: error,
        },
      );
    }
    throw error;
  }
  const currentIntent = document.get("intent");
  if (typeof currentIntent !== "string") {
    throw new RefusalError(
      `bolt ${id}: bolt.md needs the keys intent and unit`,
    );
  }
  assertIdentifier(currentIntent, "intent id");
  const parsedIntent = parseIntentId(currentIntent);
  const boltHash = HASHED_BOLT.exec(id)?.[1];
  if (
    !("legacy" in parsedIntent) &&
    boltHash !== undefined &&
    boltHash !== parsedIntent.hash
  ) {
    throw new RefusalError(
      `bolt ${id} does not belong to intent ${currentIntent}`,
    );
  }
  const { block, topic } = await readIntentGit(environment, currentIntent);
  if (
    (await commitOf(defaultGitRun, root, `refs/heads/${topic}`)) === undefined
  ) {
    throw new RefusalError(
      `topic branch ${topic} of intent ${currentIntent} does not exist`,
    );
  }
  // EN: The plan of the bolt is the `bolt.md` at the topic tip, not the one of the current tree.
  // RU: План болта - это `bolt.md` на вершине topic, а не в текущем дереве.
  const tipText = await readAtTip(root, topic, boltPath(id));
  if (tipText === undefined) {
    throw new RefusalError(
      `bolt ${id} is not planned on topic branch ${topic}: ${boltPath(id)} does not exist at its tip`,
    );
  }
  const planned = FrontmatterDocument.parse(tipText, { file: boltPath(id) });
  const intent = planned.get("intent");
  const unit = planned.get("unit");
  if (typeof unit !== "string" || intent !== currentIntent) {
    throw new RefusalError(
      `bolt ${id}: bolt.md at the tip of ${topic} needs the keys intent (${currentIntent}) and unit`,
    );
  }
  assertIdentifier(unit, "unit id");
  return {
    id,
    intent: currentIntent,
    unit,
    topic,
    intentBlock: block,
    planned,
  };
}

// EN: Work branch of the bolt in the previous branch model, `<topic>--construction--<bolt-segment>--<intent-id>`; a bolt
// EN: started then has its `git:` block only on that branch, so the branch itself marks the bolt as started.
// RU: Рабочая ветка болта в прежней модели веток, `<topic>--construction--<сегмент болта>--<id интента>`; у болта,
// RU: начатого тогда, блок `git:` есть только в этой ветке, поэтому сама ветка отмечает болт как начатый.
function legacyWorkBranch(bolt: PlannedBolt): string {
  return [
    bolt.topic,
    "construction",
    boltSegment(bolt.id, bolt.intent),
    bolt.intent,
  ].join("--");
}

// EN: Refuses (exit 3) a bolt that is integrated or started: a commit reachable from the topic branch with the trailer
// EN: `Bolt: <bolt-id>` or the historical integration subject, an existing recorded branch (for a session bolt the topic
// EN: branch), an existing `bolt/<bolt-id>` or an existing work branch of the previous branch model, locally or on the
// EN: remote. The message names the commit, or the branch and its worktree.
// RU: Отказывает (код 3) болту, который интегрирован или начат: коммит, достижимый из ветки topic, с трейлером
// RU: `Bolt: <bolt-id>` или историческим заголовком интеграции, существующая записанная ветка (для болта сессии - ветка
// RU: topic), существующая `bolt/<bolt-id>` или существующая рабочая ветка прежней модели веток, локально либо на
// RU: remote. Сообщение называет коммит либо ветку и ее worktree.
async function assertNotStarted(
  environment: StartEnvironment,
  bolt: PlannedBolt,
): Promise<void> {
  const records = [
    parseGitBlock(bolt.planned.get("git")),
    (await readBoltRecord(environment.root, bolt.id))?.git,
  ];
  const integrated = await integrationOf(
    environment.root,
    bolt.id,
    bolt.intent,
    bolt.topic,
  );
  if (integrated !== null) {
    throw new RefusalError(
      `bolt ${bolt.id} is already integrated into ${bolt.topic}: commit ${integrated.commit}`,
    );
  }
  const candidates = new Map<string, string | undefined>();
  for (const record of records) {
    const branch = filled(record?.["branch"]);
    if (branch !== undefined && !candidates.has(branch)) {
      candidates.set(branch, filled(record?.["worktree"]));
    }
  }
  for (const branch of [`bolt/${bolt.id}`, legacyWorkBranch(bolt)]) {
    if (!candidates.has(branch)) {
      candidates.set(branch, undefined);
    }
  }
  for (const [branch, recorded] of candidates) {
    if (await branchTaken(environment, branch)) {
      const worktree =
        recorded ?? (await worktreeOfBranch(environment.root, branch));
      throw new RefusalError(
        `bolt ${bolt.id} is already started: branch ${branch}, worktree ${worktree ?? "(not recorded)"}`,
      );
    }
  }
}

// EN: A session bolt runs in the topic worktree on the topic branch, one at a time per intent: the current branch must
// EN: be the topic branch and no other bolt of the intent may hold a session record (`git.branch` = topic branch)
// EN: with a status other than `complete`.
// RU: Болт сессии работает в worktree topic на ветке topic, по одному на интент: текущая ветка должна быть веткой
// RU: topic, и ни один другой болт интента не может иметь запись сессии (`git.branch` = ветка topic) со статусом,
// RU: отличным от `complete`.
async function assertSessionPossible(
  environment: StartEnvironment,
  bolt: PlannedBolt,
): Promise<void> {
  const { root } = environment;
  const current = await currentBranch(defaultGitRun, root);
  if (current !== bolt.topic) {
    const worktree =
      filled(bolt.intentBlock["topic_worktree"]) ??
      (await worktreeOfBranch(root, bolt.topic)) ??
      "(not recorded)";
    throw new RefusalError(
      `bolt ${bolt.id} without --isolated runs as a session bolt on topic branch ${bolt.topic}, but ${current === undefined ? "HEAD is detached" : `the current branch is ${current}`}; run bolt start in the topic worktree ${worktree} or pass --isolated for a bolt branch and worktree`,
    );
  }
  await assertNoActiveSession(environment, bolt);
}

// EN: Refuses (exit 3) when another bolt of the intent holds a session record (`git.branch` = topic branch, `status`
// EN: other than `complete`). The scan fails closed: a record is read only for `intent`, `status` and `git.branch`, so a
// EN: record that is invalid in other keys still counts, and a record that cannot be read at all, or names no intent,
// EN: is skipped only when its bolt id positively belongs to another intent (it ends with an 8-hex hash other than the
// EN: hash of the intent; for an intent without a hash every hashed id).
// RU: Отказывает (код 3), если другой болт интента имеет запись сессии (`git.branch` = ветка topic, `status` не
// RU: `complete`). Проверка отказывает при сомнении: из записи читаются только `intent`, `status` и `git.branch`, поэтому
// RU: запись, неверная в других ключах, все равно учитывается, а запись, которую нельзя прочитать вовсе или которая не
// RU: называет интент, пропускается, только если id болта заведомо принадлежит другому интенту (оканчивается 8-значным
// RU: hex-хешем, отличным от хеша интента; для интента без хеша - любой id с хешем).
async function assertNoActiveSession(
  environment: StartEnvironment,
  bolt: PlannedBolt,
): Promise<void> {
  const directory = join(environment.root, "memory-bank", "bolts");
  let names: string[];
  try {
    names = await readdir(directory);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return;
    }
    throw new RefusalError(
      `cannot list ${directory} to check the session bolts of intent ${bolt.intent}: ${formatError(error)}`,
      { cause: error },
    );
  }
  const parsed = parseIntentId(bolt.intent);
  const hash = "legacy" in parsed ? undefined : parsed.hash;
  const foreign = (other: string): boolean => {
    const own = HASHED_BOLT.exec(other)?.[1];
    return own !== undefined && own !== hash;
  };
  for (const other of names.sort()) {
    if (other === bolt.id || !BOLT_DIRECTORY.test(other)) {
      continue;
    }
    const file = join(directory, other, "bolt.md");
    let document: Awaited<ReturnType<typeof readFrontmatter>>;
    try {
      document = await readFrontmatter(file);
    } catch (error) {
      if (
        (error as NodeJS.ErrnoException).code === "ENOENT" ||
        (error as NodeJS.ErrnoException).code === "ENOTDIR" ||
        foreign(other)
      ) {
        continue;
      }
      throw new RefusalError(
        `bolt ${other} of intent ${bolt.intent} has a record that cannot be read (${file}: ${formatError(error)}), so it may be an active session bolt on topic branch ${bolt.topic}; start bolt ${bolt.id} with --isolated or repair the record of ${other} first`,
        { cause: error },
      );
    }
    const intent = document.get("intent");
    if (
      intent !== bolt.intent &&
      (typeof intent === "string" || foreign(other))
    ) {
      continue;
    }
    const status = document.get("status");
    if (
      filled(parseGitBlock(document.get("git"))?.["branch"]) === bolt.topic &&
      status !== "complete"
    ) {
      throw new RefusalError(
        `bolt ${other} of intent ${bolt.intent} is an active session bolt on topic branch ${bolt.topic} (status ${typeof status === "string" ? status : "missing"}); start bolt ${bolt.id} with --isolated or complete ${other} first`,
      );
    }
  }
}

// EN: Session bolt: no branch and no worktree; the block is written into the `bolt.md` of the topic work tree with the
// EN: committed topic head as `base_commit`; no `branch-created` event is written.
// RU: Болт сессии: ни ветки, ни worktree; блок записывается в `bolt.md` рабочего дерева topic с закоммиченной вершиной
// RU: topic в качестве `base_commit`; событие `branch-created` не записывается.
async function startSession(
  environment: StartEnvironment,
  bolt: PlannedBolt,
): Promise<CommandOutcome> {
  const { root } = environment;
  const base = await commitOf(defaultGitRun, root, `refs/heads/${bolt.topic}`);
  if (base === undefined) {
    throw new RefusalError(
      `topic branch ${bolt.topic} of intent ${bolt.intent} does not exist`,
    );
  }
  await writeGitBlock(
    join(root, boltPath(bolt.id)),
    {
      schema: GIT_STATE_V2,
      provider: null,
      branch: bolt.topic,
      worktree: root,
      base_commit: base,
    },
    { replace: true },
  );
  return {
    result: {
      result: {
        bolt: bolt.id,
        intent: bolt.intent,
        mode: "session",
        provider: null,
        branch: bolt.topic,
        worktree: root,
        base_commit: base,
      },
    },
    text: `bolt ${bolt.id} session ${bolt.topic} ${root}`,
  };
}

// EN: Isolated bolt: branch `bolt/<bolt-id>` from the topic tip with a worktree of the configured provider; the block is
// EN: written into the `bolt.md` of that worktree and the creation into its construction log.
// RU: Изолированный болт: ветка `bolt/<bolt-id>` от вершины topic с worktree настроенного провайдера; блок записывается
// RU: в `bolt.md` этого worktree, а создание - в его журнал construction.
async function startIsolated(
  environment: StartEnvironment,
  bolt: PlannedBolt,
): Promise<CommandOutcome> {
  const branch = buildBoltBranchName(bolt.id, environment.config);
  await assertRefName(branch, "bolt branch");
  const session = await ProviderSession.open(environment);
  session.assertPathsFree([branch]);
  const record = await session.create({
    branch,
    base: bolt.topic,
    parent: bolt.topic,
  });
  await writeGitBlock(
    join(record.worktree, boltPath(bolt.id)),
    {
      schema: GIT_STATE_V2,
      provider: record.provider,
      branch: record.branch,
      worktree: record.worktree,
      base_commit: record.base_commit,
    },
    { replace: true },
  );
  await recordCreation(
    environment,
    join(
      intentDirectory(record.worktree, bolt.intent),
      "units",
      bolt.unit,
      "construction-log.md",
    ),
    record,
  );
  return {
    result: {
      result: {
        bolt: bolt.id,
        intent: bolt.intent,
        mode: "isolated",
        provider: record.provider,
        branch: record.branch,
        worktree: record.worktree,
        base_commit: record.base_commit,
      },
    },
    text: `bolt ${bolt.id} ${record.branch} ${record.worktree}`,
  };
}

async function runBoltStart(
  context: CommandContext,
  deps: GitCliDeps,
): Promise<CommandOutcome> {
  const id = assertIdentifier(context.positionals[0] ?? "", "bolt id");
  const requested = context.getFlag("isolated");
  return refusing(context, async () => {
    const environment = await openEnvironment(context, deps);
    const bolt = await readPlannedBolt(environment, id);
    const isolated = requested || environment.config.bolt_branches === "always";
    await assertNotStarted(environment, bolt);
    const required = requiredBolts(bolt.planned.get("requires_bolts"), id);
    const missing = await notIntegrated(environment, required, bolt);
    if (missing.length > 0) {
      throw new RefusalError(
        `bolt ${id} requires bolts that are not integrated into ${bolt.topic}: ${missing.join(", ")}`,
      );
    }
    if (isolated) {
      return startIsolated(environment, bolt);
    }
    await assertSessionPossible(environment, bolt);
    return startSession(environment, bolt);
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// EN: Removed forms
// RU: Удаленные формы
// ---------------------------------------------------------------------------------------------------------------------

function runTopicStart(context: CommandContext): never {
  const given = context.getString("intent");
  const intent =
    given !== undefined && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(given)
      ? given
      : "<intent-id>";
  throw new UsageError(
    `topic start is replaced by aidlc-git intent start: on a protected branch run aidlc-git intent start --intent ${intent} ${CREATE_OPTIONS}; on a topic branch run aidlc-git intent start --intent ${intent}`,
  );
}

function runStageStart(context: CommandContext): never {
  throw new UsageError(stageBranchesRemoved(context.getString("intent")));
}

/**
 * EN: The subcommand `intent start`, registered in the `intent` command group.
 * RU: Подкоманда `intent start`, регистрируемая в группе команд `intent`.
 */
export function createIntentStartCommand(deps: GitCliDeps): CommandSpec {
  return {
    name: "start",
    summary:
      "Start an intent on the current branch, or create <type>/<name> from a protected branch",
    options: {
      intent: {
        type: "string",
        description: "Intent id",
        valueName: "intent-id",
      },
      type: {
        type: "string",
        description: "Topic type (only on a protected branch)",
        valueName: "feature|fix|hotfix",
      },
      name: {
        type: "string",
        description: "Kebab-case topic name (only on a protected branch)",
        valueName: "kebab-name",
      },
      target: {
        type: "string",
        description:
          "Target branch of the intent (default: target_branch of memory-bank/git.yaml, main for a hotfix)",
        valueName: "branch",
      },
    },
    run: (context) => runIntentStart(context, deps),
  };
}

// EN: `topic` and `stage` stay registered with their options, hidden from the help, so that the removed forms answer
// EN: with their own guidance instead of the usage error of an unknown command.
// RU: `topic` и `stage` остаются зарегистрированными со своими опциями и скрытыми из справки, чтобы удаленные формы
// RU: отвечали своей подсказкой, а не ошибкой использования неизвестной команды.
export function createStartCommands(deps: GitCliDeps): readonly CommandSpec[] {
  return [
    {
      name: "topic",
      summary: "Removed: replaced by intent start",
      hidden: true,
      subcommands: [
        {
          name: "start",
          summary: "Removed: replaced by intent start",
          hidden: true,
          options: {
            type: { type: "string", description: "Topic type" },
            name: { type: "string", description: "Topic name" },
            intent: { type: "string", description: "Intent id" },
          },
          run: runTopicStart,
        },
      ],
    },
    {
      name: "stage",
      summary: "Removed: stage branches no longer exist",
      hidden: true,
      subcommands: [
        {
          name: "start",
          summary: "Removed: stage branches no longer exist",
          hidden: true,
          options: {
            intent: { type: "string", description: "Intent id" },
            stage: { type: "string", description: "Stage" },
          },
          run: runStageStart,
        },
      ],
    },
    {
      name: "bolt",
      summary: "Start a bolt on the topic branch or on its own bolt branch",
      subcommands: [
        {
          name: "start",
          summary:
            "Start a planned bolt from the topic tip: a session bolt on the topic branch, or bolt/<bolt-id> with --isolated",
          positionals: [{ name: "bolt-id", description: "Bolt id" }],
          options: {
            isolated: {
              type: "boolean",
              description:
                "Create the branch bolt/<bolt-id> and its worktree (always with bolt_branches: always)",
            },
          },
          run: (context) => runBoltStart(context, deps),
        },
      ],
    },
  ];
}
