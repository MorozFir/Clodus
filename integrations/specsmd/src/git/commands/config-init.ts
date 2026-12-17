import { link, lstat, mkdir, unlink } from "node:fs/promises";
import { join } from "node:path";
import { parse as parseYaml, stringify } from "yaml";
import type {
  CommandContext,
  CommandOutcome,
  CommandSpec,
} from "../../shared/cli.js";
import { UsageError } from "../../shared/errors.js";
import { writeAtomic } from "../../shared/fs-atomic.js";
import { DEFAULT_GIT_CONFIG, validateGitConfig } from "../config/config.js";
import { RefusalError } from "../errors.js";
import { refusing, repositoryRoot } from "./common.js";

// EN: Command `config init`: writes `memory-bank/git.yaml` with the defaults and the given commit rules.
// RU: Команда `config init`: записывает `memory-bank/git.yaml` со значениями по умолчанию и заданными правилами коммитов.

const CONFIG_PATH = ["memory-bank", "git.yaml"] as const;
const COMMIT_TYPE = /^[A-Za-z][A-Za-z0-9-]*$/;
const SCOPES = ["required", "optional"] as const;
const LANGUAGES = ["en", "ru", "any"] as const;

interface Choices {
  readonly types: readonly string[];
  readonly scope: string;
  readonly bodyRequired: boolean;
  readonly patterns: readonly string[];
  readonly language: string;
  readonly style: string;
}

const invalid = (option: string, value: string, rule: string): UsageError =>
  new UsageError(`invalid --${option} "${value}": ${rule}`);

// EN: Values of the options with the defaults for the options that are not given; an invalid value is a usage error.
// RU: Значения опций со значениями по умолчанию для не заданных опций; недопустимое значение - ошибка использования.
function choicesOf(context: CommandContext): Choices {
  const defaults = DEFAULT_GIT_CONFIG.commit;
  const types = context.getStrings("commit-type");
  for (const type of types) {
    if (!COMMIT_TYPE.test(type)) {
      throw invalid(
        "commit-type",
        type,
        "expected a word of letters, digits and '-' that starts with a letter",
      );
    }
  }
  const patterns = context.getStrings("forbidden-pattern");
  for (const pattern of patterns) {
    if (pattern === "") {
      throw invalid("forbidden-pattern", pattern, "must not be empty");
    }
    try {
      new RegExp(pattern);
    } catch (error) {
      throw invalid(
        "forbidden-pattern",
        pattern,
        `not a regular expression (${(error as Error).message})`,
      );
    }
  }
  const scope = context.getString("scope") ?? defaults.scope;
  if (!(SCOPES as readonly string[]).includes(scope)) {
    throw invalid("scope", scope, `expected ${SCOPES.join(" or ")}`);
  }
  const language = context.getString("language") ?? defaults.language;
  if (!(LANGUAGES as readonly string[]).includes(language)) {
    throw invalid("language", language, `expected ${LANGUAGES.join(", ")}`);
  }
  const style = context.getString("style") ?? defaults.style;
  if (style.trim() === "") {
    throw invalid("style", style, "must not be empty");
  }
  return {
    types: types.length === 0 ? defaults.types : types,
    scope,
    bodyRequired: context.getFlag("body-required") || defaults.body_required,
    patterns: patterns.length === 0 ? defaults.forbidden_patterns : patterns,
    language,
    style,
  };
}

const yaml = (value: unknown): string => stringify(value, { lineWidth: 0 });

// EN: Text of the file: one English and one Russian comment line above each section, then the values.
// RU: Текст файла: над каждой секцией одна английская и одна русская строка комментария, затем значения.
function render(choices: Choices): string {
  const defaults = DEFAULT_GIT_CONFIG;
  return [
    "# EN: Git workflow configuration read by `aidlc-git` (schema `aidlc-git/v1`); absent keys take the defaults.",
    "# RU: Конфигурация git-процесса для `aidlc-git` (схема `aidlc-git/v1`); отсутствующие ключи принимают значения по умолчанию.",
    yaml({ schema: "aidlc-git/v1" }),
    "# EN: Target branch of intents, branches that accept changes only through MR/PR, and the remote.",
    "# RU: Целевая ветка интентов, ветки, принимающие изменения только через MR/PR, и удаленный репозиторий.",
    yaml({
      target_branch: defaults.target_branch,
      protected_branches: defaults.protected_branches,
      remote: defaults.remote,
    }),
    "# EN: Worktree provider and the directory of worktrees (`null`: parent of the current work tree).",
    "# RU: Провайдер worktree и каталог worktree (`null`: родитель текущего рабочего дерева).",
    yaml({
      worktree_provider: defaults.worktree_provider,
      worktree_root: null,
    }),
    "# EN: Bolt integration, bolt branches, merge strategy, MR/PR tool and the maximum length of branch names.",
    "# RU: Интеграция болтов, ветки болтов, стратегия слияния, инструмент MR/PR и максимальная длина имен веток.",
    yaml({
      bolt_integration: defaults.bolt_integration,
      bolt_branches: defaults.bolt_branches,
      merge_strategy: defaults.merge_strategy,
      pr_tool: defaults.pr_tool,
      name_max_length: defaults.name_max_length,
    }),
    "# EN: Commit and MR/PR text rules: `<type>(<scope>): <summary>`; patterns are JavaScript regular expressions.",
    "# RU: Правила текста коммитов и MR/PR: `<type>(<scope>): <summary>`; шаблоны - регулярные выражения JavaScript.",
    yaml({
      commit: {
        convention: defaults.commit.convention,
        types: choices.types,
        scope: choices.scope,
        body_required: choices.bodyRequired,
        forbidden_patterns: choices.patterns,
        language: choices.language,
        style: choices.style,
      },
    }),
  ].join("\n");
}

// EN: Publishes `text` at `file` without ever replacing an existing path: the content is written atomically to a
// EN: temporary name and linked into place, which fails when the path exists, also as a dangling symbolic link.
// RU: Публикует `text` в `file`, никогда не заменяя существующий путь: содержимое атомарно пишется во временное имя и
// RU: связывается жесткой ссылкой, что не удается, если путь существует, в том числе как висячая символическая ссылка.
export async function createExclusive(
  file: string,
  text: string,
): Promise<void> {
  const temporary = `${file}.${String(process.pid)}.init`;
  await writeAtomic(temporary, text);
  try {
    await link(temporary, file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") {
      throw new RefusalError(
        `${CONFIG_PATH.join("/")} already exists; it is never replaced`,
        { cause: error },
      );
    }
    throw error;
  } finally {
    await unlink(temporary).catch(() => undefined);
  }
}

async function pathExists(path: string): Promise<boolean> {
  try {
    await lstat(path);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return false;
    }
    throw error;
  }
}

async function runInit(context: CommandContext): Promise<CommandOutcome> {
  const choices = choicesOf(context);
  return refusing(context, async () => {
    const root = await repositoryRoot(context);
    const file = join(root, ...CONFIG_PATH);
    if (await pathExists(file)) {
      throw new RefusalError(
        `${CONFIG_PATH.join("/")} already exists; it is never replaced`,
      );
    }
    const text = render(choices);
    const config = validateGitConfig(parseYaml(text), root);
    await mkdir(join(root, CONFIG_PATH[0]), { recursive: true });
    await createExclusive(file, text);
    const warnings = choices.types.includes("merge")
      ? []
      : [
          '"merge" is not in --commit-type; tool-generated merge(<scope>) titles are exempt from the type rule, but hand-written merge commits are refused',
        ];
    for (const warning of warnings) {
      context.logger.warn(warning);
    }
    return {
      result: { result: { file, config, warnings } },
      text: file,
    };
  });
}

export function createConfigCommand(): CommandSpec {
  return {
    name: "config",
    summary: "Project configuration commands",
    subcommands: [
      {
        name: "init",
        summary: "Write memory-bank/git.yaml (refused when it exists)",
        options: {
          "commit-type": {
            type: "string",
            multiple: true,
            description: "Allowed commit type",
            valueName: "type",
          },
          scope: {
            type: "string",
            description: "Commit scope rule",
            valueName: "required|optional",
          },
          "body-required": {
            type: "boolean",
            description: "Require a commit body",
          },
          "forbidden-pattern": {
            type: "string",
            multiple: true,
            description: "Forbidden regular expression",
            valueName: "regex",
          },
          language: {
            type: "string",
            description: "Language of commit texts",
            valueName: "en|ru|any",
          },
          style: {
            type: "string",
            description: "Commit style guidance",
            valueName: "text",
          },
        },
        run: runInit,
      },
    ],
  };
}
