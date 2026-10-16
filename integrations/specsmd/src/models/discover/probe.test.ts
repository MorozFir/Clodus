import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ExecError, ExecTimeoutError } from "../../shared/errors.js";
import { exec, execOk } from "../../shared/exec.js";
import { MODEL_ID_PATTERN } from "../config/check.js";
import {
  FAKE_CLIENT,
  PROBE_MARKER,
  cleanupTempDirs,
  makeLog,
  makeTempDir,
  readLog,
} from "./test-helpers.js";
import {
  MODEL_PLACEHOLDER,
  PROBE_TIMEOUT_MS,
  probeArgv,
  probeModels,
  probeValue,
} from "./probe.js";
import type { ProbeResult } from "./types.js";

// EN: The real runner stays in place; the wrappers record the calls and can fail one call on demand.
// RU: Настоящий запуск подпроцессов сохраняется; обертки записывают вызовы и по запросу роняют один вызов.
vi.mock("../../shared/exec.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../shared/exec.js")>();
  return {
    ...actual,
    exec: vi.fn(actual.exec),
    execOk: vi.fn(actual.execOk),
  };
});

const CLIENT = ["node", FAKE_CLIENT, "--model", MODEL_PLACEHOLDER];
let log = "";

beforeEach(() => {
  log = makeLog();
  process.env["FAKE_CLIENT_LOG"] = log;
});

afterEach(() => {
  Reflect.deleteProperty(process.env, "FAKE_CLIENT_LOG");
  cleanupTempDirs();
  vi.mocked(exec).mockReset();
  vi.mocked(execOk).mockReset();
});

function execCalls(): {
  argv: readonly string[];
  options: Record<string, unknown>;
}[] {
  return [...vi.mocked(exec).mock.calls, ...vi.mocked(execOk).mock.calls].map(
    ([argv, options]) => ({
      argv,
      options: (options ?? {}) as Record<string, unknown>,
    }),
  );
}

function failNextCall(error: Error): void {
  vi.mocked(exec).mockRejectedValueOnce(error);
  vi.mocked(execOk).mockRejectedValueOnce(error);
}

describe("availability probe", () => {
  it("the id replaces the placeholder inside one argument", () => {
    expect(MODEL_PLACEHOLDER).toBe("{model}");
    expect(probeArgv(CLIENT, "model-a")).toEqual([
      "node",
      FAKE_CLIENT,
      "--model",
      "model-a",
    ]);
    expect(
      probeArgv(["c", "--model={model}-x", "{model}", "-p"], "m:1/b@2"),
    ).toEqual(["c", "--model=m:1/b@2-x", "m:1/b@2", "-p"]);
    expect(probeArgv(["c", "{model}{model}"], "m")).toEqual(["c", "mm"]);
    expect(probeArgv(["c", "{model}"], "-x")).toEqual(["c", "-x"]);
  });

  it("one probe per candidate with the id as one argument and a 60 s timeout", async () => {
    expect(PROBE_TIMEOUT_MS).toBe(60_000);
    const cwd = makeTempDir("aidlc-models-probe-");
    const results = await probeModels(
      CLIENT,
      ["model-a", "model-fail", "m:1/b@2"],
      { cwd },
    );
    expect(results).toEqual([
      { id: "model-a", status: "ok", exit_code: 0 },
      { id: "model-fail", status: "failed", exit_code: 3, reason: "exit" },
      { id: "m:1/b@2", status: "ok", exit_code: 0 },
    ]);
    expect(readLog(log)).toEqual([
      ["--model", "model-a"],
      ["--model", "model-fail"],
      ["--model", "m:1/b@2"],
    ]);
    const calls = execCalls();
    expect(calls).toHaveLength(3);
    for (const call of calls) {
      expect(call.options["timeoutMs"]).toBe(60_000);
      expect(call.options["cwd"]).toBe(cwd);
      expect(call.options["maxBufferBytes"]).toBe(1_048_576);
    }
    expect(calls.map((call) => call.argv)).toEqual([
      ["node", FAKE_CLIENT, "--model", "model-a"],
      ["node", FAKE_CLIENT, "--model", "model-fail"],
      ["node", FAKE_CLIENT, "--model", "m:1/b@2"],
    ]);
  });

  it("missing binary signal timeout and output overflow are failed results", async () => {
    const cwd = makeTempDir("aidlc-models-probe-");
    const missing = await probeModels(
      ["aidlc-no-such-client-binary", "--model", "{model}"],
      ["model-a", "model-b"],
      { cwd },
    );
    expect(missing).toEqual([
      {
        id: "model-a",
        status: "failed",
        exit_code: null,
        reason: "not-installed",
      },
      {
        id: "model-b",
        status: "failed",
        exit_code: null,
        reason: "not-installed",
      },
    ]);

    const signalled = await probeModels(CLIENT, ["model-signal"], { cwd });
    expect(signalled).toEqual([
      {
        id: "model-signal",
        status: "failed",
        exit_code: null,
        reason: "signal",
      },
    ]);

    failNextCall(new ExecTimeoutError(["node"], 60_000));
    const timedOut = await probeModels(CLIENT, ["model-a"], { cwd });
    expect(timedOut).toEqual([
      { id: "model-a", status: "failed", exit_code: null, reason: "timeout" },
    ]);

    failNextCall(
      new ExecError(["node"], "output exceeded 1048576 bytes", {
        code: "exec-output-limit",
      }),
    );
    const overflow = await probeModels(CLIENT, ["model-a"], { cwd });
    expect(overflow).toEqual([
      {
        id: "model-a",
        status: "failed",
        exit_code: null,
        reason: "output-limit",
      },
    ]);
  });

  it("probe output text is never stored", async () => {
    const cwd = makeTempDir("aidlc-models-probe-");
    const results = await probeModels(CLIENT, ["model-a", "model-fail"], {
      cwd,
    });
    expect(results).toHaveLength(2);
    expect(JSON.stringify(results)).not.toContain(PROBE_MARKER);
    expect(JSON.stringify(results)).not.toContain("person@example.invalid");
    for (const result of results) {
      expect(
        Object.keys(result).every((key) =>
          ["id", "status", "exit_code", "reason"].includes(key),
        ),
      ).toBe(true);
    }
    expect(
      results.map((result) => probeValue(result)).join("\n"),
    ).not.toContain(PROBE_MARKER);
  });

  it("the recorded probe value is the status with the exit code or reason", () => {
    const cases: [ProbeResult, string][] = [
      [{ id: "m", status: "ok", exit_code: 0 }, "ok"],
      [{ id: "m", status: "failed", exit_code: 3, reason: "exit" }, "failed:3"],
      [
        { id: "m", status: "failed", exit_code: null, reason: "not-installed" },
        "failed:not-installed",
      ],
      [
        { id: "m", status: "failed", exit_code: null, reason: "timeout" },
        "failed:timeout",
      ],
      [
        { id: "m", status: "failed", exit_code: null, reason: "signal" },
        "failed:signal",
      ],
      [
        { id: "m", status: "failed", exit_code: null, reason: "output-limit" },
        "failed:output-limit",
      ],
      [{ id: "m", status: "skipped", exit_code: null }, "skipped"],
    ];
    for (const [result, expected] of cases) {
      expect(probeValue(result), expected).toBe(expected);
    }
  });

  it("probeArgv keeps the length and touches only placeholder elements (property)", () => {
    expect(probeArgv(["c", "-m", "{model}"], "model-a")).toEqual([
      "c",
      "-m",
      "model-a",
    ]);
    const elements = fc.constantFrom(
      "client",
      "--model",
      "{model}",
      "--model={model}",
      "x{model}y",
      "--print",
      "{model}:{model}",
    );
    const ids = fc
      .stringMatching(/^[A-Za-z0-9._:/@-]{1,40}$/)
      .filter((id) => MODEL_ID_PATTERN.test(id));
    fc.assert(
      fc.property(
        fc.array(elements, { minLength: 1, maxLength: 8 }),
        ids,
        (command, id) => {
          const argv = probeArgv(command, id);
          expect(argv).toHaveLength(command.length);
          command.forEach((element, index) => {
            expect(argv[index]).toBe(
              element.includes("{model}")
                ? element.split("{model}").join(id)
                : element,
            );
          });
        },
      ),
      { numRuns: 100 },
    );
  });
});
