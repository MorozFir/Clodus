import type { GitConfig } from "../config/config.js";
import { RefusalError } from "../errors.js";
import { validateCommitMessage } from "../rules/commit-message.js";
import { renderChangeList, type Change } from "./changes.js";

// EN: Templates of commit messages and of the MR/PR text; the summary is supplied by the caller.
// RU: Шаблоны сообщений коммитов и текста MR/PR; резюме передает вызывающий.

/**
 * EN: What an integration merges: a bolt (`id` is the bolt id) or a stage (`id` is `inception` or `operations`).
 * RU: Что интегрируется: болт (`id` - id болта) или стадия (`id` - `inception` или `operations`).
 */
export interface IntegrationTarget {
  readonly kind: "bolt" | "stage";
  readonly id: string;
}

export interface BoltStageInput {
  readonly unit: string;
  readonly bolt: string;
  readonly stage: string;
  readonly summary?: string;
  readonly changes: readonly Change[];
}

export interface BoltCompletionInput {
  readonly unit: string;
  readonly bolt: string;
  readonly summary?: string;
  readonly changes: readonly Change[];
}

export interface IntentStageInput {
  readonly intent: string;
  readonly stage: string;
  readonly summary?: string;
  readonly changes: readonly Change[];
}

export interface IntegrationInput {
  readonly intent: string;
  readonly target: IntegrationTarget;
  readonly topic: string;
  readonly branch: string;
  readonly summary?: string;
  readonly changes: readonly Change[];
}

export interface IntegrationRecordInput {
  readonly intent: string;
  /** EN: Unit of a bolt; required for the target kind `bolt`. RU: Модуль болта; обязателен для вида цели `bolt`. */
  readonly unit?: string;
  readonly target: IntegrationTarget;
  readonly summary?: string;
  readonly changes: readonly Change[];
}

export interface PullRequestInput {
  readonly intent: string;
  readonly target: IntegrationTarget;
  readonly topic: string;
  readonly branch: string;
  readonly summary?: string;
  readonly breaking: readonly string[];
  readonly verification: readonly string[];
  readonly changes: readonly Change[];
}

// EN: Subject, optional paragraphs and the change list, separated by blank lines; the message ends with one line break.
// RU: Тема, необязательные абзацы и список изменений, разделенные пустыми строками; сообщение заканчивается одним
// RU: переводом строки.
function compose(
  subject: string,
  paragraphs: readonly (string | undefined)[],
  changes: readonly Change[],
): string {
  const parts = [subject];
  for (const paragraph of paragraphs) {
    const text = paragraph?.trim() ?? "";
    if (text !== "") {
      parts.push(text);
    }
  }
  const list = renderChangeList(changes);
  if (list !== "") {
    parts.push(list);
  }
  return `${parts.join("\n\n")}\n`;
}

const integrationSubject = (
  intent: string,
  target: IntegrationTarget,
): string => `merge(${intent}): integrate ${target.kind} ${target.id}`;

/**
 * EN: `docs(<unit>): record stage <stage> of bolt <bolt>`, the summary, the change list.
 * RU: `docs(<unit>): record stage <stage> of bolt <bolt>`, резюме, список изменений.
 */
export function renderBoltStageMessage(input: BoltStageInput): string {
  return compose(
    `docs(${input.unit}): record stage ${input.stage} of bolt ${input.bolt}`,
    [input.summary],
    input.changes,
  );
}

/**
 * EN: `docs(<unit>): complete bolt <bolt>`, the summary, the change list.
 * RU: `docs(<unit>): complete bolt <bolt>`, резюме, список изменений.
 */
export function renderBoltCompletionMessage(
  input: BoltCompletionInput,
): string {
  return compose(
    `docs(${input.unit}): complete bolt ${input.bolt}`,
    [input.summary],
    input.changes,
  );
}

/**
 * EN: `docs(<intent>): record stage <stage>` of inception and operations, the summary, the change list.
 * RU: `docs(<intent>): record stage <stage>` для inception и operations, резюме, список изменений.
 */
export function renderIntentStageMessage(input: IntentStageInput): string {
  return compose(
    `docs(${input.intent}): record stage ${input.stage}`,
    [input.summary],
    input.changes,
  );
}

/**
 * EN: `merge(<intent>): integrate bolt <id>` / `integrate stage <id>`, the summary, the change list of the branch.
 * RU: `merge(<intent>): integrate bolt <id>` / `integrate stage <id>`, резюме, список изменений ветки.
 */
export function renderIntegrationMessage(input: IntegrationInput): string {
  return compose(
    integrationSubject(input.intent, input.target),
    [`Merge ${input.branch} into ${input.topic}.`, input.summary],
    input.changes,
  );
}

/**
 * EN: `docs(<unit>): record integration of bolt <id>` / `docs(<intent>): record integration of stage <id>`.
 * RU: `docs(<unit>): record integration of bolt <id>` / `docs(<intent>): record integration of stage <id>`.
 */
export function renderIntegrationRecordMessage(
  input: IntegrationRecordInput,
): string {
  const scope =
    input.target.kind === "bolt" ? (input.unit ?? input.intent) : input.intent;
  return compose(
    `docs(${scope}): record integration of ${input.target.kind} ${input.target.id}`,
    [input.summary],
    input.changes,
  );
}

// EN: A list of entries as a Markdown list; a line break inside an entry continues the same item.
// RU: Список записей в виде списка Markdown; перевод строки внутри записи продолжает тот же пункт.
function bullets(entries: readonly string[]): string {
  const items = entries
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "")
    .map((entry) => `- ${entry.replace(/\r?\n/g, "\n  ")}`);
  return items.length === 0 ? "None." : items.join("\n");
}

/**
 * EN: Title and body of an MR/PR: the sections Summary, Changes per module, Breaking changes, Verification.
 * RU: Заголовок и тело MR/PR: разделы Summary, Changes per module, Breaking changes, Verification.
 */
export function renderPullRequest(input: PullRequestInput): {
  title: string;
  body: string;
} {
  const summary = input.summary?.trim() ?? "";
  const list = renderChangeList(input.changes);
  const sections: [string, string][] = [
    [
      "Summary",
      summary === "" ? `Merge ${input.branch} into ${input.topic}.` : summary,
    ],
    ["Changes per module", list === "" ? "None." : list],
    ["Breaking changes", bullets(input.breaking)],
    ["Verification", bullets(input.verification)],
  ];
  return {
    title: integrationSubject(input.intent, input.target),
    body: `${sections.map(([name, text]) => `## ${name}\n\n${text}`).join("\n\n")}\n`,
  };
}

/**
 * EN: Returns `text` when it passes `validateCommitMessage`; otherwise throws a refusal (exit 3) that lists every problem.
 * RU: Возвращает `text`, если он проходит `validateCommitMessage`; иначе бросает отказ (код 3) со списком всех проблем.
 * EN: `subject` names the refused text in the message (a commit message by default, `MR/PR text` for a MR/PR).
 * RU: `subject` называет отклоненный текст в сообщении (по умолчанию сообщение коммита, `MR/PR text` для MR/PR).
 */
export function assertValidMessage(
  text: string,
  config: GitConfig,
  subject = "commit message",
): string {
  const result = validateCommitMessage(text, config);
  if (!result.ok) {
    throw new RefusalError(
      `${subject} is refused by the commit rules: ${result.problems.join("; ")}`,
    );
  }
  return text;
}
