// EN: Named causes of the run state (story run-named-causes AC-1): `findRunOfWorktree` reports an unreadable run state
// EN: and a failing `git worktree list` instead of skipping them, and the `state` command names a bad run entry and a
// EN: timeout of the run-state lock with the file or the lock directory.
// RU: Именованные причины состояния запусков (история run-named-causes AC-1): `findRunOfWorktree` сообщает о
// RU: нечитаемом состоянии запусков и о сбое `git worktree list` вместо их пропуска, а команда `state` называет плохую
// RU: запись запуска и тайм-аут блокировки состояния запусков с файлом или каталогом блокировки.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  makeRepo,
  makeTempDir,
} from "../../shared/test-helpers.js";
import { findRunOfWorktree } from "../run-state.js";
import { runStateLockDir } from "./state.js";
import {
  A,
  INTENT,
  makeIntentRoot,
  run,
  runEntry,
  writeRunState,
} from "./test-helpers.js";
import type { RunEntry } from "./types.js";

afterEach(cleanupTempDirs);

const STATE_FILE = `memory-bank/intents/${INTENT}/run-state.json`;
const LOCK_DIR = `memory-bank/intents/${INTENT}/.run-lock`;

const messageOf = (value: unknown): string =>
  value instanceof Error ? value.message : JSON.stringify(value);

describe("findRunOfWorktree named causes", () => {
  it("run-named-causes#AC-1 a failing git worktree list is reported as a git failure with the command and the path, not as no run", async () => {
    // EN: Arrange: a directory outside any git repository.
    // RU: Подготовка: каталог вне любого git-репозитория.
    const outside = makeTempDir("aidlc-run-no-repo-");

    // EN: Act.
    // RU: Действие.
    const outcome = await findRunOfWorktree(outside).then(
      (found): unknown => found ?? "no run",
      (error: unknown) => error,
    );

    // EN: Assert: a rejection naming the class, the command and the path.
    // RU: Проверка: отказ с названием класса, команды и пути.
    expect(outcome, messageOf(outcome)).toBeInstanceOf(Error);
    expect(messageOf(outcome)).toMatch(/git failure/i);
    expect(messageOf(outcome)).toContain("git worktree list");
    expect(messageOf(outcome)).toContain(outside);
  });

  it("run-named-causes#AC-1 an unreadable run-state.json is reported as a bad record with the file, not skipped", async () => {
    // EN: Arrange: a repository whose run state of the intent is not JSON.
    // RU: Подготовка: репозиторий, чье состояние запусков намерения не является JSON.
    const repo = makeRepo({ [STATE_FILE]: "{ not json\n" });

    // EN: Act.
    // RU: Действие.
    const outcome = await findRunOfWorktree(repo).then(
      (found): unknown => found ?? "no run",
      (error: unknown) => error,
    );

    // EN: Assert: a rejection naming the class and the file.
    // RU: Проверка: отказ с названием класса и файла.
    expect(outcome, messageOf(outcome)).toBeInstanceOf(Error);
    expect(messageOf(outcome)).toMatch(/bad record/i);
    expect(messageOf(outcome)).toContain(STATE_FILE);
  });
});

describe("state command named causes", () => {
  it("run-named-causes#AC-1 state with an invalid run entry names the bad record and the file", async () => {
    // EN: Arrange: a run entry with a status outside the schema.
    // RU: Подготовка: запись запуска со статусом вне схемы.
    const root = makeIntentRoot({ [A]: {} });
    writeRunState(root, [
      { ...runEntry(A), status: "lost" } as unknown as RunEntry,
    ]);

    // EN: Act.
    // RU: Действие.
    const outcome = await run(root, ["state", "--intent", INTENT, "--json"]);

    // EN: Assert: a failure naming the class and the file.
    // RU: Проверка: сбой с названием класса и файла.
    const output = `${outcome.stdout}\n${outcome.stderr}`;
    expect(outcome.exitCode).not.toBe(0);
    expect(output).toMatch(/bad record/i);
    expect(output).toContain(STATE_FILE);
  });

  it("run-named-causes#AC-1 state --set-handle while the run-state lock is held names the lock timeout and the lock directory", async () => {
    // EN: Arrange: a starting entry and the run-state lock held by a live process (the test process, created now).
    // RU: Подготовка: запись starting и блокировка состояния запусков, удерживаемая живым процессом (тестовым
    // RU: процессом, создана сейчас).
    const root = makeIntentRoot({ [A]: {} });
    writeRunState(root, [runEntry(A, { status: "starting", handle: null })]);
    const lock = runStateLockDir(root, INTENT);
    mkdirSync(lock, { recursive: true });
    writeFileSync(
      join(lock, ".lock"),
      JSON.stringify({
        pid: process.pid,
        createdAt: new Date().toISOString(),
        token: "held-by-another-writer",
      }),
    );

    // EN: Act.
    // RU: Действие.
    const outcome = await run(root, [
      "state",
      "--intent",
      INTENT,
      "--bolt",
      A,
      "--set-handle",
      "dispatch-9",
      "--json",
    ]);

    // EN: Assert: a failure naming the class and the lock directory.
    // RU: Проверка: сбой с названием класса и каталога блокировки.
    const output = `${outcome.stdout}\n${outcome.stderr}`;
    expect(outcome.exitCode).not.toBe(0);
    // EN: The class is checked as a boolean, so the failure text carries only the actual message.
    // RU: Класс проверяется как логическое значение, поэтому текст сбоя содержит только фактическое сообщение.
    expect(
      output.toLowerCase().includes("lock timeout"),
      `class of the lock wait named in: ${output}`,
    ).toBe(true);
    expect(output).toContain(LOCK_DIR);
  }, 60_000);
});
