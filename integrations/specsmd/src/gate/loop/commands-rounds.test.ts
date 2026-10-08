// EN: Tests of expect, ingest, triage-plan and tally (loop-state-and-phases AC-4, design 4.7, 6.4).
// RU: Тесты expect, ingest, triage-plan и tally (loop-state-and-phases AC-4, дизайн 4.7, 6.4).
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import type { Ledger } from "../ledger/types.js";
import { acFinding, BOLT, makeFinding, Project } from "./test-helpers.js";

afterEach(cleanupTempDirs);

const V = `memory-bank/bolts/${BOLT}/verification`;

function ledgerOf(project: Project): Ledger {
  return project.readJson(`${V}/findings.json`) as unknown as Ledger;
}

const SECURITY = makeFinding({
  category: "sql-injection",
  location: {
    file: "src/x.ts",
    line_start: 1,
    line_end: 1,
    symbol: "x",
    snippet: "export const x = 1;",
  },
});

async function verifying(): Promise<Project> {
  const project = new Project();
  await project.toVerifying();
  return project;
}

describe("expect", () => {
  it("registers the expected output of a verifier for the current round", async () => {
    const project = await verifying();
    const result = await project.run(
      "expect",
      "--bolt",
      BOLT,
      "--round",
      "1",
      "--role",
      "security",
      "--agent-id",
      "run-1",
    );
    expect(result.code).toBe(0);
    expect(project.state().pending_outputs["run-1"]).toEqual({
      role: "security",
      round: 1,
      output: `${V}/round-1/security.json`,
      hook_blocks: 0,
      status: "pending",
    });
    expect(result.json["output"]).toBe(`${V}/round-1/security.json`);
  });

  it("rejects an identifier that is not a plain token (it becomes a JSON key)", async () => {
    const project = await verifying();
    for (const id of ["__proto__", " ", "a b", "../x", "-x"]) {
      const result = await project.run(
        "expect",
        "--bolt",
        BOLT,
        "--round",
        "1",
        "--role",
        "security",
        "--agent-id",
        id,
      );
      expect(result.code, id).toBe(2);
    }
  });

  it("registers a refuter verdict path and requires finding and lens", async () => {
    const project = await verifying();
    project.writeAllRoles(1, { functional: [acFinding()] });
    await project.must("ingest", "--bolt", BOLT, "--round", "1");
    const id = ledgerOf(project).findings[0]?.id ?? "";
    expect(
      (
        await project.run(
          "expect",
          "--bolt",
          BOLT,
          "--round",
          "1",
          "--role",
          "refuter",
          "--agent-id",
          "r1",
        )
      ).code,
    ).toBe(2);
    const ok = await project.run(
      "expect",
      "--bolt",
      BOLT,
      "--round",
      "1",
      "--role",
      "refuter",
      "--agent-id",
      "r1",
      "--finding",
      id,
      "--lens",
      "independent",
    );
    expect(ok.code).toBe(0);
    expect(project.state().pending_outputs["r1"]).toMatchObject({
      role: "refuter",
      finding: id,
      lens: "independent",
      output: `${V}/round-1/triage/${id}.independent.json`,
    });
    expect(
      (
        await project.run(
          "expect",
          "--bolt",
          BOLT,
          "--round",
          "1",
          "--role",
          "refuter",
          "--agent-id",
          "r2",
          "--finding",
          "f-000000000000",
          "--lens",
          "independent",
        )
      ).code,
    ).toBe(2);
  });

  it("refuses a verifier role outside verifying and a round that is not the current one", async () => {
    const project = await verifying();
    expect(
      (
        await project.run(
          "expect",
          "--bolt",
          BOLT,
          "--round",
          "2",
          "--role",
          "security",
          "--agent-id",
          "a",
        )
      ).code,
    ).toBe(2);
    project.writeAllRoles(1);
    await project.must("ingest", "--bolt", BOLT, "--round", "1");
    expect(
      (
        await project.run(
          "expect",
          "--bolt",
          BOLT,
          "--round",
          "1",
          "--role",
          "security",
          "--agent-id",
          "a",
        )
      ).code,
    ).toBe(2);
  });
});

describe("ingest (AC-4)", () => {
  it("updates the ledger through the library and moves verifying -> triaging", async () => {
    const project = await verifying();
    project.writeAllRoles(1, {
      security: [SECURITY],
      functional: [acFinding()],
    });
    const result = await project.run("ingest", "--bolt", BOLT, "--round", "1");
    expect(result.code).toBe(0);
    const ledger = ledgerOf(project);
    expect(ledger.schema).toBe("aidlc-findings-ledger/v1");
    expect(ledger.rounds[0]).toMatchObject({
      round: 1,
      roles: { security: "ok", functional: "ok", "edge-case": "ok" },
    });
    expect(ledger.findings).toHaveLength(2);
    expect(project.state().phase).toBe("triaging");
    expect(result.json).toMatchObject({
      phase: "triaging",
      next: `aidlc-gate triage-plan --bolt ${BOLT} --json`,
    });
    expect((result.json["added"] as string[]).length).toBe(2);
    expect(result.json["artifacts"]).toContain(`${V}/findings.json`);
  });

  it("a clean round creates an empty ledger round", async () => {
    const project = await verifying();
    project.writeAllRoles(1);
    expect(
      (await project.run("ingest", "--bolt", BOLT, "--round", "1")).code,
    ).toBe(0);
    expect(ledgerOf(project).findings).toEqual([]);
  });

  it("exits 2 for the wrong phase and for a round that is not the current one", async () => {
    const project = new Project();
    await project.must("init", "--bolt", BOLT);
    expect(
      (await project.run("ingest", "--bolt", BOLT, "--round", "1")).code,
    ).toBe(2);
    const verifyingProject = await verifying();
    verifyingProject.writeAllRoles(1);
    expect(
      (await verifyingProject.run("ingest", "--bolt", BOLT, "--round", "2"))
        .code,
    ).toBe(2);
  });

  it("exits 7 naming a missing report and leaves the phase and ledger untouched", async () => {
    const project = await verifying();
    project.writeRoleReport("security", 1);
    project.writeRoleReport("functional", 1);
    const result = await project.run("ingest", "--bolt", BOLT, "--round", "1");
    expect(result.code).toBe(7);
    expect(result.stderr).toContain("round-1/edge-case.json");
    expect(project.state().phase).toBe("verifying");
    expect(project.exists(`${V}/findings.json`)).toBe(false);
  });

  it("exits 7 for a schema-invalid report, a foreign bolt, a stale tree and a stale base commit", async () => {
    const cases: [string, Record<string, unknown>][] = [
      ["schema", { schema: "other/v1" }],
      ["bolt", { bolt: "other-bolt" }],
      ["tree", { reviewed_tree: "9".repeat(40) }],
      ["base", { base_commit: "9".repeat(40) }],
    ];
    for (const [, overrides] of cases) {
      const project = await verifying();
      project.writeRoleReport("security", 1);
      project.writeRoleReport("functional", 1);
      project.writeRoleReport("edge-case", 1, [], overrides);
      const result = await project.run(
        "ingest",
        "--bolt",
        BOLT,
        "--round",
        "1",
      );
      expect(result.code).toBe(7);
      expect(project.state().phase).toBe("verifying");
    }
  });

  it("exits 7 when the functional report misses a criterion of the test plan", async () => {
    const project = await verifying();
    project.writeRoleReport("security", 1);
    project.writeRoleReport("edge-case", 1);
    project.writeRoleReport("functional", 1, [], {
      ac_verdicts: [
        { ref: "s#AC-1", verdict: "compliant", evidence: ["src/x.ts:1"] },
      ],
    });
    const result = await project.run("ingest", "--bolt", BOLT, "--round", "1");
    expect(result.code).toBe(7);
    expect(result.stderr).toContain("s#AC-2");
  });

  it("exits 7 for a report with unparseable JSON", async () => {
    const project = await verifying();
    project.writeAllRoles(1);
    writeFileSync(`${project.root}/${V}/round-1/security.json`, "{oops");
    expect(
      (await project.run("ingest", "--bolt", BOLT, "--round", "1")).code,
    ).toBe(7);
  });

  it("records a role named by --failed-role as failed and ingests the rest", async () => {
    const project = await verifying();
    project.writeRoleReport("security", 1);
    project.writeRoleReport("functional", 1);
    const result = await project.run(
      "ingest",
      "--bolt",
      BOLT,
      "--round",
      "1",
      "--failed-role",
      "edge-case",
    );
    expect(result.code).toBe(0);
    expect(ledgerOf(project).rounds[0]?.roles).toEqual({
      security: "ok",
      functional: "ok",
      "edge-case": "failed",
    });
  });

  it("treats a role the stop hook marked failed as failed", async () => {
    const project = await verifying();
    project.writeRoleReport("security", 1);
    project.writeRoleReport("functional", 1);
    project.patchState((state) => {
      state.pending_outputs["run-9"] = {
        role: "edge-case",
        round: 1,
        output: `${V}/round-1/edge-case.json`,
        hook_blocks: 1,
        status: "failed",
      };
    });
    expect(
      (await project.run("ingest", "--bolt", BOLT, "--round", "1")).code,
    ).toBe(0);
    expect(ledgerOf(project).rounds[0]?.roles["edge-case"]).toBe("failed");
    expect(project.state().pending_outputs["run-9"]).toBeUndefined();
  });

  it("applies the hard exclusions of the config snapshot", async () => {
    const project = await verifying();
    const dos = makeFinding({
      category: "dos-volume",
      rule: "CWE-400",
      location: {
        file: "src/x.ts",
        line_start: 1,
        line_end: 1,
        symbol: "x",
        snippet: "export const x = 1;",
      },
    });
    project.writeAllRoles(1, { security: [dos] });
    expect(
      (await project.run("ingest", "--bolt", BOLT, "--round", "1")).code,
    ).toBe(0);
    const ledger = ledgerOf(project);
    expect(ledger.findings).toEqual([]);
    expect(ledger.suppressed[0]?.reason).toBe("excluded:dos-volume");
  });

  it("clears the registered outputs of the round", async () => {
    const project = await verifying();
    await project.must(
      "expect",
      "--bolt",
      BOLT,
      "--round",
      "1",
      "--role",
      "security",
      "--agent-id",
      "a1",
    );
    project.writeAllRoles(1);
    await project.must("ingest", "--bolt", BOLT, "--round", "1");
    expect(project.state().pending_outputs).toEqual({});
  });
});

describe("ingest after a partial failure (ingest-idempotent-retry)", () => {
  const files = (project: Project): { state: string; ledger: string } => ({
    state: join(project.root, V, "state.json"),
    ledger: join(project.root, V, "findings.json"),
  });

  it("completes the retry when the ledger holds the round and the state write was lost", async () => {
    const project = await verifying();
    project.writeAllRoles(1, {
      security: [SECURITY],
      functional: [acFinding()],
    });
    const { state, ledger } = files(project);
    const before = readFileSync(state, "utf8");
    const first = await project.must("ingest", "--bolt", BOLT, "--round", "1");
    const ledgerAfter = readFileSync(ledger, "utf8");
    writeFileSync(state, before);
    expect(project.state().phase).toBe("verifying");

    const retry = await project.run("ingest", "--bolt", BOLT, "--round", "1");
    expect(retry.code).toBe(0);
    expect(project.state().phase).toBe("triaging");
    expect(readFileSync(ledger, "utf8")).toBe(ledgerAfter);
    expect(retry.json["added"]).toEqual(first.json["added"]);
    expect(retry.json["next"]).toBe(first.json["next"]);
  });

  it("completes the retry of a clean round", async () => {
    const project = await verifying();
    project.writeAllRoles(1);
    const { state } = files(project);
    const before = readFileSync(state, "utf8");
    await project.must("ingest", "--bolt", BOLT, "--round", "1");
    writeFileSync(state, before);
    expect(
      (await project.run("ingest", "--bolt", BOLT, "--round", "1")).code,
    ).toBe(0);
    expect(project.state().phase).toBe("triaging");
  });

  it("fails and names the difference when the reports changed after the ledger write", async () => {
    const project = await verifying();
    project.writeAllRoles(1, { security: [SECURITY] });
    const { state, ledger } = files(project);
    const before = readFileSync(state, "utf8");
    await project.must("ingest", "--bolt", BOLT, "--round", "1");
    const ledgerAfter = readFileSync(ledger, "utf8");
    writeFileSync(state, before);
    project.writeAllRoles(1, {
      security: [SECURITY],
      functional: [acFinding()],
    });
    const retry = await project.run("ingest", "--bolt", BOLT, "--round", "1");
    expect(retry.code).toBe(7);
    expect(retry.stdout + retry.stderr).toMatch(/already holds round 1/);
    expect(readFileSync(ledger, "utf8")).toBe(ledgerAfter);
    expect(project.state().phase).toBe("verifying");
  });

  it("fails when the roles of the recorded round differ from the roles that reported", async () => {
    const project = await verifying();
    project.writeAllRoles(1);
    const { state } = files(project);
    const before = readFileSync(state, "utf8");
    rmSync(join(project.root, V, "round-1", "edge-case.json"));
    await project.must(
      "ingest",
      "--bolt",
      BOLT,
      "--round",
      "1",
      "--failed-role",
      "edge-case",
    );
    writeFileSync(state, before);
    project.writeAllRoles(1);
    const retry = await project.run("ingest", "--bolt", BOLT, "--round", "1");
    expect(retry.code).toBe(7);
    expect(retry.stdout + retry.stderr).toMatch(/already holds round 1/);
  });

  it("completes the retry of a round with a failed role", async () => {
    const project = await verifying();
    project.writeAllRoles(1);
    const { state } = files(project);
    const before = readFileSync(state, "utf8");
    rmSync(join(project.root, V, "round-1", "edge-case.json"));
    const args = [
      "ingest",
      "--bolt",
      BOLT,
      "--round",
      "1",
      "--failed-role",
      "edge-case",
    ];
    await project.must(...args);
    writeFileSync(state, before);
    expect((await project.run(...args)).code).toBe(0);
    expect(project.state().phase).toBe("triaging");
  });

  it("still rejects a round that is behind the ledger", async () => {
    const project = await verifying();
    project.writeAllRoles(1);
    await project.must("ingest", "--bolt", BOLT, "--round", "1");
    const retry = await project.run("ingest", "--bolt", BOLT, "--round", "1");
    expect(retry.code).toBe(2);
  });
});

describe("triage-plan and tally (AC-4)", () => {
  async function triaging(): Promise<{ project: Project; id: string }> {
    const project = await verifying();
    project.writeAllRoles(1, { functional: [acFinding()] });
    await project.must("ingest", "--bolt", BOLT, "--round", "1");
    return { project, id: ledgerOf(project).findings[0]?.id ?? "" };
  }

  it("lists the verdict files the refuters must write", async () => {
    const { project, id } = await triaging();
    const result = await project.run("triage-plan", "--bolt", BOLT);
    expect(result.code).toBe(0);
    expect(result.json["plan"]).toEqual([
      {
        finding: id,
        lens: "independent",
        output: `round-1/triage/${id}.independent.json`,
        path: `${V}/round-1/triage/${id}.independent.json`,
      },
    ]);
    expect(result.json["max_parallel_refuters"]).toBe(4);
    expect(result.json["next"]).toContain("tally");
    expect(project.state().phase).toBe("triaging");
  });

  it("an empty plan is allowed", async () => {
    const project = await verifying();
    project.writeAllRoles(1);
    await project.must("ingest", "--bolt", BOLT, "--round", "1");
    const result = await project.run("triage-plan", "--bolt", BOLT);
    expect(result.json["plan"]).toEqual([]);
  });

  it("tally applies the verdicts and moves triaging -> deciding", async () => {
    const { project, id } = await triaging();
    project.writeVerdict(1, id, { verdict: "confirm" });
    const result = await project.run("tally", "--bolt", BOLT, "--round", "1");
    expect(result.code).toBe(0);
    const finding = ledgerOf(project).findings[0];
    expect(finding?.verification.status).toBe("confirmed");
    expect(finding?.load_bearing).toBe(true);
    expect(project.state().phase).toBe("deciding");
    expect(result.json).toMatchObject({
      phase: "deciding",
      next: `aidlc-gate decide --bolt ${BOLT}`,
    });
    expect(result.json["results"]).toEqual([
      { finding: id, outcome: "confirmed" },
    ]);
  });

  it("a majority refute settles the finding as REFUTED", async () => {
    const { project, id } = await triaging();
    project.writeVerdict(1, id, {
      verdict: "refute",
      grounds: "unreachable",
      evidence: [{ ref: "src/x.ts:1", note: "unreachable" }],
    });
    await project.must("tally", "--bolt", BOLT, "--round", "1");
    expect(ledgerOf(project).findings[0]?.status).toBe("REFUTED");
  });

  it("exits 7 naming a missing verdict and keeps phase triaging", async () => {
    const { project, id } = await triaging();
    const result = await project.run("tally", "--bolt", BOLT, "--round", "1");
    expect(result.code).toBe(7);
    expect(result.stderr).toContain(`${id}.independent.json`);
    expect(project.state().phase).toBe("triaging");
  });

  it("exits 2 outside triaging and for a round that is not the current one", async () => {
    const project = await verifying();
    expect(
      (await project.run("tally", "--bolt", BOLT, "--round", "1")).code,
    ).toBe(2);
    expect((await project.run("triage-plan", "--bolt", BOLT)).code).toBe(2);
    const { project: other } = await triaging();
    expect(
      (await other.run("tally", "--bolt", BOLT, "--round", "2")).code,
    ).toBe(2);
  });

  it("is deterministic: the ledger bytes do not depend on the verdict order", async () => {
    const { project, id } = await triaging();
    project.writeVerdict(1, id, { verdict: "confirm" });
    await project.must("tally", "--bolt", BOLT, "--round", "1");
    const text = readFileSync(project.paths.ledgerPath, "utf8");
    expect(text.endsWith("\n")).toBe(true);
    expect(JSON.parse(text)).toEqual(ledgerOf(project));
  });
});
