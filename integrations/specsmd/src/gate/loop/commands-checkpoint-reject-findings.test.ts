// EN: Repro tests for the review findings of round 1 on checkpoint --reject at CP-B: red attempt numbering after a
// EN: reject, a reject before the lock exists, and the archive name of the rejected lock. The gate CLI runs in process
// EN: against a fixture bolt in a temporary repository.
// RU: Тесты воспроизведения замечаний раунда 1 к checkpoint --reject на CP-B: нумерация попыток red после отклонения,
// RU: отклонение до создания блокировки и имя архива отклоненной блокировки. CLI ворот запускается в процессе на
// RU: тестовом болте во временном репозитории.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import {
  BOLT,
  failing,
  passing,
  Project,
  T_ONE,
  T_TWO,
  TEST_FILE,
  type GateRun,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const V = `memory-bank/bolts/${BOLT}/verification`;
const LOCK = `${V}/test-lock.json`;
const GATES = `${V}/gates`;
const REASON = "three tests assert the wrong boundary";
const APPROVER = "hana";
const ARCHIVE_NAME = /^test-lock-rejected-0-\d+\.json$/;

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
    APPROVER,
  );
}

function gateFiles(project: Project): string[] {
  return project.exists(GATES)
    ? readdirSync(join(project.root, GATES)).sort()
    : [];
}

function archives(project: Project): string[] {
  return gateFiles(project).filter((file) => ARCHIVE_NAME.test(file));
}

function failingReport(project: Project): void {
  project.setTests(
    [
      failing("splits by heading", "AssertionError: expected 1 to be 2"),
      failing("joins parts", "NotImplementedError: joins"),
    ],
    1,
  );
}

// EN: The corrected tests after a CP-B rejection: same names, changed bodies.
// RU: Исправленные тесты после отклонения CP-B: те же имена, другие тела.
const CHANGED_TESTS = `it("splits by heading", () => {\n  expect(split("# a")).toEqual(["a"]);\n});\n\nit("joins parts", () => {\n  expect(join(["a", "b"])).toBe("a\\nb");\n});\n`;

function rewriteTests(project: Project): void {
  project.write({ [TEST_FILE]: CHANGED_TESTS });
  failingReport(project);
  project.commitAll("corrected tests");
}

/** EN: CP-A approved, tests and plan committed, red passed on its first run: phase locking, lock_pending, no lock file. RU: CP-A утверждена, тесты и план закоммичены, red прошел с первого запуска: фаза locking, lock_pending, файла блокировки нет. */
async function toRedPassed(project: Project): Promise<void> {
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
    `criteria:\n  "s#AC-1": { tests: ["${T_ONE}"] }\n  "s#AC-2": { tests: ["${T_TWO}"] }\n  "s#EC-1": { manual: "needs a 2 GB file" }`,
  );
  failingReport(project);
  project.commitAll("tests and plan");
  await project.must("red", "--bolt", BOLT);
}

describe("f-d5fc745a05d8 red after a CP-B reject", () => {
  it("keeps the red report of the rejected lock and writes the next red to a new report file", async () => {
    // EN: Arrange: red passes on its first run (red-0-1.json), lock, CP-B reject, corrected tests.
    // RU: Подготовка: red проходит с первого запуска (red-0-1.json), блокировка, отклонение CP-B, исправленные тесты.
    const project = new Project();
    await project.toLocked();
    expect(gateFiles(project)).toContain("red-0-1.json");
    const rejectedRed = project.read(`${GATES}/red-0-1.json`);
    const rejected = await rejectTests(project);
    expect(rejected.code, rejected.stderr).toBe(0);
    rewriteTests(project);

    // EN: Act.  RU: Действие.
    const red = await project.run("red", "--bolt", BOLT);

    // EN: Assert: the earlier report is untouched and the new run has its own file.
    // RU: Проверка: прежний отчет не изменен, у нового запуска свой файл.
    expect(red.code, red.stderr).toBe(0);
    expect(project.read(`${GATES}/red-0-1.json`)).toBe(rejectedRed);
    expect(gateFiles(project)).toContain("red-0-2.json");
    expect(project.readJson(`${GATES}/red-0-2.json`)["attempt"]).toBe(2);
  });
});

describe("f-7838512ca49c red attempt counting after a CP-B reject", () => {
  it("numbers the first red after the reject as attempt 2 when the rejected lock came from a first-run pass", async () => {
    const project = new Project({ loop: { max_red_attempts: 3 } });
    await project.toLocked();
    const rejected = await rejectTests(project);
    expect(rejected.code, rejected.stderr).toBe(0);
    rewriteTests(project);

    const red = await project.run("red", "--bolt", BOLT);

    expect(red.code, red.stderr).toBe(0);
    expect(red.json["attempt"]).toBe(2);
  });

  it("counts the red behind the rejected lock against max_red_attempts", async () => {
    // EN: Arrange: limit 2; the passing red before the reject is attempt 1.
    // RU: Подготовка: предел 2; пройденный red перед отклонением - попытка 1.
    const project = new Project({ loop: { max_red_attempts: 2 } });
    await project.toLocked();
    const rejected = await rejectTests(project);
    expect(rejected.code, rejected.stderr).toBe(0);
    project.write({ [TEST_FILE]: CHANGED_TESTS });
    project.commitAll("corrected tests");
    // EN: The planned tests pass, which the red gate refuses: a failed attempt.
    // RU: Плановые тесты проходят, что красные ворота отвергают: неудачная попытка.
    project.setTests([passing("splits by heading"), passing("joins parts")], 0);

    // EN: Act: the second red attempt of the round fails.
    // RU: Действие: вторая попытка red в раунде неудачна.
    const red = await project.run("red", "--bolt", BOLT);

    // EN: Assert: attempt 2 reaches the limit and escalates (exit 6).
    // RU: Проверка: попытка 2 достигает предела и эскалирует (код 6).
    expect(red.json["attempt"]).toBe(2);
    expect(red.json["escalated"]).toBe(true);
    expect(red.code, red.stderr).toBe(6);
  });
});

describe("f-4838a64ecacb CP-B reject before lock", () => {
  it("returns the bolt to test-authoring without an archive when red passed and lock was not run", async () => {
    // EN: Arrange: phase locking with lock_pending true and no test-lock.json.
    // RU: Подготовка: фаза locking, lock_pending true, test-lock.json отсутствует.
    const project = new Project();
    await toRedPassed(project);
    expect(project.state()).toMatchObject({
      phase: "locking",
      lock_pending: true,
      lock_epoch: 0,
    });
    expect(project.exists(LOCK)).toBe(false);
    const historyLength = project.state().history.length;

    // EN: Act.  RU: Действие.
    const result = await rejectTests(project);

    // EN: Assert: success, phase test-authoring, no archive, history entry.
    // RU: Проверка: успех, фаза test-authoring, архива нет, запись в истории.
    expect(result.stderr).not.toMatch(/ENOENT|internal error/);
    expect(result.code, result.stderr).toBe(0);
    const state = project.state();
    expect(state.phase).toBe("test-authoring");
    expect(state.lock_pending).toBe(false);
    expect(state.lock_epoch).toBe(0);
    expect(state.checkpoints.tests).toBeUndefined();
    expect(archives(project)).toEqual([]);
    expect(project.exists(LOCK)).toBe(false);
    expect(state.history.slice(historyLength)).toContainEqual({
      at: expect.any(String) as unknown,
      event: "checkpoint-rejected",
      from: "locking",
      to: "test-authoring",
      detail: `tests rejected by ${APPROVER}: ${REASON}`,
      // EN: The fixture bolt has no intent: a human decision records level "unknown" and rule "human".
      // RU: У болта фикстуры нет интента: решение человека записывает level "unknown" и rule "human".
      decided_by: "human",
      level: "unknown",
      rule: "human",
    });
  });
});

describe("f-8becec9cade3 archive name of a rejected lock", () => {
  it("never overwrites an existing test-lock-rejected archive when the numbering has a gap", async () => {
    // EN: Case table: archives already in gates/ with a gap in the numbering.
    // RU: Таблица случаев: архивы уже в gates/ с пропуском в нумерации.
    const cases: { label: string; existing: string[] }[] = [
      { label: "only -2 present", existing: ["test-lock-rejected-0-2.json"] },
      {
        label: "-1 and -3 present",
        existing: [
          "test-lock-rejected-0-1.json",
          "test-lock-rejected-0-3.json",
        ],
      },
    ];
    for (const item of cases) {
      const project = new Project();
      await project.toLocked();
      const earlier: Record<string, string> = {};
      for (const name of item.existing) {
        earlier[`${GATES}/${name}`] =
          `{"earlier":"${name}","reason":"kept for audit"}\n`;
      }
      project.write(earlier);
      const lock = project.read(LOCK);

      const result = await rejectTests(project);

      expect(result.code, `${item.label}: ${result.stderr}`).toBe(0);
      for (const [path, content] of Object.entries(earlier)) {
        expect(project.read(path), `${item.label}: ${path}`).toBe(content);
      }
      const added = archives(project).filter(
        (name) => !item.existing.includes(name),
      );
      expect(added, item.label).toHaveLength(1);
      expect(project.read(`${GATES}/${added[0] ?? ""}`), item.label).toBe(lock);
      expect(project.exists(LOCK), item.label).toBe(false);
    }
  });
});
