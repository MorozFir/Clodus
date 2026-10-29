// EN: Run context of the question commands (root, environment, clock, stderr sink) and the text helpers they share.
// RU: Контекст выполнения команд вопросов (корень, окружение, часы, приемник stderr) и общие текстовые функции.

// EN: Environment as the commands see it.
// RU: Окружение в том виде, в каком его видят команды.
export type Env = Readonly<Record<string, string | undefined>>;

export interface RunContext {
  // EN: Work tree the command was started in.
  // RU: Рабочее дерево, в котором запущена команда.
  readonly root: string;
  readonly cwd: string;
  readonly env: Env;
  // EN: Current time in the seconds format `YYYY-MM-DDTHH:MM:SSZ`.
  // RU: Текущее время в формате с точностью до секунд `YYYY-MM-DDTHH:MM:SSZ`.
  readonly stamp: () => string;
  // EN: Writes one warning line to stderr.
  // RU: Пишет одну строку предупреждения в stderr.
  readonly warn: (text: string) => void;
  // EN: Writes raw text to stderr (the terminal bell, notes).
  // RU: Пишет произвольный текст в stderr (звонок терминала, заметки).
  readonly stderr: (text: string) => void;
}

/**
 * EN: Time in the seconds format of the gate, `YYYY-MM-DDTHH:MM:SSZ`.
 * RU: Время в формате ворот с точностью до секунд, `YYYY-MM-DDTHH:MM:SSZ`.
 */
export function formatTime(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, "Z");
}

const SECONDS_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

/**
 * EN: True for a time in the seconds format that parses.
 * RU: True для времени в формате с точностью до секунд, которое разбирается.
 */
export function isTime(value: unknown): value is string {
  return (
    typeof value === "string" &&
    SECONDS_TIME.test(value) &&
    !Number.isNaN(Date.parse(value))
  );
}

/**
 * EN: Seconds from `from` to `to` (both in the seconds format); negative when the clock moved back.
 * RU: Секунды от `from` до `to` (оба в формате с точностью до секунд); отрицательно, если часы перевели назад.
 */
export function secondsBetween(from: string, to: string): number {
  return (Date.parse(to) - Date.parse(from)) / 1000;
}

/**
 * EN: True for a worker process: `AIDLC_ROLE` is non-empty and not exactly `coordinator` (runner PC-1).
 * RU: True для процесса рабочего: `AIDLC_ROLE` непуст и не равен в точности `coordinator` (PC-1 исполнителя).
 */
export function isWorkerRole(env: Env): boolean {
  const role = env["AIDLC_ROLE"];
  return role !== undefined && role !== "" && role !== "coordinator";
}

/**
 * EN: Non-empty value of an environment variable, or `null`.
 * RU: Непустое значение переменной окружения либо `null`.
 */
export function envValue(env: Env, name: string): string | null {
  const value = env[name];
  return value === undefined || value === "" ? null : value;
}

// EN: Characters that must not reach a terminal or a session context unescaped: C0 and C1 controls, DEL, line and
// EN: paragraph separators and bidirectional overrides.
// RU: Символы, которые нельзя выводить в терминал или контекст сессии без экранирования: управляющие C0 и C1, DEL,
// RU: разделители строк и абзацев и переопределения направления текста.
const UNSAFE =
  // eslint-disable-next-line no-control-regex
  /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g;
const NAMED: Readonly<Record<string, string>> = {
  "\n": "\\n",
  "\r": "\\r",
  "\t": "\\t",
};

/**
 * EN: Escapes control and direction characters as `\n`, `\r`, `\t` or `\uXXXX`, so the text stays on one line.
 * RU: Экранирует управляющие символы и символы направления как `\n`, `\r`, `\t` или `\uXXXX`, чтобы текст остался одной
 * RU: строкой.
 */
export function escapeControl(text: string): string {
  return text.replace(
    UNSAFE,
    (char) =>
      NAMED[char] ?? `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
}

/**
 * EN: One-line form of `text` cut to `limit` characters with an ellipsis.
 * RU: Однострочная форма `text`, обрезанная до `limit` символов с многоточием.
 */
export function oneLine(text: string, limit = 300): string {
  const escaped = escapeControl(text);
  return escaped.length <= limit ? escaped : `${escaped.slice(0, limit)}...`;
}

/**
 * EN: Plain object view of an unknown value, or `null` for anything else (arrays included).
 * RU: Представление неизвестного значения как простого объекта либо `null` для всего остального (включая массивы).
 */
export function asRecord(
  value: unknown,
): Readonly<Record<string, unknown>> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/**
 * EN: String value of `key`, or `null` when it is absent or not a string.
 * RU: Строковое значение `key` либо `null`, если его нет или это не строка.
 */
export function stringField(
  record: Readonly<Record<string, unknown>> | null,
  key: string,
): string | null {
  const value = record?.[key];
  return typeof value === "string" ? value : null;
}

/**
 * EN: Parses JSON text; `null` when it is not valid JSON.
 * RU: Разбирает JSON-текст; `null`, если это не корректный JSON.
 */
export function parseJsonText(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}
