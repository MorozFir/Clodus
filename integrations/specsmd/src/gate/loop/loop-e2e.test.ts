// EN: End-to-end scenarios of the loop: init -> red -> lock -> green -> ingest -> tally -> decide -> fix loop -> complete-check.
// EN: Verifier and refuter outputs are scripted JSON files; test commands are fake tools (design 9.3 "E2E loop").
// RU: Сквозные сценарии цикла: init -> red -> lock -> green -> ingest -> tally -> decide -> цикл исправлений -> complete-check.
// RU: Выходные файлы верификаторов и рефьютеров - заранее заданные JSON; команды тестов - поддельные утилиты (дизайн 9.3).
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import type { Ledger, LedgerFinding } from "../ledger/types.js";
import {
  acFinding,
  BOLT,
  failing,
  passing,
  Project,
  REPRO,
  T_ONE,
  T_TWO,
  testSource,
  TEST_FILE,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const V = `memory-bank/bolts/${BOLT}/verification`;
const BASE_TESTS = ["splits by heading", "joins parts"];
const ALL_PASS = (extra: string[] = []) =>
  [...BASE_TESTS, ...extra].map((name) => passing(name));

// EN: Loop of a snapshot written before the single review round: round limits, no rule version, no fix passes. The
// EN: multi-round fix loop exists only for such a snapshot.
// RU: Цикл снимка, записанного до единственного раунда проверки: лимиты раундов, без версии правила и проходов
// RU: исправлений. Многораундовый цикл исправлений существует только для такого снимка.
const LEGACY_LOOP = {
  max_rounds: 3,
  max_extra_rounds: 1,
  max_red_attempts: 3,
  max_green_attempts: 3,
  max_fix_attempts: 2,
  max_parallel_refuters: 4,
  refuter_votes: { default: 1, security_high: 3 },
};

// EN: Turns the snapshot of a running project into the legacy loop shape.
// RU: Переводит снимок запущенного проекта в прежний вид цикла.
function makeLegacy(project: Project): void {
  project.patchState((state) => {
    state.config = { ...state.config, loop: structuredClone(LEGACY_LOOP) };
    const raw = state as unknown as Record<string, unknown>;
    delete raw["fix_passes_used"];
    raw["extra_rounds_used"] = 0;
  });
}

function ledgerOf(project: Project): Ledger {
  return project.readJson(`${V}/findings.json`) as unknown as Ledger;
}

function finding(project: Project, id: string): LedgerFinding {
  const found = ledgerOf(project).findings.find((f) => f.id === id);
  if (found === undefined) throw new Error(`finding ${id} not found`);
  return found;
}

function findingB() {
  return acFinding({
    rule: "s#AC-2",
    spec_ref: "s#AC-2",
    title: "Join is wrong",
    claim: "y is not derived from the parts",
    location: {
      file: "src/x.ts",
      line_start: 2,
      line_end: 2,
      symbol: "y",
      snippet: "export const y = 2;",
    },
  });
}

/**
 * EN: Rewrites the test plan with the base criteria and the given extensions.
 * RU: Перезаписывает план тестов базовыми критериями и заданными расширениями.
 */
function planWith(
  project: Project,
  extensions: Record<string, { tests: string[]; epoch: number }>,
): void {
  const lines = Object.entries(extensions)
    .map(
      ([id, entry]) =>
        `  "${id}": { tests: ${JSON.stringify(entry.tests)}, epoch: ${String(entry.epoch)} }`,
    )
    .join("\n");
  project.writePlan(
    `criteria:\n  "s#AC-1": { tests: ["${T_ONE}"] }\n  "s#AC-2": { tests: ["${T_TWO}"] }\n  "s#EC-1": { manual: "needs a 2 GB file" }${
      lines === "" ? "" : `\nextensions:\n${lines}`
    }`,
  );
}

async function confirmAll(project: Project, round: number): Promise<string[]> {
  await project.must("ingest", "--bolt", BOLT, "--round", String(round));
  const plan = await project.must("triage-plan", "--bolt", BOLT);
  const items = plan.json["plan"] as { finding: string }[];
  for (const item of items) {
    project.writeVerdict(round, item.finding, { verdict: "confirm" });
  }
  await project.must("tally", "--bolt", BOLT, "--round", String(round));
  return items.map((item) => item.finding);
}

interface Memory {
  names: string[];
  extensions: Record<string, { tests: string[]; epoch: number }>;
}

const newMemory = (): Memory => ({ names: [...BASE_TESTS], extensions: {} });

/**
 * EN: One fix cycle: the test author's repro tests fail (red), lock, the implementer's change, green.
 * EN: `memory` carries the tests and extensions of earlier cycles because a later lock may only add tests.
 * RU: Один цикл исправления: repro-тесты автора тестов падают (red), блокировка, правка исполнителя, green.
 * RU: `memory` хранит тесты и расширения прежних циклов, так как следующая блокировка может только добавлять тесты.
 */
async function fixCycle(
  project: Project,
  memory: Memory,
  options: {
    epoch: number;
    repros: Record<string, string>;
    production: string;
    reproPasses?: boolean;
  },
): Promise<void> {
  const added = Object.values(options.repros).map(
    (id) => id.split("::")[1] ?? "",
  );
  memory.names = [...memory.names, ...added];
  project.writeTests(memory.names);
  for (const [id, test] of Object.entries(options.repros)) {
    memory.extensions[id] = { tests: [test], epoch: options.epoch };
  }
  planWith(project, memory.extensions);
  project.setTests(
    added.map((name) =>
      options.reproPasses === true
        ? passing(name)
        : failing(name, "AssertionError: expected 1 to be 2"),
    ),
    options.reproPasses === true ? 0 : 1,
  );
  await project.must("red", "--bolt", BOLT, "--findings");
  await project.must("lock", "--bolt", BOLT);
  project.write({ "src/x.ts": options.production });
  project.setTests(
    memory.names.map((name) => passing(name)),
    0,
  );
  await project.must("green", "--bolt", BOLT);
}

const PROD_V2 =
  "export const x = 1;\nexport const y = 2;\nexport const z2 = 2;\n";
const PROD_V3 =
  "export const x = 1;\nexport const y = 2;\nexport const z2 = 2;\nexport const z3 = 3;\n";

describe("clean pass", () => {
  it("runs init -> ... -> complete-check and ends in phase complete", async () => {
    const project = new Project();
    await project.toVerifying();
    project.writeAllRoles(1);
    await project.must("ingest", "--bolt", BOLT, "--round", "1");
    await project.must("tally", "--bolt", BOLT, "--round", "1");
    const decided = await project.must("decide", "--bolt", BOLT);
    expect(decided.json["decision"]).toBe("done");
    await project.must("render", "--bolt", BOLT);
    await project.must(
      "checkpoint",
      "--bolt",
      BOLT,
      "--name",
      "report",
      "--approved-by",
      "hana",
    );
    const check = await project.run("complete-check", "--bolt", BOLT);
    expect(check.code).toBe(0);
    expect(project.state().phase).toBe("complete");
    expect(
      project
        .state()
        .history.map((entry) => entry.to)
        .filter((to) => to !== undefined),
    ).toEqual([
      "planning",
      "test-authoring",
      "locking",
      "implementing",
      "verifying",
      "triaging",
      "deciding",
      "reporting",
      "complete",
    ]);
  });
});

describe("fix loop converges", () => {
  it("a confirmed finding is reproduced, fixed, marked FIXED by the gate and the loop ends done", async () => {
    const project = new Project();
    await project.toVerifying();
    makeLegacy(project);
    project.writeAllRoles(1, { functional: [acFinding()] });
    const [id] = await confirmAll(project, 1);
    if (id === undefined) throw new Error("no finding");
    const decided = await project.run("decide", "--bolt", BOLT);
    expect(decided.code).toBe(3);
    expect(decided.json).toMatchObject({
      phase: "extending-tests",
      epoch: 2,
      load_bearing: [id],
    });

    await fixCycle(project, newMemory(), {
      epoch: 2,
      repros: { [id]: REPRO },
      production: PROD_V2,
    });
    const afterRed = finding(project, id);
    expect(afterRed.repro_tests).toEqual([REPRO]);
    expect(afterRed.status).toBe("OPEN");
    expect(project.readJson(`${V}/test-lock.json`)).toMatchObject({
      epoch: 2,
      amendments: [{ epoch: 2, kind: "extension", findings: [id] }],
    });
    expect(project.state()).toMatchObject({ phase: "verifying", round: 2 });
    expect(project.exists(`${V}/gates/red-1-1.json`)).toBe(true);
    expect(project.exists(`${V}/gates/green-1-1.json`)).toBe(true);

    project.writeAllRoles(2);
    await project.must("ingest", "--bolt", BOLT, "--round", "2");
    expect(finding(project, id)).toMatchObject({
      status: "FIXED",
      resolution: { kind: "fixed", by: "gate" },
    });
    await project.must("tally", "--bolt", BOLT, "--round", "2");
    const final = await project.run("decide", "--bolt", BOLT);
    expect(final.code).toBe(0);
    expect(final.json["reasons"]).toEqual(["clean"]);
    await project.must(
      "checkpoint",
      "--bolt",
      BOLT,
      "--name",
      "report",
      "--approved-by",
      "hana",
    );
    expect((await project.run("complete-check", "--bolt", BOLT)).code).toBe(0);
  });
});

describe("repro-required (coordinator note 1)", () => {
  async function unverified(project: Project): Promise<string> {
    await project.toVerifying();
    makeLegacy(project);
    project.writeAllRoles(1, { functional: [acFinding()] });
    await project.must("ingest", "--bolt", BOLT, "--round", "1");
    const id = ledgerOf(project).findings[0]?.id ?? "";
    project.writeVerdict(1, id, { verdict: "unverified" });
    await project.must("tally", "--bolt", BOLT, "--round", "1");
    return id;
  }

  it("a failing repro confirms the finding, makes it load-bearing and the fix settles it", async () => {
    const project = new Project();
    const id = await unverified(project);
    const decided = await project.run("decide", "--bolt", BOLT);
    expect(decided.json).toMatchObject({
      decision: "fix",
      reasons: ["repro-required"],
      repro_required: [id],
    });

    project.writeTests([...BASE_TESTS, "repro for finding"]);
    planWith(project, { [id]: { tests: [REPRO], epoch: 2 } });
    project.setTests(
      [failing("repro for finding", "AssertionError: expected 1 to be 2")],
      1,
    );
    await project.must("red", "--bolt", BOLT, "--findings");
    const reproduced = finding(project, id);
    expect(reproduced.verification.status).toBe("confirmed");
    expect(reproduced.load_bearing).toBe(true);
    expect(reproduced.repro_tests).toEqual([REPRO]);
    expect(reproduced.history.map((h) => h.event)).toContain("voted");

    await project.must("lock", "--bolt", BOLT);
    project.write({ "src/x.ts": PROD_V2 });
    project.setTests(ALL_PASS(["repro for finding"]), 0);
    await project.must("green", "--bolt", BOLT);
    project.writeAllRoles(2);
    await project.must("ingest", "--bolt", BOLT, "--round", "2");
    expect(finding(project, id).status).toBe("FIXED");
    await project.must("tally", "--bolt", BOLT, "--round", "2");
    expect((await project.run("decide", "--bolt", BOLT)).json["decision"]).toBe(
      "done",
    );
  });

  it("a passing repro marks the finding not-reproduced (advisory) and it needs a human disposition at CP-C", async () => {
    const project = new Project();
    const id = await unverified(project);
    await project.must("decide", "--bolt", BOLT).catch(() => undefined);
    project.writeTests([...BASE_TESTS, "repro for finding"]);
    planWith(project, { [id]: { tests: [REPRO], epoch: 2 } });
    project.setTests([passing("repro for finding")], 0);
    const red = await project.run("red", "--bolt", BOLT, "--findings");
    expect(red.code).toBe(0);
    expect(finding(project, id)).toMatchObject({
      advisory: true,
      load_bearing: false,
      verification: { status: "not-reproduced" },
    });
    await project.must("lock", "--bolt", BOLT);
    project.write({ "src/x.ts": PROD_V2 });
    project.setTests(ALL_PASS(["repro for finding"]), 0);
    await project.must("green", "--bolt", BOLT);
    project.writeAllRoles(2, { functional: [acFinding()] });
    await project.must("ingest", "--bolt", BOLT, "--round", "2");
    await project.must("tally", "--bolt", BOLT, "--round", "2");
    const done = await project.run("decide", "--bolt", BOLT);
    expect(done.json["decision"]).toBe("done");
    await project.must(
      "checkpoint",
      "--bolt",
      BOLT,
      "--name",
      "report",
      "--approved-by",
      "hana",
    );
    const blocked = await project.run("complete-check", "--bolt", BOLT);
    expect(blocked.code).toBe(3);
    await project.must(
      "finding",
      "accept",
      "--bolt",
      BOLT,
      "--finding",
      id,
      "--kind",
      "accepted",
      "--rationale",
      "not reproducible with the available data",
      "--approved-by",
      "hana",
    );
    expect((await project.run("complete-check", "--bolt", BOLT)).code).toBe(0);
  });

  it("red --findings fails when a finding of the work set has no test of this epoch", async () => {
    const project = new Project();
    const id = await unverified(project);
    await project.must("decide", "--bolt", BOLT).catch(() => undefined);
    project.writeTests([...BASE_TESTS, "unrelated repro"]);
    planWith(project, {
      "f-000000000000": { tests: [`${TEST_FILE}::unrelated repro`], epoch: 2 },
    });
    project.setTests([failing("unrelated repro", "AssertionError: x")], 1);
    const red = await project.run("red", "--bolt", BOLT, "--findings");
    expect(red.code).toBe(3);
    expect(red.stderr + JSON.stringify(red.json)).toContain(id);
    expect(project.state().phase).toBe("extending-tests");
  });
});

describe("no-progress escalation", () => {
  it("the same finding in round 2 escalates with no-progress and --extra-round continues", async () => {
    const project = new Project();
    await project.toVerifying();
    makeLegacy(project);
    project.writeAllRoles(1, { functional: [acFinding()] });
    const [id] = await confirmAll(project, 1);
    if (id === undefined) throw new Error("no finding");
    await project.must("decide", "--bolt", BOLT).catch(() => undefined);
    await fixCycle(project, newMemory(), {
      epoch: 2,
      repros: { [id]: REPRO },
      production: PROD_V2,
    });
    project.writeAllRoles(2, { functional: [acFinding()] });
    await project.must("ingest", "--bolt", BOLT, "--round", "2");
    expect(finding(project, id).fix_attempts).toBe(1);
    await project.must("tally", "--bolt", BOLT, "--round", "2");
    const decided = await project.run("decide", "--bolt", BOLT);
    expect(decided.code).toBe(6);
    expect(decided.json["reasons"]).toEqual(["no-progress"]);
    expect(project.state().phase).toBe("awaiting-human");
    const resumed = await project.run(
      "resume",
      "--bolt",
      BOLT,
      "--extra-round",
      "--approved-by",
      "hana",
    );
    expect(resumed.code).toBe(0);
    expect(project.state()).toMatchObject({
      phase: "extending-tests",
      extra_rounds_used: 1,
    });
  });
});

describe("oscillation", () => {
  it("a FIXED finding reported again makes ingest exit 6 and decide escalate", async () => {
    const project = new Project();
    const memory = newMemory();
    await project.toVerifying();
    makeLegacy(project);
    const findingC = acFinding({
      rule: "s#AC-1",
      title: "Second heading problem",
      claim: "w is wrong",
      location: {
        file: "src/x.ts",
        line_start: 1,
        line_end: 1,
        symbol: "w",
        snippet: "export const x = 1;",
      },
    });
    project.writeAllRoles(1, { functional: [acFinding(), findingC] });
    const ids = await confirmAll(project, 1);
    expect(ids).toHaveLength(2);
    const idA =
      ledgerOf(project).findings.find((f) => f.report.location.symbol === "x")
        ?.id ?? "";
    const idC =
      ledgerOf(project).findings.find((f) => f.report.location.symbol === "w")
        ?.id ?? "";
    await project.must("decide", "--bolt", BOLT).catch(() => undefined);
    await fixCycle(project, memory, {
      epoch: 2,
      repros: { [idA]: REPRO, [idC]: `${TEST_FILE}::repro for finding c` },
      production: PROD_V2,
    });

    project.writeAllRoles(2, { functional: [findingB()] });
    const [idB] = await confirmAll(project, 2);
    if (idB === undefined) throw new Error("no second finding");
    expect(finding(project, idA).status).toBe("FIXED");
    expect(finding(project, idC).status).toBe("FIXED");
    const decided = await project.run("decide", "--bolt", BOLT);
    expect(decided.code).toBe(3);
    await fixCycle(project, memory, {
      epoch: 3,
      repros: { [idB]: `${TEST_FILE}::repro for second finding` },
      production: PROD_V3,
    });

    project.writeAllRoles(3, { functional: [acFinding()] });
    const ingest = await project.run("ingest", "--bolt", BOLT, "--round", "3");
    expect(ingest.code).toBe(6);
    expect(project.state().phase).toBe("triaging");
    const regression = ledgerOf(project).findings.find(
      (f) => f.regression_of === idA,
    );
    expect(regression?.id).toBe(`${idA}-r3`);
    const plan = await project.must("triage-plan", "--bolt", BOLT);
    for (const item of plan.json["plan"] as { finding: string }[]) {
      project.writeVerdict(3, item.finding, { verdict: "confirm" });
    }
    await project.must("tally", "--bolt", BOLT, "--round", "3");
    const final = await project.run("decide", "--bolt", BOLT);
    expect(final.code).toBe(6);
    expect(final.json["reasons"]).toEqual(["oscillation"]);
  });
});

describe("tamper", () => {
  it("a modified locked test stops green with exit 4; after the human restores it, resume passes", async () => {
    const project = new Project();
    await project.toLocked();
    await project.must(
      "checkpoint",
      "--bolt",
      BOLT,
      "--name",
      "tests",
      "--approved-by",
      "hana",
    );
    const original = testSource(BASE_TESTS);
    writeFileSync(join(project.root, TEST_FILE), `${original}\n// weakened\n`);
    project.setTests(ALL_PASS(), 0);
    expect((await project.run("green", "--bolt", BOLT)).code).toBe(4);
    expect(project.state().phase).toBe("awaiting-human");
    writeFileSync(join(project.root, TEST_FILE), original);
    await project.must("resume", "--bolt", BOLT, "--approved-by", "hana");
    expect(project.state().phase).toBe("implementing");
    expect((await project.run("green", "--bolt", BOLT)).code).toBe(0);
    expect(project.state().phase).toBe("verifying");
  });
});

describe("spec/test conflict", () => {
  it("test-wrong: amendment lock, then the loop continues with green", async () => {
    const project = new Project();
    await project.toLocked();
    await project.must(
      "checkpoint",
      "--bolt",
      BOLT,
      "--name",
      "tests",
      "--approved-by",
      "hana",
    );
    await project.must(
      "conflict",
      "--bolt",
      BOLT,
      "--test",
      T_ONE,
      "--ref",
      "s#AC-1",
      "--reason",
      "wrong expectation",
    );
    const id =
      (
        project.readJson(`${V}/conflicts.json`)["conflicts"] as { id: string }[]
      )[0]?.id ?? "";
    const decideWhileOpen = await project.run("decide", "--bolt", BOLT);
    expect(decideWhileOpen.code).toBe(6);
    expect(decideWhileOpen.json["reasons"]).toEqual(["conflict"]);
    await project.must(
      "conflict",
      "resolve",
      "--bolt",
      BOLT,
      "--conflict",
      id,
      "--as",
      "test-wrong",
      "--approved-by",
      "hana",
    );
    project.write({
      [TEST_FILE]: `${testSource(BASE_TESTS)}\n// corrected expectation\n`,
    });
    await project.must("lock", "--bolt", BOLT);
    expect(project.state()).toMatchObject({
      phase: "implementing",
      lock_epoch: 2,
    });
    project.setTests(ALL_PASS(), 0);
    await project.must("green", "--bolt", BOLT);
    expect(project.state().phase).toBe("verifying");
  });
});

describe("verifier failure", () => {
  it("a failed role is recorded, decide escalates and a resumed decision can be re-evaluated", async () => {
    const project = new Project();
    await project.toVerifying();
    project.writeRoleReport("security", 1);
    project.writeRoleReport("functional", 1);
    await project.must(
      "ingest",
      "--bolt",
      BOLT,
      "--round",
      "1",
      "--failed-role",
      "edge-case",
    );
    await project.must("tally", "--bolt", BOLT, "--round", "1");
    const decided = await project.run("decide", "--bolt", BOLT);
    expect(decided.json["reasons"]).toEqual(["verifier-failure"]);
    expect(ledgerOf(project).rounds[0]).toMatchObject({
      roles: { "edge-case": "failed" },
      decision: "escalate",
    });
  });
});
