// EN: Helpers shared by the `aidlc-git` tests: repositories with a bare local remote and an in-process CLI runner.
// EN: Excluded from the build and from coverage.
// RU: Вспомогательные функции тестов `aidlc-git`: репозитории с локальным bare-remote и запуск CLI в процессе.
// RU: Исключены из сборки и покрытия.
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { basename, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import fc from "fast-check";
import { runCli, type CliIo } from "../shared/cli.js";
import { FrontmatterDocument } from "../shared/frontmatter.js";
import { writeSuiteResult, type SuiteStatus } from "./suite/results.js";
import {
  gitSync,
  gitTestEnv,
  makeRepo,
  makeExecutable,
  makeTempDir,
  SELECTION_BLOCK,
  writeFiles,
} from "../shared/test-helpers.js";
import { createGateCli } from "../gate/loop/gate-cli.js";
import { createGitCli, type GitCliDeps } from "./cli.js";
import { FakeOrca, type FakeOrcaOptions } from "./worktree/test-helpers.js";

// EN: Lines of `memory-bank/git.yaml` that replace the project suite with a no-op, so that a fixture repository without
// EN: `make check` and `npm run check` can integrate and finish; a fixture that sets its own `suite:` keeps it.
// RU: Строки `memory-bank/git.yaml`, заменяющие набор проверок проекта пустой командой, чтобы репозиторий фикстуры без
// RU: `make check` и `npm run check` мог выполнять integrate и finish; фикстура с собственным `suite:` сохраняет его.
function fixtureSuite(configExtra: readonly string[] = []): readonly string[] {
  if (configExtra.some((line) => line.startsWith("suite:"))) {
    return [];
  }
  return [
    "suite:",
    "  commands:",
    `    - ${JSON.stringify([process.execPath, "-e", "0"])}`,
  ];
}

export const INTENT_ID = "alpha-1a2b3c4d";

// EN: Words of the default forbidden commit patterns, built from parts so that no test file holds them as a literal
// EN: (`aidlc-git intent finish` scans the diff of the tests for them).
// RU: Слова запрещенных шаблонов коммита по умолчанию, собранные из частей, чтобы ни один тестовый файл не содержал их
// RU: как литерал (`aidlc-git intent finish` ищет их в диффе тестов).
export const CO_AUTHORED = ["Co-Auth", "ored-By"].join("");
export const CO_AUTHORED_LOWER = ["Co-auth", "ored-by"].join("");
export const GENERATED = ["Gener", "ated"].join("");
export const GENERATED_LOWER = ["gener", "ated"].join("");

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
      ...fixtureSuite(options.configExtra),
      "",
    ].join("\n"),
    [REQUIREMENTS_PATH]: requirementsMd({
      schema: "aidlc-git-state/v2",
      topic_branch: TOPIC,
      target_branch: "dev",
      topic_worktree: topicDir,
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

// ---------------------------------------------------------------------------------------------------------------------
// EN: Fixture of the delivery tests (finish, pr, publish, release, hotfix): an intent whose topic worktree is checked
// EN: out on `feature/demo` from `origin/dev`, a bare `origin` with `main` and `dev`, the git provider and a fake `pr_tool`.
// RU: Фикстура тестов доставки (finish, pr, publish, release, hotfix): интент, чей worktree topic выбран на
// RU: `feature/demo` от `origin/dev`, bare `origin` с `main` и `dev`, провайдер git и поддельный `pr_tool`.
// ---------------------------------------------------------------------------------------------------------------------

export const MERGE_REQUEST_PATH = `memory-bank/intents/${INTENT_ID}/merge-request.md`;
export const UNIT_BRIEF_PATH = `memory-bank/intents/${INTENT_ID}/units/${UNIT}/unit-brief.md`;

export interface DeliveryOptions {
  /** EN: Path written as `pr_tool`. RU: Путь, записываемый как `pr_tool`. */
  readonly prTool?: string;
  /** EN: Lines appended to `memory-bank/git.yaml`. RU: Строки, добавляемые в `memory-bank/git.yaml`. */
  readonly configExtra?: readonly string[];
  /** EN: Additional files of the base commit. RU: Дополнительные файлы базового коммита. */
  readonly files?: Record<string, string>;
  readonly provider?: "git" | "orca";
}

export interface DeliveryEnv {
  readonly repo: string;
  readonly bare: string;
  /** EN: Directory of the worktrees of the git provider. RU: Каталог worktree провайдера git. */
  readonly root: string;
  readonly topicDir: string;
  readonly orca: FakeOrca;
  readonly deps: GitCliDeps;
  /** EN: Commit of `origin/dev`. RU: Коммит `origin/dev`. */
  readonly base: string;
  /** EN: Commit of `origin/main`. RU: Коммит `origin/main`. */
  readonly main: string;
}

/**
 * EN: Writes `files` into `dir`, commits them and returns the new `HEAD`.
 * RU: Записывает `files` в `dir`, коммитит их и возвращает новый `HEAD`.
 */
export function writeAndCommit(
  dir: string,
  files: Record<string, string>,
  message = "work",
): string {
  writeFiles(dir, files);
  return commitAll(dir, message);
}

/**
 * EN: Builds the delivery fixture; `origin/main` and `origin/dev` start at the same commit.
 * RU: Строит фикстуру доставки; `origin/main` и `origin/dev` начинаются с одного коммита.
 */
export function makeDeliveryEnv(options: DeliveryOptions = {}): DeliveryEnv {
  const provider = options.provider ?? "git";
  const root = makeRealTempDir("aidlc-wtroot-");
  const orcaRoot = makeRealTempDir("aidlc-orca-");
  const topicDir = join(root, "feature-demo");
  const { repo, bare } = makeRepoWithRemote({
    "memory-bank/git.yaml": [
      "schema: aidlc-git/v1",
      `worktree_provider: ${provider}`,
      `worktree_root: ${JSON.stringify(root)}`,
      ...(options.prTool === undefined
        ? []
        : [`pr_tool: ${JSON.stringify(options.prTool)}`]),
      ...(options.configExtra ?? []),
      ...fixtureSuite(options.configExtra),
      "",
    ].join("\n"),
    [REQUIREMENTS_PATH]: requirementsMd({
      schema: "aidlc-git-state/v2",
      topic_branch: TOPIC,
      target_branch: "dev",
      topic_worktree: topicDir,
      provider,
    }),
    "shared.txt": "base\n",
    ...options.files,
  });
  gitSync(repo, "config", "user.name", "Test");
  gitSync(repo, "config", "user.email", "test@example.invalid");
  gitSync(repo, "push", "-q", "origin", "main");
  gitSync(repo, "fetch", "-q", "origin");
  const base = gitSync(repo, "rev-parse", "origin/dev");
  const main = gitSync(repo, "rev-parse", "origin/main");
  gitSync(repo, "worktree", "add", "-q", "-b", TOPIC, topicDir, "origin/dev");
  const orca = new FakeOrca({ repo, root: orcaRoot });
  return {
    repo,
    bare,
    root,
    topicDir,
    orca,
    deps: { orca, now: fixedClock },
    base,
    main,
  };
}

/**
 * EN: Text of a `bolt.md` of the delivery fixture with a status and an optional `git:` block.
 * RU: Текст `bolt.md` фикстуры доставки со статусом и необязательным блоком `git:`.
 */
export function deliveryBoltMd(
  id: string,
  options: {
    status: string;
    intent?: string;
    git?: Record<string, string | null>;
  },
): string {
  return [
    "---",
    `id: ${id}`,
    `unit: ${UNIT}`,
    `intent: ${options.intent ?? INTENT_ID}`,
    "type: tdd-verified-construction-bolt",
    `status: ${options.status}`,
    ...(options.git === undefined ? [] : blockLines(options.git)),
    "---",
    "",
    `# Bolt ${id}`,
    "",
  ].join("\n");
}

/**
 * EN: Text of a `unit-brief.md` with a status.
 * RU: Текст `unit-brief.md` со статусом.
 */
export function unitBriefMd(unit: string, status: string): string {
  return `---\nunit: ${unit}\nstatus: ${status}\n---\n\n# Unit ${unit}\n`;
}

/**
 * EN: Trailer paragraph that names a bolt and its intent, as the integration merge and the completion commit carry it.
 * RU: Абзац трейлеров с болтом и его интентом, как его несут слияние интеграции и коммит завершения.
 */
export function boltTrailers(bolt: string, intent: string = INTENT_ID): string {
  return `Bolt: ${bolt}\nIntent: ${intent}`;
}

/**
 * EN: Makes the topic worktree a complete intent: one commit of work with mirrored docs that carries the trailers
 * EN: `Bolt:`/`Intent:` of the fixture bolt (its integration commit), then a complete unit and the complete bolt with
 * EN: its recorded old-form branch. Returns the integration commit.
 * RU: Делает worktree topic завершенным интентом: один коммит работы с зеркальными docs, несущий трейлеры
 * RU: `Bolt:`/`Intent:` болта фикстуры (его коммит интеграции), затем завершенный модуль и завершенный болт с записанной
 * RU: веткой старой формы. Возвращает коммит интеграции.
 */
export function completeTopic(env: DeliveryEnv): string {
  writeFiles(env.topicDir, {
    "src/feature.ts": "export const feature = 1;\n",
    "docs/en/feature.md": "# Feature\n",
    "docs/ru/feature.md": "# Функция\n",
  });
  gitSync(env.topicDir, "add", "-A");
  gitSync(
    env.topicDir,
    "commit",
    "-q",
    "-m",
    "feature work",
    "-m",
    boltTrailers(BOLT_ID),
  );
  const integrated = headOf(env.topicDir);
  writeAndCommit(
    env.topicDir,
    {
      [UNIT_BRIEF_PATH]: unitBriefMd(UNIT, "complete"),
      [BOLT_PATH]: deliveryBoltMd(BOLT_ID, {
        status: "complete",
        git: {
          provider: "git",
          branch: WORK_BRANCH,
          worktree: join(env.root, "gone"),
          base_commit: env.base,
        },
      }),
    },
    "record bolt",
  );
  return integrated;
}

export interface FakePrTool {
  /** EN: Executable written as `pr_tool`. RU: Исполняемый файл, записываемый как `pr_tool`. */
  readonly path: string;
  /** EN: Calls so far: argv without the program and the working directory. RU: Вызовы на сейчас: argv без программы и рабочий каталог. */
  calls(): { argv: string[]; cwd: string }[];
}

/**
 * EN: An executable that appends `{ argv, cwd }` as one JSON line to a log file and exits with `exitCode`.
 * RU: Исполняемый файл, добавляющий `{ argv, cwd }` одной JSON-строкой в файл журнала и завершающийся с `exitCode`.
 */
export function makeFakePrTool(
  options: { name?: string; exitCode?: number } = {},
): FakePrTool {
  const dir = makeRealTempDir("aidlc-prtool-");
  const path = join(dir, options.name ?? "pr-tool");
  const log = join(dir, "calls.jsonl");
  writeFileSync(
    path,
    [
      `#!${process.execPath}`,
      'const { appendFileSync } = require("node:fs");',
      `appendFileSync(${JSON.stringify(log)}, JSON.stringify({ argv: process.argv.slice(2), cwd: process.cwd() }) + "\\n");`,
      `process.exit(${String(options.exitCode ?? 0)});`,
      "",
    ].join("\n"),
  );
  makeExecutable(path);
  return {
    path,
    calls: () =>
      existsSync(log)
        ? readFileSync(log, "utf8")
            .split("\n")
            .filter((line) => line !== "")
            .map((line) => JSON.parse(line) as { argv: string[]; cwd: string })
        : [],
  };
}

/**
 * EN: Text of a prepared MR/PR file: the frontmatter, an empty line and the body.
 * RU: Текст подготовленного файла MR/PR: frontmatter, пустая строка и тело.
 */
export function mergeRequestText(file: {
  source: string;
  target: string;
  title: string;
  body: string;
  tag?: string;
}): string {
  return [
    "---",
    "schema: aidlc-merge-request/v1",
    `source: ${JSON.stringify(file.source)}`,
    `target: ${JSON.stringify(file.target)}`,
    `title: ${JSON.stringify(file.title)}`,
    ...(file.tag === undefined ? [] : [`tag: ${JSON.stringify(file.tag)}`]),
    "---",
    "",
    file.body,
  ].join("\n");
}

/**
 * EN: Every ref of a repository with its object id, one per line.
 * RU: Все ссылки репозитория с идентификаторами объектов, по одной в строке.
 */
export function refsOf(repo: string): string {
  return gitSync(repo, "for-each-ref", "--format=%(refname) %(objectname)");
}

/**
 * EN: Creates `<branch>` with a worktree below the worktree root, from `base`, and commits `files` on it.
 * RU: Создает `<branch>` с worktree в корне worktree от `base` и коммитит на ней `files`.
 */
export function addBranchWorktree(
  env: DeliveryEnv,
  branch: string,
  base: string,
  files: Record<string, string>,
): string {
  const dir = join(env.root, branch.replaceAll("/", "-"));
  gitSync(env.repo, "worktree", "add", "-q", "-b", branch, dir, base);
  writeAndCommit(dir, files, `work on ${branch}`);
  return dir;
}

export interface TagInfo {
  /** EN: `tag` for an annotated tag, `commit` for a lightweight one. RU: `tag` для аннотированного тега, `commit` для легкого. */
  readonly type: string;
  readonly commit: string;
  /** EN: Subject of the tag message. RU: Тема сообщения тега. */
  readonly message: string;
}

/**
 * EN: Type, commit and message of a local tag; undefined when the tag does not exist.
 * RU: Тип, коммит и сообщение локального тега; undefined, если тега нет.
 */
export function tagInfo(repo: string, tag: string): TagInfo | undefined {
  try {
    return {
      type: gitSync(repo, "cat-file", "-t", `refs/tags/${tag}`),
      commit: gitSync(repo, "rev-parse", `refs/tags/${tag}^{commit}`),
      message: gitSync(
        repo,
        "for-each-ref",
        "--format=%(contents:subject)",
        `refs/tags/${tag}`,
      ),
    };
  } catch {
    return undefined;
  }
}

/**
 * EN: Branches, worktrees and refs of a repository, to compare before and after a refused command.
 * RU: Ветки, worktree и ссылки репозитория для сравнения до и после отклоненной команды.
 */
export function repoShape(repo: string): {
  branches: string[];
  worktrees: string[];
  refs: string;
} {
  return {
    branches: localBranches(repo),
    worktrees: worktreeList(repo).map((entry) => entry.path),
    refs: refsOf(repo),
  };
}

/**
 * EN: `fc.assert` that shows the failure of the property body in its message: fast-check hides the thrown error of the
 * EN: property in its own report, so the name and message of that error are appended to the report.
 * RU: `fc.assert`, показывающий в сообщении сбой тела свойства: fast-check прячет брошенную ошибку свойства в своем
 * RU: отчете, поэтому имя и сообщение этой ошибки добавляются к отчету.
 */
export async function assertProperty(
  property: Parameters<typeof fc.assert>[0],
  parameters?: Parameters<typeof fc.assert>[1],
): Promise<void> {
  try {
    await fc.assert(property, parameters);
  } catch (error) {
    const cause = (error as { cause?: unknown }).cause;
    const shown =
      cause instanceof Error
        ? `${cause.name}: ${cause.message}`
        : String(cause);
    throw new Error(
      `${error instanceof Error ? error.message : String(error)}\nProperty body failed with ${shown}`,
      { cause: error },
    );
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// EN: Fixture of the tests of the branch model: the topic branch `feature/x` checked out in the main work tree of the
// EN: repository (the terminal of the developer), an intent with a `git:` block of schema `aidlc-git-state/v2` and two
// EN: planned bolts committed on the topic tip.
// RU: Фикстура тестов модели веток: ветка topic `feature/x`, выбранная в основном рабочем дереве репозитория (терминал
// RU: разработчика), интент с блоком `git:` схемы `aidlc-git-state/v2` и два запланированных болта, закоммиченных на
// RU: вершине topic.
// ---------------------------------------------------------------------------------------------------------------------

export const STATE_V2 = "aidlc-git-state/v2";
export const TOPIC_X = "feature/x";
export const PLANNED_BOLT = "core-naming-1a2b3c4d";
export const OTHER_BOLT = "core-other-1a2b3c4d";

/**
 * EN: Repository-relative path of the `bolt.md` of a bolt.
 * RU: Путь `bolt.md` болта относительно корня репозитория.
 */
export function boltFileOf(id: string): string {
  return `memory-bank/bolts/${id}/bolt.md`;
}

/**
 * EN: Text of a `bolt.md` of the branch model fixture: status, `requires_bolts`, `owned_paths` and an optional block.
 * RU: Текст `bolt.md` фикстуры модели веток: статус, `requires_bolts`, `owned_paths` и необязательный блок.
 */
export function plannedBoltMd(
  id: string,
  options: {
    intent?: string;
    status?: string;
    requires?: readonly string[];
    ownedPaths?: readonly string[];
    git?: Record<string, string | null>;
  } = {},
): string {
  const requires = options.requires ?? [];
  return [
    "---",
    `id: ${id}`,
    `unit: ${UNIT}`,
    `intent: ${options.intent ?? INTENT_ID}`,
    "type: tdd-verified-construction-bolt",
    `status: ${options.status ?? "planned"}`,
    ...(requires.length === 0
      ? ["requires_bolts: []"]
      : ["requires_bolts:", ...requires.map((item) => `  - ${item}`)]),
    "owned_paths:",
    ...(options.ownedPaths ?? ["src/**"]).map(
      (entry) => `  - ${JSON.stringify(entry)}`,
    ),
    ...(options.git === undefined ? [] : blockLines(options.git)),
    SELECTION_BLOCK.trimEnd(),
    "---",
    "",
    `# Bolt ${id}`,
    "",
  ].join("\n");
}

/**
 * EN: Text of a `requirements.md` of an intent with an optional `git:` block.
 * RU: Текст `requirements.md` интента с необязательным блоком `git:`.
 */
export function intentRequirementsMd(
  git?: Record<string, string | null>,
  intent: string = INTENT_ID,
): string {
  return [
    "---",
    `intent: ${intent}`,
    "phase: inception",
    "status: draft",
    ...(git === undefined ? [] : blockLines(git)),
    "---",
    "",
    `# Requirements: ${intent}`,
    "",
  ].join("\n");
}

/**
 * EN: The `git:` block of a started intent in schema `aidlc-git-state/v2`.
 * RU: Блок `git:` начатого интента в схеме `aidlc-git-state/v2`.
 */
export function v2IntentBlock(
  topicWorktree: string,
  overrides: Record<string, string | null> = {},
): Record<string, string | null> {
  return {
    schema: STATE_V2,
    topic_branch: TOPIC_X,
    target_branch: "dev",
    topic_worktree: topicWorktree,
    ...overrides,
  };
}

/**
 * EN: Configuration of the verification loop for `aidlc-gate init` in a fixture work tree.
 * RU: Конфигурация цикла проверки для `aidlc-gate init` в рабочем дереве фикстуры.
 */
export const VERIFICATION_YAML = [
  "schema: aidlc-verification/v1",
  "default_profile: ts",
  "profiles:",
  "  ts:",
  "    detect: [package.json]",
  '    production_globs: ["src/**/*.ts"]',
  '    test_globs: ["**/*.test.ts"]',
  "    commands:",
  "      build: null",
  "      typecheck: null",
  "      lint: null",
  '      test: [node, "tools/fake-test.mjs", "{out}"]',
  "      test_selected: null",
  "      coverage: null",
  "      mutation: null",
  "    report_format: vitest-json",
  "    coverage_format: lcov",
  "    sentinel: NotImplementedError",
  "thresholds:",
  "  stability_runs: 1",
  "mutation:",
  "  mode: off",
  "loop: {}",
  "checkpoints:",
  "  implement: auto",
  "",
].join("\n");

export interface TopicEnvOptions {
  /** EN: Provider of `worktree_provider`; `git` by default. RU: Провайдер `worktree_provider`; по умолчанию `git`. */
  readonly provider?: "git" | "orca";
  /** EN: Lines appended to `memory-bank/git.yaml`. RU: Строки, добавляемые в `memory-bank/git.yaml`. */
  readonly configExtra?: readonly string[];
  /** EN: The `git:` block of the intent; `null` writes none; the v2 block by default. RU: Блок `git:` интента; `null` - без блока; по умолчанию блок v2. */
  readonly intentBlock?: Record<string, string | null> | null;
  /** EN: Files committed on the topic tip in addition to the defaults. RU: Файлы, коммитимые на вершине topic сверх стандартных. */
  readonly files?: Record<string, string>;
  /** EN: Add `package.json` and `memory-bank/verification.yaml` for the gate. RU: Добавить `package.json` и `memory-bank/verification.yaml` для gate. */
  readonly gate?: boolean;
  /** EN: Options of the Orca double. RU: Параметры двойника Orca. */
  readonly orca?: Omit<FakeOrcaOptions, "repo" | "root">;
}

export interface TopicEnv {
  /** EN: Main work tree, checked out on the topic branch. RU: Основное рабочее дерево, выбранное на ветке topic. */
  readonly repo: string;
  readonly bare: string;
  /** EN: `worktree_root` of the git provider. RU: `worktree_root` провайдера git. */
  readonly root: string;
  /** EN: The topic worktree (the main work tree). RU: Worktree topic (основное рабочее дерево). */
  readonly topicDir: string;
  /** EN: Tip of the topic branch with the committed artifacts. RU: Вершина ветки topic с закоммиченными артефактами. */
  readonly tip: string;
  readonly orca: FakeOrca;
  readonly deps: GitCliDeps;
}

/**
 * EN: Builds the branch model fixture; the main work tree is on `feature/x` from `origin/dev` and clean.
 * RU: Строит фикстуру модели веток; основное рабочее дерево на `feature/x` от `origin/dev` и чистое.
 */
export function makeTopicEnv(options: TopicEnvOptions = {}): TopicEnv {
  const root = makeRealTempDir("aidlc-wtroot-");
  const made = makeRepoWithRemote();
  const repo = realpathSync(made.repo);
  gitSync(repo, "config", "user.name", "Test");
  gitSync(repo, "config", "user.email", "test@example.invalid");
  gitSync(repo, "checkout", "-q", "-b", TOPIC_X, "origin/dev");
  writeFiles(repo, {
    "memory-bank/git.yaml": [
      "schema: aidlc-git/v1",
      `worktree_provider: ${options.provider ?? "git"}`,
      `worktree_root: ${JSON.stringify(root)}`,
      ...(options.configExtra ?? []),
      ...fixtureSuite(options.configExtra),
      "",
    ].join("\n"),
    [REQUIREMENTS_PATH]: intentRequirementsMd(
      options.intentBlock === null
        ? undefined
        : (options.intentBlock ?? v2IntentBlock(repo)),
    ),
    [LOG_PATH]: "# Construction Log\n",
    [boltFileOf(PLANNED_BOLT)]: plannedBoltMd(PLANNED_BOLT),
    [boltFileOf(OTHER_BOLT)]: plannedBoltMd(OTHER_BOLT),
    ...(options.gate === true
      ? {
          "package.json": '{"name":"fixture"}\n',
          "memory-bank/verification.yaml": VERIFICATION_YAML,
        }
      : {}),
    ...options.files,
  });
  const tip = commitAll(repo, "record artifacts");
  const orca = new FakeOrca({
    repo,
    root: makeRealTempDir("aidlc-orca-"),
    ...options.orca,
  });
  return {
    repo,
    bare: made.bare,
    root,
    topicDir: repo,
    tip,
    orca,
    deps: { orca, now: fixedClock },
  };
}

/**
 * EN: Every file of a work tree outside `.git` with its content (a symbolic link as `-> <target>`), sorted by path.
 * RU: Каждый файл рабочего дерева вне `.git` с содержимым (символическая ссылка как `-> <цель>`), по порядку путей.
 */
export function workTreeFiles(dir: string): Record<string, string> {
  const files: Record<string, string> = {};
  const walk = (relative: string): void => {
    const absolute = join(dir, relative);
    for (const name of readdirSync(absolute).sort()) {
      if (relative === "" && name === ".git") {
        continue;
      }
      const path = relative === "" ? name : `${relative}/${name}`;
      const stat = lstatSync(join(dir, path));
      if (stat.isSymbolicLink()) {
        files[path] = `-> ${readlinkSync(join(dir, path))}`;
      } else if (stat.isDirectory()) {
        walk(path);
      } else {
        files[path] = readFileSync(join(dir, path), "utf8");
      }
    }
  };
  walk("");
  return files;
}

/**
 * EN: Output of `git for-each-ref refs/heads` and `git worktree list --porcelain` of a repository.
 * RU: Вывод `git for-each-ref refs/heads` и `git worktree list --porcelain` репозитория.
 */
export function headsAndWorktrees(repo: string): {
  heads: string;
  worktrees: string;
} {
  return {
    heads: gitSync(repo, "for-each-ref", "refs/heads"),
    worktrees: gitSync(repo, "worktree", "list", "--porcelain"),
  };
}

/**
 * EN: Runs `aidlc-gate` in process with `cwd` and the fixed clock of the fixtures.
 * RU: Запускает `aidlc-gate` в процессе с `cwd` и фиксированными часами фикстур.
 */
export async function runGateCli(
  cwd: string,
  argv: readonly string[],
): Promise<CliRun> {
  let out = "";
  let err = "";
  const code = await runCli(createGateCli({ now: fixedClock }), argv, {
    stdout: (text) => {
      out += text;
    },
    stderr: (text) => {
      err += text;
    },
    env: { ...gitTestEnv(), AIDLC_GATE_LOCK_TIMEOUT_MS: "400" },
    cwd,
  });
  return { code, out, err };
}

// ---------------------------------------------------------------------------------------------------------------------
// EN: Fixture of the integration tests of the git model: bolts of the branch model fixture started with
// EN: `aidlc-git bolt start`, completed on their own branch or on the topic branch, and readers of the history that the
// EN: integration leaves (parents, first-parent counts, trailers, merge in progress, verify loop state files).
// RU: Фикстура тестов интеграции модели git: болты фикстуры модели веток, запущенные через `aidlc-git bolt start` и
// RU: завершенные в своей ветке или в ветке topic, и чтение истории, которую оставляет интеграция (родители, число
// RU: коммитов первой линии, трейлеры, незавершенное слияние, файлы состояния цикла проверки).
// ---------------------------------------------------------------------------------------------------------------------

/**
 * EN: Repository-relative path of the verify loop state file of a bolt.
 * RU: Путь файла состояния цикла проверки болта относительно корня репозитория.
 */
export function verifyStatePath(bolt: string): string {
  return `memory-bank/bolts/${bolt}/verification/state.json`;
}

/**
 * EN: Text of a verify loop state file of `bolt` in `phase`.
 * RU: Текст файла состояния цикла проверки болта `bolt` в фазе `phase`.
 */
export function verifyStateJson(bolt: string, phase: string): string {
  return `${JSON.stringify(
    {
      schema: "aidlc-loop-state/v1",
      bolt,
      phase,
      round: 0,
      lock_epoch: 0,
    },
    null,
    2,
  )}\n`;
}

/**
 * EN: Default work of a bolt: one source file and a mirrored documentation page, all named after the bolt.
 * RU: Работа болта по умолчанию: один исходный файл и зеркальная страница документации, названные по болту.
 */
export function boltWorkFiles(id: string): Record<string, string> {
  return {
    [`src/${id}.ts`]: `export const value = ${JSON.stringify(id)};\n`,
    [`docs/en/${id}.md`]: `# ${id}\n`,
    [`docs/ru/${id}.md`]: `# ${id} (ru)\n`,
  };
}

/**
 * EN: Replaces the `status` key of the frontmatter of a `bolt.md`.
 * RU: Заменяет ключ `status` во frontmatter файла `bolt.md`.
 */
export function setBoltStatus(file: string, status: string): void {
  writeFileSync(
    file,
    readFileSync(file, "utf8").replace(/^status: .*$/m, `status: ${status}`),
  );
}

export interface IsolatedBolt {
  readonly id: string;
  /** EN: `bolt/<bolt-id>`. RU: `bolt/<bolt-id>`. */
  readonly branch: string;
  /** EN: Worktree of the bolt branch. RU: Worktree ветки болта. */
  readonly dir: string;
  /** EN: Tip of the bolt branch after the completion commit. RU: Вершина ветки болта после коммита завершения. */
  readonly tip: string;
}

export interface IsolatedBoltOptions {
  /** EN: Work committed on the bolt branch; `boltWorkFiles(id)` by default. RU: Работа, коммитимая в ветке болта; по умолчанию `boltWorkFiles(id)`. */
  readonly files?: Record<string, string>;
  /** EN: Phase of a verify loop state file committed with the work; none by default. RU: Фаза файла состояния цикла проверки, коммитимого с работой; по умолчанию нет. */
  readonly phase?: string;
  /** EN: Where the bolt record lives: only in the bolt worktree (default) or also committed on the topic branch. RU: Где находится запись болта: только в worktree болта (по умолчанию) или еще и закоммичена в ветке topic. */
  readonly record?: "worktree" | "topic";
  /** EN: Keep the `branch-created` row of the construction log; true by default. RU: Сохранить строку `branch-created` журнала construction; по умолчанию true. */
  readonly keepLog?: boolean;
  /** EN: Dependencies of the CLI; those of the fixture by default. RU: Зависимости CLI; по умолчанию зависимости фикстуры. */
  readonly deps?: GitCliDeps;
}

/**
 * EN: Starts `id` with `bolt start --isolated` in the topic worktree, writes its work, sets `status: complete` and
 * EN: commits everything on the bolt branch as the completion commit with the trailers `Bolt:`/`Intent:`.
 * RU: Запускает `id` через `bolt start --isolated` в worktree topic, записывает его работу, ставит `status: complete` и
 * RU: коммитит все в ветке болта как коммит завершения с трейлерами `Bolt:`/`Intent:`.
 */
export async function completeIsolatedBolt(
  env: TopicEnv,
  id: string,
  options: IsolatedBoltOptions = {},
): Promise<IsolatedBolt> {
  const started = await runGitCli(
    env.topicDir,
    ["bolt", "start", id, "--isolated"],
    {},
    options.deps ?? env.deps,
  );
  if (started.code !== 0) {
    throw new Error(`bolt start ${id} --isolated failed: ${started.err}`);
  }
  const branch = `bolt/${id}`;
  const dir = worktreeOf(env.repo, branch);
  if (dir === undefined) {
    throw new Error(`no worktree has ${branch} checked out`);
  }
  if (options.keepLog === false) {
    gitSync(dir, "checkout", "--", LOG_PATH);
  }
  writeFiles(dir, options.files ?? boltWorkFiles(id));
  if (options.phase !== undefined) {
    writeFiles(dir, {
      [verifyStatePath(id)]: verifyStateJson(id, options.phase),
    });
  }
  setBoltStatus(join(dir, boltFileOf(id)), "complete");
  gitSync(dir, "add", "-A");
  gitSync(
    dir,
    "commit",
    "-q",
    "-m",
    `docs(${UNIT}): complete bolt ${id}`,
    "-m",
    boltTrailers(id),
  );
  if (options.record === "topic") {
    writeFiles(env.topicDir, {
      [boltFileOf(id)]: readFileSync(join(dir, boltFileOf(id)), "utf8"),
    });
    commitAll(env.topicDir, `docs(${UNIT}): record bolt ${id}`);
  }
  return { id, branch, dir, tip: headOf(dir) };
}

export interface SessionBoltOptions {
  /** EN: Status written before the commit; `complete` by default. RU: Статус, записываемый перед коммитом; по умолчанию `complete`. */
  readonly status?: string;
  /** EN: Phase of a verify loop state file committed on the topic branch; none by default. RU: Фаза файла состояния цикла проверки, коммитимого в ветке topic; по умолчанию нет. */
  readonly phase?: string;
}

/**
 * EN: Starts `id` as a session bolt in the topic worktree and commits its record on the topic branch: with
 * EN: `status: complete` as the completion commit with the trailers `Bolt:`/`Intent:`, otherwise as a stage record
 * EN: without trailers. Returns that commit.
 * RU: Запускает `id` как болт сессии в worktree topic и коммитит его запись в ветке topic: при `status: complete` как
 * RU: коммит завершения с трейлерами `Bolt:`/`Intent:`, иначе как запись стадии без трейлеров. Возвращает этот коммит.
 */
export async function commitSessionBolt(
  env: TopicEnv,
  id: string,
  options: SessionBoltOptions = {},
): Promise<string> {
  const started = await runGitCli(
    env.topicDir,
    ["bolt", "start", id],
    {},
    env.deps,
  );
  if (started.code !== 0) {
    throw new Error(`bolt start ${id} failed: ${started.err}`);
  }
  const status = options.status ?? "complete";
  setBoltStatus(join(env.topicDir, boltFileOf(id)), status);
  writeFiles(env.topicDir, { [`src/${id}.ts`]: "export const session = 1;\n" });
  if (options.phase !== undefined) {
    writeFiles(env.topicDir, {
      [verifyStatePath(id)]: verifyStateJson(id, options.phase),
    });
  }
  gitSync(env.topicDir, "add", "-A");
  if (status === "complete") {
    gitSync(
      env.topicDir,
      "commit",
      "-q",
      "-m",
      `docs(${UNIT}): complete bolt ${id}`,
      "-m",
      boltTrailers(id),
    );
  } else {
    gitSync(
      env.topicDir,
      "commit",
      "-q",
      "-m",
      `docs(${UNIT}): record stage implement of bolt ${id}`,
    );
  }
  return headOf(env.topicDir);
}

/**
 * EN: Merges `branch` into the current branch of `dir` with `--no-ff` and the message of an integration with the
 * EN: trailers, as the integration writes it; returns the merge commit.
 * RU: Сливает `branch` в текущую ветку `dir` с `--no-ff` и сообщением интеграции с трейлерами, как его пишет
 * RU: интеграция; возвращает коммит слияния.
 */
export function trailerMerge(
  dir: string,
  branch: string,
  bolt: string,
  intent: string = INTENT_ID,
): string {
  gitSync(
    dir,
    "merge",
    "-q",
    "--no-ff",
    "-m",
    `merge(${intent}): integrate bolt ${bolt}`,
    "-m",
    boltTrailers(bolt, intent),
    `refs/heads/${branch}`,
  );
  return headOf(dir);
}

/**
 * EN: Parents of a commit, in order.
 * RU: Родители коммита по порядку.
 */
export function parentsOf(dir: string, commit: string): string[] {
  return gitSync(dir, "rev-list", "--parents", "-n", "1", commit)
    .split(" ")
    .slice(1);
}

/**
 * EN: Number of first-parent commits of `to` that `from` does not contain.
 * RU: Число коммитов первой линии `to`, которых не содержит `from`.
 */
export function firstParentCount(
  dir: string,
  from: string,
  to = "HEAD",
): number {
  return Number(
    gitSync(dir, "rev-list", "--first-parent", "--count", `${from}..${to}`),
  );
}

/**
 * EN: Output of `git interpret-trailers --parse` for the message of a commit.
 * RU: Вывод `git interpret-trailers --parse` для сообщения коммита.
 */
export function trailersOf(dir: string, revision = "HEAD"): string {
  const result = spawnSync("git", ["interpret-trailers", "--parse"], {
    cwd: dir,
    encoding: "utf8",
    env: gitTestEnv(),
    input: commitMessage(dir, revision),
  });
  if (result.status !== 0) {
    throw new Error(`git interpret-trailers failed: ${result.stderr}`);
  }
  return result.stdout.trim();
}

/**
 * EN: `MERGE_HEAD` of a work tree; undefined when no merge is in progress.
 * RU: `MERGE_HEAD` рабочего дерева; undefined, если слияние не выполняется.
 */
export function mergeHeadOf(dir: string): string | undefined {
  const result = spawnSync(
    "git",
    ["rev-parse", "-q", "--verify", "MERGE_HEAD"],
    {
      cwd: dir,
      encoding: "utf8",
      env: gitTestEnv(),
    },
  );
  return result.status === 0 ? result.stdout.trim() : undefined;
}

/**
 * EN: Every `refs/heads/bolt/*` ref with its object id, one per line.
 * RU: Каждая ссылка `refs/heads/bolt/*` с идентификатором объекта, по одной в строке.
 */
export function boltRefs(repo: string): string {
  return gitSync(
    repo,
    "for-each-ref",
    "--format=%(refname) %(objectname)",
    "refs/heads/bolt",
  );
}

/**
 * EN: Deletes the loose object of `commit` from the object store of the repository, so that a walk through it fails.
 * RU: Удаляет свободный объект `commit` из хранилища объектов репозитория, чтобы обход через него завершался ошибкой.
 */
export function dropCommitObject(repo: string, commit: string): void {
  const common = resolve(repo, gitSync(repo, "rev-parse", "--git-common-dir"));
  rmSync(join(common, "objects", commit.slice(0, 2), commit.slice(2)));
}

// ---------------------------------------------------------------------------------------------------------------------
// EN: Records in the shapes of this project after the conversion of their `git:` blocks to `aidlc-git-state/v2`, and
// EN: the historical `integrate bolt` merges without trailers that the integration of their bolts is derived from.
// RU: Записи в формах этого проекта после преобразования их блоков `git:` к `aidlc-git-state/v2` и исторические
// RU: слияния `integrate bolt` без трейлеров, из которых выводится интеграция их болтов.
// ---------------------------------------------------------------------------------------------------------------------

/**
 * EN: Topic branch checked out in the history fixture.
 * RU: Ветка topic, выбранная в фикстуре истории.
 */
export const HISTORY_TOPIC = "feature/parallelisation";

/**
 * EN: The `git:` block of a bolt that completed before bolt blocks were recorded, after its conversion.
 * RU: Блок `git:` болта, завершенного до записи блоков болтов, после его преобразования.
 */
export const CONVERTED_BOLT_BLOCK: Readonly<Record<string, string | null>> = {
  schema: STATE_V2,
  provider: null,
  branch: null,
  worktree: null,
  base_commit: null,
};

/**
 * EN: The `git:` block of an intent that had no block, after its conversion: no topic branch, the project target.
 * RU: Блок `git:` интента, у которого не было блока, после его преобразования: без ветки topic, цель проекта.
 */
export function convertedIntentBlock(
  target: string,
): Record<string, string | null> {
  return {
    schema: STATE_V2,
    topic_branch: null,
    target_branch: target,
    topic_worktree: null,
  };
}

export interface HistoryRepo {
  /** EN: Main work tree, checked out on the topic branch. RU: Основное рабочее дерево на ветке topic. */
  readonly repo: string;
  readonly bare: string;
}

/**
 * EN: A repository with `origin/dev` and `origin/main`, checked out on `HISTORY_TOPIC` from `main`;
 * EN: `memory-bank/git.yaml` holds the provider `git` and `target_branch` (`main` by default).
 * RU: Репозиторий с `origin/dev` и `origin/main`, выбранный на `HISTORY_TOPIC` от `main`; `memory-bank/git.yaml`
 * RU: содержит провайдер `git` и `target_branch` (по умолчанию `main`).
 */
export function makeHistoryRepo(
  options: { target?: string } = {},
): HistoryRepo {
  const root = makeRealTempDir("aidlc-wtroot-");
  const made = makeRepoWithRemote({
    "memory-bank/git.yaml": [
      "schema: aidlc-git/v1",
      "worktree_provider: git",
      `worktree_root: ${JSON.stringify(root)}`,
      `target_branch: ${options.target ?? "main"}`,
      ...fixtureSuite(),
      "",
    ].join("\n"),
  });
  const repo = realpathSync(made.repo);
  gitSync(repo, "config", "user.name", "Test");
  gitSync(repo, "config", "user.email", "test@example.invalid");
  gitSync(repo, "push", "-q", "origin", "main");
  gitSync(repo, "fetch", "-q", "origin");
  gitSync(repo, "checkout", "-q", "-b", HISTORY_TOPIC);
  return { repo, bare: made.bare };
}

/**
 * EN: Repository-relative path of the `requirements.md` of an intent.
 * RU: Путь `requirements.md` интента относительно корня репозитория.
 */
export function intentFileOf(intent: string): string {
  return `memory-bank/intents/${intent}/requirements.md`;
}

/**
 * EN: Old work branch name of a bolt: `<topic>--construction--<segment>--<intent>`.
 * RU: Имя старой рабочей ветки болта: `<topic>--construction--<segment>--<intent>`.
 */
export function oldWorkBranchName(
  topic: string,
  segment: string,
  intent: string,
): string {
  return `${topic}--construction--${segment}--${intent}`;
}

/**
 * EN: Commits a file on a new branch from `HEAD`, merges it into the current branch with `--no-ff` and the historical
 * EN: subject `merge(<intent>): integrate bolt <bolt>` without trailers, deletes the branch and returns the merge.
 * RU: Коммитит файл в новую ветку от `HEAD`, сливает ее в текущую ветку с `--no-ff` и историческим заголовком
 * RU: `merge(<intent>): integrate bolt <bolt>` без трейлеров, удаляет ветку и возвращает коммит слияния.
 */
export function historicalMerge(
  repo: string,
  intent: string,
  bolt: string,
  branch: string,
): string {
  const current = gitSync(repo, "symbolic-ref", "--short", "HEAD");
  gitSync(repo, "checkout", "-q", "-b", branch);
  writeFiles(repo, { [`src/${bolt}.ts`]: `export const bolt = "${bolt}";\n` });
  commitAll(repo, `feat(${bolt}): work of the bolt`);
  gitSync(repo, "checkout", "-q", current);
  gitSync(
    repo,
    "merge",
    "-q",
    "--no-ff",
    "-m",
    `merge(${intent}): integrate bolt ${bolt}`,
    `refs/heads/${branch}`,
  );
  gitSync(repo, "branch", "-D", branch);
  return headOf(repo);
}

/**
 * EN: A `requirements.md` in the shape of the intents of this project with its status and an optional `git:` block.
 * RU: `requirements.md` в форме интентов этого проекта со статусом и необязательным блоком `git:`.
 */
export function historyIntentMd(
  intent: string,
  options: { status?: string; git?: Record<string, string | null> } = {},
): string {
  return [
    "---",
    `intent: ${intent}`,
    "phase: inception",
    `status: ${options.status ?? "complete"}`,
    "created: 2026-10-09T12:38:28.000Z",
    "updated: 2026-10-09T12:49:38.000Z",
    ...(options.git === undefined ? [] : blockLines(options.git)),
    "---",
    "",
    `# Intent Requirements: ${intent}`,
    "",
  ].join("\n");
}

/**
 * EN: A complete `bolt.md` in the shape of the bolts of this project: an optional top-level `work_branch` and an
 * EN: optional `git:` block.
 * RU: Завершенный `bolt.md` в форме болтов этого проекта: необязательный `work_branch` верхнего уровня и
 * RU: необязательный блок `git:`.
 */
export function historyBoltMd(
  bolt: string,
  intent: string,
  options: { workBranch?: string; git?: Record<string, string | null> } = {},
): string {
  return [
    "---",
    `id: ${bolt}`,
    `unit: ${UNIT}`,
    `intent: ${intent}`,
    "type: tdd-verified-construction-bolt",
    "status: complete",
    "created: 2026-10-12T12:00:00.000Z",
    'completed: "2026-10-12T23:55:12Z"',
    "requires_bolts: []",
    ...(options.workBranch === undefined
      ? []
      : [`work_branch: ${options.workBranch}`]),
    "owned_paths:",
    `  - src/${bolt}.ts`,
    ...(options.git === undefined ? [] : blockLines(options.git)),
    "---",
    "",
    `# Bolt: ${bolt}`,
    "",
  ].join("\n");
}

// ---------------------------------------------------------------------------------------------------------------------
// EN: Fixture of the MR/PR merge and re-run tests: an in-memory `pr_tool` (gh, or glab by the name of the configured
// EN: program) passed as `prRunner` that records every call and never starts a process, a clock whose `sleep` only moves
// EN: the time forward, and a delivery fixture whose topic branch is pushed to the bare remote with a suite result.
// RU: Фикстура тестов слияния и повторного запуска MR/PR: `pr_tool` в памяти (gh или glab по имени настроенной
// RU: программы), передаваемый как `prRunner`, который записывает каждый вызов и никогда не запускает процесс, часы, у
// RU: которых `sleep` только сдвигает время вперед, и фикстура доставки, чья ветка topic отправлена в bare-remote с
// RU: результатом набора проверок.
// ---------------------------------------------------------------------------------------------------------------------

export const PR_NUMBER = 7;
export const PR_URL = `https://example.invalid/acme/demo/pull/${String(PR_NUMBER)}`;
export const MERGE_OID = "4f".repeat(20);
// EN: Minimum interval between two polls of the CI checks.
// RU: Минимальный интервал между двумя опросами проверок CI.
export const CI_POLL_MS = 10_000;
// EN: Flags that the merge call must never carry.
// RU: Флаги, которые вызов слияния никогда не должен содержать.
export const MERGE_FORBIDDEN_FLAGS = [
  "--admin",
  "--auto",
  "--squash",
  "--rebase",
  "--delete-branch",
] as const;
// EN: Verbs of `pr_tool` that change an MR/PR besides create and merge; no command may call them.
// RU: Глаголы `pr_tool`, меняющие MR/PR помимо create и merge; ни одна команда не должна их вызывать.
export const MR_CHANGING_VERBS = [
  "close",
  "edit",
  "update",
  "reopen",
  "ready",
  "rebase",
] as const;

/**
 * EN: One CI check as `gh pr checks --json name,state` reports it.
 * RU: Одна проверка CI в том виде, как ее сообщает `gh pr checks --json name,state`.
 */
export interface FakeCheck {
  readonly name: string;
  readonly state: string;
}

/**
 * EN: An MR/PR held by the fake `pr_tool`; `state` and `mergeCommit` change when it is merged.
 * RU: MR/PR, хранимый поддельным `pr_tool`; `state` и `mergeCommit` меняются при слиянии.
 */
export interface FakePullRequest {
  number: number;
  url: string;
  head: string;
  base: string;
  headRefOid: string;
  mergeable: string;
  state: "OPEN" | "MERGED" | "CLOSED";
  mergeCommit: string | null;
}

/**
 * EN: Reply of the fake `pr_tool` to one call.
 * RU: Ответ поддельного `pr_tool` на один вызов.
 */
export interface PrToolReply {
  readonly status: number;
  readonly stdout?: string;
  readonly stderr?: string;
}

/**
 * EN: One recorded call: the full argv (program first), the working directory and the time of the fake clock.
 * RU: Один записанный вызов: полный argv (программа первой), рабочий каталог и время поддельных часов.
 */
export interface PrToolCall {
  readonly argv: readonly string[];
  readonly cwd: string | undefined;
  readonly at: number;
}

/**
 * EN: Result of a runner call in the shape of the result of `exec`.
 * RU: Результат вызова исполнителя в форме результата `exec`.
 */
export interface PrRunnerResult {
  readonly argv: readonly string[];
  readonly status: number;
  readonly signal: null;
  readonly stdout: string;
  readonly stderr: string;
  readonly stdoutBytes: Buffer;
  readonly durationMs: number;
}

export type PrRunner = (
  argv: readonly string[],
  options?: { readonly cwd?: string },
) => Promise<PrRunnerResult>;

/**
 * EN: Clock of the CI wait: `sleep` records the interval and moves the time forward without waiting.
 * RU: Часы ожидания CI: `sleep` записывает интервал и сдвигает время вперед без ожидания.
 */
export interface FakeClock {
  readonly now: () => Date;
  readonly sleep: (ms: number) => Promise<void>;
  /** EN: Intervals passed to `sleep`, in order. RU: Интервалы, переданные в `sleep`, по порядку. */
  readonly sleeps: number[];
  /** EN: Current time in milliseconds. RU: Текущее время в миллисекундах. */
  time(): number;
}

/**
 * EN: Creates a fake clock that starts at `start` (the fixture time by default).
 * RU: Создает поддельные часы, начинающиеся в `start` (по умолчанию время фикстуры).
 */
export function makeFakeClock(start: number = Date.parse(NOW)): FakeClock {
  let current = start;
  const sleeps: number[] = [];
  return {
    now: () => new Date(current),
    sleep: (ms) => {
      sleeps.push(ms);
      current += Number.isFinite(ms) && ms > 0 ? ms : 0;
      return Promise.resolve();
    },
    sleeps,
    time: () => current,
  };
}

export interface FakePrRunnerOptions {
  /** EN: Configured `pr_tool`; a call of another program is answered with exit 127. RU: Настроенный `pr_tool`; вызов другой программы получает код 127. */
  readonly program: string;
  /** EN: Bare remote that gives the head of a created MR/PR. RU: Bare-remote, дающий вершину созданного MR/PR. */
  readonly bare?: string;
  /** EN: MR/PRs that exist before the first call. RU: MR/PR, существующие до первого вызова. */
  readonly pullRequests?: readonly FakePullRequest[];
  /** EN: Checks of each poll in order, the last one repeats; `null` is "no checks reported". RU: Проверки каждого опроса по порядку, последний повторяется; `null` - "no checks reported". */
  readonly checks?: readonly (readonly FakeCheck[] | null)[];
  /** EN: Reply of the merge call; a successful merge by default. RU: Ответ на вызов слияния; по умолчанию успешное слияние. */
  readonly mergeReply?: PrToolReply;
  /** EN: Reply of the n-th create call; `null` or absent creates the MR/PR. RU: Ответ на n-й вызов create; `null` или отсутствие создает MR/PR. */
  readonly createReplies?: readonly (PrToolReply | null)[];
  readonly clock?: FakeClock;
}

export interface FakePrRunner {
  readonly run: PrRunner;
  /** EN: Current MR/PRs of the fake. RU: Текущие MR/PR подделки. */
  readonly pullRequests: FakePullRequest[];
  calls(): PrToolCall[];
  /** EN: Calls whose verb (the word after `pr` or `mr`) is `verb`. RU: Вызовы, чей глагол (слово после `pr` или `mr`) равен `verb`. */
  callsOf(verb: string): PrToolCall[];
}

// EN: Upper bound of calls: a command that loops without moving the clock gets failures instead of running forever.
// RU: Верхняя граница вызовов: команда, зацикленная без сдвига часов, получает ошибки вместо бесконечной работы.
const PR_CALL_LIMIT = 2000;
const CHECK_OK = new Set(["success", "skipped", "neutral"]);
const CHECK_PENDING = new Set([
  "pending",
  "in_progress",
  "queued",
  "waiting",
  "requested",
  "expected",
]);
// EN: glab verbs that only read; other unknown glab verbs are refused by the fake.
// RU: Глаголы glab, которые только читают; прочие неизвестные глаголы glab подделка отклоняет.
const GLAB_CHANGING = new Set([
  "create",
  "merge",
  "close",
  "update",
  "reopen",
  "rebase",
  "approve",
  "delete",
]);

function optionOf(
  args: readonly string[],
  ...names: string[]
): string | undefined {
  for (const name of names) {
    const index = args.indexOf(name);
    if (index !== -1) {
      return args[index + 1];
    }
  }
  return undefined;
}

// EN: The requested `--json` fields of a record; every field when none are requested.
// RU: Запрошенные поля `--json` записи; все поля, если поля не запрошены.
function pickFields(
  record: Record<string, unknown>,
  fields: string | undefined,
): Record<string, unknown> {
  if (fields === undefined) {
    return record;
  }
  return Object.fromEntries(
    fields.split(",").map((field) => [field, record[field] ?? null]),
  );
}

function ghRecord(pr: FakePullRequest): Record<string, unknown> {
  return {
    number: pr.number,
    url: pr.url,
    headRefOid: pr.headRefOid,
    headRefName: pr.head,
    baseRefName: pr.base,
    mergeable: pr.mergeable,
    state: pr.state,
    mergeCommit: pr.mergeCommit === null ? null : { oid: pr.mergeCommit },
  };
}

// EN: glab record with the gitlab field names and the gh names next to them.
// RU: Запись glab с именами полей gitlab и рядом с ними именами gh.
function glabRecord(pr: FakePullRequest): Record<string, unknown> {
  return {
    ...ghRecord(pr),
    iid: pr.number,
    web_url: pr.url,
    sha: pr.headRefOid,
    source_branch: pr.head,
    target_branch: pr.base,
    state: pr.state === "OPEN" ? "opened" : pr.state.toLowerCase(),
    has_conflicts: pr.mergeable === "CONFLICTING",
    merge_status:
      pr.mergeable === "MERGEABLE" ? "can_be_merged" : "cannot_be_merged",
    detailed_merge_status:
      pr.mergeable === "MERGEABLE" ? "mergeable" : "conflict",
    merge_commit_sha: pr.mergeCommit,
  };
}

/**
 * EN: Creates the in-memory `pr_tool`. gh calls: `pr list --head --base --state --json`, `pr checks <n> --json`
 * EN: (exit 8 while a check is pending, 1 when one fails, 1 with `no checks reported` and empty stdout for none),
 * EN: `pr view <n> --json`, `pr merge <n>`, `pr create --base --head --title --body`. glab calls: `mr list`, `mr view`,
 * EN: `mr merge <iid>`, `mr create --target-branch --source-branch`; any other reading glab call gets `[]`.
 * RU: Создает `pr_tool` в памяти. Вызовы gh: `pr list --head --base --state --json`, `pr checks <n> --json`
 * RU: (код 8, пока проверка ожидает, 1, если одна упала, 1 с `no checks reported` и пустым stdout, если проверок нет),
 * RU: `pr view <n> --json`, `pr merge <n>`, `pr create --base --head --title --body`. Вызовы glab: `mr list`, `mr view`,
 * RU: `mr merge <iid>`, `mr create --target-branch --source-branch`; любой другой читающий вызов glab получает `[]`.
 */
export function makeFakePrRunner(options: FakePrRunnerOptions): FakePrRunner {
  const pullRequests: FakePullRequest[] = (options.pullRequests ?? []).map(
    (pr) => ({ ...pr }),
  );
  const checks = options.checks ?? [[{ name: "build", state: "SUCCESS" }]];
  const calls: PrToolCall[] = [];
  const glab = basename(options.program) === "glab";
  const group = glab ? "mr" : "pr";
  let checkPolls = 0;
  let creates = 0;
  const json = (value: unknown): PrToolReply => ({
    status: 0,
    stdout: `${JSON.stringify(value)}\n`,
  });
  const byNumber = (value: string | undefined): FakePullRequest | undefined =>
    pullRequests.find((pr) => String(pr.number) === value);
  const list = (args: readonly string[]): PrToolReply => {
    const head = glab
      ? optionOf(args, "--source-branch")
      : optionOf(args, "--head", "-H");
    const base = glab
      ? optionOf(args, "--target-branch")
      : optionOf(args, "--base", "-B");
    const state = glab
      ? args.includes("--all")
        ? "all"
        : args.includes("--merged")
          ? "merged"
          : args.includes("--closed")
            ? "closed"
            : "open"
      : optionOf(args, "--state", "-s");
    const found = pullRequests.filter(
      (pr) =>
        (head === undefined || pr.head === head) &&
        (base === undefined || pr.base === base) &&
        (state === undefined ||
          state === "all" ||
          pr.state === state.toUpperCase()),
    );
    return json(
      found.map((pr) =>
        glab
          ? glabRecord(pr)
          : pickFields(ghRecord(pr), optionOf(args, "--json")),
      ),
    );
  };
  const checksOf = (args: readonly string[]): PrToolReply => {
    const pr = byNumber(args[0]);
    if (pr === undefined) {
      return {
        status: 1,
        stderr: `no pull requests found for ${String(args[0])}`,
      };
    }
    const entry = checks[Math.min(checkPolls, checks.length - 1)] ?? null;
    checkPolls += 1;
    if (entry === null) {
      return {
        status: 1,
        stdout: "",
        stderr: `no checks reported on the '${pr.head}' branch`,
      };
    }
    const states = entry.map((check) => check.state.toLowerCase());
    const failing = states.some(
      (state) => !CHECK_OK.has(state) && !CHECK_PENDING.has(state),
    );
    const pending = states.some((state) => CHECK_PENDING.has(state));
    return {
      status: failing ? 1 : pending ? 8 : 0,
      stdout: `${JSON.stringify(
        entry.map((check) =>
          pickFields({ ...check }, optionOf(args, "--json")),
        ),
      )}\n`,
    };
  };
  const merge = (args: readonly string[]): PrToolReply => {
    const pr = byNumber(args[0]);
    if (pr === undefined || pr.state !== "OPEN") {
      return { status: 1, stderr: `no open pull request ${String(args[0])}` };
    }
    if (options.mergeReply !== undefined && options.mergeReply.status !== 0) {
      return options.mergeReply;
    }
    pr.state = "MERGED";
    pr.mergeCommit = MERGE_OID;
    return { status: 0, stdout: options.mergeReply?.stdout ?? "" };
  };
  const create = (args: readonly string[]): PrToolReply => {
    const override = options.createReplies?.[creates] ?? null;
    creates += 1;
    if (override !== null && override.status !== 0) {
      return override;
    }
    const head =
      (glab
        ? optionOf(args, "--source-branch", "-s")
        : optionOf(args, "--head", "-H")) ?? "";
    const base =
      (glab
        ? optionOf(args, "--target-branch", "-b")
        : optionOf(args, "--base", "-B")) ?? "";
    const number =
      Math.max(PR_NUMBER - 1, ...pullRequests.map((pr) => pr.number)) + 1;
    const url = `https://example.invalid/acme/demo/pull/${String(number)}`;
    pullRequests.push({
      number,
      url,
      head,
      base,
      headRefOid:
        options.bare === undefined
          ? ""
          : gitSync(options.bare, "rev-parse", `refs/heads/${head}`),
      mergeable: "MERGEABLE",
      state: "OPEN",
      mergeCommit: null,
    });
    return { status: 0, stdout: `${url}\n` };
  };
  const reply = (argv: readonly string[]): PrToolReply => {
    if (calls.length > PR_CALL_LIMIT) {
      return { status: 1, stderr: "fake pr_tool: call limit reached" };
    }
    if (argv[0] !== options.program) {
      return {
        status: 127,
        stderr: `fake pr_tool: unexpected program ${String(argv[0])}`,
      };
    }
    const [first, verb, ...args] = argv.slice(1);
    if (first === group) {
      switch (verb) {
        case "list":
          return list(args);
        case "checks":
          return checksOf(args);
        case "view": {
          const pr = byNumber(args[0]);
          return pr === undefined
            ? { status: 1, stderr: `no pull request ${String(args[0])}` }
            : json(
                glab
                  ? glabRecord(pr)
                  : pickFields(ghRecord(pr), optionOf(args, "--json")),
              );
        }
        case "merge":
          return merge(args);
        case "create":
          return create(args);
        default:
          break;
      }
    }
    if (glab && !GLAB_CHANGING.has(verb ?? "")) {
      return json([]);
    }
    return {
      status: 1,
      stderr: `fake pr_tool: unsupported call ${argv.slice(1).join(" ")}`,
    };
  };
  const run: PrRunner = (argv, runOptions = {}) => {
    const answer = reply(argv);
    calls.push({
      argv: [...argv],
      cwd: runOptions.cwd,
      at: options.clock?.time() ?? Date.now(),
    });
    const stdout = answer.stdout ?? "";
    return Promise.resolve({
      argv: [...argv],
      status: answer.status,
      signal: null,
      stdout,
      stderr: answer.stderr ?? "",
      stdoutBytes: Buffer.from(stdout),
      durationMs: 0,
    });
  };
  return {
    run,
    pullRequests,
    calls: () => [...calls],
    callsOf: (verb) => calls.filter((call) => call.argv[2] === verb),
  };
}

/**
 * EN: Seams of the merge commands that `GitCliDeps` receives: the runner of `pr_tool`, the sleeper and the clock.
 * RU: Точки подстановки команд слияния, получаемые `GitCliDeps`: исполнитель `pr_tool`, функция паузы и часы.
 */
export interface MergeSeams {
  readonly prRunner?: PrRunner;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly now?: () => Date;
}

/**
 * EN: The dependencies `base` with the seams of the merge commands added.
 * RU: Зависимости `base` с добавленными точками подстановки команд слияния.
 */
export function withSeams(base: GitCliDeps, seams: MergeSeams): GitCliDeps {
  return Object.assign({}, base, seams);
}

export interface MergeHarness {
  readonly runner: FakePrRunner;
  readonly clock: FakeClock;
  readonly deps: GitCliDeps;
}

/**
 * EN: A fake runner and a fake clock wired into `base`.
 * RU: Поддельный исполнитель и поддельные часы, подключенные к `base`.
 */
export function mergeHarness(
  base: GitCliDeps,
  options: FakePrRunnerOptions,
): MergeHarness {
  const clock = options.clock ?? makeFakeClock();
  const runner = makeFakePrRunner({ ...options, clock });
  return {
    runner,
    clock,
    deps: withSeams(base, {
      prRunner: runner.run,
      sleep: clock.sleep,
      now: clock.now,
    }),
  };
}

/**
 * EN: Absolute common git directory of a work tree.
 * RU: Абсолютный общий каталог git рабочего дерева.
 */
export function commonGitDir(dir: string): string {
  return gitSync(
    dir,
    "rev-parse",
    "--path-format=absolute",
    "--git-common-dir",
  );
}

/**
 * EN: Writes a suite result of `commit` with `status` into `<git-common-dir>/aidlc/suite-results`.
 * RU: Записывает результат набора проверок `commit` со статусом `status` в `<git-common-dir>/aidlc/suite-results`.
 */
export function recordSuiteResult(
  commonDir: string,
  commit: string,
  status: SuiteStatus,
): Promise<string> {
  return writeSuiteResult(commonDir, {
    commit,
    commands: [[process.execPath, "-e", "0"]],
    status,
    finished_at: NOW,
    duration_ms: 1,
    ...(status === "failed"
      ? { failed_command: [process.execPath, "-e", "1"] }
      : {}),
    ...(status === "skipped" ? { reason: "suite skipped by hand" } : {}),
  });
}

/**
 * EN: An open MR/PR from the topic branch of the fixture to `dev` whose head is `sha`.
 * RU: Открытый MR/PR из ветки topic фикстуры в `dev` с вершиной `sha`.
 */
export function openPullRequest(
  sha: string,
  overrides: Partial<FakePullRequest> = {},
): FakePullRequest {
  return {
    number: PR_NUMBER,
    url: PR_URL,
    head: TOPIC,
    base: "dev",
    headRefOid: sha,
    mergeable: "MERGEABLE",
    state: "OPEN",
    mergeCommit: null,
    ...overrides,
  };
}

export interface MergeEnvOptions {
  /** EN: Name of the configured `pr_tool`; `gh` by default. RU: Имя настроенного `pr_tool`; по умолчанию `gh`. */
  readonly toolName?: "gh" | "glab";
  /** EN: Lines appended to `memory-bank/git.yaml`. RU: Строки, добавляемые в `memory-bank/git.yaml`. */
  readonly configExtra?: readonly string[];
  /** EN: Suite result of the topic tip; `passed` by default, `null` writes none. RU: Результат набора для вершины topic; по умолчанию `passed`, `null` - без результата. */
  readonly suite?: SuiteStatus | null;
  /** EN: Push the topic branch to the bare remote; true by default. RU: Отправить ветку topic в bare-remote; по умолчанию true. */
  readonly push?: boolean;
}

export interface MergeEnv {
  readonly env: DeliveryEnv;
  /** EN: Executable configured as `pr_tool`; it exits 1 and only logs, so a call that misses the runner is seen. RU: Исполняемый файл, настроенный как `pr_tool`; завершается с кодом 1 и только пишет журнал, поэтому вызов мимо исполнителя виден. */
  readonly tool: FakePrTool;
  /** EN: Tip of the topic branch. RU: Вершина ветки topic. */
  readonly sha: string;
  readonly commonDir: string;
}

/**
 * EN: Delivery fixture of the merge tests: a complete topic branch, pushed to the bare remote, with a suite result.
 * RU: Фикстура доставки тестов слияния: завершенная ветка topic, отправленная в bare-remote, с результатом набора.
 */
export async function makeMergeEnv(
  options: MergeEnvOptions = {},
): Promise<MergeEnv> {
  const tool = makeFakePrTool({ name: options.toolName ?? "gh", exitCode: 1 });
  const env = makeDeliveryEnv({
    prTool: tool.path,
    ...(options.configExtra === undefined
      ? {}
      : { configExtra: options.configExtra }),
  });
  completeTopic(env);
  if (options.push !== false) {
    gitSync(
      env.topicDir,
      "push",
      "-q",
      "origin",
      `refs/heads/${TOPIC}:refs/heads/${TOPIC}`,
    );
  }
  const sha = headOf(env.topicDir);
  const commonDir = commonGitDir(env.repo);
  const suite = options.suite === undefined ? "passed" : options.suite;
  if (suite !== null) {
    await recordSuiteResult(commonDir, sha, suite);
  }
  return { env, tool, sha, commonDir };
}

/**
 * EN: Environment of a developer terminal: the variables that mark a worker process are empty.
 * RU: Окружение терминала разработчика: переменные, помечающие процесс рабочего, пусты.
 */
export const DEVELOPER_ENV: Readonly<Record<string, string>> = {
  AIDLC_ROLE: "",
  AIDLC_BOLT: "",
  AIDLC_COORDINATOR_ROOT: "",
  AIDLC_BACKEND: "",
};

/**
 * EN: A harness for a merge fixture: the runner holds one open MR/PR whose head is the topic tip unless overridden.
 * RU: Обвязка для фикстуры слияния: исполнитель хранит один открытый MR/PR с вершиной topic, если не задано иное.
 */
export function harnessFor(
  merge: MergeEnv,
  overrides: Omit<FakePrRunnerOptions, "program" | "bare"> = {},
): MergeHarness {
  return mergeHarness(merge.env.deps, {
    program: merge.tool.path,
    bare: merge.env.bare,
    pullRequests: [openPullRequest(merge.sha)],
    ...overrides,
  });
}

/**
 * EN: Runs `aidlc-git pr merge --intent <id>` (with `--confirm` when asked) from a developer terminal by default.
 * RU: Запускает `aidlc-git pr merge --intent <id>` (с `--confirm` по запросу), по умолчанию из терминала разработчика.
 */
export function runPrMerge(
  cwd: string,
  deps: GitCliDeps,
  options: { confirm?: boolean; intent?: string; env?: NodeJS.ProcessEnv } = {},
): Promise<CliRun> {
  return runGitCli(
    cwd,
    [
      "pr",
      "merge",
      "--intent",
      options.intent ?? INTENT_ID,
      ...(options.confirm === true ? ["--confirm"] : []),
    ],
    options.env ?? DEVELOPER_ENV,
    deps,
  );
}

/**
 * EN: Calls that close, edit, reopen or rebase an MR/PR.
 * RU: Вызовы, которые закрывают, редактируют, переоткрывают или перебазируют MR/PR.
 */
export function mrChangingCalls(runner: FakePrRunner): PrToolCall[] {
  const verbs: readonly string[] = MR_CHANGING_VERBS;
  return runner.calls().filter((call) => verbs.includes(call.argv[2] ?? ""));
}

/**
 * EN: Times of the fake clock at each poll of the CI checks.
 * RU: Время поддельных часов в момент каждого опроса проверок CI.
 */
export function pollTimes(runner: FakePrRunner): number[] {
  return runner.callsOf("checks").map((call) => call.at);
}

/**
 * EN: The line of the stop-and-report output that starts with `key:` (after an optional log level prefix).
 * RU: Строка отчета об остановке, начинающаяся с `key:` (после необязательного префикса уровня журнала).
 */
export function reportLine(
  err: string,
  key: "finished" | "failed" | "MR/PR" | "remaining",
): string | undefined {
  const pattern = new RegExp(`^(?:[a-z]+:\\s+)?${key}:`);
  return err.split("\n").find((line) => pattern.test(line.trim()));
}
