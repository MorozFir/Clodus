// EN: Helpers shared by the `aidlc-git` tests: repositories with a bare local remote and an in-process CLI runner.
// EN: Excluded from the build and from coverage.
// RU: Вспомогательные функции тестов `aidlc-git`: репозитории с локальным bare-remote и запуск CLI в процессе.
// RU: Исключены из сборки и покрытия.
import {
  chmodSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { runCli, type CliIo } from "../shared/cli.js";
import { FrontmatterDocument } from "../shared/frontmatter.js";
import {
  gitSync,
  gitTestEnv,
  makeRepo,
  makeTempDir,
  writeFiles,
} from "../shared/test-helpers.js";
import { createGitCli, type GitCliDeps } from "./cli.js";
import { FakeOrca } from "./worktree/test-helpers.js";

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

// ---------------------------------------------------------------------------------------------------------------------
// EN: Fixture of the commit, integrate and status tests: a topic worktree, a bolt worktree and an inception worktree of
// EN: one intent, all registered in `git worktree list`, with the artifacts of the intent committed on `origin/dev`.
// RU: Фикстура тестов commit, integrate и status: worktree topic, worktree болта и worktree inception одного интента,
// RU: все зарегистрированы в `git worktree list`, артефакты интента закоммичены в `origin/dev`.
// ---------------------------------------------------------------------------------------------------------------------

export const UNIT = "core";
export const BOLT_ID = "core-work-1a2b3c4d";
export const TOPIC = "feature/demo";
export const NOW = "2026-10-10T12:00:00Z";
export const fixedClock = (): Date => new Date(NOW);

export const WORK_BRANCH = `${TOPIC}--construction--core-work--${INTENT_ID}`;
export const INCEPTION_BRANCH = `${TOPIC}--inception--${INTENT_ID}`;
export const OPERATIONS_BRANCH = `${TOPIC}--operations--${INTENT_ID}`;

export const REQUIREMENTS_PATH = `memory-bank/intents/${INTENT_ID}/requirements.md`;
export const BOLT_PATH = `memory-bank/bolts/${BOLT_ID}/bolt.md`;
export const LOG_PATH = `memory-bank/intents/${INTENT_ID}/units/${UNIT}/construction-log.md`;
export const INCEPTION_LOG_PATH = `memory-bank/intents/${INTENT_ID}/inception-log.md`;

/**
 * EN: Frontmatter lines of a `git:` block; a null value is written as `null`.
 * RU: Строки блока `git:` во frontmatter; значение null записывается как `null`.
 */
function blockLines(git: Record<string, string | null>): string[] {
  return [
    "git:",
    ...Object.entries(git).map(
      ([key, value]) =>
        `  ${key}: ${value === null ? "null" : JSON.stringify(value)}`,
    ),
  ];
}

/**
 * EN: Text of a `bolt.md` of the fixture with an optional `git:` block.
 * RU: Текст `bolt.md` фикстуры с необязательным блоком `git:`.
 */
export function boltMd(
  git?: Record<string, string | null>,
  options: {
    intent?: string;
    id?: string;
    ownedPaths?: readonly string[];
  } = {},
): string {
  const id = options.id ?? BOLT_ID;
  return [
    "---",
    `id: ${id}`,
    `unit: ${UNIT}`,
    `intent: ${options.intent ?? INTENT_ID}`,
    "type: tdd-verified-construction-bolt",
    "status: in-progress",
    "owned_paths:",
    ...(options.ownedPaths ?? ["integrations/x/src/**"]).map(
      (entry) => `  - ${JSON.stringify(entry)}`,
    ),
    ...(git === undefined ? [] : blockLines(git)),
    "---",
    "",
    `# Bolt ${id}`,
    "",
  ].join("\n");
}

/**
 * EN: Text of the `requirements.md` of the fixture intent with its `git:` block.
 * RU: Текст `requirements.md` интента фикстуры с блоком `git:`.
 */
export function requirementsMd(git: Record<string, string | null>): string {
  return [
    "---",
    `intent: ${INTENT_ID}`,
    "phase: construction",
    ...blockLines(git),
    "---",
    "",
    "# Requirements",
    "",
  ].join("\n");
}

export interface WorkEnvOptions {
  /** EN: Provider that is configured and recorded for the worktrees; `git` by default. RU: Провайдер в конфигурации и записях worktree; по умолчанию `git`. */
  readonly provider?: "git" | "orca";
  /** EN: Provider named by `worktree_provider` when it differs from the recorded one. RU: Провайдер в `worktree_provider`, если он отличается от записанного. */
  readonly configProvider?: "git" | "orca";
  /** EN: Lines added to `memory-bank/git.yaml`. RU: Строки, добавляемые в `memory-bank/git.yaml`. */
  readonly configExtra?: readonly string[];
  /** EN: State of the `git:` block of the bolt in its worktree; `committed` by default. RU: Состояние блока `git:` болта в его worktree; по умолчанию `committed`. */
  readonly block?: "committed" | "uncommitted" | "none";
  /** EN: Commit files on the bolt and inception branches; true by default. RU: Коммитить файлы в ветках болта и inception; по умолчанию true. */
  readonly changes?: boolean;
  /** EN: Make the construction log of the unit a tracked symbolic link. RU: Сделать журнал construction модуля отслеживаемой символической ссылкой. */
  readonly logSymlink?: boolean;
  /** EN: Additional files of the base commit. RU: Дополнительные файлы базового коммита. */
  readonly files?: Record<string, string>;
}

export interface WorkEnv {
  readonly repo: string;
  readonly bare: string;
  /** EN: Directory of the worktrees of the git provider. RU: Каталог worktree провайдера git. */
  readonly root: string;
  readonly orca: FakeOrca;
  readonly deps: GitCliDeps;
  readonly provider: "git" | "orca";
  readonly topicDir: string;
  readonly workDir: string;
  readonly inceptionDir: string;
  /** EN: Commit of `origin/dev`. RU: Коммит `origin/dev`. */
  readonly base: string;
  /** EN: Tip of the topic branch before any integration. RU: Вершина ветки topic до любой интеграции. */
  readonly preMerge: string;
  /** EN: Tip of the bolt branch. RU: Вершина ветки болта. */
  readonly workTip: string;
  /** EN: Tip of the inception branch. RU: Вершина ветки inception. */
  readonly inceptionTip: string;
}

/**
 * EN: Stages everything in `dir`, commits and returns the new `HEAD`.
 * RU: Индексирует все в `dir`, коммитит и возвращает новый `HEAD`.
 */
export function commitAll(dir: string, message: string): string {
  gitSync(dir, "add", "-A");
  gitSync(dir, "commit", "-q", "-m", message);
  return gitSync(dir, "rev-parse", "HEAD");
}

/**
 * EN: Full id of `HEAD` of a work tree.
 * RU: Полный id `HEAD` рабочего дерева.
 */
export function headOf(dir: string): string {
  return gitSync(dir, "rev-parse", "HEAD");
}

/**
 * EN: `git status --porcelain` of a work tree, with untracked files.
 * RU: `git status --porcelain` рабочего дерева, включая неотслеживаемые файлы.
 */
export function porcelain(dir: string): string {
  const result = spawnSync(
    "git",
    ["status", "--porcelain", "--untracked-files=all"],
    { cwd: dir, encoding: "utf8", env: gitTestEnv() },
  );
  if (result.status !== 0) {
    throw new Error(`git status failed: ${result.stderr}`);
  }
  return result.stdout.replace(/\n$/, "");
}

/**
 * EN: The `git:` block of the frontmatter of a file as a plain map.
 * RU: Блок `git:` во frontmatter файла в виде обычного отображения.
 */
export function gitBlockOf(file: string): Record<string, unknown> {
  const git = FrontmatterDocument.parse(readFileSync(file)).get("git");
  return (git ?? {}) as Record<string, unknown>;
}

/**
 * EN: Installs an executable hook in the hooks directory that all worktrees of the repository share, and points
 * EN: `core.hooksPath` at it so that a user-level configuration cannot redirect the hooks.
 * RU: Устанавливает исполняемый хук в каталог хуков, общий для всех worktree репозитория, и направляет на него
 * RU: `core.hooksPath`, чтобы пользовательская конфигурация не могла перенаправить хуки.
 */
export function installHook(repo: string, name: string, script: string): void {
  const common = resolve(repo, gitSync(repo, "rev-parse", "--git-common-dir"));
  const hooks = join(common, "hooks");
  mkdirSync(hooks, { recursive: true });
  const file = join(hooks, name);
  writeFileSync(file, `#!/bin/sh\n${script}\n`);
  chmodSync(file, 0o755);
  gitSync(repo, "config", "core.hooksPath", hooks);
}

/**
 * EN: Builds the fixture: the intent `alpha-1a2b3c4d`, the topic branch `feature/demo`, the bolt `core-work-1a2b3c4d` of
 * EN: the unit `core` and the inception stage, each in its own worktree; `origin/dev` holds the artifacts.
 * RU: Строит фикстуру: интент `alpha-1a2b3c4d`, ветка topic `feature/demo`, болт `core-work-1a2b3c4d` модуля `core` и
 * RU: стадия inception, каждый в своем worktree; `origin/dev` содержит артефакты.
 */
export function makeWorkEnv(options: WorkEnvOptions = {}): WorkEnv {
  const provider = options.provider ?? "git";
  const root = makeRealTempDir("aidlc-wtroot-");
  const orcaRoot = makeRealTempDir("aidlc-orca-");
  const topicDir = join(root, "feature-demo");
  const inceptionDir = join(root, `feature-demo--inception--${INTENT_ID}`);
  const workDir = join(
    root,
    `feature-demo--construction--core-work--${INTENT_ID}`,
  );
  const { repo, bare } = makeRepoWithRemote({
    "memory-bank/git.yaml": [
      "schema: aidlc-git/v1",
      `worktree_provider: ${options.configProvider ?? provider}`,
      `worktree_root: ${JSON.stringify(root)}`,
      ...(options.configExtra ?? []),
      "",
    ].join("\n"),
    [REQUIREMENTS_PATH]: requirementsMd({
      topic_branch: TOPIC,
      base_branch: "dev",
      topic_worktree: topicDir,
      inception_branch: INCEPTION_BRANCH,
      inception_worktree: inceptionDir,
      operations_branch: null,
      provider,
    }),
    [BOLT_PATH]: boltMd(),
    [LOG_PATH]: "# Construction Log\n",
    "shared.txt": "base\n",
    ...options.files,
  });
  gitSync(repo, "config", "user.name", "Test");
  gitSync(repo, "config", "user.email", "test@example.invalid");
  if (options.logSymlink === true) {
    rmSync(join(repo, LOG_PATH));
    symlinkSync("missing-log-target.md", join(repo, LOG_PATH));
    commitAll(repo, "replace the construction log by a symbolic link");
    gitSync(repo, "push", "-q", "origin", "main:dev");
    gitSync(repo, "fetch", "-q", "origin");
  }
  const base = gitSync(repo, "rev-parse", "origin/dev");
  gitSync(repo, "worktree", "add", "-q", "-b", TOPIC, topicDir, "origin/dev");
  gitSync(
    repo,
    "worktree",
    "add",
    "-q",
    "-b",
    INCEPTION_BRANCH,
    inceptionDir,
    TOPIC,
  );
  gitSync(repo, "worktree", "add", "-q", "-b", WORK_BRANCH, workDir, TOPIC);
  const preMerge = headOf(topicDir);
  const block = options.block ?? "committed";
  const writeBlock = (): void => {
    writeFileSync(
      join(workDir, BOLT_PATH),
      boltMd({
        provider,
        branch: WORK_BRANCH,
        worktree: workDir,
        base_commit: base,
        integrated_commit: null,
      }),
    );
  };
  if (options.changes !== false) {
    writeFiles(workDir, {
      "integrations/x/src/a.ts": "export const a = 1;\n",
      "docs/en/a.md": "# A\n",
    });
    writeFiles(inceptionDir, {
      [`memory-bank/intents/${INTENT_ID}/stories/s1.md`]: "# Story 1\n",
    });
    commitAll(inceptionDir, "inception work");
  }
  if (block === "committed") {
    writeBlock();
  }
  if (options.changes !== false || block === "committed") {
    commitAll(workDir, "bolt work");
  }
  if (block === "uncommitted") {
    writeBlock();
  }
  const orca = new FakeOrca({ repo, root: orcaRoot });
  return {
    repo,
    bare,
    root,
    orca,
    deps: { orca, now: fixedClock },
    provider,
    topicDir,
    workDir,
    inceptionDir,
    base,
    preMerge,
    workTip: headOf(workDir),
    inceptionTip: headOf(inceptionDir),
  };
}

/**
 * EN: Raw message of a commit, byte for byte (the text after the header of `git cat-file commit`).
 * RU: Исходное сообщение коммита байт в байт (текст после заголовка `git cat-file commit`).
 */
export function commitMessage(dir: string, revision = "HEAD"): string {
  const result = spawnSync("git", ["cat-file", "commit", revision], {
    cwd: dir,
    encoding: "utf8",
    env: gitTestEnv(),
  });
  if (result.status !== 0) {
    throw new Error(`git cat-file commit ${revision} failed: ${result.stderr}`);
  }
  const cut = result.stdout.indexOf("\n\n");
  return cut === -1 ? "" : result.stdout.slice(cut + 2);
}
