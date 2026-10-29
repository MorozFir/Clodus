import { readFile, rm } from "node:fs/promises";
import { isAbsolute, resolve } from "node:path";
import type {
  CommandContext,
  CommandOutcome,
  CommandSpec,
} from "../../shared/cli.js";
import { UsageError } from "../../shared/errors.js";
import { writeAtomic } from "../../shared/fs-atomic.js";
import { RefusalError } from "../errors.js";
import { assertIdentifier, validateSlug } from "../ids/ids.js";
import { oneLine, type Change } from "../messages/changes.js";
import { stagedChanges } from "../messages/diff.js";
import {
  assertValidMessage,
  renderBoltCompletionMessage,
  renderBoltStageMessage,
  renderIntentStageMessage,
} from "../messages/templates.js";
import { defaultGitRun } from "../worktree/git-run.js";
import { refusing } from "./common.js";
import {
  currentBranch,
  gitOutput,
  literalPathspec,
  listIntentBolts,
  readBoltRecord,
  statusEntries,
  withPrivateFiles,
} from "./commit-files.js";
import { stagePaths, toPathspec } from "./commit-paths.js";
import {
  openEnvironment,
  readIntentGit,
  type StartEnvironment,
} from "./start-context.js";

// EN: Command `commit`: commits the artifacts of a stage on the recorded branch: the topic branch for inception and
// EN: operations, `git.branch` of the bolt for a bolt stage.
// RU: Команда `commit`: коммитит артефакты стадии в записанной ветке: ветке topic для inception и operations,
// RU: `git.branch` болта для стадии болта.

const INTENT_STAGES: readonly string[] = ["inception", "operations"];

interface Target {
  readonly stage: string;
  readonly bolt?: string;
}

interface Resolved {
  /** EN: Branch that the work tree must have checked out. RU: Ветка, которая должна быть выбрана в рабочем дереве. */
  readonly recorded: string;
  readonly paths: string[];
  /** EN: Renders the message from the staged changes. RU: Строит сообщение по проиндексированным изменениям. */
  readonly render: (changes: readonly Change[], summary: string) => string;
}

// EN: Story index of the repository; it belongs to the inception commit.
// RU: Индекс историй репозитория; он входит в коммит inception.
const STORY_INDEX = "memory-bank/story-index.md";

/**
 * EN: The completion message followed by the trailer paragraph `Bolt: <bolt-id>` and `Intent: <intent-id>`, so that the
 * EN: completion commit of a bolt can be found from git history (`git interpret-trailers --parse`).
 * RU: Сообщение завершения, за которым следует абзац трейлеров `Bolt: <bolt-id>` и `Intent: <intent-id>`, чтобы коммит
 * RU: завершения болта находился по истории git (`git interpret-trailers --parse`).
 */
export function withCompletionTrailers(
  message: string,
  bolt: string,
  intent: string,
): string {
  return `${message.trimEnd()}\n\nBolt: ${bolt}\nIntent: ${intent}\n`;
}

// EN: The recorded branch, the stage paths and the template of the target in the current tree.
// RU: Записанная ветка, пути стадии и шаблон цели в текущем дереве.
async function resolveTarget(
  environment: StartEnvironment,
  intent: string,
  target: Target,
): Promise<Resolved> {
  if (target.bolt === undefined) {
    // EN: Stage branches no longer exist: inception and operations are committed on the topic branch; a block that
    // EN: is not of schema `aidlc-git-state/v2` is refused by `readIntentGit` with the instruction to convert it.
    // RU: Веток стадий больше нет: inception и operations коммитятся в ветку topic; блок не схемы
    // RU: `aidlc-git-state/v2` отклоняется `readIntentGit` с указанием преобразовать его.
    const { topic } = await readIntentGit(environment, intent);
    return {
      recorded: topic,
      paths: [
        ...stagePaths({
          kind: "stage",
          intent,
          stage: target.stage,
          ownedPaths: [],
          intentBolts:
            target.stage === "inception"
              ? await listIntentBolts(environment.root, intent)
              : [],
        }),
        ...(target.stage === "inception" ? [STORY_INDEX] : []),
      ],
      render: (changes, summary) =>
        renderIntentStageMessage({
          intent,
          stage: target.stage,
          summary,
          changes,
        }),
    };
  }
  const bolt = target.bolt;
  const record = await readBoltRecord(environment.root, bolt);
  if (record === undefined) {
    throw new RefusalError(
      `bolt ${bolt} not found: memory-bank/bolts/${bolt}/bolt.md does not exist in ${environment.root}`,
    );
  }
  if (record.intent !== intent) {
    throw new RefusalError(
      `bolt ${bolt} belongs to intent ${record.intent}, not to intent ${intent}`,
    );
  }
  const recorded = record.git?.["branch"];
  if (recorded === undefined || recorded === null || recorded === "") {
    throw new RefusalError(
      `bolt ${bolt} has no recorded git.branch in ${record.file}`,
    );
  }
  const unit = record.unit;
  return {
    recorded,
    paths: stagePaths({
      kind: "bolt",
      intent,
      unit,
      bolt,
      stage: target.stage,
      ownedPaths: record.ownedPaths,
    }),
    render: (changes, summary) =>
      target.stage === "complete"
        ? withCompletionTrailers(
            renderBoltCompletionMessage({ unit, bolt, summary, changes }),
            bolt,
            intent,
          )
        : renderBoltStageMessage({
            unit,
            bolt,
            stage: target.stage,
            summary,
            changes,
          }),
  };
}

// EN: The recorded branch of the target as a suffix of a refusal (`: <branch>`), so that a refusal on a protected
// EN: branch names where to commit; empty when the target cannot be resolved in the current tree: the refusal of the
// EN: protected branch is the outcome whatever the reason, the branch name is only a hint.
// RU: Записанная ветка цели как окончание отказа (`: <ветка>`), чтобы отказ на защищенной ветке называл, где
// RU: коммитить; пусто, если цель нельзя разрешить в текущем дереве: результатом при любой причине остается отказ
// RU: защищенной ветки, имя ветки - лишь подсказка.
async function recordedHint(
  environment: StartEnvironment,
  intent: string,
  target: Target,
): Promise<string> {
  try {
    return `: ${(await resolveTarget(environment, intent, target)).recorded}`;
  } catch {
    return "";
  }
}

// EN: Path of the index file of the work tree.
// RU: Путь файла индекса рабочего дерева.
async function indexFile(root: string): Promise<string> {
  const result = await defaultGitRun(["rev-parse", "--git-path", "index"], {
    cwd: root,
  });
  const path = result.stdout.trim();
  if (result.status !== 0 || path === "") {
    throw new RefusalError(
      `cannot locate the index of ${root}: ${gitOutput(result)}`,
    );
  }
  return isAbsolute(path) ? path : resolve(root, path);
}

async function readIndex(file: string): Promise<Buffer | undefined> {
  try {
    return await readFile(file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return undefined;
    }
    throw error;
  }
}

async function restoreIndex(
  file: string,
  saved: Buffer | undefined,
): Promise<void> {
  if (saved === undefined) {
    await rm(file, { force: true });
  } else {
    await writeAtomic(file, saved);
  }
}

// EN: Stages the files of the stage paths, renders and validates the message and commits only those files. The index
// EN: is restored to its previous bytes when anything fails before the commit exists.
// RU: Индексирует файлы путей стадии, строит и проверяет сообщение и коммитит только эти файлы. Индекс возвращается к
// RU: прежним байтам, если что-либо не удалось до появления коммита.
async function stageAndCommit(
  environment: StartEnvironment,
  files: readonly string[],
  pathspecs: readonly string[],
  render: (changes: readonly Change[]) => string,
): Promise<{ changes: Change[]; commit: string }> {
  const { root } = environment;
  const indexPath = await indexFile(root);
  const saved = await readIndex(indexPath);
  const list = files.map((file) => `${literalPathspec(file)}\0`).join("");
  try {
    return await withPrivateFiles(
      { "paths.list": list, "commit.list": "", "message.txt": "" },
      async (paths) => {
        const listFile = paths["paths.list"] ?? "";
        const added = await defaultGitRun(
          [
            "add",
            "--all",
            `--pathspec-from-file=${listFile}`,
            "--pathspec-file-nul",
          ],
          { cwd: root },
        );
        if (added.status !== 0) {
          throw new RefusalError(`git add refused: ${gitOutput(added)}`);
        }
        const changes = await stagedChanges(defaultGitRun, root, pathspecs);
        if (changes.length === 0) {
          throw new RefusalError("nothing to commit in the stage paths");
        }
        const message = assertValidMessage(render(changes), environment.config);
        await writeAtomic(paths["message.txt"] ?? "", message, { mode: 0o600 });
        // EN: Only paths that differ from HEAD after staging are committed: a path added and deleted again (`AD`)
        // EN: has no entry in the index or in HEAD and would make the pathspec of the commit match nothing.
        // RU: Коммитятся только пути, отличающиеся от HEAD после индексации: путь, добавленный и снова удаленный
        // RU: (`AD`), не имеет записи ни в индексе, ни в HEAD, и pathspec коммита не нашел бы ничего.
        const commitList = paths["commit.list"] ?? "";
        await writeAtomic(
          commitList,
          [...new Set(changes.map((change) => change.path))]
            .map((file) => `${literalPathspec(file)}\0`)
            .join(""),
          { mode: 0o600 },
        );
        const committed = await defaultGitRun(
          [
            "commit",
            "--cleanup=verbatim",
            "--no-edit",
            "-F",
            paths["message.txt"] ?? "",
            `--pathspec-from-file=${commitList}`,
            "--pathspec-file-nul",
          ],
          { cwd: root },
        );
        if (committed.status !== 0) {
          throw new RefusalError(`git commit refused: ${gitOutput(committed)}`);
        }
        const head = await defaultGitRun(["rev-parse", "HEAD"], { cwd: root });
        return { changes, commit: head.stdout.trim() };
      },
    );
  } catch (error) {
    await restoreIndex(indexPath, saved);
    throw error;
  }
}

function textOf(
  commit: string,
  branch: string,
  changes: readonly Change[],
): string {
  return [
    `commit ${commit} on ${branch}`,
    ...changes.map((change) => `  ${change.kind} ${oneLine(change.path)}`),
  ].join("\n");
}

async function runCommit(context: CommandContext): Promise<CommandOutcome> {
  const intent = assertIdentifier(context.requireString("intent"), "intent id");
  const stage = context.requireString("stage");
  const bolt = context.getString("bolt");
  const summary = context.requireString("summary").trim();
  if (bolt === undefined) {
    if (!INTENT_STAGES.includes(stage)) {
      throw new UsageError(
        `invalid --stage "${stage}" without --bolt: expected inception or operations`,
      );
    }
  } else {
    assertIdentifier(bolt, "bolt id");
    validateSlug(stage, "stage");
  }
  if (summary === "") {
    throw new UsageError("the --summary must not be empty");
  }
  return refusing(context, async () => {
    const environment = await openEnvironment(context, {});
    const { root, config } = environment;
    const branch = await currentBranch(defaultGitRun, root);
    if (branch === undefined) {
      throw new RefusalError(`HEAD of ${root} is detached; nothing committed`);
    }
    const spec: Target = { stage, ...(bolt === undefined ? {} : { bolt }) };
    if (config.protected_branches.includes(branch)) {
      throw new RefusalError(
        `branch ${branch} is protected; commit on the branch recorded for the stage${await recordedHint(environment, intent, spec)}; nothing committed`,
      );
    }
    const target = await resolveTarget(environment, intent, spec);
    if (branch !== target.recorded) {
      throw new RefusalError(
        `the checked-out branch ${branch} is not the recorded branch ${target.recorded}; nothing committed`,
      );
    }
    const pathspecs = target.paths.map(toPathspec);
    const inStage = await statusEntries(defaultGitRun, root, pathspecs);
    if (inStage.length === 0) {
      throw new RefusalError("nothing to commit in the stage paths");
    }
    const files = [...new Set(inStage.map((entry) => entry.path))];
    const outside = (await statusEntries(defaultGitRun, root))
      .map((entry) => entry.path)
      .filter((path) => !files.includes(path));
    const { changes, commit } = await stageAndCommit(
      environment,
      files,
      pathspecs,
      (staged) => target.render(staged, summary),
    );
    const warnings =
      outside.length === 0
        ? []
        : [
            `changes outside the stage paths were not committed: ${outside.map(oneLine).join(", ")}`,
          ];
    for (const warning of warnings) {
      context.logger.warn(warning);
    }
    return {
      result: {
        result: {
          intent,
          ...(bolt === undefined ? {} : { bolt }),
          stage,
          branch,
          commit,
          paths: changes.map((change) => ({
            kind: change.kind,
            path: change.path,
          })),
          warnings,
        },
      },
      text: textOf(commit, branch, changes),
    };
  });
}

export function createCommitCommand(): CommandSpec {
  return {
    name: "commit",
    summary:
      "Commit the artifacts of a stage with a message from the templates",
    options: {
      intent: {
        type: "string",
        description: "Intent id",
        valueName: "intent-id",
      },
      stage: {
        type: "string",
        description:
          "Stage: inception, operations, complete or a stage slug of a bolt",
        valueName: "stage",
      },
      bolt: {
        type: "string",
        description: "Bolt id (construction stages)",
        valueName: "bolt-id",
      },
      summary: {
        type: "string",
        description: "Summary paragraph of the message",
        valueName: "text",
      },
    },
    run: runCommit,
  };
}
