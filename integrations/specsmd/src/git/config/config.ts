import { existsSync, realpathSync } from "node:fs";
import { readFile } from "node:fs/promises";
import {
  basename,
  dirname,
  isAbsolute,
  join,
  relative,
  resolve,
  sep,
} from "node:path";
import { parse as parseYaml } from "yaml";
import { AidlcError } from "../../shared/errors.js";
import { GIT_EXIT } from "../../shared/exit-codes.js";
import {
  overlaySettings,
  readPersonalSettings,
} from "../../shared/settings-overlay.js";
import { gitAcceptsBranchName } from "../worktree/ref-format.js";

// EN: Configuration `memory-bank/git.yaml` (schema `aidlc-git/v1`): loading, validation and defaults.
// RU: Конфигурация `memory-bank/git.yaml` (схема `aidlc-git/v1`): загрузка, проверка и значения по умолчанию.

/**
 * EN: Commit and MR/PR text rules of the `commit:` section; `language` and `style` guide authors and are not validated.
 * RU: Правила текста коммитов и MR/PR из секции `commit:`; `language` и `style` направляют авторов и не проверяются.
 */
export interface CommitRules {
  readonly convention: "conventional-commits";
  readonly types: readonly string[];
  readonly scope: "required" | "optional";
  readonly body_required: boolean;
  /** EN: Case-sensitive JavaScript regular expressions. RU: Регулярные выражения JavaScript с учетом регистра. */
  readonly forbidden_patterns: readonly string[];
  readonly language: "en" | "ru" | "any";
  readonly style: string;
}

/**
 * EN: Size limits of the generated MR/PR body and the CI gate of `pr merge` of the `merge_request:` section.
 * RU: Ограничения размера создаваемого тела MR/PR и шлюз CI команды `pr merge` из секции `merge_request:`.
 */
export interface MergeRequestRules {
  /** EN: Maximum body length in UTF-16 code units. RU: Максимальная длина тела в единицах UTF-16. */
  readonly body_max_length: number;
  /** EN: A module with more files is listed as counts per status. RU: Модуль с большим числом файлов выводится как количества по статусам. */
  readonly module_files_threshold: number;
  /** EN: An MR/PR without CI checks is not merged when true. RU: MR/PR без проверок CI не сливается, если true. */
  readonly require_ci: boolean;
  /** EN: Longest wait for pending CI checks, in milliseconds. RU: Наибольшее ожидание незавершенных проверок CI в миллисекундах. */
  readonly ci_wait_ms: number;
}

/**
 * EN: Project suite of the `suite:` section: argument arrays run in order without a shell after each integration merge
 * EN: and before `intent finish`.
 * RU: Набор проверок проекта из секции `suite:`: массивы аргументов, выполняемые по порядку без shell после каждого
 * RU: слияния интеграции и перед `intent finish`.
 */
export interface SuiteConfig {
  readonly trusted_ignored_paths?: readonly string[];
  readonly commands: readonly (readonly string[])[];
}

/**
 * EN: Effective git configuration after defaults are applied.
 * RU: Действующая конфигурация git после применения значений по умолчанию.
 */
export interface GitConfig {
  /** EN: Branch that intents are delivered to; `base_branch` is read as its alias. RU: Ветка, в которую доставляются интенты; `base_branch` читается как ее псевдоним. */
  readonly target_branch: string;
  /** EN: `when-isolated`: a bolt gets `bolt/<bolt-id>` only with `--isolated`; `always`: every bolt. RU: `when-isolated`: болт получает `bolt/<bolt-id>` только с `--isolated`; `always`: каждый болт. */
  readonly bolt_branches: "when-isolated" | "always";
  readonly protected_branches: readonly string[];
  readonly remote: string;
  readonly worktree_provider: "orca" | "git";
  /** EN: `null` in the defaults: the parent directory of the current work tree. RU: `null` в значениях по умолчанию: родительский каталог текущего рабочего дерева. */
  readonly worktree_root: string | null;
  readonly bolt_integration: "local-merge" | "pr";
  readonly merge_strategy: "no-ff";
  readonly pr_tool: string;
  readonly name_max_length: number;
  readonly commit: CommitRules;
  readonly merge_request: MergeRequestRules;
  readonly suite: SuiteConfig;
}

const SCHEMA = "aidlc-git/v1";
const CONFIG_PATH = ["memory-bank", "git.yaml"] as const;

// EN: Commit style guidance: the wording of the commit rules of the project instructions, section 2.
// RU: Рекомендации по стилю коммитов: формулировки правил коммитов из раздела 2 инструкций проекта.
const DEFAULT_STYLE = [
  "Text is dry, strict and purely technical. It describes the diff between the source branch and the",
  "branch being merged as precisely as possible: what changed, where, and the technical reason.",
  "No emotional, promotional or conversational wording, no filler, no emojis.",
  "Commit format: Conventional Commits - <type>(<scope>): <summary>; the body lists concrete changes",
  "(files/modules, behavior, interfaces, migrations, breaking changes).",
  "MR/PR description: summary of the diff, list of changes per module, breaking changes, verification",
  "steps. Issue: observed behavior, expected behavior, reproduction, affected components.",
  "Language of commits, MR/PR and issues: English.",
].join("\n");

/**
 * EN: Default configuration used when `memory-bank/git.yaml` or one of its keys is absent.
 * RU: Конфигурация по умолчанию, если `memory-bank/git.yaml` или его ключ отсутствует.
 */
export const DEFAULT_GIT_CONFIG: GitConfig = {
  target_branch: "dev",
  bolt_branches: "when-isolated",
  protected_branches: ["main", "dev"],
  remote: "origin",
  worktree_provider: "orca",
  worktree_root: null,
  bolt_integration: "local-merge",
  merge_strategy: "no-ff",
  pr_tool: "gh",
  name_max_length: 120,
  commit: {
    convention: "conventional-commits",
    types: [
      "feat",
      "fix",
      "docs",
      "style",
      "refactor",
      "perf",
      "test",
      "build",
      "ci",
      "chore",
      "revert",
      "merge",
    ],
    scope: "required",
    body_required: false,
    forbidden_patterns: ["Co-[Aa]uthored-[Bb]y:", "[Gg]enerated (with|by)"],
    language: "en",
    style: DEFAULT_STYLE,
  },
  merge_request: {
    body_max_length: 65536,
    module_files_threshold: 20,
    require_ci: true,
    ci_wait_ms: 1_800_000,
  },
  suite: {
    commands: [
      ["make", "check"],
      ["npm", "run", "check"],
    ],
  },
};

/**
 * EN: Invalid configuration file; exit code 7. The message lists the JSON path of every error.
 * RU: Некорректный файл конфигурации; код завершения 7. Сообщение перечисляет JSON-путь каждой ошибки.
 */
export class GitConfigError extends AidlcError {
  readonly problems: readonly string[];

  constructor(problems: readonly string[], options: { cause?: unknown } = {}) {
    super("git-config", problems.join("; "), {
      exitCode: GIT_EXIT.CONFIG,
      ...options,
    });
    this.problems = problems;
  }
}

type Json = Record<string, unknown>;

function isRecord(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// EN: Collects errors with their JSON path so that all of them are reported at once.
// RU: Собирает ошибки с JSON-путем, чтобы сообщить обо всех сразу.
class Issues {
  readonly list: string[] = [];
  add(path: string, message: string): void {
    this.list.push(`${path}: ${message}`);
  }
}

function checkUnknownKeys(
  value: Json,
  allowed: readonly string[],
  prefix: string,
  issues: Issues,
): void {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) {
      issues.add(`${prefix}${key}`, "unknown key");
    }
  }
}

function pickString(
  value: Json,
  key: string,
  prefix: string,
  issues: Issues,
  fallback: string,
  pattern?: { regex: RegExp; hint: string },
): string {
  const item = value[key];
  if (item === undefined) {
    return fallback;
  }
  if (typeof item !== "string" || item === "") {
    issues.add(`${prefix}${key}`, "must be a non-empty string");
    return fallback;
  }
  if (pattern !== undefined && !pattern.regex.test(item)) {
    issues.add(`${prefix}${key}`, pattern.hint);
    return fallback;
  }
  return item;
}

function pickEnum<T extends string>(
  value: Json,
  key: string,
  prefix: string,
  issues: Issues,
  allowed: readonly T[],
  fallback: T,
): T {
  const item = value[key];
  if (item === undefined) {
    return fallback;
  }
  if (
    typeof item === "string" &&
    (allowed as readonly string[]).includes(item)
  ) {
    return item as T;
  }
  issues.add(`${prefix}${key}`, `must be one of ${allowed.join(", ")}`);
  return fallback;
}

function pickStringList(
  value: Json,
  key: string,
  prefix: string,
  issues: Issues,
  fallback: readonly string[],
  check?: (item: string, path: string) => void,
): readonly string[] {
  const item = value[key];
  if (item === undefined) {
    return [...fallback];
  }
  if (!Array.isArray(item)) {
    issues.add(`${prefix}${key}`, "must be an array of non-empty strings");
    return [...fallback];
  }
  const result: string[] = [];
  item.forEach((entry: unknown, index) => {
    const path = `${prefix}${key}[${String(index)}]`;
    if (typeof entry !== "string" || entry === "") {
      issues.add(path, "must be a non-empty string");
      return;
    }
    check?.(entry, path);
    result.push(entry);
  });
  return result;
}

const REF_NAME = {
  regex: /^[A-Za-z0-9][A-Za-z0-9._/-]*$/,
  hint: "must be a name of letters, digits, '.', '_', '-' and '/' that does not start with '-'",
};

// EN: `target_branch`, or the old key `base_branch` as its alias; both keys with different values are an error that
// EN: names `target_branch`.
// RU: `target_branch` либо старый ключ `base_branch` как его псевдоним; оба ключа с разными значениями - ошибка с
// RU: названием `target_branch`.
function pickTargetBranch(raw: Json, issues: Issues, fallback: string): string {
  const target = pickString(raw, "target_branch", "", issues, "", REF_NAME);
  const alias = pickString(raw, "base_branch", "", issues, "", REF_NAME);
  if (target !== "" && alias !== "" && target !== alias) {
    issues.add(
      "target_branch",
      `"${target}" differs from the old key base_branch "${alias}"; keep only target_branch`,
    );
  }
  return target !== "" ? target : alias !== "" ? alias : fallback;
}

function validateCommit(raw: unknown, issues: Issues): CommitRules {
  const defaults = DEFAULT_GIT_CONFIG.commit;
  if (raw === undefined) {
    return {
      ...defaults,
      types: [...defaults.types],
      forbidden_patterns: [...defaults.forbidden_patterns],
    };
  }
  if (!isRecord(raw)) {
    issues.add("commit", "must be an object");
    return { ...defaults };
  }
  checkUnknownKeys(
    raw,
    [
      "convention",
      "types",
      "scope",
      "body_required",
      "forbidden_patterns",
      "language",
      "style",
    ],
    "commit.",
    issues,
  );
  const convention = pickEnum(
    raw,
    "convention",
    "commit.",
    issues,
    ["conventional-commits"] as const,
    defaults.convention,
  );
  const types = pickStringList(
    raw,
    "types",
    "commit.",
    issues,
    defaults.types,
    (item, path) => {
      if (!/^[A-Za-z][A-Za-z0-9-]*$/.test(item)) {
        issues.add(path, "must be a word of letters, digits and '-'");
      }
    },
  );
  if (
    raw["types"] !== undefined &&
    types.length === 0 &&
    Array.isArray(raw["types"])
  ) {
    issues.add("commit.types", "must not be empty");
  }
  const scope = pickEnum(
    raw,
    "scope",
    "commit.",
    issues,
    ["required", "optional"] as const,
    defaults.scope,
  );
  let bodyRequired = defaults.body_required;
  if (raw["body_required"] !== undefined) {
    if (typeof raw["body_required"] === "boolean") {
      bodyRequired = raw["body_required"];
    } else {
      issues.add("commit.body_required", "must be a boolean");
    }
  }
  const patterns = pickStringList(
    raw,
    "forbidden_patterns",
    "commit.",
    issues,
    defaults.forbidden_patterns,
    (item, path) => {
      try {
        new RegExp(item);
      } catch (error) {
        issues.add(
          path,
          `invalid regular expression: ${(error as Error).message}`,
        );
      }
    },
  );
  const language = pickEnum(
    raw,
    "language",
    "commit.",
    issues,
    ["en", "ru", "any"] as const,
    defaults.language,
  );
  let style = defaults.style;
  if (raw["style"] !== undefined) {
    if (typeof raw["style"] === "string") {
      style = raw["style"];
    } else {
      issues.add("commit.style", "must be a string");
    }
  }
  return {
    convention,
    types,
    scope,
    body_required: bodyRequired,
    forbidden_patterns: patterns,
    language,
    style,
  };
}

// EN: A positive integer value of `key`; anything else is an error with the JSON path of the key.
// RU: Положительное целое значение `key`; иное значение - ошибка с JSON-путем ключа.
function pickPositiveInteger(
  value: Json,
  key: string,
  prefix: string,
  issues: Issues,
  fallback: number,
): number {
  const item = value[key];
  if (item === undefined) {
    return fallback;
  }
  if (typeof item === "number" && Number.isInteger(item) && item > 0) {
    return item;
  }
  issues.add(`${prefix}${key}`, "must be a positive integer");
  return fallback;
}

// EN: The `merge_request:` section: unknown keys and invalid values are reported with their JSON path.
// RU: Секция `merge_request:`: неизвестные ключи и неверные значения сообщаются с JSON-путем.
function validateMergeRequest(raw: unknown, issues: Issues): MergeRequestRules {
  const defaults = DEFAULT_GIT_CONFIG.merge_request;
  if (raw === undefined) {
    return { ...defaults };
  }
  if (!isRecord(raw)) {
    issues.add("merge_request", "must be an object");
    return { ...defaults };
  }
  checkUnknownKeys(
    raw,
    ["body_max_length", "module_files_threshold", "require_ci", "ci_wait_ms"],
    "merge_request.",
    issues,
  );
  let requireCi = defaults.require_ci;
  const rawRequireCi = raw["require_ci"];
  if (typeof rawRequireCi === "boolean") {
    requireCi = rawRequireCi;
  } else if (rawRequireCi !== undefined) {
    issues.add("merge_request.require_ci", "must be a boolean");
  }
  return {
    require_ci: requireCi,
    ci_wait_ms: pickPositiveInteger(
      raw,
      "ci_wait_ms",
      "merge_request.",
      issues,
      defaults.ci_wait_ms,
    ),
    body_max_length: pickPositiveInteger(
      raw,
      "body_max_length",
      "merge_request.",
      issues,
      defaults.body_max_length,
    ),
    module_files_threshold: pickPositiveInteger(
      raw,
      "module_files_threshold",
      "merge_request.",
      issues,
      defaults.module_files_threshold,
    ),
  };
}

// EN: The `suite:` section. `commands` must be a non-empty array of argument arrays, each a non-empty array of non-empty
// EN: strings (a shell line is not accepted); every offending element is reported with its JSON path
// EN: (`suite.commands[1][0]`), in document order.
// RU: Секция `suite:`. `commands` должен быть непустым массивом массивов аргументов, каждый из которых - непустой массив
// RU: непустых строк (строка shell не принимается); каждый неверный элемент сообщается с JSON-путем
// RU: (`suite.commands[1][0]`) в порядке документа.
// EN: Literal repository-relative files or directory prefixes; no root, traversal, glob or metadata trust.
// RU: Буквальные файлы или префиксы каталогов относительно репозитория; без корня, обхода, шаблонов или метаданных.
function validateTrustedIgnored(
  raw: unknown,
  issues: Issues,
): readonly string[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) {
    issues.add(
      "suite.trusted_ignored_paths",
      "must be an array of literal repository-relative paths",
    );
    return [];
  }
  const paths: string[] = [];
  raw.forEach((entry: unknown, index) => {
    const segments =
      typeof entry === "string" ? entry.replace(/\/$/, "").split("/") : [];
    if (
      typeof entry !== "string" ||
      entry === "" ||
      isAbsolute(entry) ||
      /^[a-zA-Z]:/.test(entry) ||
      Array.from(entry).some(
        (character) =>
          "\\*?[]{}".includes(character) ||
          character.charCodeAt(0) < 32 ||
          character.charCodeAt(0) === 127,
      ) ||
      segments.some(
        (segment) =>
          segment === "" ||
          segment === "." ||
          segment === ".." ||
          segment.toLowerCase() === ".git",
      )
    ) {
      issues.add(
        `suite.trusted_ignored_paths[${String(index)}]`,
        "must be a normalized literal repository-relative file or directory prefix without traversal, wildcards or Git metadata",
      );
    } else paths.push(entry);
  });
  return paths;
}

function validateSuite(raw: unknown, issues: Issues): SuiteConfig {
  const trusted = isRecord(raw)
    ? validateTrustedIgnored(raw["trusted_ignored_paths"], issues)
    : undefined;
  const trust = trusted === undefined ? {} : { trusted_ignored_paths: trusted };
  const fallback = (): SuiteConfig => ({
    commands: DEFAULT_GIT_CONFIG.suite.commands.map((command) => [...command]),
    ...trust,
  });
  if (raw === undefined) {
    return fallback();
  }
  if (!isRecord(raw)) {
    issues.add("suite", "must be an object");
    return fallback();
  }
  checkUnknownKeys(
    raw,
    ["commands", "trusted_ignored_paths"],
    "suite.",
    issues,
  );
  const list = raw["commands"];
  if (list === undefined) {
    return fallback();
  }
  if (!Array.isArray(list) || list.length === 0) {
    issues.add(
      "suite.commands",
      "must be a non-empty array of argument arrays, for example [[make, check]]",
    );
    return fallback();
  }
  const commands: string[][] = [];
  list.forEach((entry: unknown, index) => {
    const path = `suite.commands[${String(index)}]`;
    if (!Array.isArray(entry) || entry.length === 0) {
      issues.add(
        path,
        "must be a non-empty array of non-empty strings (program and arguments, not a shell line)",
      );
      return;
    }
    const command: string[] = [];
    entry.forEach((item: unknown, position) => {
      if (typeof item !== "string" || item === "") {
        issues.add(
          `${path}[${String(position)}]`,
          "must be a non-empty string",
        );
        return;
      }
      command.push(item);
    });
    commands.push(command);
  });
  return { commands, ...trust };
}

// EN: Canonical form of a path: the nearest existing ancestor is resolved through symbolic links and the rest is appended.
// RU: Каноническая форма пути: ближайший существующий предок разрешается через символические ссылки, остаток добавляется.
function canonicalPath(path: string): string {
  let existing = resolve(path);
  const rest: string[] = [];
  while (!existsSync(existing)) {
    const parent = dirname(existing);
    if (parent === existing) {
      break;
    }
    rest.unshift(basename(existing));
    existing = parent;
  }
  let real = existing;
  try {
    real = realpathSync(existing);
  } catch {
    // EN: An unreadable ancestor keeps its lexical form. RU: Нечитаемый предок сохраняет лексическую форму.
  }
  return join(real, ...rest);
}

// EN: True when `path` is `parent` or lies below it.
// RU: Истина, если `path` совпадает с `parent` или лежит внутри него.
function isInside(parent: string, path: string): boolean {
  const difference = relative(parent, path);
  return (
    difference === "" ||
    (difference !== ".." &&
      !difference.startsWith(`..${sep}`) &&
      !isAbsolute(difference))
  );
}

/**
 * EN: Validates a parsed `git.yaml` document against the schema and the `worktree_root` confinement to the parent
 * EN: directory of the repository (canonicalised through the nearest existing ancestor); returns the effective
 * EN: configuration (the validation that `loadGitConfig` runs).
 * RU: Проверяет разобранный документ `git.yaml` по схеме и ограничение `worktree_root` родительским каталогом
 * RU: репозитория (с канонизацией через ближайшего существующего предка); возвращает действующую конфигурацию
 * RU: (проверку, которую выполняет `loadGitConfig`).
 */
export function validateGitConfig(raw: unknown, root: string): GitConfig {
  const defaults = DEFAULT_GIT_CONFIG;
  const issues = new Issues();
  if (!isRecord(raw)) {
    throw new GitConfigError([
      `$: must be an object (${CONFIG_PATH.join("/")})`,
    ]);
  }
  checkUnknownKeys(
    raw,
    [
      "schema",
      "target_branch",
      "base_branch",
      "protected_branches",
      "remote",
      "worktree_provider",
      "worktree_root",
      "bolt_integration",
      "bolt_branches",
      "merge_strategy",
      "pr_tool",
      "name_max_length",
      "commit",
      "merge_request",
      "suite",
    ],
    "",
    issues,
  );
  if (raw["schema"] !== undefined && raw["schema"] !== SCHEMA) {
    issues.add("schema", `must be ${SCHEMA}`);
  }
  const targetBranch = pickTargetBranch(raw, issues, defaults.target_branch);
  const protectedBranches = pickStringList(
    raw,
    "protected_branches",
    "",
    issues,
    defaults.protected_branches,
    (item, path) => {
      if (!REF_NAME.regex.test(item)) {
        issues.add(path, REF_NAME.hint);
      }
    },
  );
  const remote = pickString(
    raw,
    "remote",
    "",
    issues,
    defaults.remote,
    REF_NAME,
  );
  const provider = pickEnum(
    raw,
    "worktree_provider",
    "",
    issues,
    ["orca", "git"] as const,
    defaults.worktree_provider,
  );
  let worktreeRoot: string | null = defaults.worktree_root;
  const rawRoot = raw["worktree_root"];
  if (rawRoot !== undefined && rawRoot !== null) {
    if (typeof rawRoot === "string" && rawRoot !== "") {
      worktreeRoot = rawRoot;
    } else {
      issues.add("worktree_root", "must be a non-empty string or null");
    }
  }
  const integration = pickEnum(
    raw,
    "bolt_integration",
    "",
    issues,
    ["local-merge", "pr"] as const,
    defaults.bolt_integration,
  );
  const boltBranches = pickEnum(
    raw,
    "bolt_branches",
    "",
    issues,
    ["when-isolated", "always"] as const,
    defaults.bolt_branches,
  );
  const mergeStrategy = pickEnum(
    raw,
    "merge_strategy",
    "",
    issues,
    ["no-ff"] as const,
    defaults.merge_strategy,
  );
  const prTool = pickString(raw, "pr_tool", "", issues, defaults.pr_tool);
  let nameMaxLength = defaults.name_max_length;
  if (raw["name_max_length"] !== undefined) {
    const length = raw["name_max_length"];
    if (typeof length === "number" && Number.isInteger(length) && length > 0) {
      nameMaxLength = length;
    } else {
      issues.add("name_max_length", "must be a positive integer");
    }
  }
  const commit = validateCommit(raw["commit"], issues);
  const mergeRequest = validateMergeRequest(raw["merge_request"], issues);
  const suite = validateSuite(raw["suite"], issues);
  const absoluteRoot =
    worktreeRoot === null
      ? dirname(root)
      : isAbsolute(worktreeRoot)
        ? worktreeRoot
        : resolve(root, worktreeRoot);
  if (
    worktreeRoot !== null &&
    !issues.list.some((issue) => issue.startsWith("worktree_root:")) &&
    !isInside(canonicalPath(dirname(root)), canonicalPath(absoluteRoot))
  ) {
    issues.add(
      "worktree_root",
      `"${worktreeRoot}" resolves outside the parent directory of the repository ${root}`,
    );
  }
  if (issues.list.length > 0) {
    throw new GitConfigError(issues.list);
  }
  return {
    target_branch: targetBranch,
    bolt_branches: boltBranches,
    protected_branches: protectedBranches,
    remote,
    worktree_provider: provider,
    worktree_root: absoluteRoot,
    bolt_integration: integration,
    merge_strategy: mergeStrategy,
    pr_tool: prTool,
    name_max_length: nameMaxLength,
    commit,
    merge_request: mergeRequest,
    suite,
  };
}

// EN: Branch names of the configuration that git itself must accept: the pattern of the schema lets through names such
// EN: as `de..v`, `dev/` or `dev.lock` that git refuses as refs. Every refused key is reported at once (exit 7).
// RU: Имена веток конфигурации, которые должен принимать сам git: шаблон схемы пропускает имена вроде `de..v`, `dev/`
// RU: или `dev.lock`, которые git отвергает как ссылки. Обо всех отвергнутых ключах сообщается сразу (код 7).
async function assertGitBranchNames(config: GitConfig): Promise<GitConfig> {
  const checked: readonly (readonly [string, string])[] = [
    ["target_branch", config.target_branch],
    ["remote", config.remote],
  ];
  const accepted = await Promise.all(
    checked.map(([, value]) => gitAcceptsBranchName(value)),
  );
  const problems = checked
    .filter((_, index) => accepted[index] !== true)
    .map(
      ([key, value]) =>
        `${key}: "${value}" is not a valid git branch name (git check-ref-format --branch refuses it)`,
    );
  if (problems.length > 0) {
    throw new GitConfigError(problems);
  }
  return config;
}

// EN: Parsed `memory-bank/git.yaml`; an empty mapping when the file is absent or empty.
// RU: Разобранный `memory-bank/git.yaml`; пустое отображение, если файла нет или он пуст.
async function readProjectDocument(root: string): Promise<unknown> {
  const file = join(root, ...CONFIG_PATH);
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return {};
    }
    throw new GitConfigError([`${file}: cannot be read`], { cause: error });
  }
  try {
    return (parseYaml(text) as unknown) ?? {};
  } catch (error) {
    throw new GitConfigError(
      [`${file}: invalid YAML: ${(error as Error).message}`],
      { cause: error },
    );
  }
}

/**
 * EN: Loads, validates and merges `memory-bank/git.yaml` of the repository `root` with the defaults and applies the
 * EN: personal `memory-bank/git.local.yaml`; `target_branch` and `remote` must also be branch names that git accepts,
 * EN: so every command that loads the configuration exits 7 on a name that git refuses. The project file is validated
 * EN: alone first; errors of the personal file and of the merged configuration name the personal file.
 * RU: Загружает, проверяет и объединяет `memory-bank/git.yaml` репозитория `root` со значениями по умолчанию и
 * RU: накладывает персональный `memory-bank/git.local.yaml`; `target_branch` и `remote` также должны быть именами веток,
 * RU: которые принимает git, поэтому каждая команда, загружающая конфигурацию, завершается с кодом 7 на имени, которое
 * RU: git отвергает. Сначала отдельно проверяется файл проекта; ошибки персонального файла и объединенной конфигурации
 * RU: называют персональный файл.
 */
export async function loadGitConfig(root: string): Promise<GitConfig> {
  const document = await readProjectDocument(root);
  const project = await assertGitBranchNames(validateGitConfig(document, root));
  const personal = await readPersonalSettings(
    root,
    "git.yaml",
    SCHEMA,
    (file, key, problem, cause) =>
      new GitConfigError(
        [`${file}: ${key === null ? "" : `${key}: `}${problem}`],
        { cause },
      ),
  );
  if (personal === null) {
    return project;
  }
  // EN: The branch names checked above are `project` keys, which the personal file cannot change.
  // RU: Проверенные выше имена веток - ключи класса `project`, персональный файл не может их изменить.
  try {
    return validateGitConfig(
      overlaySettings(document as Json, personal.document),
      root,
    );
  } catch (error) {
    if (!(error instanceof GitConfigError)) {
      throw error;
    }
    throw new GitConfigError(
      error.problems.map((problem) => `${personal.file}: ${problem}`),
      { cause: error },
    );
  }
}
