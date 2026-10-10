import { GitConfigError, type GitConfig } from "../config/config.js";

// EN: Commit message validator shared by the CLI, the Bash guard and the `commit-msg` hook.
// RU: Проверка сообщений коммитов, общая для CLI, защиты Bash и хука `commit-msg`.

export interface CommitMessageResult {
  readonly ok: boolean;
  readonly problems: string[];
}

/**
 * EN: Cleanup mode: `message` removes nothing, `strip` removes comment lines and the scissors tail as git does.
 * RU: Режим очистки: `message` ничего не удаляет, `strip` удаляет строки комментариев и хвост после ножниц, как git.
 */
export type CommitCleanup = "message" | "strip";

export interface CommitMessageOptions {
  readonly cleanup?: CommitCleanup;
  readonly commentChar?: string;
}

const HEADER = /^([A-Za-z][A-Za-z0-9-]*)(?:\(([^()]*)\))?(!)?: (.*)$/;
const DEFAULT_MERGE =
  /^Merge (?:branch|remote-tracking branch|tag|pull request)\b/;
const DEFAULT_COMMENT_CHAR = "#";

// EN: The scissors line of `git commit -v` for the comment character: text from it on is a diff, not message text.
// RU: Линия ножниц `git commit -v` для символа комментария: текст с нее и далее - diff, а не текст сообщения.
const scissorsLine = (commentChar: string): string =>
  `${commentChar} ------------------------ >8 ------------------------`;

/**
 * EN: Validates a commit message against the `commit:` rules: convention, types, scope, body, forbidden patterns.
 * EN: Mode `message` (default) removes nothing; mode `strip` removes comment lines and the scissors tail as git does.
 * RU: Проверяет сообщение коммита по правилам `commit:`: соглашение, типы, scope, тело, запрещенные шаблоны.
 * RU: Режим `message` (по умолчанию) ничего не удаляет; режим `strip` удаляет строки комментариев и хвост после ножниц, как git.
 */
export function validateCommitMessage(
  text: string,
  config: GitConfig,
  options: CommitMessageOptions = {},
): CommitMessageResult {
  const rules = config.commit;
  const problems: string[] = [];
  const cleanup = options.cleanup ?? "message";
  const commentChar = options.commentChar ?? DEFAULT_COMMENT_CHAR;
  let kept = text.split(/\r?\n/);
  if (cleanup === "strip") {
    const cut = kept.indexOf(scissorsLine(commentChar));
    if (cut !== -1) {
      kept = kept.slice(0, cut);
    }
    kept = kept.filter((line) => !line.startsWith(commentChar));
  }
  // EN: Leading blank or whitespace-only lines are skipped; the first non-blank line is the subject.
  // RU: Ведущие пустые строки и строки из пробелов пропускаются; первая непустая строка - тема.
  const first = kept.findIndex((line) => line.trim() !== "");
  const lines = first === -1 ? [""] : kept.slice(first);
  const subject = lines[0] ?? "";
  const rest = lines.slice(1);
  const body = rest.join("\n").trim();
  const whole = lines.join("\n");

  if (DEFAULT_MERGE.test(subject)) {
    problems.push(
      "subject is a default git merge message; use merge(<scope>): <summary>",
    );
  } else {
    const header = HEADER.exec(subject);
    if (header === null) {
      problems.push(
        "subject must have the form <type>(<scope>): <summary>; the type is missing or the form is malformed",
      );
    } else {
      const [, type = "", scope, , summary = ""] = header;
      if (!rules.types.includes(type)) {
        problems.push(
          `type "${type}" is not in commit.types (${rules.types.join(", ")})`,
        );
      }
      if (
        rules.scope === "required" &&
        (scope === undefined || scope.trim() === "")
      ) {
        problems.push("scope is required by commit.scope: required");
      }
      if (summary.trim() === "") {
        problems.push("summary of the subject is empty");
      }
    }
  }

  if (rules.body_required && body === "") {
    problems.push("body is required by commit.body_required: true");
  }

  for (const pattern of rules.forbidden_patterns) {
    let expression: RegExp;
    try {
      expression = new RegExp(pattern, "m");
    } catch (error) {
      throw new GitConfigError(
        [`commit.forbidden_patterns: invalid regular expression "${pattern}"`],
        { cause: error },
      );
    }
    if (expression.test(whole)) {
      problems.push(`message matches forbidden pattern ${pattern}`);
    }
  }

  return { ok: problems.length === 0, problems };
}
