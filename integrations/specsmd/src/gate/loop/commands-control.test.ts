// EN: Tests of decide, escalate, resume, finding accept and abort (decide-termination AC-1..7, edge cases).
// RU: Тесты decide, escalate, resume, finding accept и abort (decide-termination AC-1..7, граничные случаи).
import { readFileSync, writeFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import type { Ledger } from "../ledger/types.js";
import { addConflict, emptyConflicts, writeConflicts } from "./conflicts.js";
import { acFinding, BOLT, NOW, Project } from "./test-helpers.js";
import type { LoopState } from "./types.js";

afterEach(cleanupTempDirs);

const V = `memory-bank/bolts/${BOLT}/verification`;

type Loose = Record<string, unknown>;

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

// EN: Turns the snapshot of a running project into the legacy shape; the termination table below applies only to it.
// RU: Переводит снимок запущенного проекта в прежний вид; таблица завершения ниже применяется только к нему.
function makeLegacy(project: Project): void {
  project.patchState((state) => {
    state.config = { ...state.config, loop: structuredClone(LEGACY_LOOP) };
    const raw = state as unknown as Loose;
    delete raw["fix_passes_used"];
    raw["extra_rounds_used"] = 0;
  });
}

// EN: Sets `loop.max_rounds` of a legacy snapshot.
// RU: Задает `loop.max_rounds` снимка прежнего вида.
function setMaxRounds(state: LoopState, value: number): void {
  state.config = {
    ...state.config,
    loop: {
      ...(state.config.loop as unknown as Loose),
      max_rounds: value,
    } as unknown as LoopState["config"]["loop"],
  };
}

function ledgerOf(project: Project): Ledger {
  return project.readJson(`${V}/findings.json`) as unknown as Ledger;
}

function patchLedger(project: Project, change: (ledger: Ledger) => void): void {
  const ledger = ledgerOf(project);
  change(ledger);
  writeFileSync(
    project.paths.ledgerPath,
    `${JSON.stringify(ledger, null, 2)}\n`,
  );
}

/**
 * EN: Drives a project through round 1 up to `deciding` with the given verdict for one functional finding.
 * RU: Проводит проект через раунд 1 до `deciding` с заданным вердиктом для одного функционального замечания.
 */
async function deciding(
  options: {
    project?: Project;
    verdict?: "confirm" | "unverified" | "none";
    severity?: "medium" | "critical";
  } = {},
): Promise<{ project: Project; id: string }> {
  const project = options.project ?? new Project();
  await project.toVerifying();
  makeLegacy(project);
  const verdict = options.verdict ?? "none";
  if (verdict === "none") {
    project.writeAllRoles(1);
  } else {
    project.writeAllRoles(1, {
      functional: [acFinding({ severity: options.severity ?? "medium" })],
    });
  }
  await project.must("ingest", "--bolt", BOLT, "--round", "1");
  let id = "";
  if (verdict !== "none") {
    id = ledgerOf(project).findings[0]?.id ?? "";
    project.writeVerdict(1, id, { verdict });
  }
  await project.must("tally", "--bolt", BOLT, "--round", "1");
  return { project, id };
}

describe("decide", () => {
  it("done with reason clean (exit 0) moves to reporting and records the decision (AC-1)", async () => {
    const { project } = await deciding();
    const result = await project.run("decide", "--bolt", BOLT);
    expect(result.code).toBe(0);
    expect(result.json).toMatchObject({
      command: "decide",
      decision: "done",
      reasons: ["clean"],
      phase: "reporting",
    });
    expect(project.state().phase).toBe("reporting");
    expect(ledgerOf(project).rounds[0]).toMatchObject({
      decision: "done",
      reasons: ["clean"],
      load_bearing_open: 0,
    });
    expect(project.state().round_stats).toEqual([
      {
        round: 1,
        load_bearing: 0,
        repro_required: 0,
        decision: "done",
        reasons: ["clean"],
      },
    ]);
  });

  it("fix with exit 3 moves to extending-tests and prepares the next round (AC-2)", async () => {
    const { project, id } = await deciding({ verdict: "confirm" });
    const result = await project.run("decide", "--bolt", BOLT);
    expect(result.code).toBe(3);
    expect(result.json).toMatchObject({
      decision: "fix",
      reasons: ["open-load-bearing"],
      phase: "extending-tests",
      round: 1,
      next_round: 2,
      load_bearing: [id],
      repro_required: [],
      epoch: 2,
      next: `aidlc-gate red --bolt ${BOLT} --findings`,
    });
    expect(project.state().phase).toBe("extending-tests");
  });

  it("escalates with reason budget (exit 6) and phase awaiting-human (AC-3)", async () => {
    const { project } = await deciding({ verdict: "confirm" });
    project.patchState((state) => {
      setMaxRounds(state, 1);
    });
    const result = await project.run("decide", "--bolt", BOLT);
    expect(result.code).toBe(6);
    expect(result.json).toMatchObject({
      decision: "escalate",
      reasons: ["budget"],
      phase: "awaiting-human",
    });
    expect(project.state()).toMatchObject({
      phase: "awaiting-human",
      escalation: {
        kind: "decision",
        reasons: ["budget"],
        resume_phase: "deciding",
      },
    });
  });

  it("escalates with reason no-progress when |W(2)| >= |W(1)| (AC-4)", async () => {
    const { project } = await deciding({ verdict: "confirm" });
    patchLedger(project, (ledger) => {
      const round = ledger.rounds[0];
      if (round !== undefined) round.round = 2;
    });
    project.patchState((state) => {
      state.round = 2;
      state.round_stats = [
        {
          round: 1,
          load_bearing: 1,
          repro_required: 0,
          decision: "fix",
          reasons: ["open-load-bearing"],
        },
      ];
    });
    const result = await project.run("decide", "--bolt", BOLT);
    expect(result.code).toBe(6);
    expect(result.json["reasons"]).toEqual(["no-progress"]);
  });

  it("a finding whose fix attempts reached the limit escalates with no-progress", async () => {
    const { project } = await deciding({ verdict: "confirm" });
    patchLedger(project, (ledger) => {
      const finding = ledger.findings[0];
      if (finding !== undefined) finding.fix_attempts = 2;
    });
    const result = await project.run("decide", "--bolt", BOLT);
    expect(result.json["reasons"]).toEqual(["no-progress"]);
  });

  it("escalates with reason oscillation even though fix would be allowed (AC-5)", async () => {
    const { project } = await deciding({ verdict: "confirm" });
    patchLedger(project, (ledger) => {
      const round = ledger.rounds[0];
      if (round !== undefined) round.oscillation = ["f-aaaaaaaaaaaa-r1"];
    });
    const result = await project.run("decide", "--bolt", BOLT);
    expect(result.code).toBe(6);
    expect(result.json["reasons"]).toEqual(["oscillation"]);
  });

  it("escalates with verifier-failure even when the load-bearing set is empty (edge case)", async () => {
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
    const result = await project.run("decide", "--bolt", BOLT);
    expect(result.code).toBe(6);
    expect(result.json["reasons"]).toEqual(["verifier-failure"]);
  });

  it("escalates with decision-needed for an open needs_decision finding (edge case)", async () => {
    const { project } = await deciding({
      verdict: "unverified",
      severity: "critical",
    });
    expect(ledgerOf(project).findings[0]?.needs_decision).toBe(true);
    const result = await project.run("decide", "--bolt", BOLT);
    expect(result.code).toBe(6);
    expect(result.json["reasons"]).toEqual(["decision-needed"]);
  });

  it("an open conflict escalates with reason conflict, and decide in awaiting-human only evaluates (AC-4 of the conflict story)", async () => {
    const { project } = await deciding({ verdict: "confirm" });
    await writeConflicts(
      project.paths.conflictsPath,
      addConflict(emptyConflicts(BOLT), {
        test: "src/x.test.ts::splits by heading",
        ref: "s#AC-1",
        reason: "r",
        now: NOW,
      }).file,
    );
    const first = await project.run("decide", "--bolt", BOLT);
    expect(first.code).toBe(6);
    expect(first.json["reasons"]).toEqual(["conflict"]);
    const before = project.state();
    const again = await project.run("decide", "--bolt", BOLT);
    expect(again.code).toBe(6);
    expect(again.json["reasons"]).toEqual(["conflict"]);
    expect(project.state()).toEqual(before);
  });

  it("routes an unverified medium finding to the fix loop as repro-required (coordinator note 1)", async () => {
    const { project, id } = await deciding({ verdict: "unverified" });
    const finding = ledgerOf(project).findings[0];
    expect(finding?.verification.status).toBe("unverified");
    expect(finding?.load_bearing).toBe(false);
    const result = await project.run("decide", "--bolt", BOLT);
    expect(result.code).toBe(3);
    expect(result.json).toMatchObject({
      decision: "fix",
      reasons: ["repro-required"],
      load_bearing: [],
      repro_required: [id],
      phase: "extending-tests",
    });
    expect(project.state().round_stats[0]).toMatchObject({
      load_bearing: 0,
      repro_required: 1,
    });
  });

  it("is refused outside deciding and awaiting-human", async () => {
    const project = new Project();
    await project.toVerifying();
    expect((await project.run("decide", "--bolt", BOLT)).code).toBe(2);
  });
});

describe("resume (AC-6)", () => {
  async function budgetEscalated(): Promise<Project> {
    const { project } = await deciding({ verdict: "confirm" });
    project.patchState((state) => {
      setMaxRounds(state, 1);
    });
    await project.run("decide", "--bolt", BOLT);
    return project;
  }

  it("--extra-round raises the round limit by one and returns to extending-tests", async () => {
    const project = await budgetEscalated();
    const result = await project.run(
      "resume",
      "--bolt",
      BOLT,
      "--extra-round",
      "--approved-by",
      "hana",
    );
    expect(result.code).toBe(0);
    const state = project.state();
    expect(state).toMatchObject({
      phase: "extending-tests",
      extra_rounds_used: 1,
      escalation: null,
    });
    expect(state.history.at(-1)).toMatchObject({
      event: "resume",
      detail: expect.stringContaining("hana") as string,
    });
    expect(result.json).toMatchObject({
      phase: "extending-tests",
      max_rounds: 2,
    });
  });

  it("--extra-round exits 2 when max_extra_rounds is used up (edge case)", async () => {
    const project = await budgetEscalated();
    await project.must(
      "resume",
      "--bolt",
      BOLT,
      "--extra-round",
      "--approved-by",
      "hana",
    );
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
    const result = await project.run(
      "resume",
      "--bolt",
      BOLT,
      "--extra-round",
      "--approved-by",
      "hana",
    );
    expect(result.code).toBe(2);
    expect(project.state().extra_rounds_used).toBe(1);
  });

  it("--extra-round is allowed from reporting for 'fix now' dispositions", async () => {
    const { project } = await deciding();
    await project.must("decide", "--bolt", BOLT);
    const result = await project.run(
      "resume",
      "--bolt",
      BOLT,
      "--extra-round",
      "--approved-by",
      "hana",
    );
    expect(result.code).toBe(0);
    expect(project.state()).toMatchObject({
      phase: "extending-tests",
      extra_rounds_used: 1,
    });
  });

  it("without a flag continues in the recorded phase, so a decision can be evaluated again", async () => {
    const { project, id } = await deciding({
      verdict: "unverified",
      severity: "critical",
    });
    await project.run("decide", "--bolt", BOLT);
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
      "risk owned by the owner",
      "--approved-by",
      "hana",
      "--force-critical",
    );
    const resumed = await project.run(
      "resume",
      "--bolt",
      BOLT,
      "--approved-by",
      "hana",
    );
    expect(resumed.code).toBe(0);
    expect(project.state().phase).toBe("deciding");
    const decision = await project.run("decide", "--bolt", BOLT);
    expect(decision.code).toBe(0);
    expect(decision.json["decision"]).toBe("done");
  });

  it("resets the attempt counter of an exhausted gate", async () => {
    const project = new Project({ loop: { max_red_attempts: 1 } });
    await project.must("init", "--bolt", BOLT);
    project.patchState((state) => {
      state.phase = "awaiting-human";
      state.attempts = { "red-0": 1 };
      state.escalation = {
        kind: "attempts",
        reasons: ["red-attempts"],
        summary: "",
        at: NOW,
        resume_phase: "test-authoring",
        counter: "red-0",
      };
    });
    await project.must("resume", "--bolt", BOLT, "--approved-by", "hana");
    expect(project.state()).toMatchObject({
      phase: "test-authoring",
      attempts: {},
    });
  });

  it("is refused in other phases, with a blank approver, after a non-decision escalation with --extra-round, and with an open conflict", async () => {
    const project = new Project();
    await project.must("init", "--bolt", BOLT);
    expect(
      (await project.run("resume", "--bolt", BOLT, "--approved-by", "hana"))
        .code,
    ).toBe(2);
    project.patchState((state) => {
      state.phase = "awaiting-human";
      state.escalation = {
        kind: "tamper",
        reasons: ["tamper"],
        summary: "",
        at: NOW,
        resume_phase: "implementing",
      };
    });
    expect(
      (await project.run("resume", "--bolt", BOLT, "--approved-by", " ")).code,
    ).toBe(2);
    expect(
      (
        await project.run(
          "resume",
          "--bolt",
          BOLT,
          "--extra-round",
          "--approved-by",
          "hana",
        )
      ).code,
    ).toBe(2);
    await writeConflicts(
      project.paths.conflictsPath,
      addConflict(emptyConflicts(BOLT), {
        test: "src/x.test.ts::a",
        ref: "s#AC-1",
        reason: "r",
        now: NOW,
      }).file,
    );
    expect(
      (await project.run("resume", "--bolt", BOLT, "--approved-by", "hana"))
        .code,
    ).toBe(2);
  });
});

describe("finding accept (AC-7)", () => {
  async function waiting(
    severity: "medium" | "critical" = "medium",
  ): Promise<{ project: Project; id: string }> {
    const made = await deciding({ verdict: "confirm", severity });
    await made.project.run("decide", "--bolt", BOLT);
    made.project.patchState((state) => {
      state.phase = "awaiting-human";
      state.escalation = {
        kind: "decision",
        reasons: ["budget"],
        summary: "",
        at: NOW,
        resume_phase: "deciding",
      };
    });
    return made;
  }

  const accept = (project: Project, id: string, ...extra: string[]) =>
    project.run(
      "finding",
      "accept",
      "--bolt",
      BOLT,
      "--finding",
      id,
      "--kind",
      "accepted",
      "--rationale",
      "tolerated for this release",
      "--approved-by",
      "hana",
      ...extra,
    );

  it("marks the finding ACCEPTED with the approver and the rationale", async () => {
    const { project, id } = await waiting();
    const result = await accept(project, id);
    expect(result.code).toBe(0);
    const finding = ledgerOf(project).findings.find((f) => f.id === id);
    expect(finding).toMatchObject({
      status: "ACCEPTED",
      resolution: {
        kind: "accepted",
        by: "hana",
        rationale: "tolerated for this release",
      },
    });
    expect(project.state().history.at(-1)).toMatchObject({
      event: "finding-accept",
      detail: expect.stringContaining(id) as string,
    });
  });

  it("deferred needs a follow-up", async () => {
    const { project, id } = await waiting();
    const missing = await project.run(
      "finding",
      "accept",
      "--bolt",
      BOLT,
      "--finding",
      id,
      "--kind",
      "deferred",
      "--rationale",
      "later",
      "--approved-by",
      "hana",
    );
    expect(missing.code).toBe(2);
    const ok = await project.run(
      "finding",
      "accept",
      "--bolt",
      BOLT,
      "--finding",
      id,
      "--kind",
      "deferred",
      "--rationale",
      "later",
      "--approved-by",
      "hana",
      "--follow-up",
      "ticket 42",
    );
    expect(ok.code).toBe(0);
    expect(
      ledgerOf(project).findings.find((f) => f.id === id)?.resolution,
    ).toMatchObject({
      kind: "deferred",
      follow_up: "ticket 42",
    });
  });

  it("is allowed in reporting and refused in an automatic phase", async () => {
    const { project, id } = await waiting();
    project.patchState((state) => {
      state.phase = "reporting";
      state.escalation = null;
    });
    expect((await accept(project, id)).code).toBe(0);
    const other = await deciding({ verdict: "confirm" });
    expect((await accept(other.project, other.id)).code).toBe(2);
  });

  it("rejects an unknown finding, a blank rationale and a critical finding without --force-critical", async () => {
    const { project, id } = await waiting();
    expect((await accept(project, "f-000000000000")).code).toBe(2);
    const blank = await project.run(
      "finding",
      "accept",
      "--bolt",
      BOLT,
      "--finding",
      id,
      "--kind",
      "accepted",
      "--rationale",
      " ",
      "--approved-by",
      "hana",
    );
    expect(blank.code).toBe(2);
    const critical = await waiting("critical");
    expect((await accept(critical.project, critical.id)).code).toBe(2);
    expect(
      (await accept(critical.project, critical.id, "--force-critical")).code,
    ).toBe(0);
  });

  it("a terminal finding cannot be accepted again", async () => {
    const { project, id } = await waiting();
    await accept(project, id);
    expect((await accept(project, id)).code).toBe(2);
  });
});

describe("escalate and abort", () => {
  it("escalate hands the loop to a human from an automatic phase and records the reason", async () => {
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
    const result = await project.run(
      "escalate",
      "--bolt",
      BOLT,
      "--reason",
      "needs a product decision",
    );
    expect(result.code).toBe(0);
    expect(project.state()).toMatchObject({
      phase: "awaiting-human",
      escalation: {
        kind: "manual",
        summary: "needs a product decision",
        resume_phase: "implementing",
      },
    });
    expect(
      (await project.run("escalate", "--bolt", BOLT, "--reason", "again")).code,
    ).toBe(2);
    expect(
      (await project.run("escalate", "--bolt", BOLT, "--reason", " ")).code,
    ).toBe(2);
  });

  it("abort stops the bolt, marks bolt.md blocked and points to bolt-replan", async () => {
    const project = new Project();
    await project.must("init", "--bolt", BOLT);
    const result = await project.run(
      "abort",
      "--bolt",
      BOLT,
      "--reason",
      "scope changed",
      "--approved-by",
      "hana",
    );
    expect(result.code).toBe(0);
    expect(project.state()).toMatchObject({
      phase: "aborted",
      abort: { reason: "scope changed", approved_by: "hana" },
    });
    expect(readFileSync(project.paths.boltFile, "utf8")).toMatch(
      /status: blocked/,
    );
    expect(readFileSync(project.paths.boltFile, "utf8")).toContain(
      "type: tdd-verified-construction-bolt",
    );
    expect(String(result.json["next"])).toContain("bolt-replan");
    expect(
      (
        await project.run(
          "abort",
          "--bolt",
          BOLT,
          "--reason",
          "x",
          "--approved-by",
          "hana",
        )
      ).code,
    ).toBe(2);
  });

  it("abort needs a reason and an approver", async () => {
    const project = new Project();
    await project.must("init", "--bolt", BOLT);
    expect(
      (
        await project.run(
          "abort",
          "--bolt",
          BOLT,
          "--reason",
          " ",
          "--approved-by",
          "hana",
        )
      ).code,
    ).toBe(2);
    expect(
      (
        await project.run(
          "abort",
          "--bolt",
          BOLT,
          "--reason",
          "r",
          "--approved-by",
          " ",
        )
      ).code,
    ).toBe(2);
  });
});
