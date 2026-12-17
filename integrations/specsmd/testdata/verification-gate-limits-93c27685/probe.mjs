// EN: Fake test command: argv is <record file> <JSON list of slot lock directories> <duration ms> [extra ...].
// EN: Halfway through its duration it reads the pid of every slot lock, then appends one JSON line with its start, end,
// EN: the pids seen (null when no lock) and its own extra arguments.
// RU: Поддельная команда тестов: argv - <файл записи> <JSON-список каталогов блокировок слотов> <длительность мс>
// RU: [доп. ...]. В середине длительности читает pid каждой блокировки слота, затем дописывает одну строку JSON с началом,
// RU: концом, увиденными pid (null, если блокировки нет) и своими дополнительными аргументами.
import { appendFileSync, readFileSync } from "node:fs";

const [record, locksJson, duration, ...extra] = process.argv.slice(2);
const locks = JSON.parse(locksJson ?? "[]");
const half = Number(duration ?? "0") / 2;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const start = Date.now();
await sleep(half);
const seen = locks.map((dir) => {
  try {
    return JSON.parse(readFileSync(`${dir}/.lock`, "utf8")).pid ?? null;
  } catch {
    return null;
  }
});
await sleep(half);
appendFileSync(
  record,
  `${JSON.stringify({ start, end: Date.now(), seen, extra })}\n`,
);
