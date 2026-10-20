// EN: Fixtures of the tests of `aidlc-git migrate`: a repository with a bare remote checked out on a topic branch, the
// EN: record shapes found in the memory bank of this project (v1 intent blocks, intents without a block, v1 bolt blocks
// EN: with `integrated_commit`, bolts without a block), historical `integrate bolt` merges without trailers and trailer
// EN: merges, and readers that compare a file outside its `git:` block. Excluded from the build and from coverage.
// RU: Фикстуры тестов `aidlc-git migrate`: репозиторий с bare-remote, выбранный на ветке topic, формы записей из
// RU: memory bank этого проекта (блоки интентов v1, интенты без блока, блоки болтов v1 с `integrated_commit`, болты без
// RU: блока), исторические слияния `integrate bolt` без трейлеров и слияния с трейлерами, а также чтение файла вне его
// RU: блока `git:`. Исключены из сборки и покрытия.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gitSync, writeFiles } from "../../shared/test-helpers.js";
import {
  boltTrailers,
  commitAll,
  gitBlockOf,
  headOf,
  makeRealTempDir,
  makeRepoWithRemote,
  parseSingleJson,
  runGitCli,
  type CliRun,
} from "../test-helpers.js";

export const STATE_V2 = "aidlc-git-state/v2";

/**
 * EN: Target branch configured in `memory-bank/git.yaml` of the fixture; differs from the `dev` of the old blocks.
 * RU: Целевая ветка в `memory-bank/git.yaml` фикстуры; отличается от `dev` старых блоков.
 */
export const PROJECT_TARGET = "main";

/**
 * EN: Topic branch checked out in the fixture repository.
 * RU: Ветка topic, выбранная в репозитории фикстуры.
 */
export const CURRENT_TOPIC = "feature/parallelisation";

export interface MigrationRepo {
  /** EN: Main work tree, checked out on the topic branch. RU: Основное рабочее дерево на ветке topic. */
  readonly repo: string;
  readonly bare: string;
  /** EN: Commit of the topic branch before any record or merge. RU: Коммит ветки topic до записей и слияний. */
  readonly base: string;
}

/**
 * EN: A repository with `origin/dev` and `origin/main`, checked out on `topic` from `main`; `memory-bank/git.yaml` holds
 * EN: the provider `git` and `target_branch` (`main` by default).
 * RU: Репозиторий с `origin/dev` и `origin/main`, выбранный на `topic` от `main`; `memory-bank/git.yaml` содержит
 * RU: провайдер `git` и `target_branch` (по умолчанию `main`).
 */
export function makeMigrationRepo(
  options: { target?: string; topic?: string } = {},
): MigrationRepo {
  const root = makeRealTempDir("aidlc-wtroot-");
  const made = makeRepoWithRemote({
    "memory-bank/git.yaml": [
      "schema: aidlc-git/v1",
      "worktree_provider: git",
      `worktree_root: ${JSON.stringify(root)}`,
      `target_branch: ${options.target ?? PROJECT_TARGET}`,
      "",
    ].join("\n"),
  });
  const repo = made.repo;
  gitSync(repo, "config", "user.name", "Test");
  gitSync(repo, "config", "user.email", "test@example.invalid");
  gitSync(repo, "push", "-q", "origin", "main");
  gitSync(repo, "fetch", "-q", "origin");
  gitSync(repo, "checkout", "-q", "-b", options.topic ?? CURRENT_TOPIC);
  return { repo, bare: made.bare, base: headOf(repo) };
}

/**
 * EN: Repository-relative path of the `requirements.md` of an intent.
 * RU: Путь `requirements.md` интента относительно корня репозитория.
 */
export function requirementsPath(intent: string): string {
  return `memory-bank/intents/${intent}/requirements.md`;
}

/**
 * EN: Repository-relative path of the `bolt.md` of a bolt.
 * RU: Путь `bolt.md` болта относительно корня репозитория.
 */
export function boltPath(bolt: string): string {
  return `memory-bank/bolts/${bolt}/bolt.md`;
}

/**
 * EN: Old work branch name of a bolt: `<topic>--construction--<segment>--<intent>`.
 * RU: Имя старой рабочей ветки болта: `<topic>--construction--<segment>--<intent>`.
 */
export function oldWorkBranch(
  topic: string,
  segment: string,
  intent: string,
): string {
  return `${topic}--construction--${segment}--${intent}`;
}

/**
 * EN: Commits `files` on a new branch from `HEAD`, merges it into the current branch with `--no-ff` and the historical
 * EN: subject `merge(<intent>): integrate bolt <bolt>` without trailers, deletes the branch unless `keep` is set and
 * EN: returns the merge commit.
 * RU: Коммитит `files` в новую ветку от `HEAD`, сливает ее в текущую ветку с `--no-ff` и историческим заголовком
 * RU: `merge(<intent>): integrate bolt <bolt>` без трейлеров, удаляет ветку, если не задан `keep`, и возвращает коммит
 * RU: слияния.
 */
export function historicalMerge(
  repo: string,
  intent: string,
  bolt: string,
  branch: string,
  options: { keep?: boolean } = {},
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
  if (options.keep !== true) {
    gitSync(repo, "branch", "-D", branch);
  }
  return headOf(repo);
}

/**
 * EN: Like `historicalMerge`, but the merge carries the trailers `Bolt:` and `Intent:` and the branch is `bolt/<bolt>`.
 * RU: Как `historicalMerge`, но слияние несет трейлеры `Bolt:` и `Intent:`, а ветка - `bolt/<bolt>`.
 */
export function trailerMergeOf(
  repo: string,
  intent: string,
  bolt: string,
): string {
  const current = gitSync(repo, "symbolic-ref", "--short", "HEAD");
  const branch = `bolt/${bolt}`;
  gitSync(repo, "checkout", "-q", "-b", branch);
  writeFiles(repo, { [`src/${bolt}.ts`]: `export const bolt = "${bolt}";\n` });
  gitSync(repo, "add", "-A");
  gitSync(
    repo,
    "commit",
    "-q",
    "-m",
    `docs(core): complete bolt ${bolt}`,
    "-m",
    boltTrailers(bolt, intent),
  );
  gitSync(repo, "checkout", "-q", current);
  gitSync(
    repo,
    "merge",
    "-q",
    "--no-ff",
    "-m",
    `merge(${intent}): integrate bolt ${bolt}`,
    "-m",
    boltTrailers(bolt, intent),
    `refs/heads/${branch}`,
  );
  gitSync(repo, "branch", "-D", branch);
  return headOf(repo);
}

/**
 * EN: Writes `files` into the work tree and commits them; returns the new `HEAD`.
 * RU: Записывает `files` в рабочее дерево и коммитит их; возвращает новый `HEAD`.
 */
export function recordFiles(
  repo: string,
  files: Record<string, string>,
  message = "docs(memory-bank): record artifacts",
): string {
  writeFiles(repo, files);
  return commitAll(repo, message);
}

// ---------------------------------------------------------------------------------------------------------------------
// EN: Record texts in the shapes of the memory bank of this project.
// RU: Тексты записей в формах memory bank этого проекта.
// ---------------------------------------------------------------------------------------------------------------------

/**
 * EN: A `requirements.md` with the frontmatter `head` lines, an optional `git:` block given as its lines, and a body.
 * RU: `requirements.md` со строками frontmatter `head`, необязательным блоком `git:`, заданным его строками, и телом.
 */
export function intentText(
  intent: string,
  options: {
    status?: string;
    git?: readonly string[];
    extra?: readonly string[];
  } = {},
): string {
  return [
    "---",
    `intent: ${intent}`,
    "phase: inception",
    `status: ${options.status ?? "complete"}`,
    ...(options.extra ?? []),
    "created: 2026-10-09T12:38:28.000Z",
    "updated: 2026-10-09T12:49:38.000Z",
    ...(options.git === undefined ? [] : ["git:", ...options.git]),
    "---",
    "",
    `# Intent Requirements: ${intent}`,
    "",
    "## Intent Overview",
    "",
    "Body text that stays byte-identical, with `code`, **bold** and a trailing space ",
    "",
  ].join("\n");
}

/**
 * EN: The `git:` block lines of `gate-stability-scope-e4146226`: every stage key and the providers.
 * RU: Строки блока `git:` интента `gate-stability-scope-e4146226`: все ключи стадий и провайдеры.
 */
export function allStageKeysBlock(topic: string, intent: string): string[] {
  return [
    `  topic_branch: ${topic}`,
    "  base_branch: dev",
    `  topic_worktree: /work/${topic.replace("/", "-")}`,
    `  inception_branch: ${topic}--inception--${intent}`,
    `  inception_worktree: /work/${topic.replace("/", "-")}-inception-${intent}`,
    "  operations_branch: null",
    "  operations_worktree: null",
    "  provider: git",
    "  inception_provider: git",
    "  inception_integrated_commit: c040a488e881702ec60a4969ae717191c00df90a",
    `  operations_provider: orca`,
    "  operations_integrated_commit: null",
  ];
}

/**
 * EN: The `git:` block lines of `git-workflow-87d7fac1`: no `topic_worktree` and no `provider`.
 * RU: Строки блока `git:` интента `git-workflow-87d7fac1`: без `topic_worktree` и без `provider`.
 */
export function noWorktreeBlock(topic: string, intent: string): string[] {
  return [
    `  topic_branch: ${topic}`,
    "  base_branch: dev",
    `  inception_branch: ${topic}--inception--${intent}`,
    "  inception_integrated_commit: 86db0b4c77e11c8a3e3212b826962780fb016a06",
    "  operations_branch: null",
  ];
}

/**
 * EN: The `git:` block lines of `parallelisation-44ef99e2`: `inception_branch: null` and no provider.
 * RU: Строки блока `git:` интента `parallelisation-44ef99e2`: `inception_branch: null` и без провайдера.
 */
export function currentIntentBlock(topic: string, worktree: string): string[] {
  return [
    `  topic_branch: ${topic}`,
    "  base_branch: dev",
    `  topic_worktree: ${worktree}`,
    "  inception_branch: null",
    "  operations_branch: null",
  ];
}

/**
 * EN: A `bolt.md` in the shape of the bolts of this project with an optional `git:` block given as its lines.
 * RU: `bolt.md` в форме болтов этого проекта с необязательным блоком `git:`, заданным его строками.
 */
export function boltText(
  bolt: string,
  intent: string,
  options: {
    status?: string;
    git?: readonly string[];
    workBranch?: string;
  } = {},
): string {
  return [
    "---",
    `id: ${bolt}`,
    "unit: core",
    `intent: ${intent}`,
    "type: tdd-verified-construction-bolt",
    `status: ${options.status ?? "complete"}`,
    "stories:",
    "  - first-story",
    "created: 2026-10-12T12:00:00.000Z",
    'completed: "2026-10-11T23:55:12Z"',
    "current_stage: null",
    "stages_completed:",
    "  - name: plan",
    "    completed: 2026-10-12T12:25:00.000Z",
    "    artifact: vc-01-plan.md",
    "requires_bolts: []",
    "enables_bolts: []",
    "complexity:",
    "  avg_complexity: 2",
    "  testing_scope: 2",
    ...(options.workBranch === undefined
      ? []
      : [`work_branch: ${options.workBranch}`]),
    "owned_paths:",
    "  - integrations/specsmd/src/hook/shell.ts",
    ...(options.git === undefined ? [] : ["git:", ...options.git]),
    "---",
    "",
    `# Bolt: ${bolt}`,
    "",
    "Body of the bolt.",
    "",
  ].join("\n");
}

/**
 * EN: The lines of a v1 bolt block: provider, branch, worktree, base commit, integrated commit and, optionally,
 * EN: `work_branch` inside the block.
 * RU: Строки блока болта v1: провайдер, ветка, worktree, базовый коммит, коммит интеграции и, при необходимости,
 * RU: `work_branch` внутри блока.
 */
export function v1BoltBlock(options: {
  branch: string;
  base: string;
  integrated: string | null;
  workBranch?: string;
  provider?: string;
}): string[] {
  return [
    `  provider: ${options.provider ?? "orca"}`,
    `  branch: ${options.branch}`,
    `  worktree: /work/${options.branch.replaceAll("/", "-")}`,
    `  base_commit: ${options.base}`,
    `  integrated_commit: ${options.integrated ?? "null"}`,
    ...(options.workBranch === undefined
      ? []
      : [`  work_branch: ${options.workBranch}`]),
  ];
}

// ---------------------------------------------------------------------------------------------------------------------
// EN: Runs and readers.
// RU: Запуски и чтение.
// ---------------------------------------------------------------------------------------------------------------------

/**
 * EN: Runs `aidlc-git migrate` with `args` in `repo`.
 * RU: Запускает `aidlc-git migrate` с `args` в `repo`.
 */
export function migrate(
  repo: string,
  args: readonly string[] = [],
): Promise<CliRun> {
  return runGitCli(repo, ["migrate", ...args]);
}

export interface MigrationResultFile {
  readonly path: string;
  readonly kind: string;
  readonly removed: string[];
  readonly added: string[];
}

export interface MigrationResult {
  readonly dry_run: boolean;
  readonly files: MigrationResultFile[];
  readonly not_integrated: string[];
  readonly warnings: string[];
  readonly changed: number;
}

/**
 * EN: The `result` object of a `--json` run of `migrate`.
 * RU: Объект `result` запуска `migrate` с `--json`.
 */
export function migrationResult(run: CliRun): MigrationResult {
  return parseSingleJson(run.out)["result"] as MigrationResult;
}

/**
 * EN: The entry of `path` in a migration result, with its key lists sorted; undefined when the file is not listed.
 * RU: Запись `path` в результате миграции с отсортированными списками ключей; undefined, если файл не указан.
 */
export function fileEntry(
  result: MigrationResult,
  path: string,
): MigrationResultFile | undefined {
  const entry = result.files.find((item) => item.path === path);
  return entry === undefined
    ? undefined
    : {
        path: entry.path,
        kind: entry.kind,
        removed: [...entry.removed].sort(),
        added: [...entry.added].sort(),
      };
}

/**
 * EN: The text of a file without the `git:` line of its frontmatter and the indented lines that follow it, so two
 * EN: versions of a file compare byte for byte outside the block.
 * RU: Текст файла без строки `git:` его frontmatter и следующих за ней строк с отступом, чтобы две версии файла
 * RU: сравнивались байт в байт вне блока.
 */
export function outsideBlock(text: string): string {
  const lines = text.split("\n");
  if (lines[0] !== "---") {
    return text;
  }
  const end = lines.indexOf("---", 1);
  const kept: string[] = [];
  let inBlock = false;
  lines.forEach((line, index) => {
    const inFrontmatter = index > 0 && index < end;
    if (inFrontmatter && line === "git:") {
      inBlock = true;
      return;
    }
    if (inBlock && inFrontmatter && /^\s/.test(line)) {
      return;
    }
    inBlock = false;
    kept.push(line);
  });
  return kept.join("\n");
}

/**
 * EN: Text of a file of the work tree.
 * RU: Текст файла рабочего дерева.
 */
export function textOf(repo: string, path: string): string {
  return readFileSync(join(repo, path), "utf8");
}

/**
 * EN: The `git:` block of a file of the work tree as a plain map, with its keys in file order.
 * RU: Блок `git:` файла рабочего дерева как обычное отображение с ключами в порядке файла.
 */
export function blockOf(repo: string, path: string): Record<string, unknown> {
  return gitBlockOf(join(repo, path));
}

/**
 * EN: True when the frontmatter of the file has a `git:` key.
 * RU: Истина, если во frontmatter файла есть ключ `git:`.
 */
export function hasBlock(repo: string, path: string): boolean {
  const text = textOf(repo, path);
  const end = text.indexOf("\n---", 3);
  return /^git:/m.test(text.slice(0, end === -1 ? text.length : end));
}

/**
 * EN: Lines of stdout that mention `fragment`.
 * RU: Строки stdout, упоминающие `fragment`.
 */
export function linesWith(out: string, fragment: string): string[] {
  return out.split("\n").filter((line) => line.includes(fragment));
}

// ---------------------------------------------------------------------------------------------------------------------
// EN: A tree with one record of every shape and the change that the migration makes to each.
// RU: Дерево с одной записью каждой формы и изменение, которое миграция вносит в каждую.
// ---------------------------------------------------------------------------------------------------------------------

export const MIXED = {
  scopeIntent: "gate-stability-scope-e4146226",
  legacyIntent: "verification-agents",
  currentIntent: "parallelisation-44ef99e2",
  oldBolt: "stability-scope-bolt-tests-e4146226",
  legacyBolt: "verification-core",
  newBolt: "git-model-integration-44ef99e2",
} as const;

export interface ExpectedChange {
  readonly path: string;
  readonly kind: "intent" | "bolt";
  readonly removed: string[];
  readonly added: string[];
}

export interface MixedTree {
  /** EN: Files of the tree, committed. RU: Файлы дерева, закоммиченные. */
  readonly files: Record<string, string>;
  /** EN: Files that the migration changes, with sorted key lists. RU: Файлы, меняемые миграцией, с отсортированными ключами. */
  readonly changes: ExpectedChange[];
  /** EN: Files that the migration leaves unchanged. RU: Файлы, которые миграция не меняет. */
  readonly unchanged: string[];
}

/**
 * EN: Commits into `repo` an intent with every stage key, a legacy intent without a block, a migrated intent, a v1
 * EN: bolt with its historical merge, a legacy complete bolt without a block (historical merge) and a v2 bolt with a
 * EN: leftover `integrated_commit` (trailer merge).
 * RU: Коммитит в `repo` интент со всеми ключами стадий, старый интент без блока, мигрированный интент, болт v1 с
 * RU: историческим слиянием, старый завершенный болт без блока (историческое слияние) и болт v2 с оставшимся
 * RU: `integrated_commit` (слияние с трейлерами).
 */
export function buildMixedTree(made: MigrationRepo): MixedTree {
  const { repo, base } = made;
  const oldBranch = oldWorkBranch(
    "fix/gate-stability-scope",
    "stability-scope-bolt-tests",
    MIXED.scopeIntent,
  );
  const oldMerge = historicalMerge(
    repo,
    MIXED.scopeIntent,
    MIXED.oldBolt,
    oldBranch,
  );
  historicalMerge(
    repo,
    MIXED.legacyIntent,
    MIXED.legacyBolt,
    oldWorkBranch(
      "feature/verification",
      "verification-core",
      MIXED.legacyIntent,
    ),
  );
  const newMerge = trailerMergeOf(repo, MIXED.currentIntent, MIXED.newBolt);
  const files: Record<string, string> = {
    [requirementsPath(MIXED.scopeIntent)]: intentText(MIXED.scopeIntent, {
      git: allStageKeysBlock("fix/gate-stability-scope", MIXED.scopeIntent),
    }),
    [requirementsPath(MIXED.legacyIntent)]: intentText(MIXED.legacyIntent),
    [requirementsPath(MIXED.currentIntent)]: intentText(MIXED.currentIntent, {
      status: "inception-complete",
      git: [
        `  schema: ${STATE_V2}`,
        `  topic_branch: ${CURRENT_TOPIC}`,
        "  target_branch: dev",
        `  topic_worktree: ${repo}`,
      ],
    }),
    [boltPath(MIXED.oldBolt)]: boltText(MIXED.oldBolt, MIXED.scopeIntent, {
      workBranch: oldBranch,
      git: v1BoltBlock({ branch: oldBranch, base, integrated: oldMerge }),
    }),
    [boltPath(MIXED.legacyBolt)]: boltText(
      MIXED.legacyBolt,
      MIXED.legacyIntent,
    ),
    [boltPath(MIXED.newBolt)]: boltText(MIXED.newBolt, MIXED.currentIntent, {
      git: [
        `  schema: ${STATE_V2}`,
        "  provider: orca",
        `  branch: bolt/${MIXED.newBolt}`,
        `  worktree: /work/bolt-${MIXED.newBolt}`,
        `  base_commit: ${base}`,
        `  integrated_commit: ${newMerge}`,
      ],
    }),
  };
  recordFiles(repo, files);
  return {
    files,
    changes: [
      {
        path: requirementsPath(MIXED.scopeIntent),
        kind: "intent",
        removed: [
          "base_branch",
          "inception_branch",
          "inception_integrated_commit",
          "inception_provider",
          "inception_worktree",
          "operations_branch",
          "operations_integrated_commit",
          "operations_provider",
          "operations_worktree",
        ],
        added: ["schema", "target_branch"],
      },
      {
        path: requirementsPath(MIXED.legacyIntent),
        kind: "intent",
        removed: [],
        added: ["schema", "target_branch", "topic_branch", "topic_worktree"],
      },
      {
        path: boltPath(MIXED.oldBolt),
        kind: "bolt",
        removed: ["integrated_commit"],
        added: ["schema"],
      },
      {
        path: boltPath(MIXED.legacyBolt),
        kind: "bolt",
        removed: [],
        added: ["base_commit", "branch", "provider", "schema", "worktree"],
      },
      {
        path: boltPath(MIXED.newBolt),
        kind: "bolt",
        removed: ["integrated_commit"],
        added: [],
      },
    ],
    unchanged: [requirementsPath(MIXED.currentIntent)],
  };
}
