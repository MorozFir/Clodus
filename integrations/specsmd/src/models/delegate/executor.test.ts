import { afterEach, describe, expect, it } from "vitest";
import { ExecError, ExecTimeoutError } from "../../shared/errors.js";
import type { ExecOptions, ExecResult } from "../../shared/exec.js";
import { cleanupTempDirs, raised } from "../cli/test-helpers.js";
import { nativeModelPattern, probeOrca, selectExecutor } from "./executor.js";
import {
  DelegationError,
  type ExecutorChoiceResult,
  type OrcaProbe,
  type SelectInput,
} from "./types.js";
import {
  ORCA_ONLY,
  SUBAGENT_NO_KIND,
  SUBAGENT_ONLY,
  WITH_ORCA,
  assignmentOf,
  envWithoutOrca,
  execResult,
  makeStubOrca,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const REACHABLE: OrcaProbe = { reachable: true, notes: [] };
const UNREACHABLE: OrcaProbe = {
  reachable: false,
  notes: ["orca unreachable: binary not found"],
};

function inputOf(patch: Partial<SelectInput> = {}): SelectInput {
  return {
    assignment: assignmentOf(),
    descriptor: WITH_ORCA,
    executor: undefined,
    interactive: false,
    sessionModel: undefined,
    probe: REACHABLE,
    ...patch,
  };
}

function choose(patch: Partial<SelectInput> = {}): ExecutorChoiceResult {
  return selectExecutor(inputOf(patch));
}

function delegationError(patch: Partial<SelectInput>): DelegationError {
  const error = raised(() => selectExecutor(inputOf(patch)));
  expect(error).toBeInstanceOf(DelegationError);
  const typed = error as DelegationError;
  expect(typed.exitCode).toBe(3);
  return typed;
}

describe("nativeModelPattern", () => {
  it("accepts aliases and rejects provider ids for the alias kind", () => {
    const pattern = nativeModelPattern(WITH_ORCA);
    expect(pattern).not.toBeNull();
    expect(pattern?.test("mira")).toBe(true);
    expect(pattern?.test("vendor-x1")).toBe(false);
    expect(pattern?.test("Mira")).toBe(false);
    expect(pattern?.test("mira2")).toBe(false);
  });

  it("returns null without a native model kind", () => {
    expect(nativeModelPattern(SUBAGENT_ONLY)).toBeNull();
  });

  it("returns null for an unknown native model kind", () => {
    expect(
      nativeModelPattern({ ...WITH_ORCA, native_model_kind: "unlisted" }),
    ).toBeNull();
  });
});

describe("selectExecutor", () => {
  it("chooses orca when auto and the probe is reachable", () => {
    expect(choose({ executor: "auto" })).toEqual({
      executor: "orca",
      spawn: null,
      recommendation: null,
    });
    expect(choose({ executor: undefined }).executor).toBe("orca");
  });

  it("chooses orca for an explicit orca choice when the probe is reachable", () => {
    expect(choose({ executor: "orca" }).executor).toBe("orca");
  });

  it("chooses subagent when Orca is unreachable and the model is an alias", () => {
    expect(choose({ probe: UNREACHABLE })).toEqual({
      executor: "subagent",
      spawn: { model: "mira", effort: "m" },
      recommendation: null,
    });
  });

  it("chooses subagent with a null effort when the effort maps to null", () => {
    const result = choose({
      probe: UNREACHABLE,
      assignment: assignmentOf({ client_effort: null }),
    });
    expect(result.executor).toBe("subagent");
    expect(result.spawn).toEqual({ model: "mira", effort: null });
  });

  it("chooses subagent without a probe when the personal choice is subagent", () => {
    expect(choose({ executor: "subagent", probe: null }).executor).toBe(
      "subagent",
    );
    expect(choose({ executor: "subagent", probe: REACHABLE }).executor).toBe(
      "subagent",
    );
  });

  it("exits 3 when the model is not an alias", () => {
    const error = delegationError({
      probe: UNREACHABLE,
      assignment: assignmentOf({ model: "vendor-x1" }),
    });
    expect(error.message).toContain("verify.implementer");
    expect(error.message).toContain("vendor-x1");
    expect(error.message).toContain("Orca");
  });

  it("exits 3 when the profile has no subagent kind", () => {
    const error = delegationError({
      descriptor: ORCA_ONLY,
      probe: UNREACHABLE,
    });
    expect(error.message).toContain("verify.implementer");
    expect(error.message).toContain("mira");
    expect(error.message).toContain("Orca");
  });

  it("exits 3 when the profile names no native model kind", () => {
    const error = delegationError({
      descriptor: SUBAGENT_NO_KIND,
      probe: UNREACHABLE,
    });
    expect(error.message).toContain("mira");
    expect(error.message).toContain("Orca");
  });

  it("exits 3 for an explicit orca choice when Orca is unreachable", () => {
    const error = delegationError({ executor: "orca", probe: UNREACHABLE });
    expect(error.message.toLowerCase()).toContain("orca");
  });

  it("exits 3 for an explicit orca choice on a profile without the orca kind", () => {
    const error = delegationError({
      executor: "orca",
      descriptor: SUBAGENT_ONLY,
      probe: REACHABLE,
    });
    expect(error.message.toLowerCase()).toContain("orca");
  });

  it("chooses session with a recommendation for an interactive stage", () => {
    const result = choose({ interactive: true });
    expect(result.executor).toBe("session");
    expect(result.spawn).toBeNull();
    expect(result.recommendation).toMatch(
      /^run stage verify\.implementer in the main session on model mira \(effort [^)]+\)$/,
    );
  });

  it("names the model switch in the recommendation of an interactive stage", () => {
    const result = choose({ interactive: true, sessionModel: "other" });
    expect(result.executor).toBe("session");
    expect(result.recommendation).toMatch(
      /^run stage verify\.implementer in the main session on model mira \(effort [^)]+\); switch the session model from other to mira$/,
    );
  });

  it("chooses session when the session model equals the resolved model", () => {
    const result = choose({ sessionModel: "mira" });
    expect(result.executor).toBe("session");
    expect(result.spawn).toBeNull();
    expect(result.recommendation).toMatch(
      /^run stage verify\.implementer in the main session on model mira \(effort [^)]+\)$/,
    );
  });

  it("does not choose session when the session model differs", () => {
    expect(choose({ sessionModel: "other" }).executor).toBe("orca");
  });

  it("prefers session over a reachable Orca for an interactive stage", () => {
    expect(
      choose({ interactive: true, executor: "orca", probe: REACHABLE })
        .executor,
    ).toBe("session");
  });
});

interface Call {
  readonly argv: readonly string[];
  readonly options: ExecOptions | undefined;
}

type Reply = ExecResult | Error;

function fakeRun(replies: readonly Reply[]): {
  run: (argv: readonly string[], options?: ExecOptions) => Promise<ExecResult>;
  calls: Call[];
} {
  const calls: Call[] = [];
  return {
    calls,
    run: (argv, options) => {
      calls.push({ argv, options });
      const reply = replies[calls.length - 1];
      if (reply === undefined) {
        return Promise.reject(new Error("unexpected extra call"));
      }
      return reply instanceof Error
        ? Promise.reject(reply)
        : Promise.resolve(reply);
    },
  };
}

const STATUS = ["orca", "status", "--json"];
const WORKTREE = ["orca", "worktree", "current", "--json"];
const STATUS_OK = JSON.stringify({
  ok: true,
  result: { runtime: { reachable: true } },
});
const WORKTREE_OK = JSON.stringify({
  ok: true,
  result: { worktree: { path: "/work" } },
});

describe("probeOrca", () => {
  it("is reachable when status and worktree answer ok", async () => {
    const fake = fakeRun([
      execResult(STATUS, 0, STATUS_OK),
      execResult(WORKTREE, 0, WORKTREE_OK),
    ]);
    const probe = await probeOrca({
      cwd: "/work",
      env: { PATH: "/bin" },
      run: fake.run,
    });
    expect(probe).toEqual({ reachable: true, notes: [] });
    expect(fake.calls.map((call) => call.argv)).toEqual([STATUS, WORKTREE]);
    for (const call of fake.calls) {
      expect(call.options?.cwd).toBe("/work");
      expect(call.options?.env).toEqual({ PATH: "/bin" });
      expect(call.options?.timeoutMs).toBe(5000);
    }
  });

  it("is reachable against a real stub executable", async () => {
    const stub = makeStubOrca("reachable");
    const probe = await probeOrca({ cwd: process.cwd(), env: stub.env });
    expect(probe).toEqual({ reachable: true, notes: [] });
    expect(stub.calls()).toEqual([
      ["orca", "status", "--json"],
      ["orca", "worktree", "current", "--json"],
    ]);
  });

  it("treats a missing binary as unreachable", async () => {
    const probe = await probeOrca({
      cwd: process.cwd(),
      env: envWithoutOrca(),
    });
    expect(probe).toEqual({
      reachable: false,
      notes: ["orca unreachable: binary not found"],
    });
  });

  it("records a note when orca status times out", async () => {
    const fake = fakeRun([new ExecTimeoutError(STATUS, 5000)]);
    const probe = await probeOrca({ cwd: "/work", env: {}, run: fake.run });
    expect(probe).toEqual({
      reachable: false,
      notes: ["orca unreachable: orca status timed out after 5000 ms"],
    });
    expect(fake.calls).toHaveLength(1);
  });

  it("is unreachable when the runtime reports it is not reachable", async () => {
    const fake = fakeRun([
      execResult(
        STATUS,
        0,
        JSON.stringify({ ok: true, result: { runtime: { reachable: false } } }),
      ),
    ]);
    const probe = await probeOrca({ cwd: "/work", env: {}, run: fake.run });
    expect(probe).toEqual({
      reachable: false,
      notes: ["orca unreachable: runtime not reachable"],
    });
    expect(fake.calls).toHaveLength(1);
  });

  it("is unreachable when orca status exits non-zero", async () => {
    const fake = fakeRun([execResult(STATUS, 3, "", "down\n")]);
    const probe = await probeOrca({ cwd: "/work", env: {}, run: fake.run });
    expect(probe).toEqual({
      reachable: false,
      notes: ["orca unreachable: orca status exited 3"],
    });
  });

  it("is unreachable when orca status prints text that is not JSON", async () => {
    const fake = fakeRun([execResult(STATUS, 0, "running\n")]);
    const probe = await probeOrca({ cwd: "/work", env: {}, run: fake.run });
    expect(probe).toEqual({
      reachable: false,
      notes: ["orca unreachable: orca status output is not valid JSON"],
    });
  });

  it("is unreachable when status answers ok false", async () => {
    const fake = fakeRun([
      execResult(
        STATUS,
        0,
        JSON.stringify({ ok: false, result: { runtime: { reachable: true } } }),
      ),
    ]);
    const probe = await probeOrca({ cwd: "/work", env: {}, run: fake.run });
    expect(probe.reachable).toBe(false);
    expect(probe.notes).toHaveLength(1);
    expect(probe.notes[0]).toMatch(/^orca unreachable: /);
  });

  it("is unreachable when orca worktree current exits non-zero", async () => {
    const fake = fakeRun([
      execResult(STATUS, 0, STATUS_OK),
      execResult(WORKTREE, 1, "", "no worktree\n"),
    ]);
    const probe = await probeOrca({ cwd: "/work", env: {}, run: fake.run });
    expect(probe).toEqual({
      reachable: false,
      notes: ["orca unreachable: orca worktree current exited 1"],
    });
  });

  it("is unreachable when the worktree answer holds no worktree object", async () => {
    const fake = fakeRun([
      execResult(STATUS, 0, STATUS_OK),
      execResult(WORKTREE, 0, JSON.stringify({ ok: true, result: {} })),
    ]);
    const probe = await probeOrca({ cwd: "/work", env: {}, run: fake.run });
    expect(probe.reachable).toBe(false);
    expect(probe.notes).toHaveLength(1);
    expect(probe.notes[0]).toMatch(/^orca unreachable: /);
  });

  it("never throws when the runner fails for another reason", async () => {
    const fake = fakeRun([new ExecError(STATUS, "output exceeded 10 bytes")]);
    const probe = await probeOrca({ cwd: "/work", env: {}, run: fake.run });
    expect(probe.reachable).toBe(false);
    expect(probe.notes).toHaveLength(1);
    expect(probe.notes[0]).toMatch(/^orca unreachable: /);
  });
});
