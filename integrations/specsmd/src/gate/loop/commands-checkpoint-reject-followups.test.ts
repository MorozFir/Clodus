// EN: Repro tests for the findings deferred by the checkpoint-reject bolt: the escalation summary after a CP-B reject
// EN: (f-141ab642e1ed), a reject without a lock file (f-a9b11f6ad75e) and a failed restore of the archived lock
// EN: (f-aba0d8709fa8). The gate CLI runs in process against a fixture bolt in a temporary repository.
// RU: Тесты воспроизведения замечаний, отложенных болтом checkpoint-reject: текст эскалации после отклонения CP-B
// RU: (f-141ab642e1ed), отклонение без файла блокировки (f-a9b11f6ad75e) и неудачное восстановление архивной
// RU: блокировки (f-aba0d8709fa8). CLI ворот запускается в процессе на тестовом болте во временном репозитории.
import { readdirSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import {
  BOLT,
  passing,
  Project,
  TEST_FILE,
  type GateRun,
} from "./test-helpers.js";

// EN: Narrow injection: while armed, the rename that stores state.json and the rename that restores the archived
// EN: lock fail; every other call is the real one.
// RU: Узкая подмена: пока включена, падают rename сохранения state.json и rename восстановления архивной
// RU: блокировки; остальные вызовы настоящие.
const inject = vi.hoisted(() => ({ armed: false }));

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  return {
    ...actual,
    rename: async (from: string, to: string): Promise<void> => {
      if (inject.armed && to.endsWith("/state.json")) {
        throw Object.assign(new Error("injected save failure"), {
          code: "EIO",
        });
      }
      if (
        inject.armed &&
        from.includes("test-lock-rejected-") &&
        to.endsWith("/test-lock.json")
      ) {
        throw Object.assign(new Error("injected restore failure"), {
          code: "EIO",
        });
      }
      return actual.rename(from, to);
    },
  };
});

afterEach(() => {
  inject.armed = false;
  cleanupTempDirs();
});

const V = `memory-bank/bolts/${BOLT}/verification`;
const STATE = `${V}/state.json`;
const LOCK = `${V}/test-lock.json`;
const GATES = `${V}/gates`;
const ARCHIVE = `${GATES}/test-lock-rejected-0-1.json`;
const REASON = "three tests assert the wrong boundary";

function rejectTests(project: Project): Promise<GateRun> {
  return project.run(
    "checkpoint",
    "--bolt",
    BOLT,
    "--name",
    "tests",
    "--reject",
    "--reason",
    REASON,
    "--approved-by",
    "hana",
  );
}

function gateFiles(project: Project): string[] {
  return project.exists(GATES)
    ? readdirSync(join(project.root, GATES)).sort()
    : [];
}

// EN: The corrected tests after a CP-B rejection: same names, changed bodies.
// RU: Исправленные тесты после отклонения CP-B: те же имена, другие тела.
const CHANGED_TESTS = `it("splits by heading", () => {\n  expect(split("# a")).toEqual(["a"]);\n});\n\nit("joins parts", () => {\n  expect(join(["a", "b"])).toBe("a\\nb");\n});\n`;

it("checkpoint-reject-followups EC-1 escalation summary does not overstate failures after a CP-B reject", async () => {
  // EN: Arrange: limit 2; the passing red before the reject consumed attempt 1, so one failed run reaches the limit.
  // RU: Подготовка: предел 2; пройденный red до отклонения израсходовал попытку 1, поэтому один неудачный запуск достигает предела.
  const project = new Project({ loop: { max_red_attempts: 2 } });
  await project.toLocked();
  const rejected = await rejectTests(project);
  expect(rejected.code, rejected.stderr).toBe(0);
  project.write({ [TEST_FILE]: CHANGED_TESTS });
  project.commitAll("corrected tests");
  project.setTests([passing("splits by heading"), passing("joins parts")], 0);

  // EN: Act: the only failed red run.
  // RU: Действие: единственный неудачный запуск red.
  const red = await project.run("red", "--bolt", BOLT);

  // EN: Assert: escalated, and the summary does not state two failures; it names the attempt and the budget against the limit.
  // RU: Проверка: эскалация, а текст не сообщает о двух отказах; в нем номер попытки и бюджет относительно предела.
  expect(red.code, red.stderr).toBe(6);
  const summary = project.state().escalation?.summary ?? "";
  expect(summary).not.toMatch(/failed\s+\d+\s+times?/);
  expect(summary).toMatch(/attempt 2/);
  expect(summary).toMatch(/budget \d+ of 2/);
});

it("checkpoint-reject-followups EC-2 reject with a missing lock file names the file", async () => {
  // EN: Arrange: phase locking, lock_pending false, but test-lock.json removed.
  // RU: Подготовка: фаза locking, lock_pending false, но test-lock.json удален.
  const project = new Project();
  await project.toLocked();
  expect(project.state()).toMatchObject({
    phase: "locking",
    lock_pending: false,
  });
  unlinkSync(join(project.root, LOCK));
  const stateBefore = project.read(STATE);
  const gatesBefore = gateFiles(project);

  // EN: Act.  RU: Действие.
  const result = await rejectTests(project);

  // EN: Assert: condition error naming the file; state unchanged, nothing archived.
  // RU: Проверка: ошибка условия с именем файла; состояние не изменено, ничего не архивировано.
  expect(result.code, result.stderr).toBe(3);
  expect(result.stderr).toMatch(/test-lock\.json/);
  expect(result.stderr).not.toMatch(/internal error|ENOENT/);
  expect(project.read(STATE)).toBe(stateBefore);
  expect(gateFiles(project)).toEqual(gatesBefore);
  expect(project.exists(ARCHIVE)).toBe(false);
});

it("checkpoint-reject-followups EC-3 failed restore keeps the save error and names the archive", async () => {
  // EN: Arrange: a locked bolt; the injection is armed only for the reject.
  // RU: Подготовка: заблокированный болт; подмена включается только на отклонение.
  const project = new Project();
  await project.toLocked();
  inject.armed = true;

  // EN: Act: the state save fails and the restore of the archived lock fails too.
  // RU: Действие: сохранение состояния падает, восстановление архивной блокировки тоже.
  const result = await rejectTests(project);
  inject.armed = false;

  // EN: Assert: state-invalid error (exit 4) that names the archive path; the lock stays in the archive.
  // RU: Проверка: ошибка состояния (код 4) с путем архива; блокировка остается в архиве.
  expect(result.code, result.stderr).toBe(4);
  expect(result.stderr).toContain(ARCHIVE);
  expect(project.exists(ARCHIVE)).toBe(true);
});
