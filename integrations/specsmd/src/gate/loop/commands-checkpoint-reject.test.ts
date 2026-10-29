// EN: Tests of checkpoint --reject at CP-A, CP-B and CP-C (reject-tests-checkpoint, reject-plan-and-report-checkpoints,
// EN: record-checkpoint-rejection). The gate CLI runs in process against a fixture bolt in a temporary repository.
// RU: Тесты checkpoint --reject на CP-A, CP-B и CP-C (reject-tests-checkpoint, reject-plan-and-report-checkpoints,
// RU: record-checkpoint-rejection). CLI ворот запускается в процессе на тестовом болте во временном репозитории.
import { createHash } from "node:crypto";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import { validateLoopState } from "./state.js";
import {
  BOLT,
  failing,
  makeState,
  NOW,
  passing,
  Project,
  T_ONE,
  T_TWO,
  TEST_FILE,
  type GateRun,
  type ProjectOptions,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const V = `memory-bank/bolts/${BOLT}/verification`;
const STATE = `${V}/state.json`;
const LOCK = `${V}/test-lock.json`;
const GATES = `${V}/gates`;
// EN: First CP-B rejection of round 0 (interpretation 3 of the plan: <n> is 1-based per round).
// RU: Первое отклонение CP-B в раунде 0 (интерпретация 3 плана: <n> считается с 1 в пределах раунда).
const ARCHIVED = `${GATES}/test-lock-rejected-0-1.json`;
const REASON = "three tests assert the wrong boundary";
const APPROVER = "hana";
const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/;

type Name = "plan" | "tests" | "report";

function reject(
  project: Project,
  name: Name,
  reason = REASON,
  approver = APPROVER,
): Promise<GateRun> {
  return project.run(
    "checkpoint",
    "--bolt",
    BOLT,
    "--name",
    name,
    "--reject",
    "--reason",
    reason,
    "--approved-by",
    approver,
  );
}

function sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

function gateFiles(project: Project): string[] {
  return project.exists(GATES)
    ? readdirSync(join(project.root, GATES)).sort()
    : [];
}

// EN: Every file the reject may touch, read as text, to prove that a refused reject changes nothing.
// RU: Все файлы, которые может затронуть отклонение, в виде текста, чтобы доказать, что отказ ничего не меняет.
function snapshot(project: Project): Record<string, string | null> {
  return {
    state: project.read(STATE),
    lock: project.exists(LOCK) ? project.read(LOCK) : null,
    gates: gateFiles(project).join("\n"),
  };
}

/** EN: CP-A approved, phase test-authoring. RU: CP-A утверждена, фаза test-authoring. */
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
}

function writeBasePlan(project: Project): void {
  project.writePlan(
    `criteria:\n  "s#AC-1": { tests: ["${T_ONE}"] }\n  "s#AC-2": { tests: ["${T_TWO}"] }\n  "s#EC-1": { manual: "needs a 2 GB file" }`,
  );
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

// EN: The corrected tests after a CP-B rejection: same names, changed bodies, so the hashes differ from the rejected lock.
// RU: Исправленные тесты после отклонения CP-B: те же имена, другие тела, поэтому хеши отличаются от отклоненной блокировки.
const CHANGED_TESTS = `it("splits by heading", () => {\n  expect(split("# a")).toEqual(["a"]);\n});\n\nit("joins parts", () => {\n  expect(join(["a", "b"])).toBe("a\\nb");\n  expect(join([])).toBe("");\n});\n`;

function rewriteTests(project: Project): void {
  project.write({ [TEST_FILE]: CHANGED_TESTS });
  failingReport(project);
  project.commitAll("corrected tests");
}

/** EN: Clean pass up to phase reporting of round 1. RU: Чистый проход до фазы reporting раунда 1. */
async function toReporting(project: Project): Promise<void> {
  await project.toVerifying();
  project.writeAllRoles(1);
  await project.must("ingest", "--bolt", BOLT, "--round", "1");
  await project.must("tally", "--bolt", BOLT, "--round", "1");
  await project.must("decide", "--bolt", BOLT);
  expect(project.state().phase).toBe("reporting");
}

// ---------------------------------------------------------------------------
// EN: reject-tests-checkpoint.  RU: reject-tests-checkpoint.
// ---------------------------------------------------------------------------

it("reject-tests-checkpoint AC-1 returns the bolt from locking to test-authoring and archives the unapproved lock", async () => {
  // EN: Arrange: phase locking, lock epoch 1, CP-B not recorded.
  // RU: Подготовка: фаза locking, блокировка эпохи 1, CP-B не записана.
  const project = new Project();
  await project.toLocked();
  expect(project.state()).toMatchObject({ phase: "locking", lock_epoch: 1 });
  expect(project.state().checkpoints.tests).toBeUndefined();
  const lockBefore = project.read(LOCK);

  // EN: Act.  RU: Действие.
  const result = await reject(project, "tests");

  // EN: Assert: phase, archived lock, epoch and pending flag.
  // RU: Проверка: фаза, архивированная блокировка, эпоха и флаг ожидания.
  const state = project.state();
  expect(state.phase).toBe("test-authoring");
  expect(project.exists(LOCK)).toBe(false);
  expect(project.exists(ARCHIVED)).toBe(true);
  expect(project.read(ARCHIVED)).toBe(lockBefore);
  expect(state.lock_epoch).toBe(0);
  expect(state.lock_pending).toBe(false);
  expect(state.checkpoints.tests).toBeUndefined();
  expect(result.code, result.stderr).toBe(0);
  expect(result.json).toMatchObject({ ok: true, phase: "test-authoring" });
});

it("reject-tests-checkpoint AC-2 lets red and lock pass again and locks the changed tests as epoch 1", async () => {
  const project = new Project();
  await project.toLocked();
  const rejectedHash = sha256(project.read(TEST_FILE));
  const rejected = await reject(project, "tests");
  expect(project.state().phase, rejected.stderr).toBe("test-authoring");

  rewriteTests(project);
  const red = await project.run("red", "--bolt", BOLT);
  const lock = await project.run("lock", "--bolt", BOLT);

  expect(red.code, red.stderr).toBe(0);
  expect(lock.code, lock.stderr).toBe(0);
  const written = project.readJson(LOCK) as {
    epoch: number;
    files: Record<string, { sha256: string; tests: string[] }>;
  };
  expect(written.epoch).toBe(1);
  expect(written.files[TEST_FILE]?.sha256).toBe(sha256(CHANGED_TESTS));
  expect(written.files[TEST_FILE]?.sha256).not.toBe(rejectedHash);
  expect(project.state()).toMatchObject({
    phase: "locking",
    lock_epoch: 1,
    lock_pending: false,
  });
});

it("reject-tests-checkpoint AC-3 keeps the red attempt counter of the round across the reject", async () => {
  const project = new Project({ loop: { max_red_attempts: 3 } });
  await toAuthoring(project);
  project.writeTests(["splits by heading", "joins parts"]);
  writeBasePlan(project);
  project.commitAll("tests and plan");
  // EN: One failed red attempt: the planned tests pass, which the red gate refuses.
  // RU: Одна неудачная попытка red: плановые тесты проходят, что красные ворота отвергают.
  project.setTests([passing("splits by heading"), passing("joins parts")], 0);
  const first = await project.run("red", "--bolt", BOLT);
  expect(first.code).not.toBe(0);
  expect(project.state().attempts["red-0"]).toBe(1);
  failingReport(project);
  const second = await project.must("red", "--bolt", BOLT);
  expect(second.json["attempt"]).toBe(2);
  await project.must("lock", "--bolt", BOLT);
  const firstReport = project.read(`${GATES}/red-0-1.json`);
  const secondReport = project.read(`${GATES}/red-0-2.json`);

  // EN: The reject consumes the red attempt behind the rejected lock (attempt 2), so the counter of round 0 is 2.
  // RU: Отклонение расходует попытку red за отклоненной блокировкой (попытка 2), поэтому счетчик раунда 0 равен 2.
  const rejected = await reject(project, "tests");
  expect(project.state().phase, rejected.stderr).toBe("test-authoring");
  expect(project.state().attempts["red-0"]).toBe(2);

  rewriteTests(project);
  const red = await project.run("red", "--bolt", BOLT);
  expect(red.code, red.stderr).toBe(0);
  expect(red.json["attempt"]).toBe(3);
  // EN: The reports of attempts 1 and 2 are kept byte for byte; the new red writes its own report file.
  // RU: Отчеты попыток 1 и 2 сохраняются побайтно; новый red пишет собственный файл отчета.
  expect(sha256(project.read(`${GATES}/red-0-1.json`))).toBe(
    sha256(firstReport),
  );
  expect(sha256(project.read(`${GATES}/red-0-2.json`))).toBe(
    sha256(secondReport),
  );
  expect(project.exists(`${GATES}/red-0-3.json`)).toBe(true);
});

it("reject-tests-checkpoint AC-4 exits 2 naming phase locking outside locking or after CP-B, and changes nothing", async () => {
  // EN: Case table: a way to reach the phase and the phase it leaves the bolt in.
  // RU: Таблица случаев: способ попасть в фазу и фаза, в которой оказывается болт.
  const cases: {
    label: string;
    arrange: (project: Project) => Promise<void>;
    phase: string;
  }[] = [
    {
      label: "planning",
      arrange: async (project) => {
        await project.must("init", "--bolt", BOLT);
      },
      phase: "planning",
    },
    {
      label: "test-authoring",
      arrange: toAuthoring,
      phase: "test-authoring",
    },
    {
      label: "tests checkpoint already recorded",
      arrange: async (project) => {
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
      },
      phase: "implementing",
    },
  ];
  for (const item of cases) {
    const project = new Project();
    await item.arrange(project);
    const before = snapshot(project);

    const result = await reject(project, "tests");

    expect(result.code, item.label).toBe(2);
    expect(result.stderr, item.label).toContain("locking");
    expect(snapshot(project), item.label).toEqual(before);
    expect(project.state().phase, item.label).toBe(item.phase);
    expect(project.exists(ARCHIVED), item.label).toBe(false);
  }
});

it("reject-tests-checkpoint AC-5 exits 2 and changes nothing when --reason or --approved-by is missing or blank", async () => {
  const base = ["checkpoint", "--bolt", BOLT, "--name", "tests", "--reject"];
  const cases: { label: string; argv: string[]; option: string }[] = [
    {
      label: "missing --reason",
      argv: [...base, "--approved-by", APPROVER],
      option: "--reason",
    },
    {
      label: "blank --reason",
      argv: [...base, "--reason", "   ", "--approved-by", APPROVER],
      option: "--reason",
    },
    {
      label: "missing --approved-by",
      argv: [...base, "--reason", REASON],
      option: "--approved-by",
    },
    {
      label: "blank --approved-by",
      argv: [...base, "--reason", REASON, "--approved-by", " "],
      option: "--approved-by",
    },
  ];
  const project = new Project();
  await project.toLocked();
  const before = snapshot(project);
  for (const item of cases) {
    const result = await project.run(...item.argv);

    expect(result.code, item.label).toBe(2);
    expect(result.stderr, item.label).toContain(item.option);
    expect(snapshot(project), item.label).toEqual(before);
  }
  expect(project.state().phase).toBe("locking");
  expect(project.exists(ARCHIVED)).toBe(false);
});

it("reject-tests-checkpoint AC-6 runs reject, red, lock, CP-B and green without a tamper failure", async () => {
  const project = new Project();
  await project.toLocked();
  const rejected = await reject(project, "tests");
  expect(project.state().phase, rejected.stderr).toBe("test-authoring");
  rewriteTests(project);
  await project.must("red", "--bolt", BOLT);
  await project.must("lock", "--bolt", BOLT);
  await project.must(
    "checkpoint",
    "--bolt",
    BOLT,
    "--name",
    "tests",
    "--approved-by",
    APPROVER,
  );
  project.setTests([passing("splits by heading"), passing("joins parts")], 0);

  const green = await project.run("green", "--bolt", BOLT);

  expect(green.code, green.stderr).toBe(0);
  expect(green.json["tamper"] ?? null).toBeNull();
  const state = project.state();
  expect(state.phase).toBe("verifying");
  const report = project.readJson(state.last_green?.path ?? "") as {
    steps: { name: string; status: string }[];
  };
  expect(report.steps).toContainEqual({ name: "tamper", status: "pass" });
});

// ---------------------------------------------------------------------------
// EN: reject-plan-and-report-checkpoints.  RU: reject-plan-and-report-checkpoints.
// ---------------------------------------------------------------------------

it("reject-plan-and-report-checkpoints AC-1 records a CP-A rejection and keeps phase planning without the plan checkpoint", async () => {
  const project = new Project();
  await project.must("init", "--bolt", BOLT);

  const result = await reject(project, "plan", "r", "h");

  const state = project.state();
  expect(state.history.at(-1)).toMatchObject({ event: "checkpoint-rejected" });
  expect(state.phase).toBe("planning");
  expect(state.checkpoints.plan).toBeUndefined();
  expect(result.code, result.stderr).toBe(0);
});

it("reject-plan-and-report-checkpoints AC-2 records a CP-C rejection and keeps phase reporting without the report checkpoint", async () => {
  const project = new Project();
  await toReporting(project);

  const result = await reject(project, "report");

  const state = project.state();
  expect(state.history.at(-1)).toMatchObject({ event: "checkpoint-rejected" });
  expect(state.phase).toBe("reporting");
  expect(state.checkpoints.report).toBeUndefined();
  expect(result.code, result.stderr).toBe(0);
});

it("reject-plan-and-report-checkpoints AC-3 approves the plan after a CP-A rejection", async () => {
  const project = new Project();
  await project.must("init", "--bolt", BOLT);
  const rejected = await reject(project, "plan", "r", "h");
  expect(
    project.state().history.map((entry) => entry.event),
    rejected.stderr,
  ).toContain("checkpoint-rejected");

  const result = await project.run(
    "checkpoint",
    "--bolt",
    BOLT,
    "--name",
    "plan",
    "--approved-by",
    "h",
  );

  expect(result.code, result.stderr).toBe(0);
  const state = project.state();
  expect(state.checkpoints.plan).toMatchObject({ approved_by: "h" });
  expect(state.checkpoints.plan?.at).toMatch(ISO);
  expect(state.phase).toBe("planning");
});

it("reject-plan-and-report-checkpoints AC-4 exits 2 naming the required phase and changes nothing in a wrong phase", async () => {
  const cases: {
    label: string;
    name: Name;
    arrange: (project: Project) => Promise<void>;
    required: string;
  }[] = [
    {
      label: "plan in test-authoring",
      name: "plan",
      arrange: toAuthoring,
      required: "planning",
    },
    {
      label: "plan in locking",
      name: "plan",
      arrange: (project) => project.toLocked(),
      required: "planning",
    },
    {
      label: "report in planning",
      name: "report",
      arrange: async (project) => {
        await project.must("init", "--bolt", BOLT);
      },
      required: "reporting",
    },
    {
      label: "report in verifying",
      name: "report",
      arrange: (project) => project.toVerifying(),
      required: "reporting",
    },
  ];
  for (const item of cases) {
    const project = new Project();
    await item.arrange(project);
    const before = snapshot(project);

    const result = await reject(project, item.name);

    expect(result.code, item.label).toBe(2);
    expect(result.stderr, item.label).toContain(item.required);
    expect(snapshot(project), item.label).toEqual(before);
  }
});

// ---------------------------------------------------------------------------
// EN: record-checkpoint-rejection.  RU: record-checkpoint-rejection.
// ---------------------------------------------------------------------------

it("record-checkpoint-rejection AC-1 appends a schema-valid checkpoint-rejected entry with name, approver, reason and time", async () => {
  // EN: Case table: every checkpoint with the phase it is rejected in and the phase after the reject.
  // RU: Таблица случаев: каждая контрольная точка, фаза отклонения и фаза после отклонения.
  const cases: {
    name: Name;
    arrange: (project: Project) => Promise<void>;
    from: string;
    to: string;
  }[] = [
    {
      name: "plan",
      arrange: async (project) => {
        await project.must("init", "--bolt", BOLT);
      },
      from: "planning",
      to: "planning",
    },
    {
      name: "tests",
      arrange: (project) => project.toLocked(),
      from: "locking",
      to: "test-authoring",
    },
    {
      name: "report",
      arrange: toReporting,
      from: "reporting",
      to: "reporting",
    },
  ];
  for (const item of cases) {
    const project = new Project();
    await item.arrange(project);
    const length = project.state().history.length;

    await reject(project, item.name, REASON, "kim");

    const state = project.state();
    const added = state.history.slice(length);
    const entry = added.find((each) => each.event === "checkpoint-rejected");
    expect(entry, item.name).toEqual({
      at: entry?.at,
      event: "checkpoint-rejected",
      from: item.from,
      to: item.to,
      detail: `${item.name} rejected by kim: ${REASON}`,
      // EN: The fixture bolt has no intent: a human decision records level "unknown" and rule "human".
      // RU: У болта фикстуры нет интента: решение человека записывает level "unknown" и rule "human".
      decided_by: "human",
      level: "unknown",
      rule: "human",
    });
    expect(entry?.at, item.name).toMatch(ISO);
    expect(validateLoopState(state), item.name).toEqual([]);
  }
});

it("record-checkpoint-rejection AC-2 points status next to the red gate after a CP-B reject", async () => {
  const project = new Project();
  await project.toLocked();
  await reject(project, "tests");

  const status = await project.run("status", "--bolt", BOLT);

  expect(status.code).toBe(0);
  expect(status.json).toMatchObject({
    phase: "test-authoring",
    next: `aidlc-gate red --bolt ${BOLT}`,
  });
});

// EN: Full clean pass with the same fixed clock, optionally with rejections at CP-A, CP-B and CP-C.
// RU: Полный чистый проход с одинаковыми фиксированными часами, по выбору с отклонениями на CP-A, CP-B и CP-C.
async function completeRun(withRejections: boolean): Promise<{
  project: Project;
  report: GateRun;
  check: GateRun;
}> {
  const options: ProjectOptions = { clock: () => new Date(NOW) };
  const project = new Project(options);
  await project.must("init", "--bolt", BOLT);
  if (withRejections) {
    expect((await reject(project, "plan")).code).toBe(0);
  }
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
  writeBasePlan(project);
  failingReport(project);
  project.commitAll("tests and plan");
  await project.must("red", "--bolt", BOLT);
  await project.must("lock", "--bolt", BOLT);
  if (withRejections) {
    expect((await reject(project, "tests")).code).toBe(0);
    await project.must("red", "--bolt", BOLT);
    await project.must("lock", "--bolt", BOLT);
  }
  await project.must(
    "checkpoint",
    "--bolt",
    BOLT,
    "--name",
    "tests",
    "--approved-by",
    APPROVER,
  );
  project.setTests([passing("splits by heading"), passing("joins parts")], 0);
  await project.must("green", "--bolt", BOLT);
  project.writeAllRoles(1);
  await project.must("ingest", "--bolt", BOLT, "--round", "1");
  await project.must("tally", "--bolt", BOLT, "--round", "1");
  await project.must("decide", "--bolt", BOLT);
  await project.must("render", "--bolt", BOLT);
  if (withRejections) {
    expect((await reject(project, "report")).code).toBe(0);
  }
  await project.must(
    "checkpoint",
    "--bolt",
    BOLT,
    "--name",
    "report",
    "--approved-by",
    APPROVER,
  );
  const report = await project.run("report", "--bolt", BOLT);
  const check = await project.run("complete-check", "--bolt", BOLT);
  return { project, report, check };
}

// EN: Runs `action` with fixed git author and committer dates, so commits with the same content, identity and parent
// EN: get the same hash in both fixture repositories; the previous values are restored afterwards.
// RU: Выполняет `action` с фиксированными датами автора и коммитера git, чтобы коммиты с одинаковым содержимым,
// RU: личностью и родителем получали одинаковый хеш в обоих тестовых репозиториях; прежние значения затем восстанавливаются.
async function withFixedGitDates<T>(action: () => Promise<T>): Promise<T> {
  const author = process.env["GIT_AUTHOR_DATE"];
  const committer = process.env["GIT_COMMITTER_DATE"];
  process.env["GIT_AUTHOR_DATE"] = "2026-10-05T14:00:00Z";
  process.env["GIT_COMMITTER_DATE"] = "2026-10-05T14:00:00Z";
  try {
    return await action();
  } finally {
    if (author === undefined) {
      delete process.env["GIT_AUTHOR_DATE"];
    } else {
      process.env["GIT_AUTHOR_DATE"] = author;
    }
    if (committer === undefined) {
      delete process.env["GIT_COMMITTER_DATE"];
    } else {
      process.env["GIT_COMMITTER_DATE"] = committer;
    }
  }
}

it("record-checkpoint-rejection AC-4 report and complete-check behave the same with rejections in the history", async () => {
  // EN: Both fixture repositories are built with the same fixed git dates, so repository hashes match between the runs.
  // RU: Оба тестовых репозитория создаются с одинаковыми фиксированными датами git, поэтому хеши репозиториев совпадают.
  const { plain, rejected } = await withFixedGitDates(async () => ({
    plain: await completeRun(false),
    rejected: await completeRun(true),
  }));

  const events = rejected.project.state().history.map((entry) => entry.event);
  expect(
    events.filter((event) => event === "checkpoint-rejected"),
  ).toHaveLength(3);
  expect(rejected.report.code).toBe(plain.report.code);
  expect(rejected.report.code).toBe(0);
  // EN: The only expected difference: the CP-B reject consumed red attempt 1 of round 0, so the rejected run has one
  // EN: more red report, attempt 2, with the same outcome as attempt 1. Everything else in the report is equal.
  // RU: Единственное ожидаемое различие: отклонение CP-B израсходовало попытку red 1 раунда 0, поэтому в отклоненном
  // RU: прогоне на один отчет red больше, попытка 2, с тем же исходом, что у попытки 1. Остальной отчет совпадает.
  const plainReport = plain.report.json["report"] as Record<string, unknown>;
  const rejectedReport = rejected.report.json["report"] as Record<
    string,
    unknown
  >;
  const plainGates = plainReport["gates"] as Record<string, unknown>[];
  expect(plainGates.map((gate) => [gate["gate"], gate["attempt"]])).toEqual([
    ["red", 1],
    ["green", 1],
  ]);
  const [plainRed, plainGreen] = plainGates;
  expect(rejectedReport["gates"]).toEqual([
    plainRed,
    { ...plainRed, attempt: 2 },
    plainGreen,
  ]);
  // EN: The report lists every recorded decision (decision-record AC-7), so `decisions` and `coordinator_decisions`
  // EN: differ by the rejections and are compared separately below.
  // RU: Отчет перечисляет все записанные решения (decision-record AC-7), поэтому `decisions` и
  // RU: `coordinator_decisions` отличаются на отклонения и проверяются отдельно ниже.
  const ignored = new Set(["gates", "decisions", "coordinator_decisions"]);
  const withoutGates = (
    report: Record<string, unknown>,
  ): Record<string, unknown> =>
    Object.fromEntries(
      Object.entries(report).filter(([key]) => !ignored.has(key)),
    );
  expect(Object.keys(rejectedReport).sort()).toEqual(
    Object.keys(plainReport).sort(),
  );
  expect(withoutGates(rejectedReport)).toEqual(withoutGates(plainReport));
  // EN: The three rejections appear in `decisions`; the fixture bolt has no intent, so a human decision records
  // EN: level "unknown" and rule "human".
  // RU: Три отклонения присутствуют в `decisions`; у болта фикстуры нет интента, поэтому решение человека
  // RU: записывает level "unknown" и rule "human".
  const rejections = (
    rejectedReport["decisions"] as Record<string, unknown>[]
  ).filter((decision) => String(decision["command"]).endsWith("--reject"));
  expect(rejections).toEqual(
    (["plan", "tests", "report"] as const).map(
      (name): unknown =>
        expect.objectContaining({
          command: `checkpoint ${name} --reject`,
          decided_by: "human",
          level: "unknown",
          rule: "human",
          approver: APPROVER,
        }) as unknown,
    ),
  );
  expect(rejected.check.code).toBe(plain.check.code);
  expect(rejected.check.code).toBe(0);
  expect(rejected.check.json["conditions"]).toEqual(
    plain.check.json["conditions"],
  );
  expect(rejected.project.state().phase).toBe("complete");
});

// ---------------------------------------------------------------------------
// EN: Regression test for record-checkpoint-rejection AC-3 (manual criterion; not a planned test).
// RU: Регрессионный тест для record-checkpoint-rejection AC-3 (ручной критерий; не плановый тест).
// ---------------------------------------------------------------------------

it("regression: a state file written without rejections still loads and validates", async () => {
  const project = new Project();
  await project.must("init", "--bolt", BOLT);
  const legacy = makeState({
    phase: "locking",
    lock_epoch: 1,
    lock_pending: false,
    checkpoints: { plan: { approved_by: APPROVER, at: NOW } },
    history: [
      { at: NOW, event: "init", to: "planning" },
      { at: NOW, event: "checkpoint", detail: "plan approved by hana" },
      { at: NOW, event: "phase", from: "planning", to: "test-authoring" },
      { at: NOW, event: "red", from: "test-authoring", to: "locking" },
      { at: NOW, event: "lock", detail: "epoch 1" },
    ],
  });
  project.write({ [STATE]: `${JSON.stringify(legacy, null, 2)}\n` });

  const status = await project.run("status", "--bolt", BOLT);

  expect(validateLoopState(legacy)).toEqual([]);
  expect(status.code, status.stderr).toBe(0);
  expect(status.json).toMatchObject({
    phase: "locking",
    next: `aidlc-gate checkpoint --bolt ${BOLT} --name tests --approved-by <name>`,
  });
});
