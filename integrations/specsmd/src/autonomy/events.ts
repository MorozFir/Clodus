// EN: Writer of the intent event log `memory-bank/intents/<intent>/events.jsonl`: one JSON object per line, `"v":1`
// EN: first, appended under the exclusive lock `events.jsonl.lock`. Errors propagate to the caller.
// RU: Запись журнала событий намерения `memory-bank/intents/<intent>/events.jsonl`: один JSON-объект на строку,
// RU: `"v":1` первым, дозапись под эксклюзивной блокировкой `events.jsonl.lock`. Ошибки передаются вызывающему.
import { auditLogEnabled } from "../shared/audit-log.js";
import { open } from "node:fs/promises";
import { join } from "node:path";
import { withLock, type LockOptions } from "../shared/fs-atomic.js";
import { intentDir, requireIntent } from "./level.js";

// EN: Version of the event line format.
// RU: Версия формата строки события.
export const EVENT_VERSION = 1;

// EN: Fields of one event; `v` is added by the writer.
// RU: Поля одного события; `v` добавляет запись.
export type EventRecord = Readonly<Record<string, unknown>>;

// EN: Appends one event while the log lock is held.
// RU: Дописывает одно событие, пока удерживается блокировка журнала.
export type AppendHeld = (record: EventRecord) => Promise<void>;

/**
 * EN: Path of `events.jsonl` of the intent under `root`.
 * RU: Путь `events.jsonl` намерения внутри `root`.
 */
export function eventsPath(root: string, intent: string): string {
  return join(intentDir(root, intent), "events.jsonl");
}

/**
 * EN: Serializes an event as one line: `"v":1` first, then the fields in their order; a different `v` is rejected.
 * RU: Сериализует событие в одну строку: сначала `"v":1`, затем поля в их порядке; другое значение `v` отклоняется.
 */
export function eventLine(record: EventRecord): string {
  const version = record["v"];
  if (version !== undefined && version !== EVENT_VERSION) {
    throw new TypeError(
      `event version ${JSON.stringify(version)} is not supported, expected ${String(EVENT_VERSION)}`,
    );
  }
  return `${JSON.stringify({ v: EVENT_VERSION, ...record })}\n`;
}

async function appendLine(path: string, line: string): Promise<void> {
  const handle = await open(path, "a+");
  try {
    const { size } = await handle.stat();
    let prefix = "";
    if (size > 0) {
      const last = Buffer.alloc(1);
      await handle.read(last, 0, 1, size - 1);
      if (last[0] !== 0x0a) {
        prefix = "\n";
      }
    }
    await handle.appendFile(`${prefix}${line}`, "utf8");
    await handle.sync();
  } finally {
    await handle.close();
  }
}

/**
 * EN: Runs `fn` while holding the lock `events.jsonl.lock` of the intent; `fn` receives an appender that writes without
 * EN: taking the lock again, so a read-check-write sequence and its event line form one critical section. The intent
 * EN: directory must exist (exit 2 otherwise); no directory of the intent is created.
 * RU: Выполняет `fn`, удерживая блокировку `events.jsonl.lock` намерения; `fn` получает функцию дозаписи без повторного
 * RU: захвата блокировки, поэтому последовательность чтение-проверка-запись и ее строка события образуют одну
 * RU: критическую секцию. Каталог намерения должен существовать (иначе код 2); каталоги намерения не создаются.
 */
export async function withEventLock<T>(
  root: string,
  intent: string,
  fn: (append: AppendHeld) => Promise<T>,
  options: LockOptions = {},
): Promise<T> {
  await requireIntent(root, intent);
  const path = eventsPath(root, intent);
  return withLock(
    `${path}.lock`,
    () => fn((record) => appendLine(path, eventLine(record))),
    options,
  );
}

/**
 * EN: Appends one event line to `events.jsonl` of the intent under `root` (the coordinator work tree) under the lock;
 * EN: a missing final newline of the file is added first. Errors (lock timeout, file system) propagate.
 * RU: Дописывает одну строку события в `events.jsonl` намерения внутри `root` (рабочее дерево координатора) под
 * RU: блокировкой; недостающий завершающий перевод строки файла добавляется заранее. Ошибки (тайм-аут блокировки,
 * RU: файловая система) передаются дальше.
 */
export async function appendEvent(
  root: string,
  intent: string,
  record: EventRecord,
  options: LockOptions = {},
): Promise<void> {
  if (!(await auditLogEnabled(root))) {
    return;
  }
  await withEventLock(root, intent, (append) => append(record), options);
}
