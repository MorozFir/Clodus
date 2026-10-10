// EN: Helpers shared by the `aidlc-git` tests: repositories with a bare local remote and an in-process CLI runner.
// EN: Excluded from the build and from coverage.
// RU: Вспомогательные функции тестов `aidlc-git`: репозитории с локальным bare-remote и запуск CLI в процессе.
// RU: Исключены из сборки и покрытия.
import { realpathSync } from "node:fs";
import { join } from "node:path";
import { runCli, type CliIo } from "../shared/cli.js";
import {
  gitSync,
  gitTestEnv,
  makeRepo,
  makeTempDir,
  writeFiles,
} from "../shared/test-helpers.js";
import { createGitCli, type GitCliDeps } from "./cli.js";

export const INTENT_ID = "alpha-1a2b3c4d";

export interface CliRun {
  readonly code: number;
  readonly out: string;
  readonly err: string;
}

/**
 * EN: Runs `aidlc-git` in process with `cwd` and the isolated git environment; `deps` injects the Orca client and the clock.
 * RU: Запускает `aidlc-git` в процессе с `cwd` и изолированным окружением git; `deps` подставляет клиент Orca и часы.
 */
export async function runGitCli(
  cwd: string,
  argv: readonly string[],
  env: NodeJS.ProcessEnv = {},
  deps: GitCliDeps = {},
): Promise<CliRun> {
  let out = "";
  let err = "";
  const io: CliIo = {
    stdout: (text) => {
      out += text;
    },
    stderr: (text) => {
      err += text;
    },
    env: { ...gitTestEnv(), ...env },
    cwd,
  };
  const code = await runCli(createGitCli(deps), argv, io);
  return { code, out, err };
}

/**
 * EN: Parses stdout that must hold exactly one JSON object.
 * RU: Разбирает stdout, который должен содержать ровно один JSON-объект.
 */
export function parseSingleJson(out: string): Record<string, unknown> {
  const lines = out.trim().split("\n");
  if (lines.length !== 1) {
    throw new Error(
      `expected one JSON line on stdout, got ${String(lines.length)}`,
    );
  }
  return JSON.parse(lines[0] ?? "") as Record<string, unknown>;
}

export interface RemoteRepo {
  /** EN: Work tree of the repository under test. RU: Рабочее дерево проверяемого репозитория. */
  readonly repo: string;
  /** EN: Bare repository registered as `origin`. RU: Bare-репозиторий, зарегистрированный как `origin`. */
  readonly bare: string;
}

/**
 * EN: Creates a repository with `files` on `main` and a bare `origin` that holds the base branch `dev`.
 * RU: Создает репозиторий с `files` на `main` и bare-репозиторий `origin` с базовой веткой `dev`.
 */
export function makeRepoWithRemote(
  files: Record<string, string> = {},
): RemoteRepo {
  const bare = makeTempDir("aidlc-bare-");
  gitSync(bare, "init", "-q", "--bare", "-b", "main");
  const repo = makeRepo(files);
  gitSync(repo, "remote", "add", "origin", bare);
  gitSync(repo, "push", "-q", "origin", "main:dev");
  gitSync(repo, "fetch", "-q", "origin");
  return { repo, bare };
}

/**
 * EN: Pushes a commit with `files` to `branch` of the bare repository from a separate clone-less repository,
 * EN: so the repository under test sees it only after a fetch.
 * RU: Публикует коммит с `files` в ветку `branch` bare-репозитория из отдельного репозитория,
 * RU: поэтому проверяемый репозиторий видит его только после fetch.
 */
export function pushToRemote(
  bare: string,
  branch: string,
  files: Record<string, string>,
): void {
  const other = makeRepo(files);
  gitSync(other, "push", "-q", "--force", bare, `main:${branch}`);
}

/**
 * EN: Points `origin` to a path that does not exist, so `git fetch` fails without network.
 * RU: Направляет `origin` на несуществующий путь, чтобы `git fetch` завершался ошибкой без сети.
 */
export function breakRemote(repo: string): void {
  gitSync(
    repo,
    "remote",
    "set-url",
    "origin",
    join(makeTempDir("aidlc-gone-"), "missing.git"),
  );
}

/**
 * EN: Text of `requirements.md` of an intent with its `intent` frontmatter key.
 * RU: Текст `requirements.md` интента с ключом frontmatter `intent`.
 */
export function requirementsFor(intent: string): string {
  return `---\nintent: ${intent}\nphase: inception\nstatus: draft\n---\n\n# Requirements: ${intent}\n`;
}

/**
 * EN: Adds a commit with `files` to `branch` of the bare repository through a temporary clone, so the branch
 * EN: descends from its previous tip; the repository under test sees it only after a fetch.
 * RU: Добавляет в ветку `branch` bare-репозитория коммит с `files` через временный клон, поэтому ветка
 * RU: наследуется от прежней вершины; проверяемый репозиторий видит его только после fetch.
 */
export function advanceRemote(
  bare: string,
  branch: string,
  files: Record<string, string>,
): string {
  const clone = makeTempDir("aidlc-clone-");
  gitSync(clone, "clone", "-q", bare, ".");
  gitSync(clone, "checkout", "-q", branch);
  writeFiles(clone, files);
  gitSync(clone, "add", "-A");
  gitSync(clone, "commit", "-q", "-m", "advance");
  gitSync(clone, "push", "-q", "origin", branch);
  return gitSync(clone, "rev-parse", "HEAD");
}

/**
 * EN: Temporary directory with a resolved path, usable as `worktree_root` and comparable with git output.
 * RU: Временный каталог с разрешенным путем: годится как `worktree_root` и сравним с выводом git.
 */
export function makeRealTempDir(prefix: string): string {
  return realpathSync(makeTempDir(prefix));
}

/**
 * EN: Names of the local branches, sorted.
 * RU: Имена локальных веток в отсортированном виде.
 */
export function localBranches(repo: string): string[] {
  return gitSync(
    repo,
    "for-each-ref",
    "--format=%(refname:short)",
    "refs/heads",
  )
    .split("\n")
    .filter((line) => line !== "")
    .sort();
}

export interface WorktreeInfo {
  readonly path: string;
  readonly branch: string | null;
}

/**
 * EN: Worktrees of the repository (`git worktree list --porcelain`).
 * RU: Worktree репозитория (`git worktree list --porcelain`).
 */
export function worktreeList(repo: string): WorktreeInfo[] {
  const result: WorktreeInfo[] = [];
  for (const block of gitSync(repo, "worktree", "list", "--porcelain").split(
    "\n\n",
  )) {
    let path = "";
    let branch: string | null = null;
    for (const line of block.split("\n")) {
      if (line.startsWith("worktree ")) {
        path = line.slice("worktree ".length);
      } else if (line.startsWith("branch refs/heads/")) {
        branch = line.slice("branch refs/heads/".length);
      }
    }
    if (path !== "") {
      result.push({ path, branch });
    }
  }
  return result;
}

/**
 * EN: Path of the worktree that has `branch` checked out; undefined when there is none.
 * RU: Путь worktree, в котором выбрана `branch`; undefined, если такого нет.
 */
export function worktreeOf(repo: string, branch: string): string | undefined {
  return worktreeList(repo).find((entry) => entry.branch === branch)?.path;
}

/**
 * EN: True when the local branch exists.
 * RU: Истина, если локальная ветка существует.
 */
export function hasBranch(repo: string, branch: string): boolean {
  try {
    gitSync(repo, "rev-parse", "--verify", "--quiet", `refs/heads/${branch}`);
    return true;
  } catch {
    return false;
  }
}

export interface EventRow {
  readonly timestamp: string;
  readonly event: string;
  readonly branch: string;
  readonly worktree: string;
  readonly commit: string;
}

/**
 * EN: Rows of the git events table of a log file; empty when the table is absent.
 * RU: Строки таблицы событий git файла журнала; пусто, если таблицы нет.
 */
export function eventRows(text: string): EventRow[] {
  const lines = text.split("\n");
  const header = lines.findIndex((line) =>
    /^\|\s*Timestamp\s*\|\s*Event\s*\|\s*Branch\s*\|\s*Worktree\s*\|\s*Commit\s*\|\s*$/.test(
      line,
    ),
  );
  if (header === -1) {
    return [];
  }
  const rows: EventRow[] = [];
  for (const line of lines.slice(header + 2)) {
    if (!line.startsWith("|")) {
      break;
    }
    const cells = line
      .slice(1, line.lastIndexOf("|"))
      .split("|")
      .map((cell) => cell.trim());
    rows.push({
      timestamp: cells[0] ?? "",
      event: cells[1] ?? "",
      branch: cells[2] ?? "",
      worktree: cells[3] ?? "",
      commit: cells[4] ?? "",
    });
  }
  return rows;
}
