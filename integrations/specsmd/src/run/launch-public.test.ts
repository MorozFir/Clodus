import { afterEach, describe, expect, it } from "vitest";
import { ExecTimeoutError } from "../shared/errors.js";
import type { ExecOptions, ExecResult } from "../shared/exec.js";
import { runRunCli } from "./cli.js";
import { WAIT_TIMEOUT_MS, waitTimeoutMessage } from "./launch-wait.js";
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
const TERMINAL = "term_271828182845";
type WaitOutcome = "ready" | "exit" | "unsatisfied" | "timeout";
function reply(
  argv: readonly string[],
  status: number,
  value: unknown,
): ExecResult {
  const stdout = JSON.stringify({ ok: status === 0, result: value });
  return {
    argv,
    status,
    signal: null,
    stdout,
    stderr: "",
    stdoutBytes: Buffer.from(stdout),
    durationMs: 1,
  };
}
async function preparedLaunch(outcome: WaitOutcome) {
  const fixture = makeRunFixture();
  const fake = makeFakeExec(fixture);
  const started = await startBolt(fixture, B.short, "orca", fake);
  const calls: { argv: readonly string[]; options: ExecOptions }[] = [];
  const exec: RunExec = async (argv, given) => {
    const options = given ?? {};
    const step = argv.slice(1, 3).join(" ");
    if (
      [
        "terminal create",
        "terminal wait",
        "orchestration worker-start",
      ].includes(step)
    ) {
      calls.push({ argv: [...argv], options });
      if (step === "terminal create")
        return reply(argv, 0, { terminal: { handle: TERMINAL } });
      if (step === "terminal wait") {
        if (outcome === "timeout")
          throw new ExecTimeoutError(argv, options.timeoutMs ?? 120_000);
        // EN: Text mode cannot satisfy the JSON contract consumed by the readiness runner.
        // RU: Текстовый режим не выполняет JSON-контракт исполнителя ожидания готовности.
        if (!argv.includes("--json"))
          return {
            ...reply(argv, 0, {}),
            stdout: "terminal is idle\n",
            stdoutBytes: Buffer.from("terminal is idle\n"),
          };
        return reply(argv, outcome === "exit" ? 1 : 0, {
          wait: { satisfied: outcome === "ready" },
        });
      }
      return reply(argv, 0, { dispatchId: "ctx_271828182845" });
    }
    return fake.exec(argv, options);
  };
  const invoke = async (json: boolean) => {
    let stdout = "",
      stderr = "";
    const code = await runRunCli(
      ["launch", B.short, ...(json ? ["--json"] : [])],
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
  return { started, calls, invoke };
}

describe("aidlc-run launch public command", () => {
  it("f-5a73a638896b launches the recorded run in readiness order with JSON wait and substituted terminal", async () => {
    const launch = await preparedLaunch("ready");
    const result = await launch.invoke(true);
    expect(result.code, result.stderr).toBe(0);
    expect(launch.calls.map(({ argv }) => argv.slice(1, 3).join(" "))).toEqual([
      "terminal create",
      "terminal wait",
      "orchestration worker-start",
    ]);
    const [prepare, wait, worker] = launch.calls;
    expect(prepare?.argv).toContain(
      `path:${String(launch.started["worktree"])}`,
    );
    expect(prepare?.argv).toContain("--json");
    for (const call of [wait, worker]) {
      expect(call?.argv[call.argv.indexOf("--terminal") + 1]).toBe(TERMINAL);
      expect(call?.argv.join(" ")).not.toContain("{terminal}");
    }
    expect(wait?.argv).toContain("--json");
    expect(wait?.argv[wait.argv.indexOf("--for") + 1]).toBe("tui-idle");
    expect(Number(wait?.argv[wait.argv.indexOf("--timeout-ms") + 1])).toBe(
      WAIT_TIMEOUT_MS,
    );
    expect(wait?.options.timeoutMs).toBeGreaterThan(WAIT_TIMEOUT_MS);
    expect(worker?.argv).toContain(String(launch.started["brief"]));
    expect(JSON.parse(result.stdout) as unknown).toMatchObject({
      result: { terminal: TERMINAL },
    });
  }, 60_000);
  it.each(["exit", "unsatisfied", "timeout"] as const)(
    "f-5a73a638896b readiness %s exits 3 naming the terminal without sending the task",
    async (outcome) => {
      const launch = await preparedLaunch(outcome);
      const result = await launch.invoke(true);
      expect(result.code, result.stderr).toBe(3);
      expect(`${result.stdout}${result.stderr}`).toContain(
        waitTimeoutMessage(TERMINAL),
      );
      expect(
        launch.calls.map(({ argv }) => argv.slice(1, 3).join(" ")),
      ).toEqual(["terminal create", "terminal wait"]);
    },
    60_000,
  );
  it("f-5a73a638896b successful text output identifies the launched terminal", async () => {
    const launch = await preparedLaunch("ready");
    const result = await launch.invoke(false);
    expect(result.code, result.stderr).toBe(0);
    expect(result.stdout).toContain(TERMINAL);
    expect(result.stderr).toBe("");
  }, 60_000);
});
