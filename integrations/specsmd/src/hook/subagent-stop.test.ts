import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { withLock } from "../shared/fs-atomic.js";
import { cleanupTempDirs, makeRepo } from "../shared/test-helpers.js";
import { Project, makeVerdict } from "../gate/loop/test-helpers.js";
import type { LoopState } from "../gate/loop/types.js";
import { subagentStop } from "./subagent-stop.js";
import {
  AGENT_TYPES,
  BOLT,
  input,
  makeEnv,
  makeHookRepo,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const OUT = (role: string): string =>
  `memory-bank/bolts/${BOLT}/verification/round-1/${role}.json`;

async function verifying(): Promise<Project> {
  const project = new Project();
  await project.toVerifying();
  return project;
}

async function expectRole(
  project: Project,
  role: string,
  agentId: string,
): Promise<void> {
  await project.must(
    "expect",
    "--bolt",
    BOLT,
    "--round",
    "1",
    "--role",
    role,
    "--agent-id",
    agentId,
  );
}

function stopCall(
  project: Project,
  type: keyof typeof AGENT_TYPES,
  agentId: string,
  extra: { stopHookActive?: boolean } = {},
) {
  return input({
    event: "SubagentStop",
    cwd: project.root,
    agentId,
    agentType: AGENT_TYPES[type],
    ...extra,
  });
}

function pending(
  project: Project,
  agentId: string,
): LoopState["pending_outputs"][string] | undefined {
  return project.state().pending_outputs[agentId];
}

describe("registered output (AC-1..AC-4)", () => {
  it("blocks with the expected path when the output file is missing (AC-1)", async () => {
    const project = await verifying();
    await expectRole(project, "functional", "a-1");
    const result = await subagentStop(
      stopCall(project, "functional", "a-1"),
      makeEnv(),
    );
    expect(result.kind).toBe("block");
    if (result.kind === "block") {
      expect(result.reason).toContain(OUT("functional"));
      expect(result.reason).toMatch(/missing/);
    }
    expect(pending(project, "a-1")).toMatchObject({
      hook_blocks: 1,
      status: "pending",
    });
  });

  it("blocks with the schema errors of the ledger validator for an invalid output (AC-2)", async () => {
    const project = await verifying();
    await expectRole(project, "security", "a-1");
    mkdirSync(dirname(join(project.root, OUT("security"))), {
      recursive: true,
    });
    writeFileSync(
      join(project.root, OUT("security")),
      JSON.stringify({
        schema: "aidlc-findings/v1",
        bolt: BOLT,
        round: 1,
        role: "security",
      }),
    );
    const result = await subagentStop(
      stopCall(project, "security", "a-1"),
      makeEnv(),
    );
    expect(result.kind).toBe("block");
    if (result.kind === "block") {
      expect(result.reason).toContain(OUT("security"));
      expect(result.reason).toMatch(/base_commit|findings|coverage/);
    }
    expect(pending(project, "a-1")?.hook_blocks).toBe(1);
  });

  it("blocks when the file is not JSON", async () => {
    const project = await verifying();
    await expectRole(project, "edge-case", "a-1");
    mkdirSync(dirname(join(project.root, OUT("edge-case"))), {
      recursive: true,
    });
    writeFileSync(join(project.root, OUT("edge-case")), "not json at all");
    const result = await subagentStop(
      stopCall(project, "edge-case", "a-1"),
      makeEnv(),
    );
    expect(result.kind).toBe("block");
  });

  it.each([
    ["tree", { reviewed_tree: "c".repeat(40) }, /reviewed_tree/],
    ["bolt", { bolt: "other-bolt" }, /bolt/],
    ["round", { round: 2 }, /round/],
    ["base commit", { base_commit: "d".repeat(40) }, /base_commit/],
  ])("blocks a report of another %s", async (_name, overrides, pattern) => {
    const project = await verifying();
    await expectRole(project, "security", "a-1");
    project.writeRoleReport("security", 1, [], overrides);
    const result = await subagentStop(
      stopCall(project, "security", "a-1"),
      makeEnv(),
    );
    expect(result.kind).toBe("block");
    if (result.kind === "block") expect(result.reason).toMatch(pattern);
  });

  it("requires one ac verdict per criterion of the bolt for the functional role", async () => {
    const project = await verifying();
    await expectRole(project, "functional", "a-1");
    project.writeRoleReport("functional", 1, [], { ac_verdicts: [] });
    const result = await subagentStop(
      stopCall(project, "functional", "a-1"),
      makeEnv(),
    );
    expect(result.kind).toBe("block");
    if (result.kind === "block")
      expect(result.reason).toMatch(/ac_verdicts|AC-1/);
  });

  it("allows the second stop that is still invalid and marks the role failed (AC-3)", async () => {
    const project = await verifying();
    await expectRole(project, "edge-case", "a-1");
    const first = await subagentStop(
      stopCall(project, "edge-case", "a-1"),
      makeEnv(),
    );
    expect(first.kind).toBe("block");
    const second = await subagentStop(
      stopCall(project, "edge-case", "a-1"),
      makeEnv(),
    );
    expect(second.kind).toBe("allow");
    expect(pending(project, "a-1")).toMatchObject({
      hook_blocks: 2,
      status: "failed",
    });
  });

  it("lets ingest continue with a role the hook marked failed", async () => {
    const project = await verifying();
    await expectRole(project, "edge-case", "a-1");
    await subagentStop(stopCall(project, "edge-case", "a-1"), makeEnv());
    await subagentStop(stopCall(project, "edge-case", "a-1"), makeEnv());
    project.writeRoleReport("security", 1);
    project.writeRoleReport("functional", 1);
    const ingested = await project.run(
      "ingest",
      "--bolt",
      BOLT,
      "--round",
      "1",
    );
    expect(ingested.code).toBe(0);
    expect(ingested.json["failed_roles"]).toEqual(["edge-case"]);
  });

  it("allows a valid output and leaves the state untouched (AC-4)", async () => {
    const project = await verifying();
    await expectRole(project, "security", "a-1");
    project.writeRoleReport("security", 1);
    const before = readFileSync(project.paths.statePath, "utf8");
    const result = await subagentStop(
      stopCall(project, "security", "a-1"),
      makeEnv(),
    );
    expect(result.kind).toBe("allow");
    expect(readFileSync(project.paths.statePath, "utf8")).toBe(before);
  });

  it("honors stop_hook_active: no second block, role marked failed", async () => {
    const project = await verifying();
    await expectRole(project, "security", "a-1");
    const result = await subagentStop(
      stopCall(project, "security", "a-1", { stopHookActive: true }),
      makeEnv(),
    );
    expect(result.kind).toBe("allow");
    expect(pending(project, "a-1")?.status).toBe("failed");
  });

  it("allows a valid output even when stop_hook_active is set", async () => {
    const project = await verifying();
    await expectRole(project, "security", "a-1");
    project.writeRoleReport("security", 1);
    const result = await subagentStop(
      stopCall(project, "security", "a-1", { stopHookActive: true }),
      makeEnv(),
    );
    expect(result.kind).toBe("allow");
    expect(pending(project, "a-1")?.status).toBe("pending");
  });

  it("tracks two parallel verifiers of the same role by their own agent ids", async () => {
    const project = await verifying();
    await expectRole(project, "security", "a-1");
    await expectRole(project, "security", "a-2");
    expect(
      (await subagentStop(stopCall(project, "security", "a-1"), makeEnv()))
        .kind,
    ).toBe("block");
    expect(
      (await subagentStop(stopCall(project, "security", "a-2"), makeEnv()))
        .kind,
    ).toBe("block");
    expect(
      (await subagentStop(stopCall(project, "security", "a-1"), makeEnv()))
        .kind,
    ).toBe("allow");
    expect(pending(project, "a-1")).toMatchObject({
      hook_blocks: 2,
      status: "failed",
    });
    expect(pending(project, "a-2")).toMatchObject({
      hook_blocks: 1,
      status: "pending",
    });
  });
});

describe("output derived from role and round (no expect)", () => {
  it("blocks, registers the run and fails it on the second stop", async () => {
    const project = await verifying();
    const first = await subagentStop(
      stopCall(project, "security", "a-9"),
      makeEnv(),
    );
    expect(first.kind).toBe("block");
    if (first.kind === "block") expect(first.reason).toContain(OUT("security"));
    expect(pending(project, "a-9")).toMatchObject({
      role: "security",
      round: 1,
      output: OUT("security"),
      hook_blocks: 1,
      status: "pending",
    });
    expect(
      (await subagentStop(stopCall(project, "security", "a-9"), makeEnv()))
        .kind,
    ).toBe("allow");
    expect(pending(project, "a-9")?.status).toBe("failed");
  });

  it("allows a valid derived output without registering anything", async () => {
    const project = await verifying();
    project.writeRoleReport("edge-case", 1);
    const before = readFileSync(project.paths.statePath, "utf8");
    expect(
      (await subagentStop(stopCall(project, "edge-case", "a-9"), makeEnv()))
        .kind,
    ).toBe("allow");
    expect(readFileSync(project.paths.statePath, "utf8")).toBe(before);
  });

  it("has no expectation outside the verifying phase", async () => {
    const root = makeHookRepo({ [BOLT]: { phase: "implementing" } });
    const call = input({
      cwd: root,
      agentId: "a-1",
      agentType: AGENT_TYPES.security,
    });
    expect((await subagentStop(call, makeEnv())).kind).toBe("allow");
  });
});

describe("refuter", () => {
  const FINDING = "f-0123456789ab";
  const VERDICT = `memory-bank/bolts/${BOLT}/verification/round-1/triage/${FINDING}.independent.json`;

  async function withEntry(): Promise<Project> {
    const project = await verifying();
    project.patchState((state) => {
      state.pending_outputs["r-1"] = {
        role: "refuter",
        round: 1,
        output: VERDICT,
        finding: FINDING,
        lens: "independent",
        hook_blocks: 0,
        status: "pending",
      };
    });
    return project;
  }

  it("blocks a missing verdict and allows a valid one", async () => {
    const project = await withEntry();
    const missing = await subagentStop(
      stopCall(project, "refuter", "r-1"),
      makeEnv(),
    );
    expect(missing.kind).toBe("block");
    mkdirSync(dirname(join(project.root, VERDICT)), { recursive: true });
    writeFileSync(
      join(project.root, VERDICT),
      JSON.stringify(
        makeVerdict({
          bolt: BOLT,
          round: 1,
          finding: FINDING,
          lens: "independent",
        }),
      ),
    );
    expect(
      (await subagentStop(stopCall(project, "refuter", "r-1"), makeEnv())).kind,
    ).toBe("allow");
  });

  it("blocks a verdict for another finding or lens than the registered one", async () => {
    const project = await withEntry();
    mkdirSync(dirname(join(project.root, VERDICT)), { recursive: true });
    writeFileSync(
      join(project.root, VERDICT),
      JSON.stringify(
        makeVerdict({
          bolt: BOLT,
          round: 1,
          finding: "f-aaaaaaaaaaaa",
          lens: "impact",
        }),
      ),
    );
    const result = await subagentStop(
      stopCall(project, "refuter", "r-1"),
      makeEnv(),
    );
    expect(result.kind).toBe("block");
    if (result.kind === "block") expect(result.reason).toMatch(/finding|lens/);
  });

  it("blocks an invalid verdict with the validator errors", async () => {
    const project = await withEntry();
    mkdirSync(dirname(join(project.root, VERDICT)), { recursive: true });
    writeFileSync(
      join(project.root, VERDICT),
      JSON.stringify({ schema: "aidlc-verdict/v1" }),
    );
    const result = await subagentStop(
      stopCall(project, "refuter", "r-1"),
      makeEnv(),
    );
    expect(result.kind).toBe("block");
  });

  it("allows a refuter that was not registered: its path cannot be derived", async () => {
    const project = await verifying();
    expect(
      (await subagentStop(stopCall(project, "refuter", "r-9"), makeEnv())).kind,
    ).toBe("allow");
  });
});

describe("other callers and states (AC-5)", () => {
  it.each(["author", "implementer"] as const)(
    "allows the worker role %s",
    async (type) => {
      const project = await verifying();
      await expectRole(project, "security", "a-1");
      const before = readFileSync(project.paths.statePath, "utf8");
      expect(
        (await subagentStop(stopCall(project, type, "a-1"), makeEnv())).kind,
      ).toBe("allow");
      expect(readFileSync(project.paths.statePath, "utf8")).toBe(before);
    },
  );

  it("allows an unknown or missing agent type", async () => {
    const project = await verifying();
    for (const agentType of [
      "something-else",
      undefined,
      "constructor",
      "__proto__",
    ]) {
      const call = input({
        cwd: project.root,
        agentId: "a-1",
        ...(agentType === undefined ? {} : { agentType }),
      });
      expect((await subagentStop(call, makeEnv())).kind).toBe("allow");
    }
  });

  it("allows when no bolt is active and creates no file", async () => {
    const root = makeRepo({});
    const call = input({
      cwd: root,
      agentId: "a-1",
      agentType: AGENT_TYPES.security,
    });
    expect((await subagentStop(call, makeEnv())).kind).toBe("allow");
    expect(() => readFileSync(join(root, "memory-bank"))).toThrow();
  });

  it("allows when the bolt is final", async () => {
    const root = makeHookRepo({ [BOLT]: { phase: "complete" } });
    const call = input({
      cwd: root,
      agentId: "a-1",
      agentType: AGENT_TYPES.security,
    });
    expect((await subagentStop(call, makeEnv())).kind).toBe("allow");
  });

  it("allows and logs when the state cannot be read", async () => {
    const root = makeHookRepo({ [BOLT]: { phase: "verifying", round: 1 } });
    writeFileSync(
      join(root, `memory-bank/bolts/${BOLT}/verification/state.json`),
      "{ broken",
    );
    const env = makeEnv();
    const call = input({
      cwd: root,
      agentId: "a-1",
      agentType: AGENT_TYPES.security,
    });
    expect((await subagentStop(call, env)).kind).toBe("allow");
    expect(env.lines.join("")).toMatch(/aidlc-hook/);
  });

  it("allows when the lock cannot be taken, to avoid a stop loop, and leaves the state alone", async () => {
    const project = await verifying();
    await expectRole(project, "security", "a-1");
    const before = readFileSync(project.paths.statePath, "utf8");
    const env = makeEnv(100);
    const result = await withLock(project.paths.verificationDir, () =>
      subagentStop(stopCall(project, "security", "a-1"), env),
    );
    expect(result.kind).toBe("allow");
    expect(readFileSync(project.paths.statePath, "utf8")).toBe(before);
    expect(env.lines.join("")).toMatch(/lock/);
  });

  it("blocks when the registered output lies outside the verification directory", async () => {
    const root = makeHookRepo({
      [BOLT]: {
        phase: "verifying",
        round: 1,
        pending: {
          "a-1": {
            role: "security",
            round: 1,
            output: "../../etc/passwd",
            hook_blocks: 0,
            status: "pending",
          },
        },
      },
    });
    const call = input({
      cwd: root,
      agentId: "a-1",
      agentType: AGENT_TYPES.security,
    });
    const result = await subagentStop(call, makeEnv());
    expect(result.kind).toBe("block");
    if (result.kind === "block") expect(result.reason).toMatch(/outside/);
  });
});
