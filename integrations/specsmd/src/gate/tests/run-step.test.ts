// EN: Tests of the command runner used by the gates.
// RU: Тесты запуска команд, используемого воротами.
import { describe, expect, it } from "vitest";
import { GATE_EXIT } from "../../shared/exit-codes.js";
import { runStep } from "./run-step.js";
import { makeEffective } from "./test-helpers.js";
import { runTestCommand } from "./run-tests.js";

const NODE = process.execPath;

describe("runStep", () => {
  it("returns the exit status and the tail of the output", async () => {
    const result = await runStep({
      cwd: process.cwd(),
      command: [
        NODE,
        "-e",
        "console.error('first'); console.log('last'); process.exit(3)",
      ],
    });
    expect(result.exitStatus).toBe(3);
    expect(result.timedOut).toBe(false);
    expect(result.outputTail).toContain("first");
    expect(result.outputTail).toContain("last");
    expect(result.content).toBeNull();
  });

  it("reads {out} and {dir}/lcov.info", async () => {
    const script =
      "const fs=require('fs');fs.writeFileSync(process.argv[1],'out-text');fs.writeFileSync(process.argv[2]+'/lcov.info','lcov-text')";
    const common = {
      cwd: process.cwd(),
      command: [NODE, "-e", script, "{out}", "{dir}"],
    };
    expect((await runStep({ ...common, read: "out" })).content).toBe(
      "out-text",
    );
    expect((await runStep({ ...common, read: "lcov" })).content).toBe(
      "lcov-text",
    );
  });

  it("passes extra environment variables", async () => {
    const result = await runStep({
      cwd: process.cwd(),
      command: [NODE, "-e", "console.log(process.env.AIDLC_PROBE)"],
      env: { AIDLC_PROBE: "probe-value" },
    });
    expect(result.outputTail).toContain("probe-value");
  });

  it("reports a timeout in the result", async () => {
    const result = await runStep({
      cwd: process.cwd(),
      command: [NODE, "-e", "setTimeout(() => {}, 5000)"],
      timeoutMs: 200,
    });
    expect(result.timedOut).toBe(true);
    expect(result.exitStatus).toBeNull();
  });

  it("treats a command that cannot start as a configuration error", async () => {
    await expect(
      runStep({
        cwd: process.cwd(),
        command: ["definitely-not-installed-tool"],
      }),
    ).rejects.toMatchObject({ exitCode: GATE_EXIT.CONFIG });
  });

  it("leaves content empty when the output file is absent", async () => {
    const result = await runStep({
      cwd: process.cwd(),
      command: [NODE, "-e", "0", "{out}"],
      read: "out",
    });
    expect(result.content).toBeNull();
  });
});

describe("runTestCommand", () => {
  it("reports a timeout and a missing program", async () => {
    const config = makeEffective();
    const timedOut = await runTestCommand({
      cwd: process.cwd(),
      config,
      command: [NODE, "-e", "setTimeout(() => {}, 5000)", "{out}"],
      timeoutMs: 200,
    });
    expect(timedOut.timedOut).toBe(true);
    expect(timedOut.report).toBeNull();
    await expect(
      runTestCommand({
        cwd: process.cwd(),
        config,
        command: ["definitely-not-installed-tool", "{out}"],
      }),
    ).rejects.toMatchObject({ exitCode: GATE_EXIT.CONFIG });
  });

  it("reports unreadable output as a problem", async () => {
    const result = await runTestCommand({
      cwd: process.cwd(),
      config: makeEffective(),
      command: [NODE, "-e", "console.log('not json')"],
    });
    expect(result.report).toBeNull();
    expect(result.problem).toMatch(/report/);
  });
});
