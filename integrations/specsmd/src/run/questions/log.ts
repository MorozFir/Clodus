// EN: Reader of the question events of `events.jsonl`: folds the lines of each question into its state; appends go
// EN: through the lock of the autonomy event writer with a 5 s timeout, so a read-check-write sequence is one critical
// EN: section.
// RU: Чтение событий вопросов из `events.jsonl`: сворачивает строки каждого вопроса в его состояние; дозапись идет под
// RU: блокировкой записи событий автономности с тайм-аутом 5 с, поэтому чтение-проверка-запись - одна критическая секция.
import { isArtifactDigest } from "./artifact.js";
import { RefusedError } from "../../autonomy/errors.js";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import {
  eventsPath,
  withEventLock,
  type EventRecord,
} from "../../autonomy/events.js";
import { isDecisionKind } from "../../autonomy/rules.js";
import { sha256Hex } from "../../shared/hash.js";
import {
  asRecord,
  isTime,
  oneLine,
  parseJsonText,
  stringField,
} from "./context.js";
import {
  QUESTION_ID,
  type AnsweredEvent,
  type DeliveryEvent,
  type NotifiedEvent,
  type QuestionEvent,
  type QuestionLog,
  type QuestionState,
} from "./types.js";

// EN: Appends one event line (a question event or any other record) while the log lock is held.
// RU: Дописывает одну строку события (событие вопроса или любую другую запись), пока удерживается блокировка журнала.
export type LogAppend = (record: object) => Promise<void>;

// EN: Wait for the log lock (question-event-log EC-4).
// RU: Ожидание блокировки журнала (question-event-log EC-4).
export const LOG_LOCK_TIMEOUT_MS = 5000;

// EN: Escalation line of the runner hook (`kind: escalation`, no `type`), with the hash of its text.
// RU: Строка эскалации хука исполнителя (`kind: escalation`, без `type`) с хешем ее текста.
export interface EscalationLine {
  readonly event: string;
  readonly bolt: string | null;
  readonly stage: string | null;
  readonly action: string;
  readonly reason: string;
  readonly ts: string | null;
}

// EN: Last binding of the coordinator to an Orca Run (`orca-bind` line).
// RU: Последняя привязка координатора к Run Orca (строка `orca-bind`).
export interface OrcaBinding {
  readonly run: string;
  readonly handle: string;
}

// EN: Everything the commands need from one read of the log.
// RU: Все, что нужно командам из одного чтения журнала.
export interface LogSnapshot extends QuestionLog {
  readonly ids: ReadonlySet<string>;
  // EN: Orca message ids already recorded (imported questions and `orca-message` lines).
  // RU: Уже записанные идентификаторы сообщений Orca (импортированные вопросы и строки `orca-message`).
  readonly orcaMessages: ReadonlySet<string>;
  // EN: Hashes of hook escalation lines already imported as questions.
  // RU: Хеши строк эскалации хука, уже импортированных как вопросы.
  readonly hookEvents: ReadonlySet<string>;
  readonly escalations: readonly EscalationLine[];
  readonly binding: OrcaBinding | null;
}

interface Draft {
  question: QuestionEvent;
  shownAt: string | null;
  answer: AnsweredEvent | null;
  deliveries: DeliveryEvent[];
  notified: NotifiedEvent[];
}

type Line = Readonly<Record<string, unknown>>;

// EN: Line types that refer to a question by its id `q-<8 hex>`.
// RU: Типы строк, ссылающиеся на вопрос по идентификатору `q-<8 hex>`.
const QUESTION_TYPES: readonly string[] = [
  "question",
  "shown",
  "answered",
  "delivery",
  "notified",
];

const OPTIONAL_STRING = (value: unknown): value is string | null =>
  value === null || typeof value === "string";

function isStringList(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === "string")
  );
}

function questionOf(line: Line): QuestionEvent | null {
  const source = asRecord(line["source"]);
  const backend = stringField(source, "backend");
  const { id, intent, kind, bolt, stage, question, options } = line;
  const { recommendation, asked_at: askedAt, details } = line;
  if (
    "digest" in line &&
    (!isArtifactDigest(line["digest"]) ||
      details !== line["digest"].subject.path)
  )
    throw new RefusedError(
      `invalid artifact binding for ${typeof details === "string" ? details : "question"}`,
    );
  if (
    typeof id !== "string" ||
    typeof intent !== "string" ||
    !(kind === null || isDecisionKind(kind)) ||
    !OPTIONAL_STRING(bolt) ||
    !OPTIONAL_STRING(stage) ||
    typeof question !== "string" ||
    !isStringList(options) ||
    !OPTIONAL_STRING(recommendation) ||
    typeof askedAt !== "string" ||
    source === null ||
    (backend !== "session" &&
      backend !== "orca" &&
      backend !== "subagent" &&
      backend !== "hook")
  ) {
    return null;
  }
  return {
    v: 1,
    type: "question",
    id,
    intent,
    kind,
    bolt,
    stage,
    question,
    ...(typeof details === "string" ? { details } : {}),
    ...(isArtifactDigest(line["digest"]) ? { digest: line["digest"] } : {}),
    options,
    recommendation,
    asked_at: askedAt,
    source: { ...source, backend },
  };
}

function answeredOf(line: Line): AnsweredEvent | null {
  const { id, at, option, text, decided_by: decidedBy } = line;
  const { level, rule, approver } = line;
  if (
    typeof id !== "string" ||
    typeof at !== "string" ||
    typeof option !== "string" ||
    !OPTIONAL_STRING(text ?? null) ||
    (decidedBy !== "human" && decidedBy !== "coordinator")
  ) {
    return null;
  }
  return {
    v: 1,
    type: "answered",
    id,
    at,
    option,
    text: typeof text === "string" ? text : null,
    decided_by: decidedBy,
    level: typeof level === "string" ? level : "unknown",
    rule: typeof rule === "string" ? rule : "unknown",
    approver: typeof approver === "string" ? approver : null,
  };
}

function deliveryOf(line: Line): DeliveryEvent | null {
  const { id, status, method, at, error } = line;
  const { replied, asker, final } = line;
  if (
    typeof id !== "string" ||
    (status !== "delivered" && status !== "failed" && status !== "pending") ||
    typeof method !== "string" ||
    typeof at !== "string"
  ) {
    return null;
  }
  return {
    v: 1,
    type: "delivery",
    id,
    status,
    method,
    at,
    error: typeof error === "string" ? error : null,
    // EN: Optional fields are kept only with their own type; any other value counts as absent.
    // RU: Необязательные поля сохраняются только со своим типом; любое другое значение считается отсутствующим.
    ...(typeof replied === "boolean" ? { replied } : {}),
    ...(typeof asker === "string" ? { asker } : {}),
    ...(typeof final === "boolean" ? { final } : {}),
  };
}

function notifiedOf(line: Line): NotifiedEvent | null {
  const { id, at, channel, status, error } = line;
  if (
    typeof id !== "string" ||
    typeof at !== "string" ||
    (channel !== "command" &&
      channel !== "notify-send" &&
      channel !== "bell") ||
    (status !== "ok" && status !== "failed")
  ) {
    return null;
  }
  return {
    v: 1,
    type: "notified",
    id,
    at,
    channel,
    status,
    error: typeof error === "string" ? error : null,
  };
}

function escalationOf(line: Line, raw: string): EscalationLine | null {
  const action = stringField(line, "action");
  const reason = stringField(line, "reason");
  if (action === null || reason === null) {
    return null;
  }
  const ts = stringField(line, "ts");
  return {
    event: sha256Hex(raw).slice(0, 16),
    bolt: stringField(line, "bolt"),
    stage: stringField(line, "stage"),
    action,
    reason,
    ts: isTime(ts) ? ts : null,
  };
}

function stateOf(draft: Draft): QuestionState {
  const event = draft.question;
  return {
    id: event.id,
    intent: event.intent,
    kind: event.kind,
    bolt: event.bolt,
    stage: event.stage,
    question: event.question,
    ...(event.details === undefined ? {} : { details: event.details }),
    ...(event.digest === undefined ? {} : { digest: event.digest }),
    options: event.options,
    recommendation: event.recommendation,
    asked_at: event.asked_at,
    source: event.source,
    shown_at: draft.shownAt,
    answered_at: draft.answer?.at ?? null,
    status:
      draft.answer !== null
        ? "answered"
        : draft.shownAt !== null
          ? "shown"
          : "pending",
    answer: draft.answer,
    deliveries: draft.deliveries,
    notified: draft.notified,
  };
}

// EN: Mutable accumulator of one fold.
// RU: Изменяемый накопитель одной свертки.
class Fold {
  readonly drafts = new Map<string, Draft>();
  readonly warnings: string[] = [];
  readonly orcaMessages = new Set<string>();
  readonly hookEvents = new Set<string>();
  readonly escalations: EscalationLine[] = [];
  binding: OrcaBinding | null = null;

  warn(number: number, problem: string): void {
    this.warnings.push(`events.jsonl line ${String(number)}: ${problem}`);
  }

  // EN: Draft of the question the line refers to; warns about an orphan line.
  // RU: Черновик вопроса, к которому относится строка; предупреждает о строке-сироте.
  target(number: number, type: string, id: string): Draft | null {
    const draft = this.drafts.get(id);
    if (draft === undefined) {
      this.warn(
        number,
        `${type} line for ${id} without a question line, ignored`,
      );
      return null;
    }
    return draft;
  }

  question(number: number, line: Line): void {
    const event = questionOf(line);
    if (event === null) {
      this.warn(number, "malformed question line, skipped");
      return;
    }
    if (this.drafts.has(event.id)) {
      this.warn(number, `duplicate question ${event.id}, ignored`);
      return;
    }
    this.drafts.set(event.id, {
      question: event,
      shownAt: null,
      answer: null,
      deliveries: [],
      notified: [],
    });
    const messageId = stringField(event.source, "message_id");
    if (event.source.backend === "orca" && messageId !== null) {
      this.orcaMessages.add(messageId);
    }
    const hookEvent = stringField(event.source, "event");
    if (event.source.backend === "hook" && hookEvent !== null) {
      this.hookEvents.add(hookEvent);
    }
  }

  shown(number: number, line: Line): void {
    const id = stringField(line, "id");
    const at = stringField(line, "at");
    if (id === null || at === null) {
      this.warn(number, "malformed shown line, skipped");
      return;
    }
    const draft = this.target(number, "shown", id);
    if (draft !== null && draft.shownAt === null) {
      draft.shownAt = at;
    }
  }

  answered(number: number, line: Line): void {
    const event = answeredOf(line);
    if (event === null) {
      this.warn(number, "malformed answered line, skipped");
      return;
    }
    const draft = this.target(number, "answered", event.id);
    if (draft === null) {
      return;
    }
    if (draft.answer !== null) {
      this.warn(number, `second answered line for ${event.id}, ignored`);
      return;
    }
    draft.answer = event;
  }

  delivery(number: number, line: Line): void {
    const event = deliveryOf(line);
    if (event === null) {
      this.warn(number, "malformed delivery line, skipped");
      return;
    }
    this.target(number, "delivery", event.id)?.deliveries.push(event);
  }

  notifiedLine(number: number, line: Line): void {
    const event = notifiedOf(line);
    if (event === null) {
      this.warn(number, "malformed notified line, skipped");
      return;
    }
    this.target(number, "notified", event.id)?.notified.push(event);
  }

  other(type: string, line: Line, raw: string): void {
    if (type === "orca-message") {
      const id = stringField(line, "message_id");
      if (id !== null) {
        this.orcaMessages.add(id);
      }
    } else if (type === "orca-bind") {
      const run = stringField(line, "run");
      const handle = stringField(line, "handle");
      if (run !== null && handle !== null) {
        this.binding = { run, handle };
      }
    } else if (type === "" && line["kind"] === "escalation") {
      const escalation = escalationOf(line, raw);
      if (escalation !== null) {
        this.escalations.push(escalation);
      }
    }
  }

  line(number: number, raw: string): void {
    const line = asRecord(parseJsonText(raw));
    if (line === null) {
      this.warn(number, "not a JSON object (truncated write?), skipped");
      return;
    }
    const type = stringField(line, "type") ?? "";
    const id = line["id"];
    if (
      QUESTION_TYPES.includes(type) &&
      typeof id === "string" &&
      !QUESTION_ID.test(id)
    ) {
      this.warn(
        number,
        `${type} line with invalid question id ${oneLine(JSON.stringify(id), 80)}, ignored`,
      );
      return;
    }
    if (type === "question") {
      this.question(number, line);
    } else if (type === "shown") {
      this.shown(number, line);
    } else if (type === "answered") {
      this.answered(number, line);
    } else if (type === "delivery") {
      this.delivery(number, line);
    } else if (type === "notified") {
      this.notifiedLine(number, line);
    } else {
      this.other(type, line, raw);
    }
  }

  snapshot(): LogSnapshot {
    return {
      questions: [...this.drafts.values()].map(stateOf),
      warnings: this.warnings,
      ids: new Set(this.drafts.keys()),
      orcaMessages: this.orcaMessages,
      hookEvents: this.hookEvents,
      escalations: this.escalations,
      binding: this.binding,
    };
  }
}

/**
 * EN: Folds the text of `events.jsonl`; lines of other event types (`decision`, `autonomy-change`, ...) are ignored.
 * RU: Сворачивает текст `events.jsonl`; строки других типов событий (`decision`, `autonomy-change`, ...) пропускаются.
 */
export function foldLog(text: string): LogSnapshot {
  const fold = new Fold();
  text.split("\n").forEach((raw, index) => {
    if (raw.trim() !== "") {
      fold.line(index + 1, raw);
    }
  });
  return fold.snapshot();
}

async function readLogText(root: string, intent: string): Promise<string> {
  try {
    return await readFile(eventsPath(root, intent), "utf8");
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "ENOTDIR") {
      return "";
    }
    throw error;
  }
}

/**
 * EN: Reads and folds `events.jsonl` of the intent; a missing file is an empty log.
 * RU: Читает и сворачивает `events.jsonl` намерения; отсутствующий файл - пустой журнал.
 */
export async function readLogSnapshot(
  root: string,
  intent: string,
): Promise<LogSnapshot> {
  return foldLog(await readLogText(root, intent));
}

/**
 * EN: Reads `memory-bank/intents/<intent>/events.jsonl` under `root` and folds the question lines; unreadable lines and
 * EN: orphan lines are skipped with a warning.
 * RU: Читает `memory-bank/intents/<intent>/events.jsonl` внутри `root` и сворачивает строки вопросов; нечитаемые и
 * RU: осиротевшие строки пропускаются с предупреждением.
 */
export async function readQuestionLog(
  root: string,
  intent: string,
): Promise<QuestionLog> {
  const { questions, warnings } = await readLogSnapshot(root, intent);
  return { questions, warnings };
}

/**
 * EN: Runs `fn` with a fresh snapshot of the log and an appender while the log lock is held (5 s wait, exit 1 naming
 * EN: the lock file on timeout).
 * RU: Выполняет `fn` со свежим снимком журнала и функцией дозаписи, пока удерживается блокировка журнала (ожидание
 * RU: 5 с, при тайм-ауте код 1 с именем файла блокировки).
 */
export function withLog<T>(
  root: string,
  intent: string,
  fn: (snapshot: LogSnapshot, append: LogAppend) => Promise<T>,
): Promise<T> {
  return withEventLock(
    root,
    intent,
    async (append) =>
      fn(await readLogSnapshot(root, intent), (record) =>
        append(record as EventRecord),
      ),
    { timeoutMs: LOG_LOCK_TIMEOUT_MS },
  );
}

/**
 * EN: New question id `q-<8 hex>` that is not in `taken`.
 * RU: Новый идентификатор вопроса `q-<8 hex>`, которого нет в `taken`.
 */
export function newQuestionId(taken: ReadonlySet<string>): string {
  for (;;) {
    const id = `q-${randomBytes(4).toString("hex")}`;
    if (!taken.has(id)) {
      return id;
    }
  }
}

/**
 * EN: Last delivery of a question, or `null`.
 * RU: Последняя доставка вопроса либо `null`.
 */
export function lastDelivery(state: QuestionState): DeliveryEvent | null {
  return state.deliveries[state.deliveries.length - 1] ?? null;
}

/**
 * EN: Questions that are not answered (`pending` or `shown`), in log order.
 * RU: Вопросы без ответа (`pending` или `shown`) в порядке журнала.
 */
export function openQuestions(snapshot: QuestionLog): QuestionState[] {
  return snapshot.questions.filter((item) => item.status !== "answered");
}
