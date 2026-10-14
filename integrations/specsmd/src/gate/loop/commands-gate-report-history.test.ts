// EN: Tests of the append-only gate report files: red and green take the next free attempt number of the round,
// EN: and `report` lists every attempt (gate-report-attempt-numbers). The gate CLI runs in process against a fixture
// EN: bolt in a temporary repository.
// RU: Тесты неперезаписываемых файлов отчетов ворот: red и green берут следующий свободный номер попытки раунда,
// RU: а `report` перечисляет все попытки (gate-report-attempt-numbers). CLI ворот запускается в процессе на
// RU: тестовом болте во временном репозитории.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import {
  BOLT,
  failing,
  passing,
  Project,
  T_ONE,
  T_TWO,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const GATES = `memory-bank/bolts/${BOLT}/verification/gates`;
const APPROVER = "hana";

function gateFiles(project: Project): string[] {
  return project.exists(GATES)
    ? readdirSync(join(project.root, GATES)).sort()
    : [];
}

// EN: One green test fails, the other passes: a failed green attempt (exit 3).
// RU: Один тест green падает, другой проходит: неудачная попытка green (код 3).
function failGreen(project: Project): void {
  project.setTests(
    [failing("splits by heading", "AssertionError: x"), passing("joins parts")],
    1,
  );
}

async function resume(project: Project): Promise<void> {
  await project.must("resume", "--bolt", BOLT, "--approved-by", APPROVER);
}

/** EN: Locked tests, CP-B approved: phase implementing. RU: Тесты заблокированы, CP-B утверждена: фаза implementing. */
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

/** EN: CP-A approved, tests and plan committed, phase test-authoring. RU: CP-A утверждена, тесты и план закоммичены, фаза test-authoring. */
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

it("gate-report-attempt-numbers AC-1 green after resume gets the next free attempt number and keeps the first report", async () => {
  // EN: Arrange: limit 1, so the first failed green escalates; resume is then allowed.
  // RU: Подготовка: предел 1, поэтому первый неудачный green эскалирует; после этого допустим resume.
  const project = new Project({ loop: { max_green_attempts: 1 } });
  await toImplementing(project);
  failGreen(project);
  const first = await project.run("green", "--bolt", BOLT);
  expect(first.code, first.stderr).toBe(6);
  const firstReport = project.read(`${GATES}/green-0-1.json`);
  await resume(project);

  // EN: Act: the second green fails again.
  // RU: Действие: второй green снова неудачен.
  const second = await project.run("green", "--bolt", BOLT);

  // EN: Assert: a new file with the next number; the first report is byte-identical.
  // RU: Проверка: новый файл со следующим номером; первый отчет не изменен.
  expect(second.json["attempt"]).toBe(2);
  expect(gateFiles(project)).toContain("green-0-2.json");
  expect(project.read(`${GATES}/green-0-1.json`)).toBe(firstReport);
  expect(project.readJson(`${GATES}/green-0-2.json`)["attempt"]).toBe(2);
});

it("gate-report-attempt-numbers EC-1 red after resume gets the next free attempt number", async () => {
  // EN: Arrange: two red attempts fail (planned tests pass), the second reaches the limit; then resume.
  // RU: Подготовка: две попытки red неудачны (плановые тесты проходят), вторая достигает предела; затем resume.
  const project = new Project({ loop: { max_red_attempts: 2 } });
  await toAuthoring(project);
  project.setTests([passing("splits by heading"), passing("joins parts")], 0);
  expect((await project.run("red", "--bolt", BOLT)).code).toBe(3);
  expect((await project.run("red", "--bolt", BOLT)).code).toBe(6);
  const earlier = [
    project.read(`${GATES}/red-0-1.json`),
    project.read(`${GATES}/red-0-2.json`),
  ];
  await resume(project);
  project.setTests(
    [
      failing("splits by heading", "AssertionError: expected 1 to be 2"),
      failing("joins parts", "NotImplementedError: joins"),
    ],
    1,
  );

  // EN: Act.  RU: Действие.
  const red = await project.run("red", "--bolt", BOLT);

  // EN: Assert: attempt 3 in its own file; the earlier reports are unchanged.
  // RU: Проверка: попытка 3 в своем файле; прежние отчеты не изменены.
  expect(red.code, red.stderr).toBe(0);
  expect(red.json["attempt"]).toBe(3);
  expect(gateFiles(project)).toContain("red-0-3.json");
  expect(project.readJson(`${GATES}/red-0-3.json`)["attempt"]).toBe(3);
  expect(project.read(`${GATES}/red-0-1.json`)).toBe(earlier[0]);
  expect(project.read(`${GATES}/red-0-2.json`)).toBe(earlier[1]);
});

it("gate-report-attempt-numbers EC-2 numbering gap continues after the highest number", async () => {
  // EN: Arrange: green-0-1.json from a failed run and a copy as green-0-3.json (gap at 2); counter is 1.
  // RU: Подготовка: green-0-1.json от неудачного запуска и его копия green-0-3.json (пропуск на 2); счетчик равен 1.
  const project = new Project({ loop: { max_green_attempts: 5 } });
  await toImplementing(project);
  failGreen(project);
  expect((await project.run("green", "--bolt", BOLT)).code).toBe(3);
  const gapReport = project.read(`${GATES}/green-0-1.json`);
  project.write({ [`${GATES}/green-0-3.json`]: gapReport });

  // EN: Act.  RU: Действие.
  const next = await project.run("green", "--bolt", BOLT);

  // EN: Assert: highest + 1, the gap number stays free, existing files are unchanged.
  // RU: Проверка: наибольший + 1, номер пропуска остается свободным, существующие файлы не изменены.
  expect(next.json["attempt"]).toBe(4);
  expect(gateFiles(project)).toContain("green-0-4.json");
  expect(gateFiles(project)).not.toContain("green-0-2.json");
  expect(project.read(`${GATES}/green-0-3.json`)).toBe(gapReport);
  expect(project.read(`${GATES}/green-0-1.json`)).toBe(gapReport);
});

it("gate-report-attempt-numbers EC-3 attempt budget restarts after resume while numbers keep growing", async () => {
  // EN: Arrange: limit 2; two failures escalate; resume restarts the budget.
  // RU: Подготовка: предел 2; два отказа эскалируют; resume перезапускает бюджет.
  const project = new Project({ loop: { max_green_attempts: 2 } });
  await toImplementing(project);
  failGreen(project);
  expect((await project.run("green", "--bolt", BOLT)).code).toBe(3);
  expect((await project.run("green", "--bolt", BOLT)).code).toBe(6);
  await resume(project);

  // EN: Act: one failure after the resume.
  // RU: Действие: один отказ после resume.
  const after = await project.run("green", "--bolt", BOLT);

  // EN: Assert: still within the budget (exit 3, not 6), and the report is a new file.
  // RU: Проверка: бюджет не исчерпан (код 3, не 6), отчет в новом файле.
  expect(after.code, after.stderr).toBe(3);
  expect(after.json["escalated"]).toBe(false);
  expect(after.json["attempt"]).toBe(3);
  expect(gateFiles(project)).toContain("green-0-3.json");
  expect(project.state().attempts["green-0"]).toBe(1);
  expect(project.state().phase).toBe("implementing");
});

// ---------------------------------------------------------------------------
// EN: Unplanned regression for gate-report-attempt-numbers#AC-2 (manual in the plan).
// RU: Незапланированная регрессия для gate-report-attempt-numbers#AC-2 (в плане manual).
// ---------------------------------------------------------------------------

it("report lists every red and green attempt of several rounds ordered by round, gate and attempt", async () => {
  // EN: Arrange: round 0 has red 1 (real), green 1 and 2 (real failures), green 3 (real pass). Round 1 files are
  // EN: copies of the round 0 reports with round and attempt rewritten.
  // RU: Подготовка: в раунде 0 red 1 (настоящий), green 1 и 2 (настоящие отказы), green 3 (настоящий успех). Файлы
  // RU: раунда 1 - копии отчетов раунда 0 с измененными раундом и попыткой.
  const project = new Project({ loop: { max_green_attempts: 5 } });
  await toImplementing(project);
  failGreen(project);
  expect((await project.run("green", "--bolt", BOLT)).code).toBe(3);
  expect((await project.run("green", "--bolt", BOLT)).code).toBe(3);
  project.setTests([passing("splits by heading"), passing("joins parts")], 0);
  await project.must("green", "--bolt", BOLT);
  const copy = (from: string, to: string, round: number, attempt: number) => {
    const report = project.readJson(`${GATES}/${from}`);
    project.write({
      [`${GATES}/${to}`]: JSON.stringify({ ...report, round, attempt }),
    });
  };
  copy("red-0-1.json", "red-1-1.json", 1, 1);
  copy("red-0-1.json", "red-1-2.json", 1, 2);
  copy("green-0-1.json", "green-1-1.json", 1, 1);

  // EN: Act.  RU: Действие.
  const result = await project.run("report", "--bolt", BOLT);

  // EN: Assert.  RU: Проверка.
  expect(result.code, result.stderr).toBe(0);
  const report = result.json["report"] as {
    gates: { gate: string; round: number; attempt: number }[];
  };
  expect(
    report.gates.map(
      (g) => `${g.gate}-${String(g.round)}-${String(g.attempt)}`,
    ),
  ).toEqual([
    "red-0-1",
    "green-0-1",
    "green-0-2",
    "green-0-3",
    "red-1-1",
    "red-1-2",
    "green-1-1",
  ]);
});
