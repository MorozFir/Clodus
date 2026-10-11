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
  const hash = /-([0-9a-f]{8})$/.exec(input.intent)?.[1];
  for (const id of await subdirectories(directory)) {
    const file = join(directory, id, "bolt.md");
    const document = await readOptional(file);
    if (document === undefined) {
      continue;
    }
    if (document instanceof Error) {
      // EN: Only a directory that carries the hash of the intent is known to belong to it; for a legacy intent
      // EN: without a hash every unreadable record is counted as its own (fail closed).
      // RU: Только каталог с хэшем интента заведомо ему принадлежит; для старого интента без хэша каждая
      // RU: нечитаемая запись считается его собственной (отказ по умолчанию).
      if (hash !== undefined && !id.endsWith(`-${hash}`)) {
        warnings.push(
          `${file} cannot be read: ${document.message}; the bolt is not checked`,
        );
        continue;
      }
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
  const kinds = new Map(changes.map((change) => [change.path, change.kind]));
  const failures: FinishFailure[] = [];
  for (const [path, kind] of kinds) {
    const other = mirrorOf(path);
    if (other === undefined) {
      continue;
    }
    const otherKind = kinds.get(other);
    if (otherKind === undefined) {
      failures.push({
        check: "docs",
        path,
        message: `${path} changed without ${other}: the documentation is bilingual`,
      });
    } else if (kind !== "D" && otherKind === "D") {
      failures.push({
        check: "docs",
        path,
        message: `${path} is kept while its counterpart ${other} is deleted: the documentation is bilingual`,
      });
    }
  }
  return failures;
}

const SIMPLE_ESCAPES: Readonly<Record<string, number>> = {
  a: 7,
  b: 8,
  t: 9,
  n: 10,
  v: 11,
  f: 12,
  r: 13,
  '"': 34,
  "\\": 92,
};

// EN: Path inside a C-quoted diff header (`"b/..."`); undefined when the quoting is not well formed.
// RU: Путь внутри заголовка diff в C-кавычках (`"b/..."`); undefined, если кавычки оформлены неверно.
function decodeQuoted(header: string): string | undefined {
  if (header.length < 2 || !header.startsWith('"') || !header.endsWith('"')) {
    return undefined;
  }
  const inner = header.slice(1, -1);
  const bytes: number[] = [];
  for (let index = 0; index < inner.length; index += 1) {
    const char = inner.charAt(index);
    if (char === '"') {
      return undefined;
    }
    if (char !== "\\") {
      bytes.push(...Buffer.from(char, "utf8"));
      continue;
    }
    const octal = /^[0-3][0-7]{2}/.exec(inner.slice(index + 1, index + 4));
    if (octal !== null) {
      bytes.push(Number.parseInt(octal[0], 8));
      index += 3;
      continue;
    }
    const simple = SIMPLE_ESCAPES[inner.charAt(index + 1)];
    if (simple === undefined) {
      return undefined;
    }
    bytes.push(simple);
    index += 1;
  }
  return Buffer.from(bytes).toString("utf8");
}

const HUNK = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

const isAllowed = (path: string): boolean =>
  ALLOWED_PATHS.some((entry) =>
    entry.endsWith("/") ? path.startsWith(entry) : path === entry,
  );

/**
 * EN: Cuts what follows the closing quote of a C-quoted header (git appends a TAB when the name has a space); a
 * EN: header without a closing quote is returned unchanged and fails to decode.
 * RU: Отрезает все после закрывающей кавычки заголовка в C-кавычках (git добавляет TAB, если в имени есть пробел);
 * RU: заголовок без закрывающей кавычки возвращается без изменений и не декодируется.
 */
function trimAfterClosingQuote(header: string): string {
  for (let index = 1; index < header.length; index += 1) {
    const char = header[index];
    if (char === "\\") {
      index += 1;
    } else if (char === '"') {
      return header.slice(0, index + 1);
    }
  }
  return header;
}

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
        const header = text.slice(4);
        let target: string | undefined;
        if (header.startsWith('"')) {
          target = decodeQuoted(trimAfterClosingQuote(header));
          if (target === undefined) {
            failures.push({
              check: "pattern",
              message: `diff header ${header} cannot be parsed; its added lines are not scanned`,
            });
          }
        } else {
          target = header.replace(/\t.*$/, "");
        }
        path = target?.startsWith("b/") === true ? target.slice(2) : undefined;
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
