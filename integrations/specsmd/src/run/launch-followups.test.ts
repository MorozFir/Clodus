import { afterEach, describe, expect, it } from "vitest";
import { ExecTimeoutError } from "../shared/errors.js";
import type { ExecResult } from "../shared/exec.js";
import { runRunCli } from "./cli.js";
import {
  B,
  cleanEnv,
  cleanupTempDirs,
  makeFakeExec,
  makeRunFixture,
  runDeps,
  startBolt,
} from "./test-helpers.js";
import type { RunExec } from "./types.js";

afterEach(cleanupTempDirs);
const terminal = "term_readiness_probe";
const result = (
  argv: readonly string[],
  status: number,
  stdout: string,
  stderr = "",
): ExecResult => ({
  argv,
  status,
  signal: null,
  stdout,
  stderr,
  stdoutBytes: Buffer.from(stdout),
  durationMs: 1,
});

async function fixtureFor(outcome: string) {
  const fixture = makeRunFixture();
  const fake = makeFakeExec(fixture);
  const started = await startBolt(fixture, B.short, "orca", fake);
  const calls: string[][] = [];
  const createdOutput = outcome.startsWith("handle-")
    ? JSON.stringify({
        ok: true,
        result: {
          terminal: {
            handle:
              outcome === "handle-dash"
                ? "--bad"
                : outcome === "handle-empty"
                  ? ""
                  : null,
            title: "created-reconciliation-probe",
          },
        },
      })
    : JSON.stringify({ ok: true, result: { terminal: { handle: terminal } } });
  const exec: RunExec = async (argv, options) => {
    const step = argv.slice(1, 3).join(" ");
    if (
      ![
        "terminal create",
        "terminal wait",
        "orchestration worker-start",
      ].includes(step)
    )
      return fake.exec(argv, options);
    calls.push([...argv]);
    if (step === "terminal create") return result(argv, 0, createdOutput);
    if (step === "terminal wait") {
      if (outcome === "process-error")
        throw new Error("EACCES readiness socket denied");
      if (outcome === "timeout")
        throw new ExecTimeoutError(argv, options?.timeoutMs ?? 0);
      if (outcome === "command-error")
        return result(
          argv,
          7,
          '{"ok":false,"error":{"code":"not_found","message":"terminal disappeared"}}',
          "readiness socket denied",
        );
      return result(
        argv,
        0,
        JSON.stringify({
          ok: true,
          result: { wait: { satisfied: outcome !== "unsatisfied" } },
        }),
      );
    }
    return result(
      argv,
      0,
      '{"ok":true,"result":{"dispatchId":"ctx_readiness_probe"}}',
    );
  };
  const invoke = async () => {
    let stdout = "",
      stderr = "";
    const code = await runRunCli(
      ["launch", B.short, "--json"],
      {
        cwd: fixture.root,
        env: cleanEnv(),
        stdout: (text) => {
          stdout += text;
        },
        stderr: (text) => {
          stderr += text;
        },
      },
      runDeps({ exec }),
    );
    return { code, text: stdout + stderr };
  };
  return { fixture, started, calls, createdOutput, invoke };
}

describe("launch readiness failure classification", () => {
  it.each(["command-error", "process-error"])(
    "preserves %s diagnostics without timeout classification or dispatch",
    async (outcome) => {
      const context = await fixtureFor(outcome);
      const run = await context.invoke();
      expect(run.code).toBe(3);
      expect(context.calls.map((argv) => argv.slice(1, 3).join(" "))).toEqual([
        "terminal create",
        "terminal wait",
      ]);
      expect(run.text).toContain("readiness socket denied");
      expect(/timed out|300000 ms/i.test(run.text)).toBe(false);
      if (outcome === "command-error")
        expect(run.text).toContain("terminal disappeared");
    },
  );
  it.each(["timeout", "unsatisfied"])(
    "refuses %s readiness without dispatch",
    async (outcome) => {
      const context = await fixtureFor(outcome);
      const run = await context.invoke();
      expect(run.code).toBe(3);
      expect(context.calls).toHaveLength(2);
      expect(run.text).toContain(terminal);
    },
  );
  it("dispatches exactly once after usable handle and satisfied wait", async () => {
    const context = await fixtureFor("ready");
    const run = await context.invoke();
    expect(run.code, run.text).toBe(0);
    expect(context.calls.map((argv) => argv.slice(1, 3).join(" "))).toEqual([
      "terminal create",
      "terminal wait",
      "orchestration worker-start",
    ]);
    expect(context.calls[2]).toContain(terminal);
  });
});

describe("launch created terminal reconciliation", () => {
  it.each(["handle-null", "handle-empty", "handle-dash"])(
    "reports %s creation evidence and blocks blind retry",
    async (outcome) => {
      const context = await fixtureFor(outcome);
      const first = await context.invoke();
      expect(first.code).toBe(3);
      expect(context.calls).toHaveLength(1);
      const second = await context.invoke();
      expect(second.code).toBe(3);
      expect(context.calls, second.text).toHaveLength(1);
      expect(first.text).toContain(context.fixture.root);
      expect(first.text).toContain(String(context.started["worktree"]));
      expect(first.text).toContain("terminal create");
      expect(first.text).toContain("created-reconciliation-probe");
      expect(first.text).toMatch(/reconcil|inspect|list/i);
    },
  );
});
