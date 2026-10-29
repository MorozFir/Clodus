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
}

// EN: Worker question state file, written before the blocking `ask`: the q-id -> Orca message id map for
// EN: `ask --resume`, the question body and the retry key (a UUID per question, the only form Orca accepts), so that a
// EN: resume without a known message id re-issues the idempotent `ask` with the same body and key.
// RU: Файл состояния вопроса рабочего, записываемый до блокирующего `ask`: соответствие q-id -> идентификатор сообщения
// RU: Orca для `ask --resume`, тело вопроса и ключ повтора (UUID на вопрос, единственная форма, которую принимает
// RU: Orca), чтобы возобновление без известного идентификатора сообщения повторило идемпотентный `ask` с тем же телом и
// RU: ключом.
interface WorkerState {
  readonly id: string;
  readonly intent: string;
  readonly bolt: string | null;
  readonly message_id: string | null;
  readonly status: "asking" | "timed-out" | "answered";
  readonly question: string | null;
  readonly retry_request: string | null;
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
 * EN: `ask --resume <q-id>`: waits again on the Orca message of an earlier `ask`; when its message id is unknown (the
 * EN: blocking call died), re-issues the same `ask` with `--retry-request <q-id>`, so no second question appears.
 * RU: `ask --resume <q-id>`: снова ждет сообщение Orca прежнего `ask`; если его идентификатор сообщения неизвестен
 * RU: (блокирующий вызов прервался), повторяет тот же `ask` с `--retry-request <q-id>`, поэтому второй вопрос не
 * RU: появляется.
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
  const args =
    state.message_id !== null
      ? [
          "orchestration",
          "ask",
          "--resume",
          state.message_id,
          "--timeout-ms",
          String(timeoutMs),
          "--json",
        ]
      : state.question !== null && state.retry_request !== null
        ? sendingAsk(state.retry_request, state.question, timeoutMs)
        : null;
  if (args === null) {
    throw new UsageError(
      `the state file of ${id} holds neither an Orca message id nor the question with its retry key; ask again`,
    );
  }
  const response = await callOrca(
    run.env,
    args,
    timeoutMs + ORCA_CALL_TIMEOUT_MS,
  );
  return finishAsk(run, path, state, response);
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

// EN: True when the asking terminal is idle (its `ask` returned), false while it still blocks in `ask`.
// RU: True, если терминал спрашивающего простаивает (его `ask` вернулся), false, пока он блокируется в `ask`.
async function isIdle(env: Env, handle: string): Promise<boolean> {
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
    return response.errorCode !== "timeout";
  }
  return asRecord(response.result?.["wait"])?.["satisfied"] === true;
}

/**
 * EN: Delivers an answer to an Orca question: `reply` with an `aidlc-answer/v1` body, then `terminal send` of the wake
 * EN: line when the asking terminal is idle (method `reply+wake`), otherwise nothing more (method `reply`). Without an
 * EN: Orca-authenticated asking terminal the delivery fails after the reply and can be redelivered.
 * RU: Доставляет ответ на вопрос Orca: `reply` с телом `aidlc-answer/v1`, затем `terminal send` строки пробуждения, если
 * RU: терминал спрашивающего простаивает (метод `reply+wake`), иначе ничего (метод `reply`). Без подтвержденного Orca
 * RU: терминала спрашивающего доставка после ответа считается неудачной и может быть повторена.
 */
export async function deliverThroughOrca(
  env: Env,
  question: QuestionState,
  answer: AnsweredEvent,
): Promise<DeliveryOutcome> {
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
  const asker = stringField(
    asRecord(reply.result?.["question"]),
    "asker_handle",
  );
  if (asker === null) {
    return outcome(
      "failed",
      "reply",
      "reply sent, but Orca names no asking terminal to wake; redeliver once the worker is known",
    );
  }
  if (!(await isIdle(env, asker))) {
    return outcome("delivered", "reply");
  }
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
  return send.ok
    ? outcome("delivered", "reply+wake")
    : outcome(
        "failed",
        "reply+wake",
        `terminal gone: ${send.error ?? "wake failed"}`,
      );
}
