// EN: Notification of pending human questions by `inbox`: the `notify:` block of `memory-bank/autonomy.yaml` with the
// EN: personal `memory-bank/autonomy.local.yaml` applied, the default channel (`notify-send` on `PATH`, else the
// EN: terminal bell), repeats, at most 5 per call plus one summary, and the `notified` lines. Programs run without a
// EN: shell with a 5 s timeout.
// RU: Уведомление об ожидающих вопросах человеку командой `inbox`: блок `notify:` в `memory-bank/autonomy.yaml` с
// RU: наложенным персональным `memory-bank/autonomy.local.yaml`, канал по умолчанию (`notify-send` в `PATH`, иначе
// RU: звонок терминала), повторы, не более 5 за вызов плюс одна сводка и строки `notified`. Программы запускаются без
// RU: оболочки с тайм-аутом 5 с.
import { constants } from "node:fs";
import { access } from "node:fs/promises";
import { delimiter, join } from "node:path";
import { AutonomyConfigError } from "../../autonomy/errors.js";
import {
  PROJECT_FILE,
  readProjectLayers,
  type ProjectFile,
} from "../../autonomy/level.js";
import { ExecError, ExecTimeoutError } from "../../shared/errors.js";
import { exec } from "../../shared/exec.js";
import {
  asRecord,
  envValue,
  oneLine,
  secondsBetween,
  type RunContext,
} from "./context.js";
import { readLogSnapshot, withLog } from "./log.js";
import type { NotifiedEvent, NotifyChannel, QuestionState } from "./types.js";

// EN: Default repeat interval of a notification in seconds.
// RU: Интервал повтора уведомления по умолчанию в секундах.
export const DEFAULT_REPEAT_AFTER_S = 1800;
// EN: Longest run of a notification program.
// RU: Наибольшее время работы программы уведомлений.
export const NOTIFY_TIMEOUT_MS = 5000;
// EN: Notifications per `inbox` call before the summary notification.
// RU: Уведомлений за вызов `inbox` до сводного уведомления.
export const MAX_NOTIFICATIONS_PER_CALL = 5;

const PLACEHOLDERS = ["id", "kind", "bolt", "stage", "question", "intent"];
const NOTIFY_KEYS = ["enabled", "command", "repeat_after_s"];
const DEFAULT_TEMPLATE = ["AI-DLC {kind}", "{bolt}: {question}"];

// EN: Validated `notify:` settings.
// RU: Проверенные настройки `notify:`.
export interface NotifySettings {
  readonly enabled: boolean;
  // EN: Configured program and its argument templates; `null` for the default channel.
  // RU: Настроенная программа и шаблоны ее аргументов; `null` - канал по умолчанию.
  readonly command: readonly string[] | null;
  readonly repeatAfterS: number;
}

const configError = (
  file: string,
  key: string,
  problem: string,
): AutonomyConfigError =>
  new AutonomyConfigError(file, `notify.${key}`, problem);

function checkCommand(file: string, value: unknown): string[] {
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    !value.every((item) => typeof item === "string") ||
    (value[0] ?? "").trim() === ""
  ) {
    throw configError(
      file,
      "command",
      "must be a non-empty list of strings whose first element names the program",
    );
  }
  for (const item of value) {
    for (const match of item.matchAll(/\{([^{}]*)\}/g)) {
      const name = match[1] ?? "";
      if (!PLACEHOLDERS.includes(name)) {
        throw configError(
          file,
          "command",
          `unknown placeholder {${name}}; allowed: ${PLACEHOLDERS.map((item) => `{${item}}`).join(", ")}`,
        );
      }
    }
  }
  return value;
}

// EN: Validates one `notify:` block of `file` and fills the defaults; `null` stands for an absent block.
// RU: Проверяет один блок `notify:` файла `file` и подставляет значения по умолчанию; `null` - блока нет.
function parseNotify(
  file: string,
  block: Readonly<Record<string, unknown>> | null,
): NotifySettings {
  if (block === null) {
    return {
      enabled: true,
      command: null,
      repeatAfterS: DEFAULT_REPEAT_AFTER_S,
    };
  }
  const unknown = Object.keys(block).find((key) => !NOTIFY_KEYS.includes(key));
  if (unknown !== undefined) {
    throw configError(
      file,
      unknown,
      `unknown key; allowed: ${NOTIFY_KEYS.join(", ")}`,
    );
  }
  const { enabled, command, repeat_after_s: repeat } = block;
  if (enabled !== undefined && typeof enabled !== "boolean") {
    throw configError(file, "enabled", "must be true or false");
  }
  if (
    repeat !== undefined &&
    (typeof repeat !== "number" || !Number.isInteger(repeat) || repeat < 0)
  ) {
    throw configError(file, "repeat_after_s", "must be a non-negative integer");
  }
  return {
    enabled: enabled ?? true,
    command: command === undefined ? null : checkCommand(file, command),
    repeatAfterS: repeat ?? DEFAULT_REPEAT_AFTER_S,
  };
}

const notifyBlock = (
  settings: ProjectFile | null,
): Record<string, unknown> | null =>
  asRecord(asRecord(settings?.document.toJS() as unknown)?.["notify"]);

/**
 * EN: Reads the `notify:` settings in effect. The block of the project file is validated alone, then the block of the
 * EN: personal file, so an invalid one exits 5 naming its file and the key (`notify.command`, ...); the result comes
 * EN: from the merged blocks. Without a block notifications are enabled on the default channel.
 * RU: Читает действующие настройки `notify:`. Сначала отдельно проверяется блок файла проекта, затем блок
 * RU: персонального файла, поэтому неверный блок дает код 5 с именем своего файла и ключа (`notify.command`, ...);
 * RU: результат берется из объединенных блоков. Без блока уведомления включены на канале по умолчанию.
 */
export async function readNotifySettings(
  root: string,
): Promise<NotifySettings> {
  const { own, effective, personalNotify } = await readProjectLayers(root);
  const project = parseNotify(PROJECT_FILE, notifyBlock(own));
  if (personalNotify === null) {
    return project;
  }
  parseNotify(personalNotify.file, personalNotify.block);
  return parseNotify(personalNotify.file, notifyBlock(effective));
}

/**
 * EN: Human questions due for a notification: shown for the first time in this call and never notified, or still
 * EN: pending `repeat_after_s` after the later of the last `notified` line and `shown_at` (a clock moved back sends
 * EN: nothing). `repeat_after_s: 0` notifies once.
 * RU: Вопросы человеку, которым пора отправить уведомление: показаны впервые в этом вызове и еще не уведомлены, либо
 * RU: все еще ожидают через `repeat_after_s` после более позднего из последней строки `notified` и `shown_at` (часы,
 * RU: переведенные назад, ничего не отправляют). `repeat_after_s: 0` уведомляет один раз.
 */
export function dueNotifications(
  questions: readonly QuestionState[],
  shownNow: ReadonlySet<string>,
  settings: NotifySettings,
  now: string,
): QuestionState[] {
  if (!settings.enabled) {
    return [];
  }
  return questions.filter((question) => {
    if (question.notified.length === 0 && shownNow.has(question.id)) {
      return true;
    }
    const times = [
      ...question.notified.map((item) => item.at),
      question.shown_at ?? "",
    ].filter((time) => time !== "");
    const last = times.reduce<string | null>(
      (latest, time) =>
        latest === null || Date.parse(time) > Date.parse(latest)
          ? time
          : latest,
      null,
    );
    return (
      settings.repeatAfterS > 0 &&
      last !== null &&
      secondsBetween(last, now) >= settings.repeatAfterS
    );
  });
}

async function onPath(
  name: string,
  path: string | null,
): Promise<string | null> {
  for (const dir of (path ?? "").split(delimiter)) {
    if (dir === "") {
      continue;
    }
    const candidate = join(dir, name);
    if (
      await access(candidate, constants.X_OK).then(
        () => true,
        () => false,
      )
    ) {
      return candidate;
    }
  }
  return null;
}

// EN: Runs a notification program; returns the one-line error, or `null` on success.
// RU: Запускает программу уведомлений; возвращает однострочную ошибку либо `null` при успехе.
async function runProgram(
  argv: readonly string[],
  run: RunContext,
): Promise<string | null> {
  try {
    const result = await exec(argv, {
      env: run.env,
      timeoutMs: NOTIFY_TIMEOUT_MS,
    });
    if (result.status === 0) {
      return null;
    }
    const detail = result.stderr.trim().split("\n")[0] ?? "";
    return oneLine(
      `exit status ${String(result.status ?? result.signal)}${detail === "" ? "" : `: ${detail}`}`,
    );
  } catch (error) {
    if (error instanceof ExecTimeoutError) {
      return `stopped after ${String(NOTIFY_TIMEOUT_MS / 1000)} s`;
    }
    if (error instanceof ExecError) {
      return oneLine(error.message);
    }
    throw error;
  }
}

type Values = Readonly<Record<string, string>>;

function render(template: readonly string[], values: Values): string[] {
  return template.map((item) =>
    item
      .replace(/\{([a-z]+)\}/g, (whole, name: string) => values[name] ?? whole)
      .split("\u0000")
      .join("\\u0000"),
  );
}

function valuesOf(question: QuestionState): Values {
  return {
    id: question.id,
    kind: question.kind ?? "unclassified",
    bolt: question.bolt ?? question.intent,
    stage: question.stage ?? "-",
    question: question.question,
    intent: question.intent,
  };
}

// EN: Sender of one channel.
// RU: Отправитель одного канала.
interface Channel {
  readonly name: NotifyChannel;
  readonly send: (values: Values) => Promise<string | null>;
}

async function channelOf(
  run: RunContext,
  settings: NotifySettings,
): Promise<Channel> {
  const command = settings.command;
  if (command !== null) {
    return {
      name: "command",
      send: (values) => runProgram(render(command, values), run),
    };
  }
  const program = await onPath("notify-send", envValue(run.env, "PATH"));
  if (program !== null) {
    return {
      name: "notify-send",
      send: (values) =>
        runProgram([program, ...render(DEFAULT_TEMPLATE, values)], run),
    };
  }
  return {
    name: "bell",
    send: () => {
      run.stderr("\u0007");
      return Promise.resolve(null);
    },
  };
}

/**
 * EN: Sends the due notifications (questions answered meanwhile are skipped), at most 5 plus one summary
 * EN: `N more pending`, appends one `notified` line per question and writes one warning line for failures. Failures
 * EN: never change the exit code of `inbox`.
 * RU: Отправляет назревшие уведомления (вопросы, на которые тем временем ответили, пропускаются), не более 5 плюс одну
 * RU: сводку `N more pending`, дописывает по строке `notified` на вопрос и пишет одну строку предупреждения о сбоях.
 * RU: Сбои не меняют код завершения `inbox`.
 */
export async function sendNotifications(
  run: RunContext,
  root: string,
  intent: string,
  settings: NotifySettings,
  due: readonly QuestionState[],
): Promise<void> {
  if (due.length === 0) {
    return;
  }
  const fresh = await readLogSnapshot(root, intent);
  const open = new Set(
    fresh.questions
      .filter((item) => item.status !== "answered")
      .map((item) => item.id),
  );
  const targets = due.filter((item) => open.has(item.id));
  if (targets.length === 0) {
    return;
  }
  const channel = await channelOf(run, settings);
  const lines: NotifiedEvent[] = [];
  const failures: string[] = [];
  for (const question of targets.slice(0, MAX_NOTIFICATIONS_PER_CALL)) {
    const error = await channel.send(valuesOf(question));
    if (error !== null) {
      failures.push(`${question.id}: ${error}`);
    }
    lines.push({
      v: 1,
      type: "notified",
      id: question.id,
      at: run.stamp(),
      channel: channel.name,
      status: error === null ? "ok" : "failed",
      error,
    });
  }
  const rest = targets.length - MAX_NOTIFICATIONS_PER_CALL;
  if (rest > 0 && channel.name !== "bell") {
    const error = await channel.send({
      id: "",
      kind: "pending",
      bolt: intent,
      stage: "-",
      question: `${String(rest)} more pending`,
      intent,
    });
    if (error !== null) {
      failures.push(`summary: ${error}`);
    }
  }
  await withLog(root, intent, async (_snapshot, append) => {
    for (const line of lines) {
      await append(line);
    }
  });
  if (failures.length > 0) {
    run.warn(
      `notification failed (${channel.name}) for ${failures.join("; ")}`,
    );
  }
}
