#!/usr/bin/env node
// EN: Fake notification program for tests. Appends `{"argv":[...]}` (arguments after the program) as one JSON line to
// EN: the file named by FAKE_NOTIFY_LOG, sleeps FAKE_NOTIFY_SLEEP_MS, writes FAKE_NOTIFY_STDERR to stderr and exits
// EN: with FAKE_NOTIFY_EXIT (default 0).
// RU: Поддельная программа уведомлений для тестов. Дописывает `{"argv":[...]}` (аргументы после имени программы) одной
// RU: строкой JSON в файл из FAKE_NOTIFY_LOG, ждет FAKE_NOTIFY_SLEEP_MS, пишет FAKE_NOTIFY_STDERR в stderr и
// RU: завершается с кодом FAKE_NOTIFY_EXIT (по умолчанию 0).
import { appendFileSync } from "node:fs";

const logPath = process.env.FAKE_NOTIFY_LOG;
if (logPath) {
  appendFileSync(
    logPath,
    `${JSON.stringify({ argv: process.argv.slice(2) })}\n`,
  );
}
const finish = () => {
  if (process.env.FAKE_NOTIFY_STDERR) {
    process.stderr.write(`${process.env.FAKE_NOTIFY_STDERR}\n`);
  }
  process.exitCode = Number(process.env.FAKE_NOTIFY_EXIT ?? "0");
};
const sleepMs = Number(process.env.FAKE_NOTIFY_SLEEP_MS ?? "0");
if (sleepMs > 0) {
  setTimeout(finish, sleepMs);
} else {
  finish();
}
