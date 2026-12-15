import { UsageError } from "../../shared/errors.js";
import type {
  CommandContext,
  CommandOutcome,
  CommandSpec,
} from "../../shared/cli.js";
import { GIT_EXIT } from "../../shared/exit-codes.js";
import { commitCoordinatorEvents } from "../../run/questions/commit-events.js";
import { RefusalError } from "../errors.js";
import { mergeRequestPath } from "../finish/pull-request-file.js";
import { assertIdentifier } from "../ids/ids.js";
import { oneLine } from "../messages/changes.js";
import {
  passingSuiteResult,
  runAndRecordSuite,
  suiteFailureText,
  suiteSummary,
} from "../suite/gate.js";
import { suiteConfigAt } from "../suite/topic-suite.js";
import { hiddenContentChanges } from "../suite/content-boundary.js";
import { defaultGitRun, gitText } from "../worktree/git-run.js";
import { statusEntries } from "./commit-files.js";
import {
  openEnvironment,
  readIntentGit,
  type GitCliDeps,
  type StartEnvironment,
} from "./start-context.js";
import { currentBranch, runTopicFile, TEXT_OPTIONS } from "./topic-file.js";

// EN: Command `intent finish`: the completion gate of an intent, the project suite on the tip of the topic branch and
// EN: the MR/PR file of the topic branch.
// RU: Команда `intent finish`: проверка завершенности интента, набор проверок проекта на вершине ветки topic и файл
// RU: MR/PR ветки topic.

// EN: Commits the uncommitted lines of `events.jsonl` of the intent when the current branch is its topic branch, so the
// EN: events are part of the topic branch before the finish checks run. On another branch, or when the intent cannot be
// EN: read, nothing is committed and `runTopicFile` reports the refusal as before.
// RU: Коммитит незакоммиченные строки `events.jsonl` интента, если текущая ветка - его ветка topic, поэтому события
// RU: попадают в ветку topic до проверок завершения. В другой ветке или при нечитаемом интенте ничего не коммитится, а
// RU: отказ сообщает `runTopicFile`, как и прежде.
async function commitPendingEvents(
  context: CommandContext,
  deps: GitCliDeps,
  intentId: string | undefined,
): Promise<void> {
  if (intentId === undefined) {
    return;
  }
  try {
    const intent = assertIdentifier(intentId, "intent id");
    const environment = await openEnvironment(context, deps);
    const { topic } = await readIntentGit(environment, intent);
    if ((await currentBranch(environment.root)) === topic) {
      await commitCoordinatorEvents(environment.root, intent);
    }
  } catch (error) {
    if (!(error instanceof RefusalError || error instanceof UsageError)) {
      throw error;
    }
  }
}

interface TopicTree {
  readonly intent: string;
  readonly topic: string;
  readonly environment: StartEnvironment;
}

// EN: The intent, its topic branch and the environment when the command runs in the topic worktree; `undefined` when
// EN: the intent id is missing or invalid, the intent cannot be read or another branch is checked out, so that
// EN: `runTopicFile` reports the refusal as before.
// RU: Интент, его ветка topic и окружение, если команда выполняется в worktree topic; `undefined`, если id интента
// RU: отсутствует или неверен, интент нельзя прочитать или выбрана другая ветка, чтобы отказ, как и прежде, сообщил
// RU: `runTopicFile`.
async function topicTree(
  context: CommandContext,
  deps: GitCliDeps,
  intentId: string | undefined,
): Promise<TopicTree | undefined> {
  if (intentId === undefined) {
    return undefined;
  }
  try {
    const intent = assertIdentifier(intentId, "intent id");
    const environment = await openEnvironment(context, deps);
    const { topic } = await readIntentGit(environment, intent);
    if ((await currentBranch(environment.root)) !== topic) {
      return undefined;
    }
    return { intent, topic, environment };
  } catch (error) {
    if (error instanceof RefusalError || error instanceof UsageError) {
      return undefined;
    }
    throw error;
  }
}

// EN: The suite gate of `intent finish`: a `passed` result recorded for the exact tip of the topic branch is reused;
// EN: otherwise (no result, a `failed` or `skipped` result, or a result of an older commit) the suite runs on the tip
// EN: and its result is recorded. A run is refused (exit 3) while the topic worktree has staged, modified or untracked
// EN: files other than the MR/PR file of the intent, naming them, so that a recorded result proves the tip commit: no
// EN: command runs and no result is recorded. A failure refuses the finish (exit 3) before the MR/PR file is written
// EN: and names the failed command; `undefined` lets the finish continue.
// RU: Проверка набора для `intent finish`: результат `passed`, записанный ровно для вершины ветки topic, используется
// RU: повторно; иначе (нет результата, результат `failed` или `skipped`, либо результат более старого коммита) набор
// RU: выполняется на вершине, а его результат записывается. Запуск отклоняется (код 3), пока в worktree topic есть
// RU: проиндексированные, измененные или неотслеживаемые файлы, кроме файла MR/PR интента, с их перечислением, чтобы
// RU: записанный результат подтверждал коммит вершины: ни одна команда не выполняется и результат не записывается.
// RU: Ошибка отклоняет завершение (код 3) до записи файла MR/PR и называет упавшую команду; `undefined` позволяет
// RU: завершению продолжиться.
async function suiteGate(
  context: CommandContext,
  tree: TopicTree,
): Promise<CommandOutcome | undefined> {
  const { root } = tree.environment;
  const tip = await gitText(
    defaultGitRun,
    root,
    ["rev-parse", "--verify", "HEAD^{commit}"],
    `read the tip of ${tree.topic}`,
  );
  // EN: The MR/PR file of the intent is the output of this command and is rewritten by it, so it does not count.
  // RU: Файл MR/PR интента - результат этой команды, она его перезаписывает, поэтому он не учитывается.
  const output = mergeRequestPath({ kind: "topic", intent: tree.intent });
  const suite = await suiteConfigAt(defaultGitRun, root, tip);
  const entries = await statusEntries(defaultGitRun, root);
  const hidden = await hiddenContentChanges(
    defaultGitRun,
    root,
    tip,
    suite.trusted_ignored_paths ?? [],
  );
  const dirty = [
    ...entries,
    ...hidden
      .filter((path) => !entries.some((entry) => entry.path === path))
      .map((path) => ({ path })),
  ].filter((entry) => entry.path !== output);
  if (dirty.length > 0) {
    const text = `the topic worktree ${root} has uncommitted changes: ${dirty.map((entry) => oneLine(entry.path)).join(", ")}; intent ${tree.intent} is not finished: the suite runs only on a clean worktree, so that its result proves the tip ${tip} of ${tree.topic}; commit or remove the changes and run the command again; no suite command ran and no result was recorded`;
    context.logger.error(text);
    return {
      exitCode: GIT_EXIT.REFUSED,
      result: {
        problems: [text],
        result: {
          intent: tree.intent,
          topic: tree.topic,
          files: dirty.map((entry) => entry.path),
        },
      },
    };
  }
  if ((await passingSuiteResult(root, tip)) !== undefined) {
    return undefined;
  }
  const outcome = await runAndRecordSuite({
    cwd: root,
    commit: tip,
    commands: suite.commands,
    env: context.env,
  });
  if (outcome.result.status === "passed") {
    return undefined;
  }
  const text = `${suiteFailureText(outcome)}\nintent ${tree.intent} is not finished: the suite of the tip of ${tree.topic} must pass before the MR/PR file is written`;
  context.logger.error(text);
  return {
    exitCode: GIT_EXIT.REFUSED,
    result: {
      problems: [text],
      result: {
        intent: tree.intent,
        topic: tree.topic,
        suite: suiteSummary(outcome.result),
      },
    },
  };
}

export function createFinishCommand(deps: GitCliDeps): CommandSpec {
  return {
    name: "intent",
    summary: "Intent level commands",
    subcommands: [
      {
        name: "finish",
        summary:
          "Check that an intent is complete, run the suite on the tip and write the MR/PR file of the topic branch",
        positionals: [{ name: "intent-id", description: "Intent id" }],
        options: {
          ...TEXT_OPTIONS,
          "no-fetch": {
            type: "boolean",
            description: "Skip git fetch --prune before the checks",
          },
        },
        run: async (context) => {
          const intentId = context.positionals[0];
          await commitPendingEvents(context, deps, intentId);
          const tree = await topicTree(context, deps, intentId);
          if (tree !== undefined) {
            const refused = await suiteGate(context, tree);
            if (refused !== undefined) {
              return refused;
            }
          }
          return runTopicFile(context, deps, intentId, "finish");
        },
      },
    ],
  };
}
