import { GitConfigError, type GitConfig } from "../config/config.js";

// EN: Commit message validator shared by the CLI, the Bash guard and the `commit-msg` hook.
// RU: Проверка сообщений коммитов, общая для CLI, защиты Bash и хука `commit-msg`.

export interface CommitMessageResult {
  readonly ok: boolean;
  readonly problems: string[];
}

const HEADER = /^([A-Za-z][A-Za-z0-9-]*)(?:\(([^()]*)\))?(!)?: (.*)$/;
const DEFAULT_MERGE =
  /^Merge (?:branch|remote-tracking branch|tag|pull request)\b/;

/**
 * EN: Validates a commit message against the `commit:` rules: convention, types, scope, body, forbidden patterns.
 * RU: Проверяет сообщение коммита по правилам `commit:`: соглашение, типы, scope, тело, запрещенные шаблоны.
 */
export function validateCommitMessage(
  text: string,
  config: GitConfig,
): CommitMessageResult {
  const rules = config.commit;
  const problems: string[] = [];
  const lines = text.split(/\r?\n/);
  const subject = lines[0] ?? "";
  const body = lines
    .slice(1)
    .filter((line) => !line.startsWith("#"))
    .join("\n")
    .trim();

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
      expression = new RegExp(pattern);
    } catch (error) {
      throw new GitConfigError(
        [`commit.forbidden_patterns: invalid regular expression "${pattern}"`],
        { cause: error },
      );
    }
    if (expression.test(subject) || expression.test(body)) {
      problems.push(`message matches forbidden pattern ${pattern}`);
    }
  }

  return { ok: problems.length === 0, problems };
}
