import fc from "fast-check";
import { existsSync, readFileSync, readdirSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { afterEach, assert, describe, expect, it, vi } from "vitest";
import {
  evaluateBoltCost,
  sendCostWarning,
  type CostWarning,
} from "./warning.js";
import { createRunCli, runRunCli } from "../cli.js";
import { loadExecutionConfig } from "../execution-config.js";
import { appendRunRecord, readRunRecords } from "../../models/runs/log.js";
import {
  captureSubagentUsage,
  STAGE_OF_AGENT_TYPE,
} from "../../models/runs/capture.js";
import {
  cleanupTempDirs,
  makeRunsRoot,
  makeRecord,
  writeIn,
  runIn,
  boltRunsFile,
} from "../../models/runs/test-helpers.js";

afterEach(cleanupTempDirs);
const bolt = "rec-bolt";
const eventFile = (root: string) =>
  join(root, "memory-bank/bolts", bolt, "cost-warning.json");
const now = () => "2026-11-07T12:00:00Z";
async function records(root: string, values: readonly (number | null)[]) {
  for (const cost_usd of values)
    await appendRunRecord(
      boltRunsFile(root, bolt),
      makeRecord({ bolt, cost_usd }),
    );
}
async function status(root: string, json = false) {
  let stdout = "";
  let stderr = "";
  const code = await runRunCli(
    ["status", "--bolt", bolt, ...(json ? ["--json"] : [])],
    {
      cwd: root,
      env: {},
      stdout: (s) => {
        stdout += s;
      },
      stderr: (s) => {
        stderr += s;
      },
    },
  );
  return { code, stdout, stderr };
}

describe("bolt cost visibility", () => {
  it("defaults the threshold to twenty dollars", async () => {
    const root = makeRunsRoot();
    expect(await loadExecutionConfig(root)).toMatchObject({
      cost: { warn_usd_per_bolt: 20 },
    });
    expect(await evaluateBoltCost({ root, bolt, env: {} })).toMatchObject({
      threshold_usd: 20,
      known_total_usd: 0,
      unknown_count: 0,
      warning: false,
    });
  });
  it("accepts a zero threshold and fractional override", async () => {
    for (const value of [0, 1.25]) {
      const root = makeRunsRoot();
      writeIn(
        root,
        "memory-bank/execution.yaml",
        `cost:\n  warn_usd_per_bolt: ${String(value)}\n`,
      );
      expect(await evaluateBoltCost({ root, bolt, env: {} })).toMatchObject({
        threshold_usd: value,
      });
    }
  });
  it("rejects invalid thresholds", async () => {
    for (const value of ["-1", ".inf", ".nan", "false", "'20'", "null"]) {
      const root = makeRunsRoot();
      writeIn(
        root,
        "memory-bank/execution.yaml",
        `cost:\n  warn_usd_per_bolt: ${value}\n`,
      );
      await expect(loadExecutionConfig(root)).rejects.toThrow(
        /cost.warn_usd_per_bolt/,
      );
    }
  });
  it("crosses strictly above the threshold and preserves unknown costs", async () => {
    const root = makeRunsRoot();
    await records(root, [20, null]);
    expect(await evaluateBoltCost({ root, bolt, env: {} })).toMatchObject({
      known_total_usd: 20,
      unknown_count: 1,
      warning: false,
    });
    expect(existsSync(eventFile(root))).toBe(false);
    await records(root, [0.01]);
    expect(await evaluateBoltCost({ root, bolt, env: {}, now })).toMatchObject({
      known_total_usd: 20.01,
      unknown_count: 1,
      warning: true,
    });
    expect(JSON.parse(readFileSync(eventFile(root), "utf8"))).toMatchObject({
      bolt,
      threshold_usd: 20,
    });
  });
  it("persists one event across concurrent calls and replay", async () => {
    const root = makeRunsRoot();
    await records(root, [21, null]);
    const notify = vi.fn(async () => {});
    await Promise.all(
      Array.from({ length: 8 }, () =>
        evaluateBoltCost({ root, bolt, env: {}, notify, now }),
      ),
    );
    const before = readFileSync(eventFile(root), "utf8");
    await evaluateBoltCost({
      root,
      bolt,
      env: {},
      notify,
      now: () => "2026-11-08T12:00:00Z",
    });
    expect(readFileSync(eventFile(root), "utf8")).toBe(before);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(
      readdirSync(join(root, "memory-bank/bolts", bolt)).filter(
        (name) => name === "cost-warning.json",
      ),
    ).toHaveLength(1);
  });
  it("registers status and prints warning unknown cost and notional disclosure without writes", async () => {
    expect(createRunCli().commands.map((command) => command.name)).toContain(
      "status",
    );
    const root = makeRunsRoot();
    await records(root, [21, null]);
    const before = readFileSync(boltRunsFile(root, bolt), "utf8");
    for (const json of [false, true]) {
      const result = await status(root, json);
      expect(result.code, result.stderr).toBe(0);
      expect(result.stdout).toMatch(/warning/i);
      expect(result.stdout).toMatch(/unknown/i);
      expect(result.stdout).toMatch(/notional/i);
      if (json)
        expect(() => JSON.parse(result.stdout) as unknown).not.toThrow();
    }
    expect(existsSync(eventFile(root))).toBe(false);
    expect(readFileSync(boltRunsFile(root, bolt), "utf8")).toBe(before);
  });
  it("shows entirely unknown cost explicitly", async () => {
    const root = makeRunsRoot();
    await records(root, [null, null]);
    expect(await evaluateBoltCost({ root, bolt, env: {} })).toMatchObject({
      known_total_usd: 0,
      unknown_count: 2,
      warning: false,
    });
    const result = await status(root);
    expect(result.code, result.stderr).toBe(0);
    expect(result.stdout).toMatch(/unknown/i);
    expect(result.stdout).not.toMatch(/total cost[: ]+\$?0(?:\.0+)?(?:\s|$)/i);
  });
  it("notification failure preserves event usage and lifecycle", async () => {
    const root = makeRunsRoot();
    await records(root, [21]);
    const before = readFileSync(boltRunsFile(root, bolt), "utf8");
    const lifecycle = readFileSync(
      join(root, "memory-bank/bolts", bolt, "bolt.md"),
      "utf8",
    );
    const result = await evaluateBoltCost({
      root,
      bolt,
      env: {},
      notify: () => Promise.reject(new Error("transport unavailable")),
    });
    expect(result).toMatchObject({ warning: true, delivery: "undelivered" });
    expect(existsSync(eventFile(root))).toBe(true);
    expect(readFileSync(boltRunsFile(root, bolt), "utf8")).toBe(before);
    expect(
      readFileSync(join(root, "memory-bank/bolts", bolt, "bolt.md"), "utf8"),
    ).toBe(lifecycle);
  });
  it("record command evaluates the persisted bolt total", async () => {
    const root = makeRunsRoot();
    await records(root, [21]);
    const result = await runIn(root, [
      "record",
      "--bolt",
      bolt,
      "--stage",
      "verify.implementer",
      "--executor",
      "session",
      "--outcome",
      "completed",
      "--input-tokens",
      "1",
      "--output-tokens",
      "1",
    ]);
    expect(result.code, result.stderr).toBe(0);
    expect(existsSync(eventFile(root))).toBe(true);
    expect(
      (await readRunRecords(boltRunsFile(root, bolt))).at(-1)?.outcome,
    ).toBe("completed");
  });
  it("capture evaluates after durable usage and preserves the completed outcome", async () => {
    const root = makeRunsRoot();
    await records(root, [21]);
    const agentType = Object.keys(STAGE_OF_AGENT_TYPE)[0];
    expect(agentType).toBeDefined();
    const result = await captureSubagentUsage({
      root,
      bolt,
      agentType: agentType ?? "",
      outcome: "completed",
      now,
    });
    expect(result?.outcome).toBe("completed");
    expect(existsSync(eventFile(root))).toBe(true);
    expect((await readRunRecords(boltRunsFile(root, bolt))).at(-1)).toEqual(
      result,
    );
  });
  it("rejects traversal and symlink event targets without changing external files", async () => {
    const root = makeRunsRoot();
    await records(root, [21]);
    const outside = join(root, "outside.json");
    writeIn(root, "outside.json", "preserved");
    symlinkSync(outside, eventFile(root));
    await expect(evaluateBoltCost({ root, bolt, env: {} })).rejects.toThrow();
    expect(readFileSync(outside, "utf8")).toBe("preserved");
    await expect(
      evaluateBoltCost({ root, bolt: "../escape", env: {} }),
    ).rejects.toThrow();
  });
  it("bounded costs preserve sums unknown counts and one event under replay property", async () => {
    try {
      await fc.assert(
        fc.asyncProperty(
          fc.array(fc.option(fc.integer({ min: 0, max: 30 }), { nil: null }), {
            maxLength: 6,
          }),
          async (values) => {
            const root = makeRunsRoot();
            await records(root, values);
            const expected = {
              known_total_usd: values.reduce<number>(
                (sum, value) => sum + (value ?? 0),
                0,
              ),
              unknown_count: values.filter((value) => value === null).length,
            };
            const results = await Promise.all(
              Array.from({ length: 3 }, () =>
                evaluateBoltCost({ root, bolt, env: {} }),
              ),
            );
            for (const result of results)
              expect(result).toMatchObject({
                ...expected,
                warning: expected.known_total_usd > 20,
              });
            expect(existsSync(eventFile(root))).toBe(
              expected.known_total_usd > 20,
            );
          },
        ),
        { seed: 67102, numRuns: 16 },
      );
    } catch (error) {
      assert.fail(String(error));
    }
  });
});

const warning: CostWarning = {
  bolt,
  known_total_usd: 21,
  threshold_usd: 20,
  unknown_count: 1,
  warning: true,
  delivery: "unknown",
};
describe("cost warning transport", () => {
  it("uses status orchestration addressed to the supplied owning run", async () => {
    const exec = vi.fn((argv: readonly string[]) =>
      Promise.resolve({
        argv,
        status: 0,
        signal: null,
        stdout: "",
        stderr: "",
        stdoutBytes: Buffer.alloc(0),
        durationMs: 1,
      }),
    );
    expect(
      await sendCostWarning({
        root: makeRunsRoot(),
        owningRun: "coordinator-7",
        warning,
        exec,
      }),
    ).toBe("sent");
    expect(exec).toHaveBeenCalledTimes(1);
    const args = exec.mock.calls[0]?.[0] ?? [];
    expect(args.slice(1, 3)).toEqual(["orchestration", "send"]);
    for (const pair of [
      ["--type", "status"],
      ["--to", "run:coordinator-7"],
    ])
      expect(args[args.indexOf(pair[0] ?? "") + 1]).toBe(pair[1]);
    expect(args).toContain("--subject");
    expect(args).toContain("--body");
    expect(args.join(" ")).toContain(bolt);
    expect(args.join(" ")).toContain("21");
  });
  it("resolves the recipient from the stored dispatch owner", async () => {
    const exec = vi.fn((argv: readonly string[]) => {
      const stdout = argv.includes("worker-show")
        ? JSON.stringify({
            ok: true,
            result: { dispatchId: "dispatch-7", runId: "owner-7" },
          })
        : "";
      return Promise.resolve({
        argv,
        status: 0,
        signal: null,
        stdout,
        stderr: "",
        stdoutBytes: Buffer.from(stdout),
        durationMs: 1,
      });
    });
    expect(
      await sendCostWarning({
        root: makeRunsRoot(),
        owningRun: null,
        dispatch: "dispatch-7",
        warning,
        exec,
      }),
    ).toBe("sent");
    const calls = exec.mock.calls.map((call) => call[0]);
    const show = calls.find((argv) => argv.includes("worker-show"));
    expect(show).toBeDefined();
    expect(show?.slice(1)).toEqual([
      "orchestration",
      "worker-show",
      "--dispatch",
      "dispatch-7",
      "--json",
    ]);
    const send = calls.find((argv) => argv.includes("send"));
    expect(send).toBeDefined();
    expect(send?.[send.indexOf("--to") + 1]).toBe("run:owner-7");
  });
  it("missing ownership never falls back to an unrelated active session", async () => {
    const exec = vi.fn((argv: readonly string[]) =>
      Promise.resolve({
        argv,
        status: 0,
        signal: null,
        stdout: "",
        stderr: "",
        stdoutBytes: Buffer.alloc(0),
        durationMs: 1,
      }),
    );
    expect(
      await sendCostWarning({
        root: makeRunsRoot(),
        owningRun: null,
        warning,
        exec,
      }),
    ).toBe("unknown");
    expect(exec).not.toHaveBeenCalled();
  });
  it("a failed send returns undelivered", async () => {
    const exec = vi.fn((argv: readonly string[]) =>
      Promise.resolve({
        argv,
        status: 1,
        signal: null,
        stdout: "",
        stderr: "offline",
        stdoutBytes: Buffer.alloc(0),
        durationMs: 1,
      }),
    );
    expect(
      await sendCostWarning({
        root: makeRunsRoot(),
        owningRun: "coordinator-7",
        warning,
        exec,
      }),
    ).toBe("undelivered");
  });
});
