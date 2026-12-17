// EN: Coordinator side of the Orca question bridge in `inbox`: rebind of a stale coordinator handle with `run-use`,
// EN: consuming `check` (or `check --wait`) of the Run mailbox, import of `question` and `escalation` messages as
// EN: question lines (once per message id; a question body of another intent is left out), `orca-message` lines and
// EN: notices for the other messages, heartbeats dropped, then the acknowledgement of the batch.
// RU: Сторона координатора моста вопросов Orca в `inbox`: перепривязка устаревшего дескриптора координатора через
// RU: `run-use`, потребляющий `check` (или `check --wait`) почтового ящика Run, импорт сообщений `question` и
// RU: `escalation` как строк вопросов (один раз на идентификатор сообщения; тело вопроса другого намерения
// RU: пропускается), строки `orca-message` и уведомления для остальных сообщений, отбрасывание heartbeat и затем
// RU: подтверждение пачки.
import { QUESTION_SCHEMA, type QuestionEvent } from "./types.js";
import {
  asRecord,
  isTime,
  oneLine,
  parseJsonText,
  stringField,
  type RunContext,
} from "./context.js";
import { questionFieldsOf, truncateQuestion } from "./fields.js";
import {
  newQuestionId,
  readLogSnapshot,
  withLog,
  type LogAppend,
  type LogSnapshot,
} from "./log.js";
import { callOrca, orcaResult } from "./orca.js";
import { ORCA_CALL_TIMEOUT_MS } from "./bridge-orca.js";

// EN: Message types the coordinator waits for.
// RU: Типы сообщений, которых ждет координатор.
const WAIT_TYPES = "question,escalation,worker_done";
const QUESTION_TYPES = ["question", "escalation"];

// EN: A non-question Orca message listed by `inbox`.
// RU: Сообщение Orca, не являющееся вопросом, которое выводит `inbox`.
export interface OrcaNotice {
  readonly message_id: string;
  readonly type: string;
  readonly from: string | null;
  readonly subject: string | null;
  readonly body: string;
  readonly at: string | null;
}

// EN: A question body of another intent that was not imported.
// RU: Тело вопроса другого намерения, которое не импортировано.
export interface ForeignQuestion {
  readonly message_id: string;
  readonly intent: string;
}

// EN: Result of one mailbox read.
// RU: Результат одного чтения почтового ящика.
export interface OrcaBatch {
  readonly notices: readonly OrcaNotice[];
  // EN: The batch held at least one message other than a heartbeat.
  // RU: Пачка содержала хотя бы одно сообщение, кроме heartbeat.
  readonly isRelevant: boolean;
  // EN: The batch is acknowledged (or carried no delivery id); `false` means Orca replays it at the next read.
  // RU: Пачка подтверждена (или не имела идентификатора доставки); `false` значит, что Orca повторит ее при следующем
  // RU: чтении.
  readonly isAcked: boolean;
  // EN: Error of the failed acknowledgement, `null` when `isAcked`.
  // RU: Ошибка неудачного подтверждения, `null` при `isAcked`.
  readonly ackError: string | null;
  // EN: Question bodies of other intents in this batch, left out of the log.
  // RU: Тела вопросов других намерений в этой пачке, не попавшие в журнал.
  readonly foreign: readonly ForeignQuestion[];
}

// EN: Lines and notices of one batch, before the acknowledgement.
// RU: Строки и уведомления одной пачки до подтверждения.
type RecordedBatch = Pick<OrcaBatch, "notices" | "isRelevant" | "foreign">;

type Message = Readonly<Record<string, unknown>>;

// EN: Intent named by an `aidlc-question/v1` body when it is another intent than `intent`, otherwise `null` (the
// EN: current intent, free text and other bodies are imported into the current log).
// RU: Намерение, названное телом `aidlc-question/v1`, если это не `intent`, иначе `null` (текущее намерение, свободный
// RU: текст и прочие тела импортируются в текущий журнал).
function foreignIntentOf(message: Message, intent: string): string | null {
  const parsed = asRecord(parseJsonText(stringField(message, "body") ?? ""));
  if (parsed?.["schema"] !== QUESTION_SCHEMA) {
    return null;
  }
  const named = stringField(parsed, "intent");
  return named !== null && named !== intent ? named : null;
}

// EN: Question line of an Orca `question` or `escalation` message; free text and foreign bodies have no kind.
// RU: Строка вопроса из сообщения Orca `question` или `escalation`; свободный текст и чужие тела не имеют вида.
function questionOf(
  message: Message,
  messageId: string,
  run: string | null,
  intent: string,
  snapshot: LogSnapshot,
  now: string,
): QuestionEvent {
  const body = stringField(message, "body") ?? "";
  const payload = asRecord(
    parseJsonText(stringField(message, "payload") ?? ""),
  );
  const parsed = asRecord(parseJsonText(body));
  const fields =
    parsed?.["schema"] === QUESTION_SCHEMA
      ? questionFieldsOf(parsed, intent)
      : null;
  const from = stringField(message, "from_handle");
  // EN: `sender` is the `from_handle` of the row and `terminal` the handle the worker claims in its body; both are kept
  // EN: for display only and are never used as a wake target (workers pass `--from` themselves).
  // RU: `sender` - `from_handle` строки, `terminal` - дескриптор, заявленный рабочим в теле; оба хранятся только для
  // RU: показа и никогда не служат целью пробуждения (рабочие сами передают `--from`).
  const sender = from?.startsWith("term_") === true ? from : null;
  const created = stringField(message, "created_at");
  const source = {
    backend: "orca" as const,
    message_id: messageId,
    terminal: stringField(parsed, "terminal") ?? sender,
    sender,
    run: run ?? stringField(message, "run_id"),
    dispatch: stringField(payload, "dispatchId"),
  };
  const askedAt = isTime(created) ? created : now;
  if (fields !== null) {
    return {
      v: 1,
      type: "question",
      ...fields,
      id: snapshot.ids.has(fields.id) ? newQuestionId(snapshot.ids) : fields.id,
      asked_at: fields.asked_at === "" ? askedAt : fields.asked_at,
      source,
    };
  }
  const text =
    body.trim() === "" ? (stringField(message, "subject") ?? "") : body;
  return {
    v: 1,
    type: "question",
    id: newQuestionId(snapshot.ids),
    intent,
    kind: null,
    bolt: null,
    stage: null,
    question: truncateQuestion(text),
    options: [],
    recommendation: null,
    asked_at: askedAt,
    source,
  };
}

function noticeOf(message: Message, messageId: string): OrcaNotice {
  return {
    message_id: messageId,
    type: stringField(message, "type") ?? "unknown",
    from: stringField(message, "from_handle"),
    subject: stringField(message, "subject"),
    body: truncateQuestion(stringField(message, "body") ?? ""),
    at: stringField(message, "created_at"),
  };
}

// EN: Appends the lines of one batch under the log lock; returns the notices and the question bodies of other intents,
// EN: which leave no line (no question and no seen entry) in the log of `intent`.
// RU: Дописывает строки одной пачки под блокировкой журнала; возвращает уведомления и тела вопросов других намерений,
// RU: которые не оставляют в журнале `intent` ни строки (ни вопроса, ни отметки о просмотре).
async function recordBatch(
  run: RunContext,
  root: string,
  intent: string,
  batch: Readonly<Record<string, unknown>>,
  handle: string,
): Promise<RecordedBatch> {
  const runId = stringField(batch, "runId");
  const messages = Array.isArray(batch["messages"]) ? batch["messages"] : [];
  return withLog(root, intent, async (snapshot, append) => {
    const ids = new Set(snapshot.ids);
    const seen = new Set(snapshot.orcaMessages);
    const notices: OrcaNotice[] = [];
    const foreign: ForeignQuestion[] = [];
    let isRelevant = false;
    for (const item of messages as unknown[]) {
      const message = asRecord(item);
      const messageId = stringField(message, "id");
      const type = stringField(message, "type");
      if (message === null || messageId === null || type === "heartbeat") {
        continue;
      }
      isRelevant = true;
      if (QUESTION_TYPES.includes(type ?? "")) {
        const other = foreignIntentOf(message, intent);
        if (other !== null) {
          foreign.push({ message_id: messageId, intent: other });
          continue;
        }
        if (!seen.has(messageId)) {
          const view = { ...snapshot, ids };
          const event = questionOf(
            message,
            messageId,
            runId,
            intent,
            view,
            run.stamp(),
          );
          await append(event);
          ids.add(event.id);
        }
      } else {
        const notice = noticeOf(message, messageId);
        notices.push(notice);
        if (!seen.has(messageId)) {
          await appendNotice(append, notice, runId);
        }
      }
      seen.add(messageId);
    }
    await bindRun(append, snapshot, runId, handle, run.stamp());
    return { notices, isRelevant, foreign };
  });
}

async function appendNotice(
  append: LogAppend,
  notice: OrcaNotice,
  runId: string | null,
): Promise<void> {
  await append({
    type: "orca-message",
    message_id: notice.message_id,
    msg_type: notice.type,
    from: notice.from,
    subject: notice.subject,
    body: notice.body,
    at: notice.at,
    run: runId,
  });
}

async function bindRun(
  append: LogAppend,
  snapshot: LogSnapshot,
  runId: string | null,
  handle: string,
  at: string,
): Promise<void> {
  const bound = snapshot.binding;
  if (runId !== null && (bound?.run !== runId || bound.handle !== handle)) {
    await append({ type: "orca-bind", run: runId, handle, at });
  }
}

// EN: Rebinds the last bound Run to this terminal when its coordinator handle differs (session restarted).
// RU: Перепривязывает последний привязанный Run к этому терминалу, если его дескриптор координатора иной (сессия
// RU: перезапущена).
async function rebind(
  run: RunContext,
  root: string,
  intent: string,
  handle: string,
): Promise<void> {
  const bound = (await readLogSnapshot(root, intent)).binding;
  if (bound === null) {
    return;
  }
  const shown = orcaResult(
    await callOrca(
      run.env,
      ["orchestration", "run-show", "--id", bound.run, "--json"],
      ORCA_CALL_TIMEOUT_MS,
    ),
    "orchestration run-show",
  );
  const current = stringField(asRecord(shown["run"]), "coordinator_handle");
  if (current === handle) {
    return;
  }
  orcaResult(
    await callOrca(
      run.env,
      ["orchestration", "run-use", "--id", bound.run, "--json"],
      ORCA_CALL_TIMEOUT_MS,
    ),
    "orchestration run-use",
  );
  await withLog(root, intent, (_snapshot, append) =>
    append({ type: "orca-bind", run: bound.run, handle, at: run.stamp() }),
  );
  run.stderr(
    `note: rebound Orca run ${bound.run} from coordinator handle ${oneLine(current ?? "none")} to ${oneLine(handle)}\n`,
  );
}

/**
 * EN: Reads the Run mailbox once (`check`, or `check --wait` for at most `waitMs`), records the batch and acknowledges
 * EN: it. The first read of an `inbox` call rebinds a stale coordinator handle first. A failed acknowledgement is
 * EN: returned (`isAcked: false`, `ackError`), not warned about: the caller warns once per call and backs off.
 * RU: Читает почтовый ящик Run один раз (`check` или `check --wait` не дольше `waitMs`), записывает пачку и
 * RU: подтверждает ее. Первое чтение вызова `inbox` сначала перепривязывает устаревший дескриптор координатора.
 * RU: Неудачное подтверждение возвращается (`isAcked: false`, `ackError`), а не выводится предупреждением: вызывающий
 * RU: предупреждает один раз за вызов и делает паузу.
 */
export async function readOrcaMailbox(
  run: RunContext,
  root: string,
  intent: string,
  handle: string,
  options: { readonly isFirst: boolean; readonly waitMs: number | null },
): Promise<OrcaBatch> {
  if (options.isFirst) {
    await rebind(run, root, intent, handle);
  }
  const wait =
    options.waitMs === null
      ? []
      : [
          "--wait",
          "--types",
          WAIT_TYPES,
          "--timeout-ms",
          String(options.waitMs),
        ];
  const batch = orcaResult(
    await callOrca(
      run.env,
      ["orchestration", "check", "--terminal", handle, ...wait, "--json"],
      (options.waitMs ?? 0) + ORCA_CALL_TIMEOUT_MS,
    ),
    "orchestration check",
  );
  const recorded = await recordBatch(run, root, intent, batch, handle);
  const deliveryId = stringField(batch, "deliveryId");
  if (deliveryId === null) {
    return { ...recorded, isAcked: true, ackError: null };
  }
  // EN: The lines are already written, so a failed acknowledgement does not fail the read: the notices of this batch
  // EN: are still listed, and Orca replays the unacknowledged batch at the next read (its lines are not duplicated).
  // RU: Строки уже записаны, поэтому неудачное подтверждение не делает чтение неудачным: уведомления пачки все равно
  // RU: выводятся, а Orca повторит неподтвержденную пачку при следующем чтении (ее строки не дублируются).
  const ack = await callOrca(
    run.env,
    ["orchestration", "check", "--ack", deliveryId, "--json"],
    ORCA_CALL_TIMEOUT_MS,
  );
  return ack.ok
    ? { ...recorded, isAcked: true, ackError: null }
    : {
        ...recorded,
        isAcked: false,
        ackError: `orchestration check --ack ${deliveryId} failed: ${ack.error ?? "unknown error"}; the batch is read again next time`,
      };
}
