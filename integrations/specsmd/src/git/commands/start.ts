import { join } from "node:path";
import type {
  CommandContext,
  CommandOutcome,
  CommandSpec,
} from "../../shared/cli.js";
import { UsageError, formatError } from "../../shared/errors.js";
import {
  FrontmatterDocument,
  readFrontmatter,
} from "../../shared/frontmatter.js";
import { fetchRemote } from "../fetch.js";
import { IncompleteError, RefusalError } from "../errors.js";
import { assertIdentifier, parseIntentId, validateSlug } from "../ids/ids.js";
import { buildBranchName } from "../rules/branch-names.js";
import { appendGitEvent } from "../state/git-events.js";
import { parseGitBlock, writeGitBlock } from "../state/git-state.js";
import { commitOf, defaultGitRun } from "../worktree/git-run.js";
import { assertRefName } from "../worktree/refs.js";
import type { WorktreeRecord } from "../worktree/types.js";
import { refusing } from "./common.js";
import {
  ProviderSession,
  branchTaken,
  eventTimestamp,
  openEnvironment,
  readIntentGit,
  refExists,
  type GitCliDeps,
  type StartEnvironment,
} from "./start-context.js";

// EN: Commands `topic start`, `stage start` and `bolt start`.
// RU: Команды `topic start`, `stage start` и `bolt start`.

const TOPIC_TYPES: readonly string[] = ["feature", "fix", "hotfix"];
const RELEASE_BRANCH = "main";
const HEX_COMMIT = /^[0-9a-f]{7,64}$/i;
const HASHED_BOLT = /^.+-([0-9a-f]{8})$/;

// EN: Directory of an intent below the root of a work tree.
// RU: Каталог интента внутри корня рабочего дерева.
const intentDirectory = (tree: string, intent: string): string =>
  join(tree, "memory-bank", "intents", intent);

const requirementsPath = (tree: string, intent: string): string =>
  join(intentDirectory(tree, intent), "requirements.md");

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

function describe(record: WorktreeRecord): Record<string, string> {
  return {
    provider: record.provider,
    branch: record.branch,
    worktree: record.worktree,
    base_commit: record.base_commit,
  };
}

async function runTopicStart(
  context: CommandContext,
  deps: GitCliDeps,
): Promise<CommandOutcome> {
  const type = context.requireString("type");
  const name = context.requireString("name");
  const intent = context.requireString("intent");
  if (!TOPIC_TYPES.includes(type)) {
    throw new UsageError(
      `invalid --type "${type}": expected feature, fix or hotfix (release branches are created by the release command)`,
    );
  }
  validateSlug(name, "topic name");
  assertIdentifier(intent, "intent id");
  return refusing(context, async () => {
    const environment = await openEnvironment(context, deps);
    const { config, root } = environment;
    const topic = `${type}/${name}`;
    await assertRefName(topic, "topic branch");
    const inception = buildBranchName(
      { topic, stage: "inception", intent },
      config,
    );
    await assertRefName(inception, "inception branch");
    const base = type === "hotfix" ? RELEASE_BRANCH : config.base_branch;
    const baseRef = `${config.remote}/${base}`;
    const failure = await fetchRemote(root, config.remote);
    if (failure !== undefined) {
      throw new IncompleteError(
        `git fetch --prune ${config.remote} failed (${failure}); nothing created`,
      );
    }
    for (const branch of [topic, inception]) {
      if (await branchTaken(environment, branch)) {
        throw new RefusalError(`branch ${branch} already exists`);
      }
    }
    if (!(await refExists(root, `refs/remotes/${baseRef}`))) {
      throw new RefusalError(`base branch ${baseRef} does not exist`);
    }
    const session = await ProviderSession.open(environment);
    session.assertPathsFree([topic, inception]);
    const topicRecord = await session.create({ branch: topic, base: baseRef });
    let inceptionRecord: WorktreeRecord;
    try {
      inceptionRecord = await session.create({
        branch: inception,
        base: topic,
        parent: topic,
      });
    } catch (error) {
      const cause = formatError(error);
      try {
        await session.remove(topicRecord, baseRef);
      } catch (removal) {
        throw new RefusalError(
          `cannot create inception branch ${inception}: ${cause}; topic branch ${topic} and worktree ${topicRecord.worktree} could not be removed: ${formatError(removal)}`,
          { cause: error },
        );
      }
      throw new RefusalError(
        `cannot create inception branch ${inception}: ${cause}; topic branch ${topic} and its worktree were removed`,
        { cause: error },
      );
    }
    await writeGitBlock(requirementsPath(inceptionRecord.worktree, intent), {
      topic_branch: topic,
      base_branch: base,
      topic_worktree: topicRecord.worktree,
      inception_branch: inception,
      inception_worktree: inceptionRecord.worktree,
      operations_branch: null,
      operations_worktree: null,
      provider: topicRecord.provider,
      inception_provider: inceptionRecord.provider,
    });
    const log = join(
      intentDirectory(inceptionRecord.worktree, intent),
      "inception-log.md",
    );
    await recordCreation(environment, log, topicRecord);
    await recordCreation(environment, log, inceptionRecord);
    return {
      result: {
        result: {
          intent,
          provider: session.name,
          topic: describe(topicRecord),
          inception: describe(inceptionRecord),
        },
      },
      text: [
        `topic ${topic} ${topicRecord.worktree}`,
        `inception ${inception} ${inceptionRecord.worktree}`,
      ].join("\n"),
    };
  });
}

async function runStageStart(
  context: CommandContext,
  deps: GitCliDeps,
): Promise<CommandOutcome> {
  const intent = assertIdentifier(context.requireString("intent"), "intent id");
  const stage = context.requireString("stage");
  if (stage !== "inception" && stage !== "operations") {
    throw new UsageError(
      `invalid --stage "${stage}": expected inception or operations (construction branches are created by bolt start)`,
    );
  }
  return refusing(context, async () => {
    const environment = await openEnvironment(context, deps);
    const { root, config } = environment;
    const { block, topic } = await readIntentGit(environment, intent);
    const recorded = block[`${stage}_branch`];
    if (recorded !== undefined && recorded !== null && recorded !== "") {
      throw new RefusalError(
        `${stage} branch of intent ${intent} is already recorded: branch ${recorded}, worktree ${block[`${stage}_worktree`] ?? "(not recorded)"}`,
      );
    }
    const branch = buildBranchName({ topic, stage, intent }, config);
    await assertRefName(branch, `${stage} branch`);
    if (await branchTaken(environment, branch)) {
      throw new RefusalError(
        `${stage} branch ${branch} of intent ${intent} already exists`,
      );
    }
    if (
      (await commitOf(defaultGitRun, root, `refs/heads/${topic}`)) === undefined
    ) {
      throw new RefusalError(
        `topic branch ${topic} of intent ${intent} does not exist`,
      );
    }
    const session = await ProviderSession.open(environment);
    session.assertPathsFree([branch]);
    const record = await session.create({ branch, base: topic, parent: topic });
    await writeGitBlock(requirementsPath(record.worktree, intent), {
      ...block,
      [`${stage}_branch`]: record.branch,
      [`${stage}_worktree`]: record.worktree,
      [`${stage}_provider`]: record.provider,
    });
    await recordCreation(
      environment,
      join(intentDirectory(record.worktree, intent), `${stage}-log.md`),
      record,
    );
    return {
      result: { result: { intent, stage, ...describe(record) } },
      text: `${stage} ${record.branch} ${record.worktree}`,
    };
  });
}

// EN: True when `commit` is contained in `ref`.
// RU: Истина, если `commit` содержится в `ref`.
async function contains(
  root: string,
  commit: string,
  ref: string,
): Promise<boolean> {
  if (!HEX_COMMIT.test(commit)) {
    return false;
  }
  const result = await defaultGitRun(
    ["merge-base", "--is-ancestor", commit, ref],
    {
      cwd: root,
    },
  );
  return result.status === 0;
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

// EN: The required bolts that are not integrated into the topic branch: no `bolt.md` at the topic tip, no
// EN: `integrated_commit`, or a commit that the topic branch does not contain.
// RU: Требуемые болты, не интегрированные в ветку topic: нет `bolt.md` на вершине topic, нет `integrated_commit` или
// RU: коммит, который ветка topic не содержит.
async function notIntegrated(
  environment: StartEnvironment,
  required: readonly string[],
  topic: string,
): Promise<string[]> {
  const missing: string[] = [];
  for (const id of required) {
    assertIdentifier(id, "required bolt id");
    const text = await readAtTip(environment.root, topic, boltPath(id));
    const integrated =
      text === undefined
        ? undefined
        : parseGitBlock(
            FrontmatterDocument.parse(text, { file: boltPath(id) }).get("git"),
          )?.["integrated_commit"];
    if (
      integrated === undefined ||
      integrated === null ||
      !(await contains(environment.root, integrated, `refs/heads/${topic}`))
    ) {
      missing.push(id);
    }
  }
  return missing;
}

async function runBoltStart(
  context: CommandContext,
  deps: GitCliDeps,
): Promise<CommandOutcome> {
  const id = assertIdentifier(context.positionals[0] ?? "", "bolt id");
  return refusing(context, async () => {
    const environment = await openEnvironment(context, deps);
    const { root, config } = environment;
    const boltFile = join(root, "memory-bank", "bolts", id, "bolt.md");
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
    const { topic } = await readIntentGit(environment, currentIntent);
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
    const branch = buildBranchName(
      { topic, stage: "construction", intent, bolt: id },
      config,
    );
    await assertRefName(branch, "work branch");
    const own = parseGitBlock(planned.get("git"));
    const recorded = own?.["branch"];
    const integratedAt = own?.["integrated_commit"];
    if (
      integratedAt !== undefined &&
      integratedAt !== null &&
      integratedAt !== ""
    ) {
      throw new RefusalError(
        `bolt ${id} is already integrated: integrated_commit ${integratedAt}`,
      );
    }
    for (const candidate of new Set([recorded ?? undefined, branch])) {
      if (
        candidate !== undefined &&
        (await branchTaken(environment, candidate))
      ) {
        throw new RefusalError(
          `bolt ${id} is already started: branch ${candidate}, worktree ${candidate === recorded ? (own?.["worktree"] ?? "(not recorded)") : "(not recorded)"}`,
        );
      }
    }
    const required = requiredBolts(planned.get("requires_bolts"), id);
    const missing = await notIntegrated(environment, required, topic);
    if (missing.length > 0) {
      throw new RefusalError(
        `bolt ${id} requires bolts that are not integrated into ${topic}: ${missing.join(", ")}`,
      );
    }
    const session = await ProviderSession.open(environment);
    session.assertPathsFree([branch]);
    const record = await session.create({ branch, base: topic, parent: topic });
    await writeGitBlock(
      join(record.worktree, "memory-bank", "bolts", id, "bolt.md"),
      {
        provider: record.provider,
        branch: record.branch,
        worktree: record.worktree,
        base_commit: record.base_commit,
        integrated_commit: null,
      },
    );
    await recordCreation(
      environment,
      join(
        record.worktree,
        "memory-bank",
        "intents",
        intent,
        "units",
        unit,
        "construction-log.md",
      ),
      record,
    );
    return {
      result: { result: { bolt: id, intent, ...describe(record) } },
      text: `bolt ${id} ${record.branch} ${record.worktree}`,
    };
  });
}

// EN: Registered with their options so that the command line parses.
// RU: Зарегистрированы с опциями, чтобы командная строка разбиралась.
export function createStartCommands(deps: GitCliDeps): readonly CommandSpec[] {
  return [
    {
      name: "topic",
      summary:
        "Create the topic branch, its worktree and the inception branch and worktree",
      subcommands: [
        {
          name: "start",
          summary: "Start the topic branch of an intent",
          options: {
            type: {
              type: "string",
              description: "Topic type",
              valueName: "feature|fix|hotfix",
            },
            name: {
              type: "string",
              description: "Kebab-case name of the topic",
              valueName: "name",
            },
            intent: {
              type: "string",
              description: "Intent id",
              valueName: "intent-id",
            },
          },
          run: (context) => runTopicStart(context, deps),
        },
      ],
    },
    {
      name: "stage",
      summary: "Create the branch and worktree of a stage",
      subcommands: [
        {
          name: "start",
          summary: "Start the inception or operations stage of an intent",
          options: {
            intent: {
              type: "string",
              description: "Intent id",
              valueName: "intent-id",
            },
            stage: {
              type: "string",
              description: "Stage",
              valueName: "inception|operations",
            },
          },
          run: (context) => runStageStart(context, deps),
        },
      ],
    },
    {
      name: "bolt",
      summary: "Create the branch and worktree of a bolt",
      subcommands: [
        {
          name: "start",
          summary: "Start a planned bolt from the topic tip",
          positionals: [{ name: "bolt-id", description: "Bolt id" }],
          run: (context) => runBoltStart(context, deps),
        },
      ],
    },
  ];
}
