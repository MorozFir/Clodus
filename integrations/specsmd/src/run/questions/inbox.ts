// EN: `aidlc-run inbox`: lists the pending questions of an intent oldest first with `needs` and `rule`, appends one
// EN: `shown` line per question shown for the first time, waits for new questions (`--wait`), lists answered questions
// EN: whose delivery did not finish (`--undelivered`) and imports hook escalation lines and Orca messages.
// RU: `aidlc-run inbox`: выводит ожидающие вопросы намерения от старых к новым с `needs` и `rule`, дописывает одну
// RU: строку `shown` на каждый впервые показанный вопрос, ждет новых вопросов (`--wait`), выводит отвеченные вопросы
// RU: с незавершенной доставкой (`--undelivered`) и импортирует строки эскалации хука и сообщения Orca.
import { resolveLevel } from "../../autonomy/level.js";
import { decide, type AutonomyLevel } from "../../autonomy/rules.js";
import { AidlcError } from "../../shared/errors.js";
import {
  envValue,
  escapeControl,
  oneLine,
  secondsBetween,
  type RunContext,
} from "./context.js";
import { isSlug, truncateQuestion } from "./fields.js";
import {
  lastDelivery,
  newQuestionId,
  openQuestions,
  readLogSnapshot,
  withLog,
  type LogSnapshot,
} from "./log.js";
import {
  dueNotifications,
  readNotifySettings,
  sendNotifications,
} from "./notify.js";
import {
  readOrcaMailbox,
  type OrcaBatch,
  type OrcaNotice,
} from "./orca-import.js";
import { BoltStates } from "./run-state.js";
import { UNCLASSIFIED_RULE, type QuestionState } from "./types.js";

// EN: Default wait of `inbox --wait`.
// RU: Ожидание `inbox --wait` по умолчанию.
export const DEFAULT_WAIT_MS = 900_000;
// EN: Interval of the log check while waiting, and the longest Orca `check --wait` per round.
// RU: Интервал проверки журнала при ожидании и наибольший `check --wait` Orca за один круг.
const POLL_MS = 250;
const ORCA_WAIT_SLICE_MS = 2000;
// EN: Age after which a `pending` delivery counts as undelivered.
// RU: Возраст, после которого доставка `pending` считается недоставленной.
export const PENDING_DELIVERY_LIMIT_S = 600;

export interface InboxOptions {
  readonly intent: string;
  readonly isJson: boolean;
  readonly waitMs: number | null;
}

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

function needsOf(
  level: AutonomyLevel,
  question: QuestionState,
): { needs: "human" | "coordinator"; rule: string } {
  if (question.kind === null) {
    return { needs: "human", rule: UNCLASSIFIED_RULE };
  }
  const decision = decide(level, question.kind);
  return { needs: decision.decision, rule: decision.rule };
}

function oldestFirst(questions: readonly QuestionState[]): QuestionState[] {
  const time = (item: QuestionState): number => {
    const value = Date.parse(item.asked_at);
    return Number.isNaN(value) ? Number.POSITIVE_INFINITY : value;
  };
  return [...questions].sort((left, right) => time(left) - time(right));
}

/**
 * EN: Imports each hook escalation line (`kind: escalation`, no `type`) once as a question without a kind, with
 * EN: `source: {backend: hook, event: <hash of the line>}`.
 * RU: Импортирует каждую строку эскалации хука (`kind: escalation`, без `type`) один раз как вопрос без вида с
 * RU: `source: {backend: hook, event: <хеш строки>}`.
 */
export async function importHookEscalations(
  run: RunContext,
  root: string,
  intent: string,
): Promise<void> {
  const first = await readLogSnapshot(root, intent);
  if (first.escalations.every((item) => first.hookEvents.has(item.event))) {
    return;
  }
  await withLog(root, intent, async (snapshot, append) => {
    const ids = new Set(snapshot.ids);
    for (const item of snapshot.escalations) {
      if (snapshot.hookEvents.has(item.event)) {
        continue;
      }
      const bolt = isSlug(item.bolt) ? item.bolt : null;
      const id = newQuestionId(ids);
      ids.add(id);
      await append({
        type: "question",
        id,
        intent,
        kind: null,
        bolt,
        stage: bolt === null ? null : item.stage,
        question: truncateQuestion(`${item.action}: ${item.reason}`),
        options: [],
        recommendation: null,
        asked_at: item.ts ?? run.stamp(),
        source: { backend: "hook", event: item.event },
      });
    }
  });
}

// EN: Appends a `shown` line for each listed question that has none; returns the ids shown now.
// RU: Дописывает строку `shown` для каждого выведенного вопроса без нее; возвращает идентификаторы, показанные сейчас.
async function markShown(
  run: RunContext,
  root: string,
  intent: string,
  ids: readonly string[],
): Promise<Set<string>> {
  const shownNow = new Set<string>();
  if (ids.length === 0) {
    return shownNow;
  }
  await withLog(root, intent, async (snapshot, append) => {
    const at = run.stamp();
    for (const id of ids) {
      const state = snapshot.questions.find((item) => item.id === id);
      if (state?.status === "pending") {
        await append({ type: "shown", id, at });
        shownNow.add(id);
      }
    }
  });
  return shownNow;
}

// EN: Mailbox of the coordinator terminal in Orca; `null` outside Orca.
// RU: Почтовый ящик терминала координатора в Orca; `null` вне Orca.
class Mailbox {
  readonly notices: OrcaNotice[] = [];
  private isFirst = true;
  private isBroken = false;
  private hasWarnedAck = false;
  // EN: Message ids already listed as notices or warned about as questions of another intent in this call.
  // RU: Идентификаторы сообщений, уже выведенных как уведомления или как вопросы другого намерения в этом вызове.
  private readonly reported = new Set<string>();

  constructor(
    private readonly run: RunContext,
    private readonly root: string,
    private readonly intent: string,
    private readonly handle: string,
  ) {}

  // EN: Reads once; returns `true` when the read may be followed by the next read at once. A transport failure is one
  // EN: warning and `false`, and the mailbox is not read again in this call. A failed acknowledgement is `false` too
  // EN: (Orca replays the batch at once, so the wait loop sleeps its poll interval) with one warning per call. A
  // EN: replayed batch adds no notice or warning twice.
  // RU: Читает один раз; возвращает `true`, если за чтением может сразу последовать следующее. Сбой транспорта - одно
  // RU: предупреждение и `false`, и в этом вызове ящик больше не читается. Неудачное подтверждение тоже дает `false`
  // RU: (Orca сразу повторяет пачку, поэтому цикл ожидания выжидает интервал опроса) с одним предупреждением за вызов.
  // RU: Повторенная пачка не добавляет уведомление или предупреждение дважды.
  async read(waitMs: number | null): Promise<boolean> {
    if (this.isBroken) {
      return false;
    }
    const isFirst = this.isFirst;
    this.isFirst = false;
    try {
      const batch = await readOrcaMailbox(
        this.run,
        this.root,
        this.intent,
        this.handle,
        { isFirst, waitMs },
      );
      this.collect(batch);
      return batch.isAcked;
    } catch (error) {
      if (error instanceof AidlcError && error.exitCode === 1) {
        this.run.warn(`Orca mailbox not read: ${oneLine(error.message)}`);
        this.isBroken = true;
        return false;
      }
      throw error;
    }
  }

  private collect(batch: OrcaBatch): void {
    for (const notice of batch.notices) {
      if (!this.reported.has(notice.message_id)) {
        this.reported.add(notice.message_id);
        this.notices.push(notice);
      }
    }
    for (const item of batch.foreign) {
      if (!this.reported.has(item.message_id)) {
        this.reported.add(item.message_id);
        this.run.warn(
          `Orca message ${oneLine(item.message_id)} asks a question of intent ${oneLine(item.intent)}, not ${this.intent}; it is not imported into this log`,
        );
      }
    }
    if (batch.ackError !== null && !this.hasWarnedAck) {
      this.hasWarnedAck = true;
      this.run.warn(batch.ackError);
    }
  }
}

const unshown = (snapshot: LogSnapshot): QuestionState[] =>
  openQuestions(snapshot).filter((item) => item.shown_at === null);

// EN: Waits until a question without a `shown` line or an Orca notice exists, or the time is up.
// RU: Ждет, пока не появится вопрос без строки `shown` или уведомление Orca, либо пока не выйдет время.
async function waitForNew(
  run: RunContext,
  root: string,
  intent: string,
  mailbox: Mailbox | null,
  waitMs: number,
): Promise<LogSnapshot> {
  const deadline = Date.now() + waitMs;
  let snapshot = await readLogSnapshot(root, intent);
  while (
    unshown(snapshot).length === 0 &&
    (mailbox?.notices.length ?? 0) === 0 &&
    Date.now() < deadline
  ) {
    const remaining = deadline - Date.now();
    const isRead =
      mailbox !== null &&
      (await mailbox.read(
        Math.max(1, Math.min(remaining, ORCA_WAIT_SLICE_MS)),
      ));
    if (!isRead) {
      await sleep(Math.min(Math.max(remaining, 0), POLL_MS));
    }
    await importHookEscalations(run, root, intent);
    snapshot = await readLogSnapshot(root, intent);
  }
  return snapshot;
}

// EN: One listed question of `inbox`.
// RU: Один выведенный вопрос `inbox`.
interface InboxItem extends Omit<
  QuestionState,
  "intent" | "source" | "answered_at" | "answer" | "deliveries" | "notified"
> {
  readonly needs: "human" | "coordinator";
  readonly rule: string;
  readonly backend: string;
  readonly bolt_status?: string | null;
}

function itemOf(
  question: QuestionState,
  level: AutonomyLevel,
  boltStatus: string | null,
): InboxItem {
  return {
    id: question.id,
    kind: question.kind,
    bolt: question.bolt,
    stage: question.stage,
    question: question.question,
    ...(question.details === undefined ? {} : { details: question.details }),
    options: question.options,
    recommendation: question.recommendation,
    asked_at: question.asked_at,
    shown_at: question.shown_at,
    status: question.status,
    ...needsOf(level, question),
    backend: question.source.backend,
    ...(question.bolt === null ? {} : { bolt_status: boltStatus }),
  };
}

function renderQuestion(item: InboxItem): string[] {
  const options = item.options.map(
    (option, index) =>
      `    ${String(index + 1)}) ${escapeControl(option)}${option === item.recommendation ? " (recommended)" : ""}`,
  );
  const status = item.bolt_status === "aborted" ? "  bolt aborted" : "";
  const stage = escapeControl(item.stage ?? "-");
  return [
    `  ${escapeControl(item.id)}  ${item.kind ?? "unclassified"}  stage ${stage}  needs ${item.needs} (${item.rule})  asked ${escapeControl(item.asked_at)}${status}`,
    `    ${escapeControl(item.question)}`,
    ...options,
  ];
}

function renderText(
  intent: string,
  items: readonly InboxItem[],
  notices: readonly OrcaNotice[],
): string {
  const lines = [
    items.length === 0
      ? `no pending questions for intent ${intent}`
      : `${String(items.length)} pending question(s) for intent ${intent}; answer with: aidlc-run answer <id> --intent ${intent} --option <option> --approved-by <name>`,
  ];
  const groups = new Map<string, InboxItem[]>();
  for (const item of items) {
    const key = item.bolt ?? "";
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  for (const [bolt, members] of groups) {
    lines.push(
      bolt === "" ? "[intent-level]" : `[bolt ${escapeControl(bolt)}]`,
    );
    lines.push(...members.flatMap(renderQuestion));
  }
  for (const notice of notices) {
    lines.push(
      `notice ${oneLine(notice.message_id)} ${oneLine(notice.type)} from ${oneLine(notice.from ?? "-")}: ${oneLine(notice.body)}`,
    );
  }
  return `${lines.join("\n")}\n`;
}

/**
 * EN: Listing of `inbox` (with or without `--wait`): imports, `shown` lines, notifications and the rendered output.
 * RU: Вывод `inbox` (с `--wait` или без него): импорт, строки `shown`, уведомления и отформатированный вывод.
 */
export async function listInbox(
  run: RunContext,
  root: string,
  options: InboxOptions,
): Promise<string> {
  const { intent } = options;
  const { level } = await resolveLevel(root, intent);
  const settings = await readNotifySettings(root);
  const handle = envValue(run.env, "ORCA_TERMINAL_HANDLE");
  const mailbox =
    handle === null ? null : new Mailbox(run, root, intent, handle);
  await mailbox?.read(null);
  await importHookEscalations(run, root, intent);
  const initial = await readLogSnapshot(root, intent);
  initial.warnings.forEach((warning) => {
    run.warn(warning);
  });
  const selected =
    options.waitMs === null
      ? openQuestions(initial)
      : unshown(await waitForNew(run, root, intent, mailbox, options.waitMs));
  const ids = oldestFirst(selected).map((item) => item.id);
  const shownNow = await markShown(run, root, intent, ids);
  const after = await readLogSnapshot(root, intent);
  const states = ids.flatMap((id) => {
    const state = after.questions.find((item) => item.id === id);
    return state === undefined || state.status === "answered" ? [] : [state];
  });
  const human = openQuestions(after).filter(
    (item) => needsOf(level, item).needs === "human",
  );
  await sendNotifications(
    run,
    root,
    intent,
    settings,
    dueNotifications(human, shownNow, settings, run.stamp()),
  );
  const bolts = new BoltStates(root, intent);
  const items = await Promise.all(
    states.map(async (state) =>
      itemOf(
        state,
        level,
        state.bolt === null ? null : (await bolts.of(state.bolt)).status,
      ),
    ),
  );
  const notices = mailbox?.notices ?? [];
  return options.isJson
    ? `${JSON.stringify({ questions: items, notices })}\n`
    : renderText(intent, items, notices);
}

// EN: One listed answer of `inbox --undelivered`.
// RU: Один выведенный ответ `inbox --undelivered`.
interface UndeliveredItem {
  readonly id: string;
  readonly kind: string | null;
  readonly bolt: string | null;
  readonly stage: string | null;
  readonly question: string;
  readonly backend: string;
  readonly option: string | null;
  readonly text: string | null;
  readonly decided_by: string | null;
  readonly answered_at: string | null;
  readonly status: string;
  readonly method: string | null;
  readonly error: string | null;
  readonly delivery_at: string | null;
  readonly command: string;
  readonly handoff_command?: string;
}

function undeliveredItem(
  question: QuestionState,
  intent: string,
): UndeliveredItem {
  const last = lastDelivery(question);
  const command =
    last?.status === "pending"
      ? `aidlc-run answer ${question.id} --confirm-delivery --intent ${intent}`
      : `aidlc-run answer ${question.id} --redeliver --intent ${intent}`;
  return {
    id: question.id,
    kind: question.kind,
    bolt: question.bolt,
    stage: question.stage,
    question: question.question,
    backend: question.source.backend,
    option: question.answer?.option ?? null,
    text: question.answer?.text ?? null,
    decided_by: question.answer?.decided_by ?? null,
    answered_at: question.answered_at,
    status: last?.status ?? "none",
    method: last?.method ?? null,
    error: last?.error ?? null,
    delivery_at: last?.at ?? null,
    command,
    ...(question.source.backend === "subagent"
      ? {
          handoff_command: `aidlc-run answer ${question.id} --redeliver --method handoff --intent ${intent}`,
        }
      : {}),
  };
}

/**
 * EN: `inbox --undelivered`: answered questions whose last delivery failed (not finally), is missing, or is `pending`
 * EN: for longer than 10 minutes, with the method and the command that finishes the delivery. A final failure (not
 * EN: deliverable) is not listed: no command can finish it.
 * RU: `inbox --undelivered`: отвеченные вопросы, у которых последняя доставка не удалась (не окончательно),
 * RU: отсутствует или находится в `pending` дольше 10 минут, со способом и командой, завершающей доставку.
 * RU: Окончательный сбой (не доставляемо) не выводится: никакая команда его не завершит.
 */
export async function listUndelivered(
  run: RunContext,
  root: string,
  options: Pick<InboxOptions, "intent" | "isJson">,
): Promise<string> {
  const now = run.stamp();
  const snapshot = await readLogSnapshot(root, options.intent);
  const items = snapshot.questions
    .filter((question) => {
      if (question.status !== "answered") {
        return false;
      }
      const last = lastDelivery(question);
      return (
        last === null ||
        (last.status === "failed" && last.final !== true) ||
        (last.status === "pending" &&
          secondsBetween(last.at, now) > PENDING_DELIVERY_LIMIT_S)
      );
    })
    .map((question) => undeliveredItem(question, options.intent));
  if (options.isJson) {
    return `${JSON.stringify({ questions: items })}\n`;
  }
  if (items.length === 0) {
    return `no undelivered answers for intent ${options.intent}\n`;
  }
  return `${items
    .map(
      (item) =>
        `${escapeControl(item.id)}  ${item.backend}  ${item.status}  ${oneLine(item.method ?? "-")}  ${oneLine(item.error ?? "")}\n  ${item.command}`,
    )
    .join("\n")}\n`;
}
