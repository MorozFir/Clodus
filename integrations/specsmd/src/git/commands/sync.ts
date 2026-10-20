import type {
  CommandContext,
  CommandOutcome,
  CommandSpec,
} from "../../shared/cli.js";
import { AidlcError } from "../../shared/errors.js";
import { GIT_EXIT } from "../../shared/exit-codes.js";
import { IncompleteError, RefusalError } from "../errors.js";
import { fetchRemote } from "../fetch.js";
import { assertGeneratedMergeRequest } from "../finish/pull-request-file.js";
import { assertIdentifier } from "../ids/ids.js";
import { oneLine } from "../messages/changes.js";
import { branchChanges } from "../messages/diff.js";
import { renderSyncMessage } from "../messages/templates.js";
import { activeVerifyLoops, describeLoops } from "../state/verify-loop.js";
import { commitOf, defaultGitRun } from "../worktree/git-run.js";
import {
  currentBranch,
  gitOutput,
  statusEntries,
  withPrivateFiles,
} from "./commit-files.js";
import { refusing } from "./common.js";
import {
  openEnvironment,
  readIntentGit,
  refExists,
  type GitCliDeps,
} from "./start-context.js";
import { intentTarget } from "./topic-file.js";

// EN: Command `sync`: merges the target branch of an intent into its topic branch with one `--no-ff` merge commit, in
// EN: the topic worktree, only while no bolt of the intent has an active verify loop (a loop needs a stable
// EN: `base_commit` and test lock). Bolt branches are never touched; a conflict aborts the merge (exit 6).
// RU: Команда `sync`: сливает целевую ветку интента в его ветку topic одним merge-коммитом `--no-ff` в worktree topic,
// RU: только пока ни у одного болта интента нет активного цикла проверки (циклу нужны стабильные `base_commit` и
// RU: блокировка тестов). Ветки болтов не затрагиваются; конфликт отменяет слияние (код 6).

interface SyncSource {
  /** EN: Full ref merged into the topic. RU: Полная ссылка, сливаемая в topic. */
  readonly ref: string;
  /** EN: The ref as shown to a reader. RU: Ссылка в виде для читателя. */
  readonly label: string;
}

// EN: The ref of the target: `refs/remotes/<remote>/<target>` after a fetch; with `--no-fetch` the existing
// EN: remote-tracking ref, otherwise the local branch `refs/heads/<target>`. A missing ref is refused (exit 3).
// RU: Ссылка целевой ветки: `refs/remotes/<remote>/<target>` после fetch; с `--no-fetch` существующая ссылка
// RU: удаленного отслеживания, иначе локальная ветка `refs/heads/<target>`. Отсутствующая ссылка - отказ (код 3).
async function syncSource(
  root: string,
  remote: string,
  target: string,
  fetched: boolean,
): Promise<SyncSource> {
  const remoteRef = `refs/remotes/${remote}/${target}`;
  if (await refExists(root, remoteRef)) {
    return { ref: remoteRef, label: `${remote}/${target}` };
  }
  if (fetched) {
    throw new RefusalError(
      `target branch ${remote}/${target} does not exist on the remote after git fetch; nothing merged`,
    );
  }
  const localRef = `refs/heads/${target}`;
  if (await refExists(root, localRef)) {
    return { ref: localRef, label: target };
  }
  throw new RefusalError(
    `target branch ${target} exists neither as ${remote}/${target} nor as a local branch; nothing merged`,
  );
}

// EN: Runs `git merge --no-ff` of `source` in `cwd`; a conflicting merge is aborted and its files are returned.
// RU: Выполняет `git merge --no-ff` для `source` в `cwd`; конфликтующее слияние отменяется, его файлы возвращаются.
async function mergeTarget(
  cwd: string,
  source: SyncSource,
  message: string,
): Promise<string[]> {
  const run = defaultGitRun;
  const merged = await withPrivateFiles({ "message.txt": message }, (paths) =>
    run(
      [
        "merge",
        "--no-ff",
        "--no-edit",
        "--no-log",
        "--cleanup=verbatim",
        "-F",
        paths["message.txt"] ?? "",
        source.ref,
      ],
      { cwd },
    ),
  );
  if (merged.status === 0) {
    return [];
  }
  const started =
    (await run(["rev-parse", "-q", "--verify", "MERGE_HEAD"], { cwd }))
      .status === 0;
  let files: string[] = [];
  if (started) {
    const unmerged = await run(
      ["diff", "--name-only", "--diff-filter=U", "-z"],
      { cwd },
    );
    files = unmerged.stdout.split("\0").filter((name) => name !== "");
    const aborted = await run(["merge", "--abort"], { cwd });
    if (aborted.status !== 0) {
      throw new AidlcError(
        "sync-abort",
        `git merge --abort failed in ${cwd}: ${gitOutput(aborted)}; the merge of ${source.label} is still in progress`,
      );
    }
  }
  if (files.length > 0) {
    return files;
  }
  throw new RefusalError(
    `git merge of ${source.label} refused${started ? " (the started merge was aborted)" : ""}: ${gitOutput(merged)}`,
  );
}

async function sync(
  context: CommandContext,
  deps: GitCliDeps,
  intent: string,
): Promise<CommandOutcome> {
  const run = defaultGitRun;
  const environment = await openEnvironment(context, deps);
  const { root, config } = environment;
  const { block, topic } = await readIntentGit(environment, intent);
  const current = await currentBranch(run, root);
  if (current !== topic) {
    throw new RefusalError(
      `the current branch ${current ?? "(detached HEAD)"} of ${root} is not the topic branch ${topic} of intent ${intent}; run sync in the topic worktree; nothing merged`,
    );
  }
  const dirty = await statusEntries(run, root);
  if (dirty.length > 0) {
    throw new RefusalError(
      `the topic worktree ${root} has uncommitted changes (${dirty
        .slice(0, 5)
        .map((entry) => oneLine(entry.path))
        .join(", ")}${dirty.length > 5 ? ", ..." : ""}); nothing merged`,
    );
  }
  const loops = await activeVerifyLoops(root, intent);
  if (loops.length > 0) {
    throw new RefusalError(
      `sync of ${topic} refused while a verify loop of intent ${intent} is active: ${describeLoops(loops)}; a verify loop needs a stable base_commit and test lock, so the target is merged only when every loop of the intent is complete or aborted; nothing merged`,
    );
  }
  const target = await intentTarget(block, config.target_branch);
  const fetch = !context.getFlag("no-fetch");
  if (fetch) {
    const failure = await fetchRemote(root, config.remote);
    if (failure !== undefined) {
      throw new IncompleteError(
        `git fetch --prune ${config.remote} failed (${failure}); nothing merged`,
      );
    }
  }
  const source = await syncSource(root, config.remote, target, fetch);
  const sourceCommit = await commitOf(run, root, source.ref);
  const contained = await run(
    ["merge-base", "--is-ancestor", source.ref, "HEAD"],
    { cwd: root },
  );
  if (
    sourceCommit === undefined ||
    (contained.status !== 0 && contained.status !== 1)
  ) {
    throw new RefusalError(
      `cannot compare ${source.label} with ${topic}: ${gitOutput(contained)}; nothing merged`,
    );
  }
  const common = { intent, topic, target, source: source.label };
  if (contained.status === 0) {
    const text = `${topic} is up to date with ${source.label}; nothing merged`;
    return {
      result: { result: { ...common, merge_commit: null, paths: [] } },
      text,
    };
  }
  const changes = await branchChanges(run, root, "HEAD", source.ref);
  const message = assertGeneratedMergeRequest(
    renderSyncMessage({
      intent,
      target,
      source: source.label,
      topic,
      changes,
    }),
    config,
  );
  const preMerge = await commitOf(run, root, "HEAD");
  const conflicts = await mergeTarget(root, source, message);
  if (conflicts.length > 0) {
    const text = `merge of ${source.label} into ${topic} conflicts in: ${conflicts.map(oneLine).join(", ")}; the merge was aborted and ${root} is on ${preMerge ?? "its previous commit"}`;
    context.logger.error(text);
    return {
      exitCode: GIT_EXIT.CONFLICT,
      result: { problems: [text], result: { conflicts } },
    };
  }
  const mergeCommit = await commitOf(run, root, "HEAD");
  return {
    result: {
      result: {
        ...common,
        merge_commit: mergeCommit ?? null,
        paths: changes.map((change) => ({
          kind: change.kind,
          path: change.path,
        })),
      },
    },
    text: `merge ${mergeCommit ?? "HEAD"} of ${source.label} into ${topic}`,
  };
}

export function createSyncCommand(deps: GitCliDeps): CommandSpec {
  return {
    name: "sync",
    summary:
      "Merge the target branch into the topic branch while no verify loop of the intent is active",
    options: {
      intent: {
        type: "string",
        description: "Intent id",
        valueName: "intent-id",
      },
      "no-fetch": {
        type: "boolean",
        description:
          "Use the existing remote-tracking target branch, or the local one, without git fetch",
      },
    },
    run: (context) => {
      const intent = assertIdentifier(
        context.requireString("intent"),
        "intent id",
      );
      return refusing(context, () => sync(context, deps, intent));
    },
  };
}
