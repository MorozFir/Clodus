// EN: Types of the question events of `events.jsonl`, the message bodies of the question bridges and the errors of the
// EN: question commands.
// RU: Типы событий вопросов в `events.jsonl`, тела сообщений мостов вопросов и ошибки команд вопросов.
import type { ArtifactDigest } from "./artifact.js";
import type { DecisionKind } from "../../autonomy/rules.js";
import { AidlcError } from "../../shared/errors.js";
import { EXIT_ERROR } from "../../shared/exit-codes.js";

// EN: Body schema of a question sent by a worker through Orca.
// RU: Схема тела вопроса, отправленного рабочим через Orca.
export const QUESTION_SCHEMA = "aidlc-question/v1";
// EN: Body schema of an answer sent to a worker through Orca.
// RU: Схема тела ответа, отправленного рабочему через Orca.
export const ANSWER_SCHEMA = "aidlc-answer/v1";
// EN: Schema of the result block and the handoff file of a subagent question.
// RU: Схема блока результата и файла передачи вопроса субагента.
export const NEEDS_DECISION_SCHEMA = "aidlc-needs-decision/v1";
// EN: Largest question text in bytes (UTF-8).
// RU: Наибольший текст вопроса в байтах (UTF-8).
export const MAX_QUESTION_BYTES = 8192;
// EN: Format of a question id: `q-` and 8 lowercase hex digits.
// RU: Формат идентификатора вопроса: `q-` и 8 шестнадцатеричных цифр в нижнем регистре.
export const QUESTION_ID = /^q-[0-9a-f]{8}$/;
// EN: Rule recorded for a question without a kind (free text, escalation): always the human.
// RU: Правило для вопроса без вида (свободный текст, эскалация): всегда человек.
export const UNCLASSIFIED_RULE = "always-human.unclassified";

/**
 * EN: A transport (Orca, notification program, file of another work tree) failed; exit code 1.
 * RU: Сбой транспорта (Orca, программа уведомлений, файл другого рабочего дерева); код завершения 1.
 */
export class TransportError extends AidlcError {
  constructor(message: string, options: { cause?: unknown } = {}) {
    super("question-transport", message, { ...options, exitCode: EXIT_ERROR });
  }
}

// EN: Backends a question can come from.
// RU: Источники, из которых может прийти вопрос.
export type QuestionBackend = "session" | "orca" | "subagent" | "hook";

// EN: Source of a question line; the keys besides `backend` depend on the backend.
// RU: Источник строки вопроса; ключи помимо `backend` зависят от источника.
export type QuestionSource = Readonly<
  { backend: QuestionBackend } & Record<string, unknown>
>;

// EN: Fields of a question shared by the log line, the Orca body and the subagent block.
// RU: Поля вопроса, общие для строки журнала, тела Orca и блока субагента.
export interface QuestionFields {
  readonly id: string;
  readonly intent: string;
  readonly kind: DecisionKind | null;
  readonly bolt: string | null;
  readonly stage: string | null;
  readonly question: string;
  readonly options: readonly string[];
  readonly recommendation: string | null;
  readonly asked_at: string;
  // EN: File with the details of a summarised question (`--details`).
  // RU: Файл с подробностями сокращенного вопроса (`--details`).
  readonly details?: string;
  readonly digest?: ArtifactDigest;
}

// EN: `question` line of the log.
// RU: Строка `question` журнала.
export interface QuestionEvent extends QuestionFields {
  readonly v: 1;
  readonly type: "question";
  readonly source: QuestionSource;
}

// EN: `answered` line of the log.
// RU: Строка `answered` журнала.
export interface AnsweredEvent {
  readonly v: 1;
  readonly type: "answered";
  readonly id: string;
  readonly at: string;
  readonly option: string;
  readonly text: string | null;
  readonly decided_by: "human" | "coordinator";
  readonly level: string;
  readonly rule: string;
  readonly approver: string | null;
}

// EN: Status of a delivery attempt.
// RU: Статус попытки доставки.
export type DeliveryStatus = "delivered" | "failed" | "pending";

// EN: `delivery` line of the log. The optional fields are absent on lines written before them, which keeps the earlier
// EN: redelivery of such lines.
// RU: Строка `delivery` журнала. Необязательные поля отсутствуют в строках, записанных до их появления, что сохраняет
// RU: прежнюю повторную доставку таких строк.
export interface DeliveryEvent {
  readonly v: 1;
  readonly type: "delivery";
  readonly id: string;
  readonly status: DeliveryStatus;
  readonly method: string;
  readonly at: string;
  readonly error: string | null;
  // EN: The Orca reply was posted, so a redelivery must not post it again.
  // RU: Ответ Orca отправлен, поэтому повторная доставка не должна отправлять его снова.
  readonly replied?: boolean;
  // EN: Handle of the asking terminal named by Orca in the reply result; the only wake target of a redelivery.
  // RU: Дескриптор терминала спрашивающего, названный Orca в результате ответа; единственная цель пробуждения при
  // RU: повторной доставке.
  readonly asker?: string;
  // EN: The answer cannot be delivered by any redelivery (`error` names the reason).
  // RU: Ответ не может быть доставлен никакой повторной доставкой (`error` называет причину).
  readonly final?: boolean;
}

// EN: Channel of a notification.
// RU: Канал уведомления.
export type NotifyChannel = "command" | "notify-send" | "bell";

// EN: `notified` line of the log.
// RU: Строка `notified` журнала.
export interface NotifiedEvent {
  readonly v: 1;
  readonly type: "notified";
  readonly id: string;
  readonly at: string;
  readonly channel: NotifyChannel;
  readonly status: "ok" | "failed";
  readonly error?: string | null;
}

// EN: Status of a question folded from its lines.
// RU: Статус вопроса, свернутый из его строк.
export type QuestionStatus = "pending" | "shown" | "answered";

// EN: State of one question folded from the log.
// RU: Состояние одного вопроса, свернутое из журнала.
export interface QuestionState extends QuestionFields {
  readonly source: QuestionSource;
  readonly shown_at: string | null;
  readonly answered_at: string | null;
  readonly status: QuestionStatus;
  readonly answer: AnsweredEvent | null;
  readonly deliveries: readonly DeliveryEvent[];
  readonly notified: readonly NotifiedEvent[];
}

// EN: Result of reading the log: question states in log order and the warnings about skipped lines.
// RU: Результат чтения журнала: состояния вопросов в порядке журнала и предупреждения о пропущенных строках.
export interface QuestionLog {
  readonly questions: readonly QuestionState[];
  readonly warnings: readonly string[];
}
