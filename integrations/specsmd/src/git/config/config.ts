// EN: Stub bodies until implementation; parameters are unused on purpose.
// RU: Заглушки до реализации; параметры намеренно не используются.
/* eslint-disable @typescript-eslint/no-unused-vars */
import { AidlcError } from "../../shared/errors.js";
import { GIT_EXIT } from "../../shared/exit-codes.js";

// EN: Configuration `memory-bank/git.yaml` (schema `aidlc-git/v1`): loading, validation and defaults.
// RU: Конфигурация `memory-bank/git.yaml` (схема `aidlc-git/v1`): загрузка, проверка и значения по умолчанию.

class NotImplementedError extends Error {
  constructor() {
    super("NotImplementedError");
    this.name = "NotImplementedError";
  }
}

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
 * EN: Effective git configuration after defaults are applied.
 * RU: Действующая конфигурация git после применения значений по умолчанию.
 */
export interface GitConfig {
  readonly base_branch: string;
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
}

/**
 * EN: Default configuration used when `memory-bank/git.yaml` or one of its keys is absent.
 * RU: Конфигурация по умолчанию, если `memory-bank/git.yaml` или его ключ отсутствует.
 */
export const DEFAULT_GIT_CONFIG: GitConfig = {
  base_branch: "",
  protected_branches: [],
  remote: "",
  worktree_provider: "git",
  worktree_root: null,
  bolt_integration: "pr",
  merge_strategy: "no-ff",
  pr_tool: "",
  name_max_length: 0,
  commit: {
    convention: "conventional-commits",
    types: [],
    scope: "optional",
    body_required: false,
    forbidden_patterns: [],
    language: "any",
    style: "",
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

/**
 * EN: Loads, validates and merges `memory-bank/git.yaml` of the repository `root` with the defaults.
 * RU: Загружает, проверяет и объединяет `memory-bank/git.yaml` репозитория `root` со значениями по умолчанию.
 */
// eslint-disable-next-line @typescript-eslint/require-await
export async function loadGitConfig(_root: string): Promise<GitConfig> {
  throw new NotImplementedError();
}
