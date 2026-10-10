// EN: Helpers shared by the `aidlc-git` tests: repositories with a bare local remote and an in-process CLI runner.
// EN: Excluded from the build and from coverage.
// RU: Вспомогательные функции тестов `aidlc-git`: репозитории с локальным bare-remote и запуск CLI в процессе.
// RU: Исключены из сборки и покрытия.
import { join } from "node:path";
import { runCli, type CliIo } from "../shared/cli.js";
import {
  gitSync,
  gitTestEnv,
  makeRepo,
  makeTempDir,
} from "../shared/test-helpers.js";
import { gitCliSpec } from "./cli.js";

export const INTENT_ID = "alpha-1a2b3c4d";

export interface CliRun {
  readonly code: number;
  readonly out: string;
  readonly err: string;
}

/**
 * EN: Runs `aidlc-git` in process with `cwd` and the isolated git environment.
 * RU: Запускает `aidlc-git` в процессе с `cwd` и изолированным окружением git.
 */
export async function runGitCli(
  cwd: string,
  argv: readonly string[],
  env: NodeJS.ProcessEnv = {},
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
  const code = await runCli(gitCliSpec, argv, io);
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
