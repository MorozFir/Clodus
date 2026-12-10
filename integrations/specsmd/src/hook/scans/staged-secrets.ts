import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { EXCLUSIONS_PATH, isExcluded, parseExclusions } from "./exclusions.js";
import { GITLEAKS_VERSION, runGitleaks } from "./gitleaks.js";
import { hasPersonalPath, isPersonalPathScoped } from "./personal-paths.js";
import { findSecrets, loadSecretRules } from "./secret-rules.js";
import type { SecretRule } from "./secret-rules.js";
import { findInvisible, isUnicodeScoped } from "./unicode.js";

// EN: Scan of the added lines of the staged changes (`pre-commit`): secrets, invisible characters and personal paths.
// EN: Matched values are never printed.
// RU: Проверка добавленных строк индексированных изменений (`pre-commit`): секреты, невидимые символы и личные пути.
// RU: Совпавшие значения не выводятся.

// EN: Repository of this package; `src` and `dist` lie at the same depth.
// RU: Репозиторий этого пакета; `src` и `dist` лежат на одной глубине.
const CATALOG = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../../../..",
  "internal/research/guard/secret-rules.json",
);
const MAX_REPORTED = 50;
const HUNK = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/;
const REPLACEMENT = "\uFFFD";
const CONTROL_CHARACTERS = /\p{Cc}/u;

export type GitRunner = (
  args: readonly string[],
) => Promise<{ readonly status: number | null; readonly stdout: string }>;

export type ScanRule = "secret" | "unicode" | "personal-path";

export type ScanReport = (rule: ScanRule, text: string) => void;

export interface ScanContext {
  readonly top: string;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly git: GitRunner;
}

interface StagedFile {
  readonly path: string;
  /** EN: Source path of a rename or copy. RU: Исходный путь при переименовании или копировании. */
  readonly source?: string;
}

interface Block {
  readonly start: number;
  readonly lines: string[];
}

async function output(
  git: GitRunner,
  args: readonly string[],
): Promise<string> {
  const result = await git(args);
  if (result.status !== 0) {
    throw new Error("the staged changes cannot be read (git failed)");
  }
  return result.stdout;
}

async function stagedFiles(git: GitRunner): Promise<StagedFile[]> {
  const fields = (
    await output(git, [
      "diff",
      "--cached",
      "--name-status",
      "-z",
      "-M",
      "--diff-filter=d",
      "--ignore-submodules=all",
    ])
  ).split("\0");
  const files: StagedFile[] = [];
  for (let at = 0; at + 1 < fields.length;) {
    const moved = /^[RC]/.test(fields[at] ?? "");
    const source = moved ? fields[at + 1] : undefined;
    const path = fields[at + (moved ? 2 : 1)] ?? "";
    at += moved ? 3 : 2;
    // EN: A path that is not UTF-8 cannot be passed back to git, so it would silently stay unscanned.
    // RU: Путь не в UTF-8 нельзя передать обратно в git, и он молча остался бы непроверенным.
    if (path.includes(REPLACEMENT) || source?.includes(REPLACEMENT)) {
      throw new Error("a staged path is not valid UTF-8");
    }
    files.push(source === undefined ? { path } : { path, source });
  }
  return files;
}

// EN: Runs of added lines of one file, read from the index blobs.
// RU: Серии добавленных строк одного файла, прочитанные из блобов индекса.
async function addedBlocks(git: GitRunner, file: StagedFile): Promise<Block[]> {
  const patch = await output(git, [
    "--literal-pathspecs",
    "diff",
    "--cached",
    "-M",
    "--text",
    "--no-ext-diff",
    "--no-textconv",
    "--no-color",
    "--unified=0",
    "--inter-hunk-context=0",
    "--",
    ...(file.source === undefined ? [] : [file.source]),
    file.path,
  ]);
  const blocks: Block[] = [];
  let current: Block | undefined;
  for (const text of patch.split("\n")) {
    const header = HUNK.exec(text);
    if (header !== null) {
      current = { start: Number(header[1]), lines: [] };
      blocks.push(current);
    } else if (text.startsWith("diff --git ")) {
      current = undefined;
    } else if (current !== undefined && text.startsWith("+")) {
      current.lines.push(text.slice(1));
    }
  }
  return blocks;
}

// EN: Line number and id of the first matching rule for every added line with a match.
// RU: Номер строки и id первого совпавшего правила для каждой добавленной строки с совпадением.
function blockFindings(
  block: Block,
  rules: readonly SecretRule[],
): [number, string][] {
  const text = block.lines.join("\n");
  const found = new Map<number, string>();
  for (const match of findSecrets(text, rules)) {
    const line =
      block.start + text.slice(0, match.index).split("\n").length - 1;
    if (!found.has(line)) {
      found.set(line, match.rule);
    }
  }
  return [...found].sort(([left], [right]) => left - right);
}

// EN: Line number and finding text for every added line that `check` reports.
// RU: Номер строки и текст находки для каждой добавленной строки, о которой сообщает `check`.
function lineFindings(
  block: Block,
  check: (line: string) => string | undefined,
): [number, string][] {
  return block.lines.flatMap((text, at): [number, string][] => {
    const found = check(text);
    return found === undefined ? [] : [[block.start + at, found]];
  });
}

interface ContentRule {
  readonly rule: ScanRule;
  readonly covers: (path: string) => boolean;
  readonly find: (block: Block) => [number, string][];
  readonly summary: (count: number) => string;
}

// EN: The allow-list applies to the secret rule only.
// RU: Список исключений действует только для правила секретов.
function contentRules(
  secrets: readonly SecretRule[],
  exclusions: readonly string[],
): ContentRule[] {
  return [
    {
      rule: "secret",
      covers: (path) => !isExcluded(path, exclusions),
      find: (block) => blockFindings(block, secrets),
      summary: (count) =>
        `${String(count)} secret finding(s), the commit is refused; remove the value, or record a reviewed sample path in ${EXCLUSIONS_PATH}`,
    },
    {
      rule: "unicode",
      covers: isUnicodeScoped,
      find: (block) => lineFindings(block, findInvisible),
      summary: (count) =>
        `${String(count)} line(s) with invisible characters, the commit is refused; remove the characters`,
    },
    {
      rule: "personal-path",
      covers: isPersonalPathScoped,
      find: (block) =>
        lineFindings(block, (text) =>
          hasPersonalPath(text) ? "personal path" : undefined,
        ),
      summary: (count) =>
        `${String(count)} line(s) with a personal path, the commit is refused; replace the user name with a placeholder`,
    },
  ];
}

async function readExclusions(git: GitRunner): Promise<readonly string[]> {
  const entry = await output(git, [
    "ls-files",
    "--stage",
    "-z",
    "--",
    EXCLUSIONS_PATH,
  ]);
  const blob = entry.split(/\s+/)[1];
  return blob === undefined
    ? []
    : parseExclusions(await output(git, ["cat-file", "blob", blob]));
}

// EN: A path for a message line: withheld when it holds a secret shape itself, escaped when it has control characters.
// RU: Путь для строки сообщения: скрывается, если сам содержит форму секрета, экранируется при управляющих символах.
function shown(path: string, rules: readonly SecretRule[]): string {
  if (findSecrets(path, rules).length > 0) {
    return "(path withheld)";
  }
  return CONTROL_CHARACTERS.test(path) ? JSON.stringify(path) : path;
}

/**
 * EN: Scans the staged changes with the secret, invisible character and personal path rules and, for secrets, with
 * EN: `gitleaks` when the pinned version is installed. Writes message lines through `report` and returns whether the
 * EN: commit is refused. Throws when the catalog, the exclusions or the index cannot be read; the caller must refuse
 * EN: the commit then.
 * RU: Проверяет индексированные изменения правилами секретов, невидимых символов и личных путей, а на секреты также
 * RU: `gitleaks`, если установлена закрепленная версия. Пишет строки сообщений через `report` и возвращает,
 * RU: отклоняется ли коммит. Бросает ошибку, если нельзя прочитать каталог, исключения или индекс; тогда вызывающий
 * RU: обязан отклонить коммит.
 */
export async function scanStaged(
  context: ScanContext,
  report: ScanReport,
): Promise<boolean> {
  const files = await stagedFiles(context.git);
  if (files.length === 0) {
    return false;
  }
  const secrets = loadSecretRules(await readFile(CATALOG, "utf8"));
  const exclusions = await readExclusions(context.git);
  const rules = contentRules(secrets, exclusions);
  const counts = new Map<ScanRule, number>();
  for (const file of files) {
    const covering = rules.filter(({ covers }) => covers(file.path));
    if (covering.length === 0) {
      continue;
    }
    const blocks = await addedBlocks(context.git, file);
    for (const { rule, find } of covering) {
      for (const [line, found] of blocks.flatMap(find)) {
        const count = (counts.get(rule) ?? 0) + 1;
        counts.set(rule, count);
        if (count <= MAX_REPORTED) {
          report(
            rule,
            `${shown(file.path, secrets)}:${String(line)}: ${found}`,
          );
        }
      }
    }
  }
  for (const { rule, summary } of rules) {
    const count = counts.get(rule);
    if (count !== undefined) {
      report(rule, summary(count));
    }
  }
  const external = await runGitleaks(context.top, context.env, exclusions);
  if (external === "unavailable") {
    report(
      "secret",
      `gitleaks ${GITLEAKS_VERSION} is not available (absent or another version), only the built-in rules ran`,
    );
  } else if (external === "refused") {
    report(
      "secret",
      "gitleaks reported a finding or failed, the commit is refused; its output is withheld",
    );
  }
  return counts.size > 0 || external === "refused";
}
