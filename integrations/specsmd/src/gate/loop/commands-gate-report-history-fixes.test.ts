// EN: Repro tests for the findings of the gate-report-history bolt review: the escalation summary after a resume,
// EN: the red budget counter after a CP-B reject, both causes of a failed restore, and an unreadable gates directory.
// EN: The gate CLI runs in process against a fixture bolt in a temporary repository.
// RU: Тесты воспроизведения замечаний ревью болта gate-report-history: текст эскалации после resume, счетчик
// RU: бюджета red после отклонения CP-B, обе причины неудачного восстановления и нечитаемый каталог ворот.
// RU: CLI ворот запускается в процессе на тестовом болте во временном репозитории.
import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import {
  BOLT,
  failing,
  passing,
  Project,
  T_ONE,
  T_TWO,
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
const GATES = `${V}/gates`;
const ARCHIVE = `${GATES}/test-lock-rejected-0-1.json`;
const APPROVER = "hana";

function failGreen(project: Project): void {
  project.setTests(
    [failing("splits by heading", "AssertionError: x"), passing("joins parts")],
    1,
  );
}

async function resume(project: Project): Promise<void> {
  await project.must("resume", "--bolt", BOLT, "--approved-by", APPROVER);
}

async function toImplementing(project: Project): Promise<void> {
  await project.toLocked();
  await project.must(
    "checkpoint",
    "--bolt",
    BOLT,
    "--name",
    "tests",
    "--approved-by",
    APPROVER,
  );
}

async function toAuthoring(project: Project): Promise<void> {
  await project.must("init", "--bolt", BOLT);
  await project.must(
    "checkpoint",
    "--bolt",
    BOLT,
    "--name",
    "plan",
    "--approved-by",
    APPROVER,
  );
  await project.must("phase", "--bolt", BOLT, "--set", "test-authoring");
  project.writeTests(["splits by heading", "joins parts"]);
  project.writePlan(
    `criteria:\n  "s#AC-1": { tests: ["${T_ONE}"] }\n  "s#AC-2": { tests: ["${T_TWO}"] }`,
  );
  project.commitAll("tests and plan");
}

function replaceGatesWithFile(project: Project): void {
  rmSync(join(project.root, GATES), { recursive: true, force: true });
  writeFileSync(join(project.root, GATES), "not a directory");
}

it("gate-report-history fixes f-0ba092aa72ab f-4ab2dc79048e escalation summary names the report attempt and the budget after resume", async () => {
  // EN: Arrange: limit 2; two failures escalate, resume restarts the budget, two more failures write green-0-3, -4.
  // RU: Подготовка: предел 2; два отказа эскалируют, resume перезапускает бюджет, еще два отказа пишут green-0-3, -4.
  const project = new Project({ loop: { max_green_attempts: 2 } });
  await toImplementing(project);
  failGreen(project);
  expect((await project.run("green", "--bolt", BOLT)).code).toBe(3);
  expect((await project.run("green", "--bolt", BOLT)).code).toBe(6);
  await resume(project);
  expect((await project.run("green", "--bolt", BOLT)).code).toBe(3);

  // EN: Act.  RU: Действие.
  const last = await project.run("green", "--bolt", BOLT);

  // EN: Assert: the summary carries the report number and the budget separately.
  // RU: Проверка: текст содержит номер отчета и бюджет отдельно.
  expect(last.code, last.stderr).toBe(6);
  expect(project.exists(`${GATES}/green-0-4.json`)).toBe(true);
  const summary = project.state().escalation?.summary ?? "";
  expect(summary).toContain(
    "green gate failed on attempt 4 (attempt budget 2 of 2 used)",
  );
});

it("gate-report-history fixes f-ed25a9fcad92 f-c32b3570d00c red budget after resume counts only the consumed passing red on CP-B reject", async () => {
  // EN: Arrange: limit 3; three failed reds escalate, resume, a passing red (red-0-4), lock, CP-B reject.
  // RU: Подготовка: предел 3; три неудачных red эскалируют, resume, пройденный red (red-0-4), lock, отклонение CP-B.
  const project = new Project({ loop: { max_red_attempts: 3 } });
  await toAuthoring(project);
  project.setTests([passing("splits by heading"), passing("joins parts")], 0);
  expect((await project.run("red", "--bolt", BOLT)).code).toBe(3);
  expect((await project.run("red", "--bolt", BOLT)).code).toBe(3);
  expect((await project.run("red", "--bolt", BOLT)).code).toBe(6);
  await resume(project);
  project.setTests(
    [
      failing("splits by heading", "AssertionError: x"),
      failing("joins parts", "NotImplementedError: j"),
    ],
    1,
  );
  await project.must("red", "--bolt", BOLT);
  expect(project.exists(`${GATES}/red-0-4.json`)).toBe(true);
  await project.must("lock", "--bolt", BOLT);
  await project.must(
    "checkpoint",
    "--bolt",
    BOLT,
    "--name",
    "tests",
    "--reject",
    "--reason",
    "wrong boundary",
    "--approved-by",
    APPROVER,
  );

  // EN: Assert (counter): only the consumed passing red is counted.
  // RU: Проверка (счетчик): учтен только израсходованный пройденный red.
  expect(project.state().attempts["red-0"]).toBe(1);

  // EN: Act: one failing red after the reject.
  // RU: Действие: один неудачный red после отклонения.
  project.setTests([passing("splits by heading"), passing("joins parts")], 0);
  const red = await project.run("red", "--bolt", BOLT);

  // EN: Assert: within the budget (exit 3, not 6), new report red-0-5.
  // RU: Проверка: бюджет не исчерпан (код 3, не 6), новый отчет red-0-5.
  expect(red.code, red.stderr).toBe(3);
  expect(project.exists(`${GATES}/red-0-5.json`)).toBe(true);
});

it("gate-report-history fixes f-f4b252e588c6 failed restore reports both the save and the restore failure and the archive path", async () => {
  // EN: Arrange: a locked bolt; the injection is armed only for the reject.
  // RU: Подготовка: заблокированный болт; подмена включается только на отклонение.
  const project = new Project();
  await project.toLocked();
  inject.armed = true;

  // EN: Act.  RU: Действие.
  const result = await project.run(
    "checkpoint",
    "--bolt",
    BOLT,
    "--name",
    "tests",
    "--reject",
    "--reason",
    "wrong boundary",
    "--approved-by",
    APPROVER,
  );
  inject.armed = false;

  // EN: Assert: exit 4, both causes and the archive path in the output.
  // RU: Проверка: код 4, обе причины и путь архива в выводе.
  expect(result.code, result.stderr).toBe(4);
  expect(result.stderr).toContain("injected save failure");
  expect(result.stderr).toContain("injected restore failure");
  expect(result.stderr).toContain(ARCHIVE);
});

it("gate-report-history fixes f-ff4f10b6dad3 green with a regular file instead of the gates directory names the path", async () => {
  // EN: Arrange: verification/gates is a regular file.
  // RU: Подготовка: verification/gates является обычным файлом.
  const project = new Project();
  await toImplementing(project);
  failGreen(project);
  replaceGatesWithFile(project);
  const stateBefore = project.read(STATE);

  // EN: Act.  RU: Действие.
  const result = await project.run("green", "--bolt", BOLT);

  // EN: Assert: condition error (exit 3) naming the directory, no raw errno, state unchanged.
  // RU: Проверка: ошибка условия (код 3) с именем каталога, без сырого errno, состояние не изменено.
  expect(result.code, result.stderr).toBe(3);
  expect(result.stderr).toContain(GATES);
  expect(result.stderr).not.toMatch(/ENOTDIR/);
  expect(project.read(STATE)).toBe(stateBefore);
});

it("gate-report-history fixes f-ff4f10b6dad3 red with a regular file instead of the gates directory names the path", async () => {
  // EN: Arrange: verification/gates is a regular file.
  // RU: Подготовка: verification/gates является обычным файлом.
  const project = new Project();
  await toAuthoring(project);
  project.setTests([passing("splits by heading"), passing("joins parts")], 0);
  replaceGatesWithFile(project);
  const stateBefore = project.read(STATE);

  // EN: Act.  RU: Действие.
  const result = await project.run("red", "--bolt", BOLT);

  // EN: Assert.  RU: Проверка.
  expect(result.code, result.stderr).toBe(3);
  expect(result.stderr).toContain(GATES);
  expect(result.stderr).not.toMatch(/ENOTDIR/);
  expect(project.read(STATE)).toBe(stateBefore);
});
