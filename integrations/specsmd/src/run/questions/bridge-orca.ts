import { verifyQuestionArtifact } from "./artifact.js";
// EN: Orca question bridge, worker side (`ask` with an `aidlc-question/v1` body, timeout and `ask --resume`) and
// EN: coordinator delivery (`reply`, idle check with `terminal wait`, wake with `terminal send`).
// RU: Мост вопросов Orca, сторона рабочего (`ask` с телом `aidlc-question/v1`, тайм-аут и `ask --resume`) и доставка
// RU: координатора (`reply`, проверка простоя через `terminal wait`, пробуждение через `terminal send`).
import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { UsageError } from "../../shared/errors.js";
import { writeAtomic } from "../../shared/fs-atomic.js";
import {
  asRecord,
  envValue,
  escapeControl,
  parseJsonText,
  stringField,
  type Env,
  type RunContext,
} from "./context.js";
import { callOrca, orcaResult } from "./orca.js";
import {
  ANSWER_SCHEMA,
  QUESTION_ID,
  QUESTION_SCHEMA,
  type AnsweredEvent,
  type DeliveryStatus,
  type QuestionFields,
  type QuestionState,
} from "./types.js";

// EN: Default wait of a worker `ask` for the answer.
// RU: Ожидание ответа в `ask` рабочего по умолчанию.
export const DEFAULT_ASK_TIMEOUT_MS = 600_000;
// EN: Time an Orca call may take beyond its own timeout, and the timeout of short Orca calls.
// RU: Время, которое вызов Orca может занять сверх своего тайм-аута, и тайм-аут коротких вызовов Orca.
export const ORCA_CALL_TIMEOUT_MS = 30_000;
// EN: Largest `--timeout-ms`: the Node.js timer range (2147483647 ms) minus the margin of an Orca call, so the timer of
// EN: the call never overflows.
// RU: Наибольший `--timeout-ms`: диапазон таймера Node.js (2147483647 мс) минус запас вызова Orca, чтобы таймер вызова
// RU: никогда не переполнялся.
export const MAX_TIMEOUT_MS = 2_147_483_647 - ORCA_CALL_TIMEOUT_MS;
// EN: Reason recorded for an answer to an Orca message row that has no question row (escalation, free text).
// RU: Причина, записываемая для ответа на строку сообщения Orca без строки вопроса (эскалация, свободный текст).
const NOT_DELIVERABLE_PLAIN_ROW =
  "not deliverable: Orca names no asking terminal for a plain message row";
// EN: Reason recorded when the question row of the reply result names no asking terminal.
// RU: Причина, записываемая, если строка вопроса в результате ответа не называет терминал спрашивающего.
const NOT_DELIVERABLE_NO_ASKER =
  "not deliverable: Orca names no asking terminal for the question row of the reply";
// EN: Form of an Orca terminal handle; a stored asker is used as a wake target only in this form.
// RU: Форма дескриптора терминала Orca; сохраненный спрашивающий служит целью пробуждения только в этой форме.
const TERMINAL_HANDLE = /^term_[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
// EN: Wait for the idle state of the asking terminal before a wake.
// RU: Ожидание простоя терминала спрашивающего перед пробуждением.
const IDLE_WAIT_MS = 3000;
// EN: Longest answer note copied into the one-line wake text; the full text is in the reply body.
// RU: Наибольшая заметка ответа в однострочном тексте пробуждения; полный текст - в теле ответа.
const WAKE_NOTE_LIMIT = 1000;

// EN: Output of a worker `ask`: exit code and stdout.
// RU: Результат `ask` рабочего: код завершения и stdout.
export interface AskOutcome {
  readonly exitCode: number;
  readonly stdout: string;
}

// EN: Result of one delivery attempt.
// RU: Результат одной попытки доставки.
export interface DeliveryOutcome {
  readonly status: DeliveryStatus;
  readonly method: string;
  readonly error: string | null;
  // EN: Fields added to the printed answer object.
  // RU: Поля, добавляемые к печатаемому объекту ответа.
  readonly extra: Readonly<Record<string, unknown>>;
  // EN: The Orca reply was posted in this or an earlier attempt.
  // RU: Ответ Orca отправлен в этой или более ранней попытке.
  readonly replied?: boolean;
  // EN: Asking terminal named by Orca in the reply result.
  // RU: Терминал спрашивающего, названный Orca в результате ответа.
  readonly asker?: string;
  // EN: No redelivery can deliver the answer.
  // RU: Никакая повторная доставка не может доставить ответ.
  readonly final?: boolean;
}

// EN: Worker question state file, written before the blocking `ask`: the q-id -> Orca message id map for
// EN: `ask --resume`, the question body, the retry key (a UUID per question, the only form Orca accepts) and the
// EN: timeout of the first call, so that a resume without a known message id re-issues the idempotent `ask` with the
// EN: same parameters (Orca rejects a replay of a key with other parameters).
// RU: Файл состояния вопроса рабочего, записываемый до блокирующего `ask`: соответствие q-id -> идентификатор сообщения
// RU: Orca для `ask --resume`, тело вопроса, ключ повтора (UUID на вопрос, единственная форма, которую принимает Orca)
// RU: и тайм-аут первого вызова, чтобы возобновление без известного идентификатора сообщения повторило идемпотентный
// RU: `ask` с теми же параметрами (Orca отклоняет повтор ключа с другими параметрами).
interface WorkerState {
  readonly id: string;
  readonly intent: string;
  readonly bolt: string | null;
  readonly message_id: string | null;
  readonly status: "asking" | "timed-out" | "answered";
  readonly question: string | null;
  readonly retry_request: string | null;
  // EN: `--timeout-ms` of the first `ask`; `null` in a state file written before it was stored.
  // RU: `--timeout-ms` первого `ask`; `null` в файле состояния, записанном до его сохранения.
  readonly timeout_ms: number | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const json = (value: unknown): string => `${JSON.stringify(value)}\n`;

function statePath(root: string, fields: QuestionFields): string {
  const base =
    fields.bolt === null
      ? join(root, "memory-bank", "intents", fields.intent, "run")
      : join(root, "memory-bank", "bolts", fields.bolt, "run");
  return join(base, "questions", `${fields.id}.json`);
}

async function writeState(path: string, state: WorkerState): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeAtomic(path, json(state));
}

async function findState(
  root: string,
  id: string,
): Promise<{ path: string; state: WorkerState } | null> {
  for (const parent of ["bolts", "intents"]) {
    const dir = join(root, "memory-bank", parent);
    const names = await readdir(dir).catch(() => [] as string[]);
    for (const name of names) {
      const path = join(dir, name, "run", "questions", `${id}.json`);
      const text = await readFile(path, "utf8").catch(() => null);
      const record = asRecord(text === null ? null : parseJsonText(text));
      const intent = stringField(record, "intent");
      if (record !== null && intent !== null) {
        const state: WorkerState = {
          id,
          intent,
          bolt: stringField(record, "bolt"),
          message_id: stringField(record, "message_id"),
          status: "asking",
          question: stringField(record, "question"),
          retry_request: retryKeyOf(stringField(record, "retry_request")),
          timeout_ms: storedTimeoutOf(record["timeout_ms"]),
        };
        return { path, state };
      }
    }
  }
  return null;
}

// EN: Stored retry key when it is a UUID, otherwise `null`.
// RU: Сохраненный ключ повтора, если это UUID, иначе `null`.
function retryKeyOf(value: string | null): string | null {
  return value !== null && UUID.test(value) ? value : null;
}

// EN: Stored timeout when it is a whole number of milliseconds within the accepted range, otherwise `null`.
// RU: Сохраненный тайм-аут, если это целое число миллисекунд в допустимом диапазоне, иначе `null`.
function storedTimeoutOf(value: unknown): number | null {
  return typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 1 &&
    value <= MAX_TIMEOUT_MS
    ? value
    : null;
}

/**
 * EN: True when `value` has the form of an Orca terminal handle (`term_` and letters, digits, `_` or `-`).
 * RU: True, если `value` имеет форму дескриптора терминала Orca (`term_` и буквы, цифры, `_` или `-`).
 */
export function isTerminalHandle(value: string): boolean {
  return TERMINAL_HANDLE.test(value);
}

// EN: Arguments of a sending `ask`: the body and the retry key `--retry-request <uuid>`, so a repeated call with the
// EN: same key does not create a second question.
// RU: Аргументы отправляющего `ask`: тело и ключ повтора `--retry-request <uuid>`, чтобы повторный вызов с тем же ключом
// RU: не создал второй вопрос.
function sendingAsk(key: string, body: string, timeoutMs: number): string[] {
  return [
    "orchestration",
    "ask",
    "--question",
    body,
    "--retry-request",
    key,
    "--timeout-ms",
    String(timeoutMs),
    "--json",
  ];
}

// EN: Answer object a worker prints, from the reply body (an `aidlc-answer/v1` object or free text).
// RU: Объект ответа, печатаемый рабочим, из тела ответа (объект `aidlc-answer/v1` или свободный текст).
function answerOf(id: string, value: unknown): Record<string, unknown> {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  const body = asRecord(parseJsonText(text));
  const option = stringField(body, "option");
  if (body === null || option === null) {
    return { id, option: null, text, decided_by: "human" };
  }
  return {
    id,
    option,
    text: stringField(body, "text"),
    decided_by: stringField(body, "decided_by") ?? "human",
  };
}

async function finishAsk(
  run: RunContext,
  path: string,
  state: WorkerState,
  response: Awaited<ReturnType<typeof callOrca>>,
): Promise<AskOutcome> {
  const result = orcaResult(response, "orchestration ask");
  const messageId = stringField(result, "messageId") ?? state.message_id;
  const answer = result["answer"];
  const isPending = answer === null || answer === undefined;
  await writeState(path, {
    ...state,
    message_id: messageId,
    status: isPending ? "timed-out" : "answered",
  });
  if (isPending) {
    run.warn(
      `no answer yet for ${state.id}; continue later with: aidlc-run ask --resume ${state.id}`,
    );
    return {
      exitCode: 3,
      stdout: json({ id: state.id, status: "pending", message_id: messageId }),
    };
  }
  return { exitCode: 0, stdout: json(answerOf(state.id, answer)) };
}

/**
 * EN: Worker `ask` through Orca: sends the question as an `aidlc-question/v1` body and blocks until the reply or the
 * EN: timeout (exit 3 with the pending message id). The log of the work tree is never written.
 * RU: `ask` рабочего через Orca: отправляет вопрос телом `aidlc-question/v1` и блокируется до ответа или тайм-аута
 * RU: (код 3 с идентификатором ожидающего сообщения). Журнал рабочего дерева не пишется.
 */
export async function askThroughOrca(
  run: RunContext,
  fields: QuestionFields,
  timeoutMs: number,
): Promise<AskOutcome> {
  const body = JSON.stringify({
    schema: QUESTION_SCHEMA,
    ...fields,
    terminal: envValue(run.env, "ORCA_TERMINAL_HANDLE"),
  });
  const path = statePath(run.root, fields);
  const key = randomUUID();
  const state: WorkerState = {
    id: fields.id,
    intent: fields.intent,
    bolt: fields.bolt,
    message_id: null,
    status: "asking",
    question: body,
    retry_request: key,
    timeout_ms: timeoutMs,
  };
  await writeState(path, state);
  const response = await callOrca(
    run.env,
    sendingAsk(key, body, timeoutMs),
    timeoutMs + ORCA_CALL_TIMEOUT_MS,
  );
  return finishAsk(run, path, state, response);
}

/**
 * EN: `ask --resume <q-id>`: waits again on the Orca message of an earlier `ask` with `timeoutMs`; when its message id
 * EN: is unknown (the blocking call died), re-issues the same `ask` with the stored body, retry key and timeout, so Orca
 * EN: accepts the replay of the key and no second question appears. A state file without a stored timeout (written
 * EN: before it was stored) re-issues the `ask` with `timeoutMs`.
 * RU: `ask --resume <q-id>`: снова ждет сообщение Orca прежнего `ask` с `timeoutMs`; если его идентификатор сообщения
 * RU: неизвестен (блокирующий вызов прервался), повторяет тот же `ask` с сохраненными телом, ключом повтора и
 * RU: тайм-аутом, поэтому Orca принимает повтор ключа и второй вопрос не появляется. Файл состояния без сохраненного
 * RU: тайм-аута (записанный до его сохранения) повторяет `ask` с `timeoutMs`.
 */
export async function resumeThroughOrca(
  run: RunContext,
  id: string,
  timeoutMs: number,
): Promise<AskOutcome> {
  if (!QUESTION_ID.test(id)) {
    throw new UsageError(`invalid question id ${JSON.stringify(id)}`);
  }
  const found = await findState(run.root, id);
  if (found === null) {
    throw new UsageError(
      `no Orca question ${id} was asked from this work tree (memory-bank/*/<id>/run/questions/${id}.json is missing)`,
    );
  }
  const { state, path } = found;
  const waitMs =
    state.message_id === null ? (state.timeout_ms ?? timeoutMs) : timeoutMs;
  const args =
    state.message_id !== null
      ? [
          "orchestration",
          "ask",
          "--resume",
          state.message_id,
          "--timeout-ms",
          String(waitMs),
          "--json",
        ]
      : state.question !== null && state.retry_request !== null
        ? sendingAsk(state.retry_request, state.question, waitMs)
        : null;
  if (args === null) {
    throw new UsageError(
      `the state file of ${id} holds neither an Orca message id nor the question with its retry key; ask again`,
    );
  }
  const response = await callOrca(run.env, args, waitMs + ORCA_CALL_TIMEOUT_MS);
  // EN: A re-issued `ask` keeps the timeout it was sent with, so a later resume repeats the same parameters.
  // RU: Повторенный `ask` сохраняет тайм-аут, с которым он отправлен, чтобы следующее возобновление повторило те же
  // RU: параметры.
  const sent =
    state.message_id === null ? { ...state, timeout_ms: waitMs } : state;
  return finishAsk(run, path, sent, response);
}

/**
 * EN: One-line wake text with the question id; newlines and control characters of the option and the note are
 * EN: escaped.
 * RU: Однострочный текст пробуждения с идентификатором вопроса; переводы строк и управляющие символы варианта и
 * RU: заметки экранируются.
 */
export function wakeLine(id: string, answer: AnsweredEvent): string {
  const note =
    answer.text === null || answer.text === ""
      ? ""
      : `; note: ${escapeControl(answer.text).slice(0, WAKE_NOTE_LIMIT)}`;
  return `aidlc-answer ${id}: option ${escapeControl(answer.option)}${note}. Run: aidlc-run ask --resume ${id}`;
}

const outcome = (
  status: DeliveryStatus,
  method: string,
  error: string | null = null,
): DeliveryOutcome => ({ status, method, error, extra: {} });

// EN: Outcome of a delivery attempt after the reply was posted: carries `replied` and the asker named by Orca.
// RU: Результат попытки доставки после отправки ответа: содержит `replied` и спрашивающего, названного Orca.
const afterReply = (
  status: DeliveryStatus,
  method: string,
  asker: string,
  error: string | null = null,
): DeliveryOutcome => ({
  ...outcome(status, method, error),
  replied: true,
  asker,
});

// EN: State of the asking terminal: `idle` (the idle wait is satisfied, its `ask` returned), `busy` (the wait timed out
// EN: or is not satisfied: the worker is not known to be idle) or `unknown` (the wait failed otherwise, for example the
// EN: terminal is gone; the wake attempt reports the reason).
// RU: Состояние терминала спрашивающего: `idle` (ожидание простоя выполнено, его `ask` вернулся), `busy` (ожидание
// RU: истекло или не выполнено: о простое рабочего неизвестно) или `unknown` (ожидание завершилось иным сбоем,
// RU: например терминала нет; попытка пробуждения сообщает причину).
type AskerState = "idle" | "busy" | "unknown";

async function askerState(env: Env, handle: string): Promise<AskerState> {
  const response = await callOrca(
    env,
    [
      "terminal",
      "wait",
      "--terminal",
      handle,
      "--for",
      "tui-idle",
      "--timeout-ms",
      String(IDLE_WAIT_MS),
      "--json",
    ],
    IDLE_WAIT_MS + ORCA_CALL_TIMEOUT_MS,
  );
  if (!response.ok) {
    return response.errorCode === "timeout" ? "busy" : "unknown";
  }
  return asRecord(response.result?.["wait"])?.["satisfied"] === true
    ? "idle"
    : "busy";
}

/**
 * EN: Wakes the asking terminal `asker` after the reply was posted: when it is idle (or its state is unknown) sends the
 * EN: wake line with `terminal send` and records `reply+wake`, delivered only when Orca reports the input accepted;
 * EN: while it is not known to be idle records `pending` with method `reply` (finished by `--confirm-delivery` or a
 * EN: later redelivery). The reply is never posted here.
 * RU: Будит терминал спрашивающего `asker` после отправки ответа: если он простаивает (или его состояние неизвестно),
 * RU: отправляет строку пробуждения через `terminal send` и записывает `reply+wake`, доставленный только когда Orca
 * RU: сообщает, что ввод принят; пока о простое неизвестно, записывает `pending` с методом `reply` (завершается
 * RU: `--confirm-delivery` или более поздней повторной доставкой). Ответ здесь никогда не отправляется.
 */
export async function wakeAsker(
  env: Env,
  question: QuestionState,
  answer: AnsweredEvent,
  asker: string,
): Promise<DeliveryOutcome> {
  await verifyQuestionArtifact(question);
  if ((await askerState(env, asker)) === "busy") {
    return afterReply("pending", "reply", asker);
  }
  await verifyQuestionArtifact(question);
  const send = await callOrca(
    env,
    [
      "terminal",
      "send",
      "--terminal",
      asker,
      "--text",
      wakeLine(question.id, answer),
      "--enter",
      "--wait-submit",
      "30",
      "--json",
    ],
    ORCA_CALL_TIMEOUT_MS * 2,
  );
  if (!send.ok) {
    return afterReply(
      "failed",
      "reply+wake",
      asker,
      `terminal gone: ${send.error ?? "wake failed"}`,
    );
  }
  if (asRecord(send.result?.["send"])?.["accepted"] !== true) {
    return afterReply(
      "failed",
      "reply+wake",
      asker,
      `wake not accepted by terminal ${asker}`,
    );
  }
  return afterReply("delivered", "reply+wake", asker);
}

/**
 * EN: Delivers an answer to an Orca question: `reply` with an `aidlc-answer/v1` body, then the wake of the asker Orca
 * EN: names in the reply result (`wakeAsker`). A reply result without an asking terminal (a plain message row:
 * EN: escalation, free text) is a final failed delivery: no terminal is waited on or woken and no redelivery repeats the
 * EN: reply.
 * RU: Доставляет ответ на вопрос Orca: `reply` с телом `aidlc-answer/v1`, затем пробуждение спрашивающего, которого
 * RU: Orca называет в результате ответа (`wakeAsker`). Результат ответа без терминала спрашивающего (простая строка
 * RU: сообщения: эскалация, свободный текст) - окончательная неудачная доставка: ни один терминал не ожидается и не
 * RU: пробуждается, и никакая повторная доставка не повторяет ответ.
 */
export async function deliverThroughOrca(
  env: Env,
  question: QuestionState,
  answer: AnsweredEvent,
): Promise<DeliveryOutcome> {
  await verifyQuestionArtifact(question);
  const messageId = stringField(question.source, "message_id");
  if (messageId === null) {
    return outcome("failed", "reply", "the question has no Orca message id");
  }
  const body = {
    schema: ANSWER_SCHEMA,
    id: question.id,
    option: answer.option,
    text: answer.text,
    decided_by: answer.decided_by,
  };
  const reply = await callOrca(
    env,
    [
      "orchestration",
      "reply",
      "--id",
      messageId,
      "--body",
      JSON.stringify(body),
      "--json",
    ],
    ORCA_CALL_TIMEOUT_MS,
  );
  if (!reply.ok) {
    return outcome("failed", "reply", `reply: ${reply.error ?? "failed"}`);
  }
  // EN: Only the asker Orca names in the reply result may receive typed input. The `terminal` of a worker body and the
  // EN: sender of a message row (workers pass `--from` themselves) are claims and are never woken.
  // RU: Ввод может получить только спрашивающий, которого Orca называет в результате ответа. `terminal` из тела рабочего
  // RU: и отправитель строки сообщения (рабочие сами передают `--from`) - лишь заявления и никогда не пробуждаются.
  const row = asRecord(reply.result?.["question"]);
  const asker = stringField(row, "asker_handle");
  if (asker === null) {
    return {
      ...outcome(
        "failed",
        "reply",
        row === null ? NOT_DELIVERABLE_PLAIN_ROW : NOT_DELIVERABLE_NO_ASKER,
      ),
      replied: true,
      final: true,
    };
  }
  return wakeAsker(env, question, answer, asker);
}
