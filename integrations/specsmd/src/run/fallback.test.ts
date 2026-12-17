// EN: Tests of the limit-error fallback (stories limit-error-fallback AC-1..AC-6, free-usage-report AC-1..AC-3): the pure
// EN: classifier over fixtures captured from `opencode run --format json`, the `aidlc-run fallback` command on a topic
// EN: repository with free routing enabled, routing at start and freeze, and the free usage table of the report.
// RU: Тесты фолбэка при ошибке лимита (истории limit-error-fallback AC-1..AC-6, free-usage-report AC-1..AC-3): чистый
// RU: классификатор по фикстурам, снятым с `opencode run --format json`, команда `aidlc-run fallback` на репозитории
// RU: topic с включенной бесплатной маршрутизацией, маршрутизация при запуске и заморозке и таблица бесплатного
// RU: использования отчета.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { readRunRecords, runsFileFor } from "../models/runs/log.js";
import { buildReport, renderReport } from "../models/report/report.js";
import { makeRecord, runIn } from "../models/runs/test-helpers.js";
import { gitSync } from "../shared/test-helpers.js";
import { classifyEnd } from "./fallback-class.js";
import {
  B,
  cleanEnv,
  cleanupTempDirs,
  makeFakeExec,
  makeRunFixture,
  modelRulesYaml,
  schedulerRuns,
  resultOf,
  runRun,
  type RunFixture,
} from "./test-helpers.js";
import type { RunExec } from "./types.js";

afterEach(cleanupTempDirs);

// EN: Output captured from `opencode run -m opencode/nonexistent-model --format json` (opencode 2.2.7).
// RU: Вывод, снятый с `opencode run -m opencode/nonexistent-model --format json` (opencode 2.2.7).
const NO_ROUTE =
  '{"type":"error","timestamp":1797326027955,"sessionID":"ses_d8705498effeGRXZ5AY69h0lhx","error":{"type":"provider.no-route","message":"Model unavailable: opencode/nonexistent-model"}}';

const event = (type: string, message: string, extra = ""): string =>
  `{"type":"error","error":{"type":"${type}","message":"${message}"${extra}}}`;

describe("limit-error-fallback AC-4: classifier over captured events", () => {
  const FIXTURES: readonly [string, string, string][] = [
    ["captured provider.no-route", NO_ROUTE, "availability"],
    [
      "HTTP 429 by status",
      event("provider.error", "request failed", ',"status":429'),
      "limit",
    ],
    [
      "HTTP 429 in the data of the error",
      event("api", "x", ',"data":{"statusCode":429}'),
      "limit",
    ],
    ["rate in the type", event("provider.rate-limit", "slow down"), "limit"],
    [
      "quota in the message",
      event("provider.error", "Quota exceeded"),
      "limit",
    ],
    [
      "limit in the message",
      event("provider.error", "Free usage limit reached"),
      "limit",
    ],
    [
      "model not available",
      event("provider.error", "model not available"),
      "availability",
    ],
    [
      "provider unreachable",
      event("network", "provider unreachable"),
      "availability",
    ],
    ["connection refused", event("network", "ECONNREFUSED"), "availability"],
  ];

  it.each(FIXTURES)("%s is class %s", (_name, output, expected) => {
    expect(classifyEnd({ state: "failed", output }).class).toBe(expected);
  });

  it("the last error event of mixed output decides, events inside a string envelope are found", () => {
    const output = [
      '{"type":"text","part":{"text":"working"}}',
      event("provider.error", "transient glitch"),
      NO_ROUTE,
    ].join("\n");
    expect(classifyEnd({ state: "failed", output }).class).toBe("availability");
    const envelope = JSON.stringify({ result: { output: NO_ROUTE } });
    expect(classifyEnd({ state: "failed", output: envelope })).toEqual({
      class: "availability",
      type: "provider.no-route",
    });
  });

  it("AC-2: stage, test and refused-command errors, plain text and a completed end are class other", () => {
    for (const output of [
      event("stage.failed", "stage implement failed"),
      event("tool.error", "command refused by the permission profile"),
      event("test.failed", "2 tests failed in generate and migrate"),
      "Error: rate limit exceeded (plain text, not an event)",
      "",
    ]) {
      expect(classifyEnd({ state: "failed", output }).class, output).toBe(
        "other",
      );
    }
    expect(classifyEnd({ state: "completed", output: NO_ROUTE }).class).toBe(
      "other",
    );
  });

  it("property: output without a structured error event is never a limit or availability error", () => {
    fc.assert(
      fc.property(
        fc.string().filter((text) => !text.includes('"error"')),
        (output) => classifyEnd({ state: "failed", output }).class === "other",
      ),
    );
  });
});

// EN: Project rules with the free tier, `free_routing` for the worker stage and a cooldown of 30 minutes.
// RU: Правила проекта с бесплатным уровнем, `free_routing` для стадии рабочего и паузой 30 минут.
function freeFixture(backend: string | null = "orca"): RunFixture {
  const fixture = makeRunFixture({ projectBackend: backend });
  writeFileSync(
    join(fixture.root, "memory-bank", "model-selection.yaml"),
    `${modelRulesYaml()}  opencode:
    tiers:
      free: { models: [opencode/a-free] }
free_routing:
  enabled: true
  stages: [construction.worker, construction.simple.implement]
  cooldown_minutes: 30
`,
  );
  gitSync(fixture.root, "add", "-A");
  gitSync(fixture.root, "commit", "-q", "-m", "enable free routing");
  return fixture;
}

// EN: Process runner that answers the Orca launch steps and the output read; every other call goes to the fixture runner.
// RU: Запуск процессов, отвечающий на шаги запуска Orca и чтение вывода; остальные вызовы идут в исполнитель фикстуры.
function launchExec(
  fixture: RunFixture,
  output: string,
): { exec: RunExec; calls: string[][] } {
  const fake = makeFakeExec(fixture);
  const calls: string[][] = [];
  const reply = (argv: readonly string[], stdout: string) => ({
    argv,
    status: 0,
    signal: null,
    stdout,
    stderr: "",
    stdoutBytes: Buffer.from(stdout),
    durationMs: 1,
  });
  const exec: RunExec = (argv, options) => {
    const [, first, second] = argv;
    if (first === "terminal" && second === "create") {
      calls.push([...argv]);
      return Promise.resolve(
        reply(
          argv,
          JSON.stringify({ result: { terminal: { handle: "term_1" } } }),
        ),
      );
    }
    if (first === "terminal" && second === "wait") {
      calls.push([...argv]);
      return Promise.resolve(
        reply(argv, JSON.stringify({ result: { wait: { satisfied: true } } })),
      );
    }
    if (first === "orchestration" && second === "worker-start") {
      calls.push([...argv]);
      return Promise.resolve(
        reply(
          argv,
          JSON.stringify({ result: { dispatchId: "ctx_fallback1" } }),
        ),
      );
    }
    if (first === "orchestration" && second === "worker-read") {
      calls.push([...argv]);
      return Promise.resolve(reply(argv, output));
    }
    return fake.exec(argv, options);
  };
  return { exec, calls };
}

const stateOf = async (fixture: RunFixture) => ({
  runs: await schedulerRuns(fixture.root),
});

describe("limit-error-fallback AC-1, AC-3, AC-5, AC-6: start, fallback and finish", () => {
  it("routes the start to opencode, falls back once on a limit error in the same worktree and records it", async () => {
    const fixture = freeFixture();
    const { exec, calls } = launchExec(fixture, NO_ROUTE);

    // AC-6: a routable bolt starts with the free agent and model and without effort.
    const started = await runRun(
      fixture,
      [
        "start",
        B.simple,
        "--backend",
        "orca",
        "--handle",
        "ctx_free0001",
        "--json",
      ],
      { exec },
    );
    expect(started.code, started.stderr).toBe(0);
    const first = resultOf(started);
    expect(first["client"]).toBe("opencode");
    expect(first["model"]).toBe("opencode/a-free");
    expect(first["effort"]).toBeNull();
    const launch = (first["launch"] as { argv: string[] }).argv;
    expect(launch).toEqual(
      expect.arrayContaining([
        "--agent",
        "opencode",
        "--model",
        "opencode/a-free",
      ]),
    );
    expect(launch).not.toContain("--effort");

    // AC-1, AC-5: a limit-class end relaunches on the main client within 5 s, in the same worktree.
    const fell = await runRun(
      fixture,
      ["fallback", B.simple, "--orca-dispatch", "ctx_free0001", "--json"],
      { exec },
    );
    expect(fell.code, fell.stderr).toBe(0);
    const body = resultOf(fell);
    expect(body["fallback"]).toBe(true);
    expect(body["class"]).toBe("availability");
    expect(body["fallback_from"]).toBe("opencode/a-free");
    expect(body["prepared_ms"] as number).toBeLessThan(5000);
    expect(body["handle"]).toBe("ctx_fallback1");
    const prepared = body["run"] as Record<string, unknown>;
    expect(prepared["client"]).not.toBe("opencode");
    expect(prepared["worktree"]).toBe(first["worktree"]);
    const brief = readFileSync(String(prepared["brief"]), "utf8");
    expect(brief).toContain("partially done");

    const runs = (await stateOf(fixture)).runs;
    expect(runs).toHaveLength(2);
    expect(runs[0]).toMatchObject({ status: "failed" });
    expect(runs[1]).toMatchObject({ resumes: 0, ended: null });
    expect(runs[1]?.notes).toEqual(
      expect.arrayContaining([
        "fallback_from:opencode/a-free",
        "fallback_reason:availability",
      ]),
    );

    // The attempt is recorded and the cooldown is written.
    const records = await readRunRecords(
      runsFileFor(fixture.root, { bolt: B.simple }),
    );
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      client: "opencode",
      model: "opencode/a-free",
      outcome: "failed",
    });
    expect(records[0]?.notes).toContain("fallback-trigger:availability");
    expect(
      readFileSync(
        join(fixture.root, "memory-bank", "model-selection.state.yaml"),
        "utf8",
      ),
    ).toContain("blocked_until");

    // AC-3: the relaunched worker failing again gives no second fallback.
    const again = await runRun(
      fixture,
      ["fallback", B.simple, "--orca-dispatch", "ctx_fallback1", "--json"],
      { exec },
    );
    expect(again.code, again.stderr).toBe(0);
    expect(resultOf(again)).toMatchObject({
      fallback: false,
      reason: "the run is not on the free client",
    });
    expect((await stateOf(fixture)).runs).toHaveLength(2);
    expect(calls.filter((call) => call[2] === "worker-start")).toHaveLength(1);

    // free-usage-report AC-2: the record of the fallback run carries the source and the class.
    const finished = await runRun(
      fixture,
      ["finish", B.simple, "--outcome", "failed", "--json"],
      { exec },
    );
    expect(finished.code, finished.stderr).toBe(0);
    const all = await readRunRecords(
      runsFileFor(fixture.root, { bolt: B.simple }),
    );
    expect(all).toHaveLength(2);
    expect(all[1]).toMatchObject({
      fallback_from: "opencode/a-free",
      fallback_reason: "availability",
    });
    expect(all[1]?.client).not.toBe("opencode");
  });

  it("AC-2: an error of another class gives no relaunch and no cooldown", async () => {
    const fixture = freeFixture();
    const { exec, calls } = launchExec(
      fixture,
      event("stage.failed", "stage implement failed"),
    );
    const started = await runRun(
      fixture,
      [
        "start",
        B.simple,
        "--backend",
        "orca",
        "--handle",
        "ctx_free0002",
        "--json",
      ],
      { exec },
    );
    expect(started.code, started.stderr).toBe(0);

    const fell = await runRun(
      fixture,
      ["fallback", B.simple, "--orca-dispatch", "ctx_free0002", "--json"],
      { exec },
    );

    expect(fell.code, fell.stderr).toBe(0);
    expect(resultOf(fell)).toMatchObject({ fallback: false, class: "other" });
    expect((await stateOf(fixture)).runs).toHaveLength(1);
    expect(calls.filter((call) => call[2] === "worker-start")).toHaveLength(0);
    expect(() =>
      readFileSync(
        join(fixture.root, "memory-bank", "model-selection.state.yaml"),
      ),
    ).toThrow();
  });

  it("a relaunch on a subagent main client prints the spawn spec and sets no handle", async () => {
    const fixture = freeFixture("auto");
    const { exec } = launchExec(fixture, NO_ROUTE);
    const started = await runRun(
      fixture,
      [
        "start",
        B.simple,
        "--backend",
        "orca",
        "--handle",
        "ctx_free0003",
        "--json",
      ],
      { exec },
    );
    expect(started.code, started.stderr).toBe(0);

    const fell = await runRun(
      fixture,
      ["fallback", B.simple, "--orca-dispatch", "ctx_free0003", "--json"],
      { exec },
    );

    expect(fell.code, fell.stderr).toBe(0);
    const body = resultOf(fell);
    expect(body["handle"]).toBeNull();
    expect((body["run"] as Record<string, unknown>)["spawn"]).not.toBeNull();
  });

  it("a worker role is refused and a bolt without an active run is refused", async () => {
    const fixture = freeFixture();
    const refused = await runRun(fixture, ["fallback", B.simple, "--json"], {
      env: cleanEnv({ AIDLC_ROLE: "worker" }),
    });
    expect(refused.code).toBe(3);
    const none = await runRun(fixture, ["fallback", B.simple, "--json"]);
    expect(none.code).toBe(3);
    expect(none.stderr).toContain("no active run");
  });

  it("AC-6: a non-routable bolt launches as before (the tdd worker stays on the main client)", async () => {
    const fixture = freeFixture();
    const started = await runRun(
      fixture,
      ["start", B.short, "--backend", "subagent", "--json"],
      { exec: makeFakeExec(fixture).exec },
    );
    expect(started.code, started.stderr).toBe(0);
    expect(resultOf(started)["client"]).not.toBe("opencode");
  });

  it("AC-6: freeze records the routed assignment of a routable bolt", async () => {
    const fixture = freeFixture();
    const frozen = await runIn(fixture.root, [
      "freeze",
      "--bolt",
      B.simple,
      "--json",
    ]);
    expect(frozen.code, frozen.stderr).toBe(0);
    const file = join(
      fixture.root,
      "memory-bank",
      "bolts",
      B.simple,
      "models",
      "assignment.json",
    );
    const stages = (
      JSON.parse(readFileSync(file, "utf8")) as {
        stages: Record<string, { client: string; model: string }>;
      }
    ).stages;
    expect(stages["construction.simple.implement"]).toMatchObject({
      client: "opencode",
      model: "opencode/a-free",
    });
  });
});

describe("free-usage-report", () => {
  const records = [
    makeRecord({
      client: "opencode",
      model: "opencode/a-free",
      outcome: "completed",
    }),
    makeRecord({
      client: "opencode",
      model: "opencode/a-free",
      outcome: "failed",
    }),
    makeRecord({
      client: "claude-code",
      model: "sonnet",
      fallback_from: "opencode/a-free",
      fallback_reason: "limit",
    }),
    makeRecord({ client: "claude-code", model: "sonnet" }),
  ];

  it("AC-1: rows are grouped by client and model and opencode rows show runs, successes and fallbacks separately", () => {
    const report = buildReport({ records, prices: {}, signals: [] });
    expect(report.free_usage).toEqual({
      available: true,
      rows: [
        {
          client: "claude-code",
          fallback_runs: 1,
          fell_back: 0,
          model: "sonnet",
          runs: 2,
          successful: 2,
        },
        {
          client: "opencode",
          fallback_runs: 0,
          fell_back: 1,
          model: "opencode/a-free",
          runs: 2,
          successful: 1,
        },
      ],
    });
    expect(renderReport(report)).toContain(
      "opencode | opencode/a-free | runs 2 | successful 1 | fallback runs 0 | fell back 1",
    );
  });

  it("AC-3: with audit_log off the report states that records are unavailable instead of zeros", () => {
    const report = buildReport({
      records: [],
      prices: {},
      signals: [],
      auditLog: false,
    });
    expect(report.free_usage).toEqual({ available: false, rows: [] });
    const text = renderReport(report);
    expect(text).toContain("unavailable: audit_log is off");
    expect(text).not.toContain("fell back 0");
  });
});
