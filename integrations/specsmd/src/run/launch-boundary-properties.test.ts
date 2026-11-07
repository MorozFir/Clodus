import { mkdirSync, renameSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { makeTempDir } from "../shared/test-helpers.js";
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
async function planted(kind: string, sentinel: string) {
  const fixture = makeRunFixture();
  const fake = makeFakeExec(fixture);
  await startBolt(fixture, B.short, "orca", fake);
  const calls: string[][] = [];
  const exec: RunExec = async (argv, options) => {
    if (
      [
        "terminal create",
        "terminal wait",
        "orchestration worker-start",
      ].includes(argv.slice(1, 3).join(" "))
    )
      calls.push([...argv]);
    return fake.exec(argv, options);
  };
  const path = join(
    fixture.root,
    "memory-bank/bolts",
    B.short,
    "run/terminal-reconciliation.json",
  );
  const outside = makeTempDir("reconciliation-outside-");
  const target = join(outside, "fixture.txt");
  writeFileSync(target, sentinel);
  if (kind === "record-link") symlinkSync(target, path);
  else if (kind === "ancestor-link" || kind === "nested-ancestor-link") {
    const run = dirname(path);
    renameSync(run, join(outside, "run"));
    writeFileSync(join(outside, "run/terminal-reconciliation.json"), sentinel);
    if (kind === "nested-ancestor-link") {
      symlinkSync(join(outside, "run"), join(outside, "indirect"), "dir");
      symlinkSync(join(outside, "indirect"), run, "dir");
    } else symlinkSync(join(outside, "run"), run, "dir");
  } else if (kind === "directory") mkdirSync(path);
  else
    writeFileSync(
      path,
      kind === "oversized"
        ? sentinel.repeat(20000)
        : kind === "metadata"
          ? JSON.stringify({
              command: [sentinel],
              state: sentinel,
              stdout: sentinel,
              stderr: sentinel,
              instruction: sentinel,
            })
          : sentinel,
    );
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
    return { code, stdout, stderr };
  };
  return { calls, invoke };
}
describe("launch reconciliation boundary properties", () => {
  it("refuses record symlink without disclosing outside sentinel", async () => {
    const sentinel = "outside-fixture-sentinel-60172";
    const ctx = await planted("record-link", sentinel);
    const run = await ctx.invoke();
    expect(run.code).toBe(3);
    expect(ctx.calls).toEqual([]);
    expect(run.stdout).not.toContain(sentinel);
    expect(run.stderr).not.toContain(sentinel);
  });
  it("never discloses generated untrusted record or symlink metadata", async () => {
    const checked = await fc.check(
      fc.asyncProperty(
        fc.constantFrom(
          "record-link",
          "ancestor-link",
          "nested-ancestor-link",
          "invalid",
          "oversized",
          "metadata",
          "directory",
        ),
        fc.integer({ min: 1, max: 999999 }),
        async (kind, nonce) => {
          const sentinel = `outside-fixture-${String(nonce)}-confidential`;
          const ctx = await planted(kind, sentinel);
          const run = await ctx.invoke();
          expect(run.code).toBe(3);
          expect(ctx.calls).toEqual([]);
          expect(run.stdout).not.toContain(sentinel);
          expect(run.stderr).not.toContain(sentinel);
          expect(run.stdout.length + run.stderr.length).toBeLessThan(16384);
          const retry = await ctx.invoke();
          expect(retry.code).toBe(3);
          expect(ctx.calls).toEqual([]);
          expect(retry.stdout + retry.stderr).not.toContain(sentinel);
        },
      ),
      { seed: 60172, numRuns: 21, endOnFailure: true },
    );
    if (
      checked.failed &&
      (!(checked.errorInstance instanceof Error) ||
        checked.errorInstance.name !== "AssertionError")
    )
      throw checked.errorInstance;
    expect(
      checked.failed,
      JSON.stringify({
        seed: checked.seed,
        counterexample: checked.counterexample,
        cause: String(checked.errorInstance),
      }),
    ).toBe(false);
  }, 120_000);
});

describe("launch genuine reconciliation metadata", () => {
  it("retains bounded title and worktree guidance on retry without arbitrary output fields", async () => {
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture);
    const started = await startBolt(fixture, B.short, "orca", fake);
    let creates = 0;
    const sentinel = "untrusted-extra-output-fixture-60175";
    const exec: RunExec = (argv, options) => {
      if (argv.slice(1, 3).join(" ") !== "terminal create")
        return fake.exec(argv, options);
      creates++;
      const stdout = JSON.stringify({
        ok: true,
        result: {
          terminal: { handle: null, title: "bounded-retry-title" },
          arbitrary: sentinel,
        },
      });
      return Promise.resolve({
        argv,
        status: 0,
        signal: null,
        stdout,
        stderr: "",
        stdoutBytes: Buffer.from(stdout),
        durationMs: 1,
      });
    };
    const invoke = async () => {
      let text = "";
      const code = await runRunCli(
        ["launch", B.short, "--json"],
        {
          cwd: fixture.root,
          env: cleanEnv(),
          stdout: (value) => {
            text += value;
          },
          stderr: (value) => {
            text += value;
          },
        },
        runDeps({ exec }),
      );
      return { code, text };
    };
    expect((await invoke()).code).toBe(3);
    const retry = await invoke();
    expect(retry.code).toBe(3);
    expect(creates).toBe(1);
    expect(retry.text).toContain("bounded-retry-title");
    expect(retry.text).toContain(String(started["worktree"]));
    expect(retry.text).toMatch(/reconcil|inspect|list/i);
    expect(retry.text).not.toContain(sentinel);
    expect(retry.text.length).toBeLessThan(16384);
  });
});
