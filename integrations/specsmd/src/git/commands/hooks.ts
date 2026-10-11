import { access, constants, realpath, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import type {
  CommandContext,
  CommandOutcome,
  CommandSpec,
} from "../../shared/cli.js";
import { exec } from "../../shared/exec.js";
import { GIT_EXIT } from "../../shared/exit-codes.js";
import { RefusalError } from "../errors.js";
import { refusing, repositoryRoot } from "./common.js";

// EN: Command `hooks`: explicit installation of the tracked repository git hooks (FR-17).
// EN: `install` sets `core.hooksPath` in the local scope and records the marker `aidlc.hooksInstalled`; nothing is implicit.
// RU: Команда `hooks`: явная установка отслеживаемых хуков git репозитория (FR-17).
// RU: `install` задает `core.hooksPath` в локальной области и записывает маркер `aidlc.hooksInstalled`; ничего не происходит неявно.

const HOOKS_DIR = "integrations/specsmd/githooks";
const HOOK_NAMES = ["commit-msg", "pre-commit", "pre-push"] as const;
const PATH_KEY = "core.hooksPath";
const MARKER_KEY = "aidlc.hooksInstalled";
const GIT_TIMEOUT_MS = 10_000;
const KEY_NOT_SET = 5;

type State =
  | "installed"
  | "not-installed"
  | "foreign"
  | "changed"
  | "missing"
  | "incomplete";

interface Setting {
  readonly scope: string;
  readonly value: string;
}

interface Repository {
  readonly root: string;
  readonly context: CommandContext;
}

async function git(
  repo: Repository,
  args: readonly string[],
): Promise<{ status: number | null; stdout: string; stderr: string }> {
  const result = await exec(["git", ...args], {
    cwd: repo.root,
    timeoutMs: GIT_TIMEOUT_MS,
    env: { ...repo.context.env, GIT_TERMINAL_PROMPT: "0", LC_ALL: "C" },
  });
  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}

// EN: The effective value of `core.hooksPath` (the last one git reads) with its scope, or `null` when it is not set.
// RU: Действующее значение `core.hooksPath` (последнее из читаемых git) с его областью либо `null`, если оно не задано.
async function hooksPathSetting(repo: Repository): Promise<Setting | null> {
  const result = await git(repo, [
    "config",
    "--show-scope",
    "--get-all",
    PATH_KEY,
  ]);
  if (result.status === 1) {
    return null;
  }
  if (result.status !== 0) {
    throw new Error(`git config ${PATH_KEY}: ${result.stderr.trim()}`);
  }
  const lines = result.stdout.split("\n").filter((item) => item !== "");
  const last = lines[lines.length - 1];
  if (last === undefined) {
    return null;
  }
  const tab = last.indexOf("\t");
  return { scope: last.slice(0, tab), value: last.slice(tab + 1) };
}

async function markerSet(repo: Repository): Promise<boolean> {
  const result = await git(repo, ["config", "--get", MARKER_KEY]);
  return result.status === 0;
}

async function setLocal(
  repo: Repository,
  key: string,
  value: string,
): Promise<void> {
  const result = await git(repo, ["config", "--local", key, value]);
  if (result.status !== 0) {
    throw new Error(`git config ${key}: ${result.stderr.trim()}`);
  }
}

// EN: Removes every local value of `key`; a key that is not set is not an error.
// RU: Удаляет все локальные значения `key`; незаданный ключ не является ошибкой.
async function unsetLocal(repo: Repository, key: string): Promise<void> {
  const result = await git(repo, ["config", "--local", "--unset-all", key]);
  if (result.status !== 0 && result.status !== KEY_NOT_SET) {
    throw new Error(`git config ${key}: ${result.stderr.trim()}`);
  }
}

async function canonical(path: string): Promise<string> {
  try {
    return await realpath(path);
  } catch {
    return resolve(path);
  }
}

// EN: A value of `core.hooksPath` is ours when it resolves, relative to the work tree root, to the tracked directory.
// RU: Значение `core.hooksPath` наше, если оно, отсчитываемое от корня рабочего дерева, указывает на отслеживаемый каталог.
async function isOurs(repo: Repository, value: string): Promise<boolean> {
  if (value === "") {
    return false;
  }
  const expected = await canonical(join(repo.root, HOOKS_DIR));
  return (await canonical(resolve(repo.root, value))) === expected;
}

// EN: Hook files that are missing or not executable in the tracked directory.
// RU: Файлы хуков, которых нет или которые не исполняемы, в отслеживаемом каталоге.
async function hookFileProblems(
  repo: Repository,
): Promise<{ missing: string[]; notExecutable: string[] }> {
  const missing: string[] = [];
  const notExecutable: string[] = [];
  for (const name of HOOK_NAMES) {
    const file = join(repo.root, HOOKS_DIR, name);
    try {
      if (!(await stat(file)).isFile()) {
        missing.push(name);
        continue;
      }
    } catch {
      missing.push(name);
      continue;
    }
    try {
      await access(file, constants.X_OK);
    } catch {
      notExecutable.push(name);
    }
  }
  return { missing, notExecutable };
}

async function repository(context: CommandContext): Promise<Repository> {
  return { root: await repositoryRoot(context), context };
}

async function runInstall(context: CommandContext): Promise<CommandOutcome> {
  return refusing(context, async () => {
    const repo = await repository(context);
    const current = await hooksPathSetting(repo);
    if (current !== null && !(await isOurs(repo, current.value))) {
      throw new RefusalError(
        `core.hooksPath is already set to "${current.value}" (${current.scope} scope); it is not changed, remove it or run its own uninstall first`,
      );
    }
    const files = await hookFileProblems(repo);
    if (files.missing.length > 0) {
      throw new RefusalError(
        `${HOOKS_DIR} does not contain the hook files: ${files.missing.join(", ")}`,
      );
    }
    if (current !== null && current.scope !== "local") {
      throw new RefusalError(
        `core.hooksPath already points to ${HOOKS_DIR} in the ${current.scope} scope; it is not changed`,
      );
    }
    const marked = await markerSet(repo);
    if (current === null) {
      await setLocal(repo, PATH_KEY, HOOKS_DIR);
    }
    if (!marked) {
      await setLocal(repo, MARKER_KEY, HOOKS_DIR);
    }
    const changed = current === null || !marked;
    return {
      result: { result: { changed, hooks_path: HOOKS_DIR } },
      text: changed
        ? `core.hooksPath set to ${HOOKS_DIR}`
        : `core.hooksPath is already ${HOOKS_DIR}`,
    };
  });
}

async function runUninstall(context: CommandContext): Promise<CommandOutcome> {
  return refusing(context, async () => {
    const repo = await repository(context);
    const current = await hooksPathSetting(repo);
    if (current === null) {
      const stale = await markerSet(repo);
      if (stale) {
        await unsetLocal(repo, MARKER_KEY);
      }
      return {
        result: { result: { changed: stale, hooks_path: null } },
        text: "nothing to uninstall: core.hooksPath is not set",
      };
    }
    if (!(await isOurs(repo, current.value))) {
      throw new RefusalError(
        `core.hooksPath is set to "${current.value}", not to ${HOOKS_DIR}; it is not changed`,
      );
    }
    if (current.scope !== "local") {
      throw new RefusalError(
        `core.hooksPath points to ${HOOKS_DIR} in the ${current.scope} scope; it is not changed, remove it there`,
      );
    }
    await unsetLocal(repo, PATH_KEY);
    await unsetLocal(repo, MARKER_KEY);
    return {
      result: { result: { changed: true, hooks_path: null } },
      text: `core.hooksPath removed (was ${current.value})`,
    };
  });
}

interface Status {
  readonly state: State;
  readonly problems: string[];
}

async function stateOf(
  repo: Repository,
  current: Setting | null,
): Promise<Status> {
  const marked = await markerSet(repo);
  if (current === null) {
    return marked
      ? {
          state: "missing",
          problems: [
            `core.hooksPath is not set although the hooks were installed (${MARKER_KEY} is set); run aidlc-git hooks install`,
          ],
        }
      : { state: "not-installed", problems: [] };
  }
  if (!(await isOurs(repo, current.value))) {
    return marked
      ? {
          state: "changed",
          problems: [
            `core.hooksPath is "${current.value}", not ${HOOKS_DIR}; the hooks installed here are not active`,
          ],
        }
      : { state: "foreign", problems: [] };
  }
  const files = await hookFileProblems(repo);
  const problems = [
    ...files.missing.map((name) => `${HOOKS_DIR}/${name} is missing`),
    ...files.notExecutable.map(
      (name) => `${HOOKS_DIR}/${name} is not executable`,
    ),
  ];
  return problems.length > 0
    ? { state: "incomplete", problems }
    : { state: "installed", problems: [] };
}

async function runStatus(context: CommandContext): Promise<CommandOutcome> {
  return refusing(context, async () => {
    const repo = await repository(context);
    const current = await hooksPathSetting(repo);
    const { state, problems } = await stateOf(repo, current);
    const result = {
      state,
      hooks_path: current?.value ?? null,
      expected: HOOKS_DIR,
      problems,
    };
    const text = [`state: ${state}`, ...problems].join("\n");
    const broken =
      state === "changed" || state === "missing" || state === "incomplete";
    return {
      exitCode: broken ? GIT_EXIT.REFUSED : GIT_EXIT.OK,
      result: { result },
      text,
    };
  });
}

/**
 * EN: Command `hooks` with the subcommands `install`, `uninstall` and `status`.
 * RU: Команда `hooks` с подкомандами `install`, `uninstall` и `status`.
 */
export function createHooksCommand(): CommandSpec {
  return {
    name: "hooks",
    summary: "Install, remove and inspect the repository git hooks",
    subcommands: [
      {
        name: "install",
        summary: "Set core.hooksPath to the tracked hooks directory",
        run: runInstall,
      },
      {
        name: "uninstall",
        summary: "Remove core.hooksPath when it points to the tracked hooks",
        run: runUninstall,
      },
      {
        name: "status",
        summary: "Report the state of the hooks installation",
        run: runStatus,
      },
    ],
  };
}
