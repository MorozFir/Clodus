// EN: Validation of question fields, shared by `ask`, the Orca import and the subagent result import.
// RU: Проверка полей вопроса, общая для `ask`, импорта из Orca и импорта результата субагента.
import { isArtifactDigest } from "./artifact.js";
import { DECISION_KINDS, isDecisionKind } from "../../autonomy/rules.js";
import { asRecord, isTime } from "./context.js";
import {
  MAX_QUESTION_BYTES,
  QUESTION_ID,
  type QuestionFields,
} from "./types.js";

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// EN: Question fields before an id and a time are assigned.
// RU: Поля вопроса до назначения идентификатора и времени.
export type QuestionDraft = Omit<QuestionFields, "id" | "asked_at">;

/**
 * EN: True for a kebab-case slug (bolt and intent ids).
 * RU: True для kebab-case (идентификаторы болтов и намерений).
 */
export function isSlug(value: unknown): value is string {
  return typeof value === "string" && SLUG.test(value);
}

/**
 * EN: The problem of a question draft for an exit 2 message, or `null` when it is valid (question-event-log AC-3,
 * EN: EC-2, EC-5).
 * RU: Проблема черновика вопроса для сообщения с кодом 2 либо `null`, если он корректен (question-event-log AC-3,
 * RU: EC-2, EC-5).
 */
export function draftProblem(draft: QuestionDraft): string | null {
  if (
    "digest" in draft &&
    (!isArtifactDigest(draft.digest) ||
      draft.details !== draft.digest.subject.path)
  )
    return "invalid artifact digest or subject";
  if (draft.kind !== null && !isDecisionKind(draft.kind)) {
    return `unknown kind ${JSON.stringify(draft.kind)}: expected ${DECISION_KINDS.join("|")} (lowercase)`;
  }
  if ((draft.bolt === null) !== (draft.stage === null)) {
    return "--bolt and --stage go together: give both, or neither for an intent-level question";
  }
  if (draft.bolt !== null && !isSlug(draft.bolt)) {
    return `invalid bolt id ${JSON.stringify(draft.bolt)}: expected a kebab-case slug`;
  }
  if (draft.stage !== null && draft.stage.trim() === "") {
    return "--stage must not be empty";
  }
  if (draft.question.trim() === "") {
    return "--question must not be empty";
  }
  if (Buffer.byteLength(draft.question, "utf8") > MAX_QUESTION_BYTES) {
    return `the question is longer than ${String(MAX_QUESTION_BYTES)} bytes: summarise it and put the details into a file named by --details <path>`;
  }
  return optionsProblem(draft);
}

function optionsProblem(draft: QuestionDraft): string | null {
  if (draft.kind !== null && draft.options.length === 0) {
    return "at least one --option is required";
  }
  if (draft.options.some((option) => option.trim() === "")) {
    return "an --option must not be empty";
  }
  if (new Set(draft.options).size !== draft.options.length) {
    return "duplicate --option values";
  }
  if (
    draft.recommendation !== null &&
    !draft.options.includes(draft.recommendation)
  ) {
    return `--recommendation ${JSON.stringify(draft.recommendation)} is not one of the options`;
  }
  return null;
}

/**
 * EN: `text` cut to the largest question size in UTF-8 bytes, with `...` when it was longer.
 * RU: `text`, обрезанный до наибольшего размера вопроса в байтах UTF-8, с `...`, если он был длиннее.
 */
export function truncateQuestion(text: string): string {
  if (Buffer.byteLength(text, "utf8") <= MAX_QUESTION_BYTES) {
    return text;
  }
  const head = Buffer.from(text, "utf8").subarray(0, MAX_QUESTION_BYTES - 3);
  return `${head.toString("utf8").replace(/\uFFFD$/, "")}...`;
}

const optionalString = (value: unknown): string | null | undefined =>
  value === undefined || value === null
    ? null
    : typeof value === "string"
      ? value
      : undefined;

/**
 * EN: Question fields of a JSON value (Orca body or subagent block question) for `intent`, or `null` when the value is
 * EN: not a valid question of that intent; `asked_at` is empty when the value carries no valid time.
 * RU: Поля вопроса из JSON-значения (тело Orca или вопрос блока субагента) для `intent` либо `null`, если значение не
 * RU: является корректным вопросом этого намерения; `asked_at` пуст, если в значении нет корректного времени.
 */
export function questionFieldsOf(
  value: unknown,
  intent: string,
): QuestionFields | null {
  const record = asRecord(value);
  if (record === null) {
    return null;
  }
  const { id, kind, question, options, asked_at: askedAt, details } = record;
  const bolt = optionalString(record["bolt"]);
  const stage = optionalString(record["stage"]);
  const recommendation = optionalString(record["recommendation"]);
  if (
    typeof id !== "string" ||
    !QUESTION_ID.test(id) ||
    record["intent"] !== intent ||
    !(kind === null || isDecisionKind(kind)) ||
    bolt === undefined ||
    stage === undefined ||
    recommendation === undefined ||
    typeof question !== "string" ||
    !Array.isArray(options) ||
    !options.every((item) => typeof item === "string") ||
    !(details === undefined || typeof details === "string")
  ) {
    return null;
  }
  if (
    "digest" in record &&
    (!isArtifactDigest(record["digest"]) ||
      details !== record["digest"].subject.path)
  )
    return null;
  const draft: QuestionDraft = {
    intent,
    kind,
    bolt,
    stage,
    question,
    options,
    recommendation,
    ...(details === undefined ? {} : { details }),
    ...(isArtifactDigest(record["digest"]) ? { digest: record["digest"] } : {}),
  };
  if (draftProblem(draft) !== null) {
    return null;
  }
  return { id, ...draft, asked_at: isTime(askedAt) ? askedAt : "" };
}
