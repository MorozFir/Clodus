import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { EXCLUSIONS_PATH, isExcluded, parseExclusions } from "./exclusions.js";
import { GITLEAKS_VERSION, runGitleaks } from "./gitleaks.js";
import { findSecrets, loadSecretRules } from "./secret-rules.js";
import type { SecretRule } from "./secret-rules.js";

// EN: Secret scan of the added lines of the staged changes (`pre-commit`). Matched values are never printed.
// RU: Поиск секретов в добавленных строках индексированных изменений (`pre-commit`). Совпавшие значения не выводятся.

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
 * EN: Scans the staged changes with the shared rules and, when the pinned version is installed, with `gitleaks`.
 * EN: Writes message lines through `report` and returns whether the commit is refused. Throws when the catalog, the
 * EN: exclusions or the index cannot be read; the caller must refuse the commit then.
 * RU: Проверяет индексированные изменения общими правилами и, если установлена закрепленная версия, `gitleaks`.
 * RU: Пишет строки сообщений через `report` и возвращает, отклоняется ли коммит. Бросает ошибку, если нельзя прочитать
 * RU: каталог, исключения или индекс; тогда вызывающий обязан отклонить коммит.
 */
export async function scanStagedSecrets(
  context: ScanContext,
  report: (text: string) => void,
): Promise<boolean> {
  const files = await stagedFiles(context.git);
  if (files.length === 0) {
    return false;
  }
  const rules = loadSecretRules(await readFile(CATALOG, "utf8"));
  const exclusions = await readExclusions(context.git);
  let findings = 0;
  for (const file of files) {
    if (isExcluded(file.path, exclusions)) {
      continue;
    }
    for (const block of await addedBlocks(context.git, file)) {
      for (const [line, rule] of blockFindings(block, rules)) {
        findings += 1;
        if (findings <= MAX_REPORTED) {
          report(`${shown(file.path, rules)}:${String(line)}: ${rule}`);
        }
      }
    }
  }
  if (findings > 0) {
    report(
      `${String(findings)} secret finding(s), the commit is refused; remove the value, or record a reviewed sample path in ${EXCLUSIONS_PATH}`,
    );
  }
  const external = await runGitleaks(context.top, context.env, exclusions);
  if (external === "unavailable") {
    report(
      `gitleaks ${GITLEAKS_VERSION} is not available (absent or another version), only the built-in rules ran`,
    );
  } else if (external === "refused") {
    report(
      "gitleaks reported a finding or failed, the commit is refused; its output is withheld",
    );
  }
  return findings > 0 || external === "refused";
}
