import { unlink } from "node:fs/promises";
import { join } from "node:path";
import type { CommandContext, CommandOutcome } from "../../shared/cli.js";
import { AidlcError, formatError } from "../../shared/errors.js";
import { IncompleteError, RefusalError } from "../errors.js";
import { fetchRemote } from "../fetch.js";
import {
  assertGeneratedMergeRequest,
  composeMergeRequest,
  mergeRequestPath,
  writeMergeRequestFile,
  type MergeRequestSelector,
} from "../finish/pull-request-file.js";
import {
  assertSemver,
  hotfixBranch,
  parseSemver,
  releaseBranch,
  versionTag,
} from "../finish/semver.js";
import { validateSlug } from "../ids/ids.js";
import { branchChanges } from "../messages/diff.js";
import { listGitWorktrees } from "../worktree/git-provider.js";
import { defaultGitRun, gitText } from "../worktree/git-run.js";
import { assertRefName } from "../worktree/refs.js";
import { refusing } from "./common.js";
import {
  ProviderSession,
  branchTaken,
  openEnvironment,
  refExists,
  type GitCliDeps,
} from "./start-context.js";
import { currentBranch, textOptions } from "./topic-file.js";

// EN: Shared part of the commands `release start|finish` and `hotfix start|finish`.
// RU: Общая часть команд `release start|finish` и `hotfix start|finish`.

export type FlowKind = "release" | "hotfix";

const MAIN_BRANCH = "main";

/**
 * EN: The tag or the MR/PR files of a finish could not be written; exit code 1. The message names the path and the tag.
 * RU: Тег или файлы MR/PR при завершении не удалось записать; код завершения 1. Сообщение называет путь и тег.
 */
export class FlowWriteError extends AidlcError {
  constructor(message: string, options: { cause?: unknown } = {}) {
    super("flow-write", message, options);
  }
}

const branchOf = (kind: FlowKind, name: string): string =>
  kind === "release" ? releaseBranch(name) : hotfixBranch(name);

/**
 * EN: `release start --version` and `hotfix start --name`: the branch from the remote base with its worktree.
 * RU: `release start --version` и `hotfix start --name`: ветка от базы удаленного репозитория с ее worktree.
 */
export async function startFlow(
  context: CommandContext,
  deps: GitCliDeps,
  kind: FlowKind,
): Promise<CommandOutcome> {
  const name =
    kind === "release"
      ? context.requireString("version")
      : validateSlug(context.requireString("name"), "hotfix name");
  return refusing(context, async () => {
    const branch = branchOf(kind, name);
    const environment = await openEnvironment(context, deps);
    const { root, config } = environment;
    await assertRefName(branch, `${kind} branch`);
    const base = kind === "release" ? config.target_branch : MAIN_BRANCH;
    const baseRef = `${config.remote}/${base}`;
    const failure = await fetchRemote(root, config.remote);
    if (failure !== undefined) {
      throw new IncompleteError(
        `git fetch --prune ${config.remote} failed (${failure}); nothing created`,
      );
    }
    if (await branchTaken(environment, branch)) {
      throw new RefusalError(`branch ${branch} already exists`);
    }
    if (kind === "release") {
      const tag = versionTag(name);
      if (await refExists(root, `refs/tags/${tag}`)) {
        throw new RefusalError(`tag ${tag} already exists`);
      }
    }
    if (!(await refExists(root, `refs/remotes/${baseRef}`))) {
      throw new RefusalError(`base branch ${baseRef} does not exist`);
    }
    const session = await ProviderSession.open(environment);
    session.assertPathsFree([branch]);
    const record = await session.create({ branch, base: baseRef });
    return {
      result: {
        result: {
          kind,
          branch: record.branch,
          worktree: record.worktree,
          provider: record.provider,
          base_commit: record.base_commit,
        },
      },
      text: `${kind} ${record.branch} ${record.worktree} provider ${record.provider} base ${record.base_commit}`,
    };
  });
}

// EN: Name part of the current branch for the flow (`1.2.0` of `release/1.2.0`); a branch of another kind is refused.
// RU: Часть имени текущей ветки для потока (`1.2.0` из `release/1.2.0`); ветка другого вида отклоняется.
async function nameFromCurrentBranch(
  root: string,
  kind: FlowKind,
): Promise<string> {
  const current = await currentBranch(root);
  const prefix = `${kind}/`;
  const name = current.startsWith(prefix) ? current.slice(prefix.length) : "";
  const valid =
    kind === "release"
      ? parseSemver(name) !== undefined
      : /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name);
  if (!valid) {
    throw new RefusalError(
      `the current branch ${current} is not a ${kind} branch; name it with ${kind === "release" ? "--version" : "--name"} or run the command in its worktree`,
    );
  }
  return name;
}

/**
 * EN: `release finish` and `hotfix finish`: the annotated local tag and the MR/PR files to `main` and the base branch.
 * RU: `release finish` и `hotfix finish`: аннотированный локальный тег и файлы MR/PR в `main` и базовую ветку.
 */
export async function finishFlow(
  context: CommandContext,
  deps: GitCliDeps,
  kind: FlowKind,
): Promise<CommandOutcome> {
  const versionOption =
    kind === "release"
      ? context.getString("version")
      : context.requireString("version");
  const nameOption = kind === "release" ? undefined : context.getString("name");
  if (nameOption !== undefined) {
    validateSlug(nameOption, "hotfix name");
  }
  const text = textOptions(context);
  return refusing(context, async () => {
    if (versionOption !== undefined) {
      assertSemver(versionOption);
    }
    const environment = await openEnvironment(context, deps);
    const { root, config } = environment;
    const name =
      (kind === "release" ? versionOption : nameOption) ??
      (await nameFromCurrentBranch(root, kind));
    const version = versionOption ?? name;
    const branch = branchOf(kind, name);
    const tag = versionTag(version);
    const entry = (await listGitWorktrees(defaultGitRun, root)).find(
      (item) => item.branch === branch,
    );
    if (entry === undefined) {
      throw new RefusalError(
        (await refExists(root, `refs/heads/${branch}`))
          ? `branch ${branch} has no registered worktree (git worktree list)`
          : `branch ${branch} does not exist`,
      );
    }
    if (await refExists(root, `refs/tags/${tag}`)) {
      throw new RefusalError(`tag ${tag} already exists`);
    }
    const dirty = await gitText(
      defaultGitRun,
      entry.path,
      ["status", "--porcelain"],
      `read the status of ${entry.path}`,
    );
    if (dirty !== "") {
      throw new RefusalError(
        `worktree ${entry.path} of ${branch} is not clean; commit or remove its changes first`,
      );
    }
    if (!context.getFlag("no-fetch")) {
      const failure = await fetchRemote(root, config.remote);
      if (failure !== undefined) {
        throw new IncompleteError(
          `git fetch --prune ${config.remote} failed (${failure}); nothing written`,
        );
      }
    }
    const documents: {
      target: string;
      title: string;
      file: string;
      source: string;
      body: string;
      files?: readonly string[];
    }[] = [];
    for (const target of new Set([MAIN_BRANCH, config.target_branch])) {
      const range = `${config.remote}/${target}`;
      if (!(await refExists(root, `refs/remotes/${range}`))) {
        throw new RefusalError(`target branch ${range} does not exist`);
      }
      const selector: MergeRequestSelector =
        kind === "release" ? { kind, version, target } : { kind, name, target };
      const changes = await branchChanges(
        defaultGitRun,
        entry.path,
        range,
        branch,
      );
      const { title, body, files } = composeMergeRequest({
        scope: `${kind}-${name}`,
        source: branch,
        target,
        ...text,
        changes,
        limits: {
          bodyMaxLength: config.merge_request.body_max_length,
          moduleFilesThreshold: config.merge_request.module_files_threshold,
        },
      });
      assertGeneratedMergeRequest(`${title}\n\n${body}`, config);
      documents.push({
        target,
        title,
        body,
        ...(files === undefined ? {} : { files }),
        source: branch,
        file: join(entry.path, mergeRequestPath(selector)),
      });
    }
    await gitText(
      defaultGitRun,
      entry.path,
      ["tag", "-a", tag, "-m", `${kind} ${version}`, `refs/heads/${branch}`],
      `create tag ${tag}`,
    );
    const written: string[] = [];
    try {
      for (const document of documents) {
        await writeMergeRequestFile(document.file, { ...document, tag });
        written.push(document.file);
      }
    } catch (error) {
      let tagState: string;
      try {
        const removal = await defaultGitRun(["tag", "-d", tag], {
          cwd: entry.path,
        });
        tagState =
          removal.status === 0
            ? `tag ${tag} was deleted again`
            : `tag ${tag} was not deleted and is still present (git tag -d exited with ${String(removal.status)})`;
      } catch (removalError) {
        tagState = `tag ${tag} was not deleted and is still present (${formatError(removalError)})`;
      }
      for (const file of written) {
        await unlink(file).catch(() => undefined);
      }
      throw new FlowWriteError(
        `cannot write the MR/PR files below ${join(entry.path, "memory-bank", kind === "release" ? "releases" : "hotfixes")}: ${formatError(error)}; ${tagState}`,
        { cause: error },
      );
    }
    return {
      result: {
        result: {
          kind,
          branch,
          tag,
          files: documents.map(({ file }) => file),
          merge_requests: documents.map(({ target, title, file }) => ({
            target,
            title,
            file,
          })),
        },
      },
      text: [tag, ...documents.map(({ file }) => file)].join("\n"),
    };
  });
}
