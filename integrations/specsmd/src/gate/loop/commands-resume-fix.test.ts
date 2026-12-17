// EN: Tests of `resume --extra-round --fix` and of its effect on `decide` (fix-round-on-selected-findings AC-1..6).
// RU: Тесты `resume --extra-round --fix` и его влияния на `decide` (fix-round-on-selected-findings AC-1..6).
import { readFileSync, writeFileSync } from "node:fs";
import { afterEach, expect, test } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import type { Ledger, LedgerFinding } from "../ledger/types.js";
import { acFinding, BOLT, Project, type GateRun } from "./test-helpers.js";

afterEach(cleanupTempDirs);

type Loose = Record<string, unknown>;

const RESUME = ["resume", "--bolt", BOLT, "--extra-round"];

// EN: Loop of a snapshot written before the single review round: round limits, no rule version, no fix passes. The
// EN: extra round with `--fix` exists only for such a snapshot.
// RU: Цикл снимка, записанного до единственного раунда проверки: лимиты раундов, без версии правила и проходов
// RU: исправлений. Дополнительный раунд с `--fix` существует только для такого снимка.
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
    const raw = state as unknown as Loose;
    delete raw["fix_passes_used"];
    raw["extra_rounds_used"] = 0;
  });
}

// EN: A number the legacy snapshot must hold; a missing value fails the test.
// RU: Число, которое обязан хранить снимок прежнего вида; отсутствующее значение роняет тест.
function present(value: number | undefined, name: string): number {
  expect(value, name).toBeTypeOf("number");
  return value ?? Number.NaN;
}

function ledgerOf(project: Project): Ledger {
  const parsed: unknown = JSON.parse(
    readFileSync(project.paths.ledgerPath, "utf8"),
  );
  return parsed as Ledger;
}

function patchLedger(project: Project, change: (ledger: Ledger) => void): void {
  const ledger = ledgerOf(project);
  change(ledger);
  writeFileSync(
    project.paths.ledgerPath,
    `${JSON.stringify(ledger, null, 2)}\n`,
  );
}

function patchFinding(
  project: Project,
  id: string,
  change: (finding: LedgerFinding) => void,
): void {
  patchLedger(project, (ledger) => {
    const found = ledger.findings.find((finding) => finding.id === id);
    if (found === undefined) throw new Error(`finding ${id} is missing`);
    change(found);
  });
}

function output(run: GateRun): string {
  return `${run.stderr}\n${run.stdout}`;
}

function loose(project: Project): Loose {
  return project.state() as unknown as Loose;
}

function fix(
  project: Project,
  ids: string,
  approver = "hana",
): Promise<GateRun> {
  return project.run(...RESUME, "--fix", ids, "--approved-by", approver);
}

function raw(project: Project): { state: string; ledger: string } {
  return {
    state: readFileSync(project.paths.statePath, "utf8"),
    ledger: readFileSync(project.paths.ledgerPath, "utf8"),
  };
}

/**
 * EN: Round 1 with two open, confirmed, low-severity findings that are not load-bearing: decide returns done and the
 * EN: bolt waits in `reporting` with both findings still OPEN.
 * RU: Раунд 1 с двумя открытыми подтвержденными несущественными замечаниями низкой важности: decide возвращает done,
 * RU: болт ждет в `reporting`, оба замечания остаются OPEN.
 */
async function reporting(): Promise<{ project: Project; ids: string[] }> {
  const project = new Project();
  await project.toVerifying();
  makeLegacy(project);
  const body = (symbol: string) =>
    acFinding({
      category: "robustness",
      severity: "low",
      confidence: 0.5,
      title: `Weak handling in ${symbol}`,
      claim: `${symbol} does not handle the empty input`,
      location: {
        file: "src/x.ts",
        line_start: 1,
        line_end: 1,
        symbol,
        snippet: "export const x = 1;",
      },
    });
  project.writeAllRoles(1, { functional: [body("alpha"), body("beta")] });
  await project.must("ingest", "--bolt", BOLT, "--round", "1");
  const ids = ledgerOf(project)
    .findings.map((finding) => finding.id)
    .sort();
  for (const id of ids) {
    project.writeVerdict(1, id, { verdict: "confirm" });
  }
  await project.must("tally", "--bolt", BOLT, "--round", "1");
  const done = await project.run("decide", "--bolt", BOLT);
  expect(done.code, output(done)).toBe(0);
  expect(project.state().phase).toBe("reporting");
  expect(ids).toHaveLength(2);
  return { project, ids };
}

/**
 * EN: One load-bearing finding and a round limit of 1: decide escalates with reason budget.
 * RU: Одно несущее замечание и предел раундов 1: decide эскалирует по причине budget.
 */
async function escalated(): Promise<{ project: Project; id: string }> {
  const project = new Project();
  await project.toVerifying();
  makeLegacy(project);
  project.writeAllRoles(1, { functional: [acFinding()] });
  await project.must("ingest", "--bolt", BOLT, "--round", "1");
  const id = ledgerOf(project).findings[0]?.id ?? "";
  project.writeVerdict(1, id, { verdict: "confirm" });
  await project.must("tally", "--bolt", BOLT, "--round", "1");
  project.patchState((state) => {
    state.config = {
      ...state.config,
      loop: { ...structuredClone(LEGACY_LOOP), max_rounds: 1 },
    };
  });
  const run = await project.run("decide", "--bolt", BOLT);
  expect(run.code, output(run)).toBe(6);
  expect(project.state().phase).toBe("awaiting-human");
  return { project, id };
}

function markFixed(project: Project, id: string): void {
  patchFinding(project, id, (finding) => {
    finding.status = "FIXED";
    finding.load_bearing = false;
    finding.resolution = {
      kind: "fixed",
      round: 1,
      by: "gate",
      rationale: "",
      follow_up: "",
    };
  });
}

test("fix-round-on-selected-findings AC-1", async () => {
  // EN: After decide returned done.
  // RU: После решения done.
  const first = await reporting();
  const run = await fix(first.project, first.ids.join(","));
  expect(run.code, output(run)).toBe(0);
  expect(first.project.state()).toMatchObject({
    phase: "extending-tests",
    extra_rounds_used: 1,
    escalation: null,
  });
  expect(loose(first.project)["selected_for_fix"]).toEqual([
    {
      round: 2,
      findings: first.ids,
      approved_by: "hana",
      at: expect.any(String) as string,
    },
  ]);
  expect(first.project.state().history.at(-1)).toMatchObject({
    event: "resume",
    from: "reporting",
    to: "extending-tests",
  });

  // EN: After a decide escalation.
  // RU: После эскалации decide.
  const second = await escalated();
  const after = await fix(second.project, second.id, "egor");
  expect(after.code, output(after)).toBe(0);
  expect(second.project.state()).toMatchObject({
    phase: "extending-tests",
    extra_rounds_used: 1,
    escalation: null,
  });
  expect(loose(second.project)["selected_for_fix"]).toEqual([
    {
      round: 2,
      findings: [second.id],
      approved_by: "egor",
      at: expect.any(String) as string,
    },
  ]);
});

test("fix-round-on-selected-findings AC-1 the list is trimmed and deduplicated", async () => {
  const { project, ids } = await reporting();
  const [a, b] = ids as [string, string];
  const run = await fix(project, ` ${b} , ${a},${b} `);
  expect(run.code, output(run)).toBe(0);
  const selected = loose(project)["selected_for_fix"] as Loose[];
  expect(selected).toHaveLength(1);
  expect([...(selected[0]?.["findings"] as string[])].sort()).toEqual([a, b]);
});

test("fix-round-on-selected-findings AC-2", async () => {
  const { project, ids } = await reporting();
  const [open, closed] = ids as [string, string];
  const accepted = await project.run(
    "finding",
    "accept",
    "--bolt",
    BOLT,
    "--finding",
    closed,
    "--kind",
    "accepted",
    "--rationale",
    "known limitation",
    "--approved-by",
    "hana",
  );
  expect(accepted.code, output(accepted)).toBe(0);
  const unknown = "f-000000000000";
  const before = raw(project);
  const cases: { name: string; fix: string; named: string | null }[] = [
    { name: "unknown id", fix: unknown, named: unknown },
    { name: "closed id", fix: closed, named: closed },
    { name: "open then unknown", fix: `${open},${unknown}`, named: unknown },
    { name: "open then closed", fix: `${open},${closed}`, named: closed },
    {
      name: "first offending id is named",
      fix: `${unknown},${closed}`,
      named: unknown,
    },
    { name: "empty item", fix: `${open},,${open}`, named: null },
    { name: "blank list", fix: " ", named: null },
  ];
  for (const item of cases) {
    const run = await fix(project, item.fix);
    expect(run.code, item.name).toBe(2);
    if (item.named !== null) {
      expect(output(run), item.name).toContain(item.named);
    }
    expect(raw(project), item.name).toEqual(before);
  }
  // EN: `--fix` needs `--extra-round`.
  // RU: `--fix` требует `--extra-round`.
  const alone = await project.run(
    "resume",
    "--bolt",
    BOLT,
    "--fix",
    open,
    "--approved-by",
    "hana",
  );
  expect(alone.code).toBe(2);
  expect(raw(project)).toEqual(before);
  // EN: Positive control: the same call with an open id succeeds.
  // RU: Положительный контроль: тот же вызов с открытым id проходит.
  const ok = await fix(project, open);
  expect(ok.code, output(ok)).toBe(0);
  expect(project.state().extra_rounds_used).toBe(1);
});

test("fix-round-on-selected-findings AC-3", async () => {
  const { project, ids } = await reporting();
  const [a, b] = ids as [string, string];
  // EN: One selected finding is confirmed without being load-bearing, the other is unverified.
  // RU: Одно выбранное замечание подтверждено, но не несущее, другое не проверено.
  patchFinding(project, b, (finding) => {
    finding.verification.status = "unverified";
  });
  const run = await fix(project, `${a},${b}`);
  expect(run.code, output(run)).toBe(0);
  project.patchState((state) => {
    state.phase = "deciding";
  });
  const decision = await project.run("decide", "--bolt", BOLT);
  expect(decision.code, output(decision)).toBe(3);
  expect(decision.json).toMatchObject({
    decision: "fix",
    reasons: ["repro-required"],
    load_bearing: [],
    phase: "extending-tests",
  });
  expect([...(decision.json["repro_required"] as string[])].sort()).toEqual([
    a,
    b,
  ]);
  expect(project.state().phase).toBe("extending-tests");
});

test("fix-round-on-selected-findings AC-3 only the selected findings become work", async () => {
  const { project, ids } = await reporting();
  const [a] = ids as [string, string];
  const run = await fix(project, a);
  expect(run.code, output(run)).toBe(0);
  project.patchState((state) => {
    state.phase = "deciding";
  });
  const decision = await project.run("decide", "--bolt", BOLT);
  expect(decision.code, output(decision)).toBe(3);
  expect(decision.json["repro_required"]).toEqual([a]);
});

test("fix-round-on-selected-findings AC-3 a selected finding with a linked repro test is load-bearing", async () => {
  const { project, ids } = await reporting();
  const [a] = ids as [string, string];
  const run = await fix(project, a);
  expect(run.code, output(run)).toBe(0);
  patchFinding(project, a, (finding) => {
    finding.repro_tests = ["src/x.test.ts::repro for finding"];
  });
  project.patchState((state) => {
    state.phase = "deciding";
  });
  const decision = await project.run("decide", "--bolt", BOLT);
  expect(decision.code, output(decision)).toBe(3);
  expect(decision.json["load_bearing"]).toEqual([a]);
  expect(decision.json["repro_required"]).toEqual([]);
});

test("fix-round-on-selected-findings AC-3 a not-reproduced selection is not work", async () => {
  const { project, ids } = await reporting();
  const [a, b] = ids as [string, string];
  const run = await fix(project, `${a},${b}`);
  expect(run.code, output(run)).toBe(0);
  patchFinding(project, a, (finding) => {
    finding.verification.status = "not-reproduced";
    finding.advisory = true;
  });
  patchFinding(project, b, (finding) => {
    finding.report.origin = "predates_change";
  });
  project.patchState((state) => {
    state.phase = "deciding";
  });
  const decision = await project.run("decide", "--bolt", BOLT);
  expect(decision.code, output(decision)).toBe(0);
  expect(decision.json).toMatchObject({ decision: "done", reasons: ["clean"] });
});

test("fix-round-on-selected-findings AC-4", async () => {
  const { project, ids } = await reporting();
  const [fixed, kept] = ids as [string, string];
  const run = await fix(project, ids.join(","));
  expect(run.code, output(run)).toBe(0);
  // EN: One finding is fixed by the gate, the other is accepted by a human.
  // RU: Одно замечание исправлено воротами, другое принято человеком.
  markFixed(project, fixed);
  project.patchState((state) => {
    state.phase = "reporting";
  });
  const accepted = await project.run(
    "finding",
    "accept",
    "--bolt",
    BOLT,
    "--finding",
    kept,
    "--kind",
    "accepted",
    "--rationale",
    "known limitation",
    "--approved-by",
    "hana",
  );
  expect(accepted.code, output(accepted)).toBe(0);
  project.patchState((state) => {
    state.phase = "deciding";
  });
  const decision = await project.run("decide", "--bolt", BOLT);
  expect(decision.code, output(decision)).toBe(0);
  expect(decision.json).toMatchObject({
    decision: "done",
    reasons: ["clean"],
    repro_required: [],
    load_bearing: [],
    phase: "reporting",
  });
});

test("fix-round-on-selected-findings AC-5", async () => {
  const { project, ids } = await reporting();
  const [a] = ids as [string, string];
  project.patchState((state) => {
    state.extra_rounds_used = present(
      state.config.loop.max_extra_rounds,
      "loop.max_extra_rounds",
    );
  });
  const before = raw(project);
  const refused = await fix(project, a);
  expect(refused.code).toBe(2);
  expect(output(refused)).toContain("no extra round left");
  expect(output(refused)).toContain("aidlc-gate budget");
  expect(output(refused)).toContain(`--bolt ${BOLT}`);
  expect(output(refused)).toContain("--add-extra-rounds");
  expect(raw(project)).toEqual(before);

  // EN: Without `--fix` the message is the one that existed before.
  // RU: Без `--fix` сообщение прежнее.
  const used = present(project.state().extra_rounds_used, "extra_rounds_used");
  const plain = await project.run(...RESUME, "--approved-by", "hana");
  expect(plain.code).toBe(2);
  expect(output(plain)).toContain(
    `no extra round left: ${String(used)} of ${String(used)} used`,
  );
  expect(output(plain)).not.toContain("aidlc-gate budget");
  expect(raw(project)).toEqual(before);

  // EN: After the budget is raised the same call succeeds.
  // RU: После увеличения бюджета тот же вызов проходит.
  const raised = await project.run(
    "budget",
    "--bolt",
    BOLT,
    "--add-extra-rounds",
    "1",
    "--reason",
    "one more fix round",
    "--approved-by",
    "hana",
  );
  expect(raised.code, output(raised)).toBe(0);
  const ok = await fix(project, a);
  expect(ok.code, output(ok)).toBe(0);
  expect(project.state()).toMatchObject({
    phase: "extending-tests",
    extra_rounds_used: used + 1,
  });
});

test("fix-round-on-selected-findings AC-6", async () => {
  const { project } = await reporting();
  const run = await project.run(...RESUME, "--approved-by", "hana");
  expect(run.code, output(run)).toBe(0);
  expect(project.state()).toMatchObject({
    phase: "extending-tests",
    extra_rounds_used: 1,
    escalation: null,
  });
  expect(project.state().history.at(-1)).toMatchObject({
    event: "resume",
    detail: "extra round 1 granted by hana",
  });
  expect(run.json).toMatchObject({ phase: "extending-tests", max_rounds: 4 });
  // EN: No selection is recorded when `--fix` is absent.
  // RU: Без `--fix` выбор не записывается.
  expect(loose(project)["selected_for_fix"] ?? []).toEqual([]);
  const status = await project.run("status", "--bolt", BOLT);
  expect(status.json["selected_for_fix"]).toEqual([]);
});
