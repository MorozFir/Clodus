// EN: Tests of `aidlc-gate budget` (raise-loop-budget AC-1..4 and AC-6).
// RU: Тесты `aidlc-gate budget` (raise-loop-budget AC-1..4 и AC-6).
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import { PACKAGE_ROOT, cleanupTempDirs } from "../../shared/test-helpers.js";
import { checkSchema } from "../tests/test-helpers.js";
import { readLoopState, validateLoopState } from "./state.js";
import { PHASES, type LoopState } from "./types.js";
import { BOLT, makeState, NOW, Project, type GateRun } from "./test-helpers.js";

afterEach(cleanupTempDirs);

type Loose = Record<string, unknown>;

const BUDGET = ["budget", "--bolt", BOLT];
const OPEN_PHASES = PHASES.filter(
  (phase) => phase !== "complete" && phase !== "aborted",
);

// EN: Loop of a snapshot written before the single review round: round limits, no rule version, no fix passes.
// RU: Цикл снимка, записанного до единственного раунда проверки: лимиты раундов, без версии правила и проходов исправлений.
const LEGACY_LOOP = {
  max_rounds: 3,
  max_extra_rounds: 1,
  max_red_attempts: 3,
  max_green_attempts: 3,
  max_fix_attempts: 2,
  max_parallel_refuters: 4,
  refuter_votes: { default: 1, security_high: 3 },
};

// EN: Turns the snapshot of a freshly initialised project into the legacy shape; the budget applies only to it.
// RU: Переводит снимок только что инициализированного проекта в прежний вид; бюджет применяется только к нему.
function makeLegacy(project: Project): void {
  project.patchState((state) => {
    state.config = {
      ...state.config,
      loop: structuredClone(LEGACY_LOOP),
    };
    const raw = state as unknown as Loose;
    delete raw["fix_passes_used"];
    raw["extra_rounds_used"] = 0;
  });
}

async function started(): Promise<Project> {
  const project = new Project();
  await project.must("init", "--bolt", BOLT);
  makeLegacy(project);
  return project;
}

function loose(project: Project): Loose {
  return project.state() as unknown as Loose;
}

// EN: A number the legacy snapshot must hold; a missing value fails the test.
// RU: Число, которое обязан хранить снимок прежнего вида; отсутствующее значение роняет тест.
function present(value: number | undefined, name: string): number {
  expect(value, name).toBeTypeOf("number");
  return value ?? Number.NaN;
}

function limitsOf(state: LoopState): { rounds: number; extra: number } {
  const { loop } = state.config;
  return {
    rounds: present(loop.max_rounds, "loop.max_rounds"),
    extra: present(loop.max_extra_rounds, "loop.max_extra_rounds"),
  };
}

function limits(project: Project): { rounds: number; extra: number } {
  return limitsOf(project.state());
}

function raise(
  project: Project,
  more: string[],
  reason = "needs one more pass",
  approver = "hana",
): Promise<GateRun> {
  return project.run(
    ...BUDGET,
    ...more,
    "--reason",
    reason,
    "--approved-by",
    approver,
  );
}

function output(run: GateRun): string {
  return `${run.stderr}\n${run.stdout}`;
}

function escalate(project: Project): void {
  project.patchState((state) => {
    state.phase = "awaiting-human";
    state.escalation = {
      kind: "decision",
      reasons: ["budget"],
      summary: "",
      at: NOW,
      resume_phase: "deciding",
    };
  });
}

test("raise-loop-budget AC-1", async () => {
  const project = await started();
  for (const phase of OPEN_PHASES) {
    project.patchState((state) => {
      state.phase = phase;
      state.escalation =
        phase === "awaiting-human"
          ? {
              kind: "decision",
              reasons: ["budget"],
              summary: "",
              at: NOW,
              resume_phase: "deciding",
            }
          : null;
    });
    const before = project.state();
    const historyBefore = (loose(project)["budget_history"] ?? []) as Loose[];
    const run = await raise(project, ["--add-rounds", "1"]);
    expect(run.code, `${phase}: ${output(run)}`).toBe(0);
    const after = project.state();
    const old = limitsOf(before);
    expect(after.config.loop.max_rounds, phase).toBe(old.rounds + 1);
    expect(after.config.loop.max_extra_rounds, phase).toBe(old.extra);
    expect(after.phase, phase).toBe(phase);
    expect(after.escalation, phase).toEqual(before.escalation);
    expect(after.extra_rounds_used, phase).toBe(before.extra_rounds_used);
    expect(after.round, phase).toBe(before.round);
    const history = loose(project)["budget_history"] as Loose[];
    expect(history, phase).toHaveLength(historyBefore.length + 1);
    expect(history.at(-1), phase).toEqual({
      at: expect.any(String) as string,
      approved_by: "hana",
      reason: "needs one more pass",
      decided_by: "human",
      level: "unknown",
      rule: "human",
      max_rounds: { from: old.rounds, to: old.rounds + 1 },
      max_extra_rounds: { from: old.extra, to: old.extra },
    });
    expect(after.history.at(-1), phase).toMatchObject({
      event: "budget-raised",
    });
    expect(after.history.length, phase).toBe(before.history.length + 1);
  }
});

test("raise-loop-budget AC-1 both limits may grow in one call", async () => {
  const project = await started();
  const before = limits(project);
  const run = await raise(
    project,
    ["--add-rounds", "2", "--add-extra-rounds", "3"],
    "late review",
    "hana",
  );
  expect(run.code, output(run)).toBe(0);
  expect(limits(project)).toEqual({
    rounds: before.rounds + 2,
    extra: before.extra + 3,
  });
  const history = loose(project)["budget_history"] as Loose[];
  expect(history).toHaveLength(1);
  expect(history[0]).toMatchObject({
    approved_by: "hana",
    reason: "late review",
    max_rounds: { from: before.rounds, to: before.rounds + 2 },
    max_extra_rounds: { from: before.extra, to: before.extra + 3 },
  });
});

test("raise-loop-budget AC-2", async () => {
  const project = await started();
  escalate(project);
  project.patchState((state) => {
    state.extra_rounds_used = present(
      state.config.loop.max_extra_rounds,
      "loop.max_extra_rounds",
    );
  });
  const used = present(project.state().extra_rounds_used, "extra_rounds_used");
  const resume = ["resume", "--bolt", BOLT, "--extra-round", "--approved-by"];
  const refused = await project.run(...resume, "hana");
  expect(refused.code).toBe(2);
  expect(project.state().extra_rounds_used).toBe(used);

  const before = limits(project);
  const run = await raise(project, ["--add-extra-rounds", "2"]);
  expect(run.code, output(run)).toBe(0);
  expect(limits(project)).toEqual({
    rounds: before.rounds,
    extra: before.extra + 2,
  });
  // EN: The escalation stays: only a human `resume` clears it.
  // RU: Эскалация остается: ее снимает только `resume` человека.
  expect(project.state()).toMatchObject({
    phase: "awaiting-human",
    escalation: { kind: "decision" },
  });
  const history = loose(project)["budget_history"] as Loose[];
  expect(history.at(-1)).toMatchObject({
    max_rounds: { from: before.rounds, to: before.rounds },
    max_extra_rounds: { from: before.extra, to: before.extra + 2 },
  });

  const resumed = await project.run(...resume, "hana");
  expect(resumed.code, output(resumed)).toBe(0);
  expect(project.state()).toMatchObject({
    phase: "extending-tests",
    extra_rounds_used: used + 1,
    escalation: null,
  });
  // EN: The effective round limit stays max_rounds + extra_rounds_used.
  // RU: Эффективный предел раундов остается max_rounds + extra_rounds_used.
  expect(resumed.json["max_rounds"]).toBe(before.rounds + used + 1);
});

test("raise-loop-budget AC-3", async () => {
  const project = await started();
  const snapshot = (): string => readFileSync(project.paths.statePath, "utf8");
  const original = snapshot();
  const good = ["--reason", "r", "--approved-by", "hana"];
  const cases: { name: string; argv: string[]; mention: string }[] = [
    {
      name: "missing reason",
      argv: ["--add-rounds", "1", "--approved-by", "hana"],
      mention: "reason",
    },
    {
      name: "missing approver",
      argv: ["--add-rounds", "1", "--reason", "r"],
      mention: "approved-by",
    },
    {
      name: "blank reason",
      argv: ["--add-rounds", "1", "--reason", "  ", "--approved-by", "hana"],
      mention: "reason",
    },
    {
      name: "blank approver",
      argv: ["--add-rounds", "1", "--reason", "r", "--approved-by", " "],
      mention: "approved-by",
    },
    { name: "neither flag", argv: good, mention: "add-rounds" },
    ...["0", "-1", "1.5", "abc", "1e1", " "].flatMap((value) => [
      {
        name: `add-rounds ${value}`,
        argv: ["--add-rounds", value, ...good],
        mention: "add-rounds",
      },
      {
        name: `add-extra-rounds ${value}`,
        argv: ["--add-extra-rounds", value, ...good],
        mention: "add-extra-rounds",
      },
    ]),
    {
      name: "one valid and one zero value",
      argv: ["--add-rounds", "1", "--add-extra-rounds", "0", ...good],
      mention: "add-extra-rounds",
    },
  ];
  for (const item of cases) {
    const run = await project.run(...BUDGET, ...item.argv);
    expect(run.code, item.name).toBe(2);
    expect(output(run), item.name).toContain(item.mention);
    expect(snapshot(), item.name).toBe(original);
  }
  for (const phase of ["complete", "aborted"] as const) {
    project.patchState((state) => {
      state.phase = phase;
    });
    const frozen = snapshot();
    const run = await raise(project, ["--add-rounds", "1"]);
    expect(run.code, phase).toBe(2);
    expect(output(run), phase).toContain(phase);
    expect(snapshot(), phase).toBe(frozen);
  }
  // EN: Positive control: after the refusals the same command succeeds on unchanged limits.
  // RU: Положительный контроль: после отказов та же команда проходит на неизмененных лимитах.
  project.patchState((state) => {
    state.phase = "planning";
  });
  const before = limits(project);
  const ok = await raise(project, ["--add-rounds", "1"]);
  expect(ok.code, output(ok)).toBe(0);
  expect(limits(project).rounds).toBe(before.rounds + 1);
  expect(loose(project)["budget_history"]).toHaveLength(1);
});

test("raise-loop-budget AC-4", async () => {
  const project = await started();
  const before = limits(project);
  const first = await raise(project, ["--add-rounds", "1"], "first", "hana");
  expect(first.code, output(first)).toBe(0);
  const second = await raise(
    project,
    ["--add-extra-rounds", "2"],
    "second",
    "egor",
  );
  expect(second.code, output(second)).toBe(0);
  const expectedLimits = {
    max_rounds: before.rounds + 1,
    max_extra_rounds: before.extra + 2,
    extra_rounds_used: 0,
    effective_max_rounds: before.rounds + 1,
  };
  const expectedHistory = [
    {
      at: expect.any(String) as string,
      approved_by: "hana",
      reason: "first",
      decided_by: "human",
      level: "unknown",
      rule: "human",
      max_rounds: { from: before.rounds, to: before.rounds + 1 },
      max_extra_rounds: { from: before.extra, to: before.extra },
    },
    {
      at: expect.any(String) as string,
      approved_by: "egor",
      reason: "second",
      decided_by: "human",
      level: "unknown",
      rule: "human",
      max_rounds: { from: before.rounds + 1, to: before.rounds + 1 },
      max_extra_rounds: { from: before.extra, to: before.extra + 2 },
    },
  ];

  const status = await project.run("status", "--bolt", BOLT);
  expect(status.code, output(status)).toBe(0);
  expect(status.json["limits"]).toEqual(expectedLimits);
  expect(status.json["budget_history"]).toEqual(expectedHistory);
  expect(status.json["selected_for_fix"]).toEqual([]);

  const plain = await project.runPlain("status", "--bolt", BOLT);
  expect(plain.stdout).toContain("budget:");

  const report = await project.run("report", "--bolt", BOLT);
  expect(report.code, output(report)).toBe(0);
  const document = report.json["report"] as Loose;
  expect(document["limits"]).toEqual(expectedLimits);
  expect(document["budget_history"]).toEqual(expectedHistory);
  expect(document["selected_for_fix"]).toEqual([]);
});

test("raise-loop-budget AC-4 effective limit counts the extra rounds already used", async () => {
  const project = await started();
  project.patchState((state) => {
    state.extra_rounds_used = 1;
  });
  const before = limits(project);
  const run = await raise(project, ["--add-rounds", "1"]);
  expect(run.code, output(run)).toBe(0);
  const status = await project.run("status", "--bolt", BOLT);
  expect(status.json["limits"]).toEqual({
    max_rounds: before.rounds + 1,
    max_extra_rounds: before.extra,
    extra_rounds_used: 1,
    effective_max_rounds: before.rounds + 2,
  });
});

test("raise-loop-budget AC-6", async () => {
  const project = await started();
  // EN: A state written before this change has neither optional key.
  // RU: Состояние, записанное до этого изменения, не имеет ни одного из необязательных ключей.
  const old = makeState() as unknown as Loose;
  expect(old["budget_history"]).toBeUndefined();
  expect(validateLoopState(old)).toEqual([]);
  writeFileSync(project.paths.statePath, `${JSON.stringify(old, null, 2)}\n`);
  const loaded = (await readLoopState(
    project.paths.statePath,
  )) as unknown as Loose;
  expect(loaded["budget_history"]).toEqual([]);
  expect(loaded["selected_for_fix"]).toEqual([]);

  const status = await project.run("status", "--bolt", BOLT);
  expect(status.code, output(status)).toBe(0);
  expect(status.json["budget_history"]).toEqual([]);

  // EN: The first raise on an old state starts the history.
  // RU: Первое увеличение на старом состоянии начинает историю.
  const run = await raise(project, ["--add-rounds", "1"]);
  expect(run.code, output(run)).toBe(0);
  expect(loose(project)["budget_history"]).toHaveLength(1);
});

test("raise-loop-budget AC-6 validator and schema accept and check the optional keys", () => {
  const schema = JSON.parse(
    readFileSync(
      join(PACKAGE_ROOT, "src", "schema", "loop-state.schema.json"),
      "utf8",
    ),
  ) as Record<string, unknown>;
  const entry = {
    at: NOW,
    approved_by: "hana",
    reason: "r",
    max_rounds: { from: 3, to: 4 },
    max_extra_rounds: { from: 1, to: 1 },
  };
  const selected = {
    round: 2,
    findings: ["f-3b9c0d1e2a4f"],
    approved_by: "hana",
    at: NOW,
  };
  const base: LoopState = makeState();
  const full = {
    ...base,
    budget_history: [entry],
    selected_for_fix: [selected],
  };
  const empty = { ...base, budget_history: [], selected_for_fix: [] };
  for (const value of [base, empty, full]) {
    expect(validateLoopState(value)).toEqual([]);
    expect(checkSchema(schema, value)).toEqual([]);
  }
  const broken: [string, unknown][] = [
    ["history not an array", { ...base, budget_history: {} }],
    [
      "entry without reason",
      { ...base, budget_history: [{ ...entry, reason: undefined }] },
    ],
    [
      "entry with a string limit",
      { ...base, budget_history: [{ ...entry, max_rounds: "4" }] },
    ],
    [
      "selection without findings",
      { ...base, selected_for_fix: [{ ...selected, findings: undefined }] },
    ],
    [
      "selection with a numeric finding",
      { ...base, selected_for_fix: [{ ...selected, findings: [1] }] },
    ],
  ];
  for (const [name, value] of broken) {
    expect(validateLoopState(value).length, name).toBeGreaterThan(0);
  }
  // EN: The state is still strict about unknown keys.
  // RU: Состояние по-прежнему отвергает неизвестные ключи.
  expect(validateLoopState({ ...full, other: 1 }).length).toBeGreaterThan(0);
});
