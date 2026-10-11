import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { formatError } from "../../shared/errors.js";
import { readFrontmatter } from "../../shared/frontmatter.js";
import type { GitConfig } from "../config/config.js";
import { RefusalError } from "../errors.js";
import type { Change } from "../messages/changes.js";
import { branchChanges } from "../messages/diff.js";
import { classifyBranchName } from "../rules/branch-names.js";
import { parseGitBlock, readGitBlock } from "../state/git-state.js";
import { defaultGitRun, gitText } from "../worktree/git-run.js";

// EN: Completion checks of `intent finish`: a pure collection of failures.
// RU: Проверки завершенности `intent finish`: чистый сбор нарушений.

export interface FinishFailure {
  readonly check:
    "bolt" | "unit" | "integration" | "branch" | "docs" | "pattern";
  readonly message: string;
  readonly path?: string;
  readonly line?: number;
  readonly pattern?: string;
  readonly branch?: string;
  readonly bolt?: string;
  readonly unit?: string;
}

export interface FinishInput {
  readonly root: string;
  readonly config: GitConfig;
  readonly intent: string;
  readonly base: string;
}

export interface FinishReport {
  readonly failures: readonly FinishFailure[];
  readonly warnings: readonly string[];
}

const HEX_COMMIT = /^[0-9a-f]{7,64}$/i;
const STAGES: readonly ("inception" | "operations")[] = [
  "inception",
  "operations",
];

/**
 * EN: Paths that the pattern scan never reads: directories end with `/`, files are exact root names.
 * RU: Пути, которые проверка шаблонов не читает: каталоги оканчиваются на `/`, файлы - точные имена в корне.
 */
export const ALLOWED_PATHS: readonly string[] = [
  ".claude/",
  ".specsmd/",
  "memory-bank/",
  "CLAUDE.md",
  "CLAUDE.local.md",
];

const filled = (value: string | null | undefined): string | undefined =>
  value === undefined || value === null || value === "" ? undefined : value;

// EN: True when `commit` is a commit that `HEAD` contains.
// RU: Истина, если `commit` - коммит, который содержит `HEAD`.
async function containedInHead(root: string, commit: string): Promise<boolean> {
  if (!HEX_COMMIT.test(commit)) {
    return false;
  }
  const result = await defaultGitRun(
    ["merge-base", "--is-ancestor", commit, "HEAD"],
    { cwd: root },
  );
  return result.status === 0;
}

// EN: Names of the subdirectories of `directory`; a missing directory has none.
// RU: Имена подкаталогов `directory`; у отсутствующего каталога их нет.
async function subdirectories(directory: string): Promise<string[]> {
  try {
    const entries = await readdir(directory, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    throw error;
  }
}

// EN: Frontmatter of a file; undefined for a missing file, a failure with the reason for an unreadable one.
// RU: Frontmatter файла; undefined для отсутствующего файла, нарушение с причиной для нечитаемого.
async function readOptional(
  file: string,
): Promise<Awaited<ReturnType<typeof readFrontmatter>> | undefined | Error> {
  try {
    return await readFrontmatter(file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return undefined;
    }
    return error instanceof Error ? error : new Error(formatError(error));
  }
}

async function checkBoltRecords(
  input: FinishInput,
  failures: FinishFailure[],
  warnings: string[],
): Promise<void> {
  const directory = join(input.root, "memory-bank", "bolts");
  let found = 0;
  for (const id of await subdirectories(directory)) {
    const file = join(directory, id, "bolt.md");
    const document = await readOptional(file);
    if (document === undefined) {
      continue;
    }
    if (document instanceof Error) {
      found += 1;
      failures.push({
        check: "bolt",
        bolt: id,
        message: `bolt ${id}: ${file} cannot be read: ${document.message}`,
      });
      continue;
    }
    if (document.get("intent") !== input.intent) {
      continue;
    }
    found += 1;
    const status = document.get("status");
    const complete = status === "complete";
    if (!complete) {
      failures.push({
        check: "bolt",
        bolt: id,
        message: `bolt ${id} is not complete (status ${typeof status === "string" ? status : "missing"})`,
      });
    }
    const git = parseGitBlock(document.get("git"));
    if (git === undefined) {
      if (complete) {
        warnings.push(
          `bolt ${id} has no git block (legacy bolt): integration is not verified`,
        );
      }
      continue;
    }
    const integrated = filled(git["integrated_commit"]);
    if (integrated === undefined) {
      failures.push({
        check: "integration",
        bolt: id,
        message: `bolt ${id} is not integrated: git.integrated_commit is not recorded`,
      });
    } else if (!(await containedInHead(input.root, integrated))) {
      failures.push({
        check: "integration",
        bolt: id,
        message: `bolt ${id} is not integrated: integrated_commit ${integrated} is not contained in HEAD`,
      });
    }
  }
  if (found === 0) {
    failures.push({
      check: "bolt",
      message: `intent ${input.intent} has no bolt: nothing to finish`,
    });
  }
}

async function checkUnits(
  input: FinishInput,
  failures: FinishFailure[],
): Promise<void> {
  const directory = join(
    input.root,
    "memory-bank",
    "intents",
    input.intent,
    "units",
  );
  for (const unit of await subdirectories(directory)) {
    const file = join(directory, unit, "unit-brief.md");
    const document = await readOptional(file);
    if (document instanceof Error) {
      failures.push({
        check: "unit",
        unit,
        message: `unit ${unit}: ${file} cannot be read: ${document.message}`,
      });
    } else if (document?.get("status") !== "complete") {
      const status = document?.get("status");
      failures.push({
        check: "unit",
        unit,
        message: `unit ${unit} is not complete (${document === undefined ? "unit-brief.md is missing" : `status ${typeof status === "string" ? status : "missing"}`})`,
      });
    }
  }
}

async function checkStages(
  input: FinishInput,
  failures: FinishFailure[],
): Promise<void> {
  const file = join(
    input.root,
    "memory-bank",
    "intents",
    input.intent,
    "requirements.md",
  );
  let block: Awaited<ReturnType<typeof readGitBlock>>;
  try {
    block = await readGitBlock(file);
  } catch (error) {
    throw new RefusalError(`intent ${input.intent}: cannot read ${file}`, {
      cause: error,
    });
  }
  for (const stage of STAGES) {
    const branch = filled(block?.[`${stage}_branch`]);
    if (branch === undefined) {
      continue;
    }
    const commit = filled(block?.[`${stage}_integrated_commit`]);
    if (commit === undefined || !(await containedInHead(input.root, commit))) {
      failures.push({
        check: "integration",
        branch,
        message: `${stage} stage ${branch} of intent ${input.intent} is not integrated: ${stage}_integrated_commit ${commit === undefined ? "is not recorded" : `${commit} is not contained in HEAD`}`,
      });
    }
  }
}

/**
 * EN: Bolts and units of the intent and the integration records of its stages.
 * RU: Болты и модули интента и записи интеграции его стадий.
 */
export async function checkBolts(input: FinishInput): Promise<FinishReport> {
  const failures: FinishFailure[] = [];
  const warnings: string[] = [];
  await checkBoltRecords(input, failures, warnings);
  await checkUnits(input, failures);
  await checkStages(input, failures);
  return { failures, warnings };
}

/**
 * EN: Work branches of the intent that `HEAD` does not contain.
 * RU: Рабочие ветки интента, которых `HEAD` не содержит.
 */
export async function checkWorkBranches(
  input: FinishInput,
): Promise<FinishFailure[]> {
  const { remote } = input.config;
  const listing = await gitText(
    defaultGitRun,
    input.root,
    [
      "for-each-ref",
      "--no-merged=HEAD",
      "--format=%(refname)",
      "refs/heads",
      `refs/remotes/${remote}`,
    ],
    "list branches",
  );
  const failures: FinishFailure[] = [];
  for (const ref of listing.split("\n")) {
    const local = ref.startsWith("refs/heads/");
    const name = local
      ? ref.slice("refs/heads/".length)
      : ref.slice(`refs/remotes/`.length);
    const short = local ? name : name.slice(remote.length + 1);
    const found = classifyBranchName(short, input.config);
    if (ref === "" || found.kind !== "work" || found.intent !== input.intent) {
      continue;
    }
    failures.push({
      check: "branch",
      branch: name,
      message: `work branch ${name} of intent ${input.intent} is not merged into HEAD`,
    });
  }
  return failures;
}

const mirrorOf = (path: string): string | undefined => {
  if (path.startsWith("docs/en/")) {
    return `docs/ru/${path.slice("docs/en/".length)}`;
  }
  if (path.startsWith("docs/ru/")) {
    return `docs/en/${path.slice("docs/ru/".length)}`;
  }
  if (path === "README.md") {
    return "README.ru.md";
  }
  return path === "README.ru.md" ? "README.md" : undefined;
};

/**
 * EN: Docs mirror of the changed paths: `docs/en/<p>` and `docs/ru/<p>`, `README.md` and `README.ru.md`.
 * RU: Зеркало документации по измененным путям: `docs/en/<p>` и `docs/ru/<p>`, `README.md` и `README.ru.md`.
 */
export function checkDocsMirror(changes: readonly Change[]): FinishFailure[] {
  const changed = new Set(changes.map((change) => change.path));
  const failures: FinishFailure[] = [];
  for (const path of changed) {
    const other = mirrorOf(path);
    if (other !== undefined && !changed.has(other)) {
      failures.push({
        check: "docs",
        path,
        message: `${path} changed without ${other}: the documentation is bilingual`,
      });
    }
  }
  return failures;
}

const HUNK = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

const isAllowed = (path: string): boolean =>
  ALLOWED_PATHS.some((entry) =>
    entry.endsWith("/") ? path.startsWith(entry) : path === entry,
  );

/**
 * EN: Lines added by a `git diff -U0` text that match a pattern, outside `ALLOWED_PATHS`.
 * RU: Строки, добавленные текстом `git diff -U0`, которые совпадают с шаблоном, вне `ALLOWED_PATHS`.
 */
export function scanForbiddenPatterns(
  diff: string,
  patterns: readonly string[],
): FinishFailure[] {
  const expressions = patterns.map(
    (pattern) => [pattern, new RegExp(pattern)] as const,
  );
  const failures: FinishFailure[] = [];
  let path: string | undefined;
  let inHunk = false;
  let line = 0;
  for (const text of diff.split("\n")) {
    if (text.startsWith("diff --git ")) {
      path = undefined;
      inHunk = false;
      continue;
    }
    if (!inHunk) {
      if (text.startsWith("+++ ")) {
        const target = text.slice(4).replace(/\t.*$/, "");
        path = target.startsWith("b/") ? target.slice(2) : undefined;
      } else {
        const hunk = HUNK.exec(text);
        if (hunk !== null) {
          inHunk = true;
          line = Number(hunk[1]);
        }
      }
      continue;
    }
    const hunk = HUNK.exec(text);
    if (hunk !== null) {
      line = Number(hunk[1]);
    } else if (text.startsWith("+")) {
      if (path !== undefined && !isAllowed(path)) {
        const added = text.slice(1);
        for (const [pattern, expression] of expressions) {
          if (expression.test(added)) {
            failures.push({
              check: "pattern",
              path,
              line,
              pattern,
              message: `${path}:${String(line)} matches forbidden pattern ${pattern}`,
            });
          }
        }
      }
      line += 1;
    }
  }
  return failures;
}

/**
 * EN: Runs every check; a failure never hides another.
 * RU: Выполняет все проверки; нарушение никогда не скрывает другое.
 */
export async function runFinishChecks(
  input: FinishInput,
): Promise<FinishReport> {
  const range = `${input.config.remote}/${input.base}`;
  const bolts = await checkBolts(input);
  const branches = await checkWorkBranches(input);
  const changes = await branchChanges(defaultGitRun, input.root, range, "HEAD");
  const diff = await gitText(
    defaultGitRun,
    input.root,
    [
      "diff",
      "-U0",
      "--no-color",
      "--no-ext-diff",
      "--no-renames",
      "--src-prefix=a/",
      "--dst-prefix=b/",
      `${range}...HEAD`,
    ],
    `read the diff against ${range}`,
  );
  return {
    failures: [
      ...bolts.failures,
      ...branches,
      ...checkDocsMirror(changes),
      ...scanForbiddenPatterns(diff, input.config.commit.forbidden_patterns),
    ],
    warnings: bolts.warnings,
  };
}
