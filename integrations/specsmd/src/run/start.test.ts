// EN: Tests of `aidlc-run start` on a topic repository: result contract, refusals, dry run, rollback, model of
// EN: `construction.worker`, backend selection with settings and an injected Orca probe, run state, admission by the
// EN: scheduler, recording and resume (stories bolt-runner-contract, backend-selection, stage-delegation-reconcile
// EN: AC-7/EC-2; runner-plan PC-10..PC-12; worker-permission-profile EC-2; aidlc-run-wiring AC-2, AC-3, EC-1, EC-2).
// EN: `aidlc-git` runs in process; Orca answers come from the fake process runner.
// RU: Тесты `aidlc-run start` на репозитории topic: контракт результата, отказы, пробный прогон, откат, модель
// RU: `construction.worker`, выбор бэкенда с настройками и подставной проверкой Orca, состояние запусков, допуск
// RU: планировщиком, запись и продолжение (истории bolt-runner-contract, backend-selection, stage-delegation-reconcile
// RU: AC-7/EC-2; runner-plan PC-10..PC-12; worker-permission-profile EC-2; aidlc-run-wiring AC-2, AC-3, EC-1, EC-2).
// RU: `aidlc-git` выполняется в процессе; ответы Orca дает поддельный запуск процессов.
import {
  existsSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, isAbsolute, join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { gitSync, makeTempDir } from "../shared/test-helpers.js";
import { loadExecutionConfig } from "./execution-config.js";
import { admitStart } from "./scheduler/admit.js";
import { readIntentBolts } from "./scheduler/dag.js";
import { limitsFromConfig } from "./scheduler/limits.js";
import { readRunState as readSchedulerState } from "./scheduler/state.js";
import type {
  LimitKey,
  LoadedLimits,
  RunEntry as SchedulerRunEntry,
} from "./scheduler/types.js";
import {
  B,
  INTENT,
  NOW,
  briefPath,
  cleanEnv,
  cleanupTempDirs,
  expectNothingCreated,
  field,
  hasBoltBranch,
  makeFakeExec,
  makeRunFixture,
  profilePath,
  resultOf,
  runDir,
  runEntryOf,
  runRun,
  runStateFile,
  runStateText,
  schedulerRun,
  schedulerRuns,
  writeSchedulerRuns,
  type FakeExec,
  type RunFixture,
  type RunFixtureOptions,
  type RunResult,
  type TestPorts,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

async function start(
  fixture: RunFixture,
  bolt: string,
  args: readonly string[],
  fake: FakeExec,
  env = cleanEnv(),
  ports: TestPorts = {},
): Promise<RunResult> {
  return runRun(fixture, ["start", bolt, ...args, "--json"], {
    exec: fake.exec,
    env,
    ports,
  });
}

function worktreeOf(fixture: RunFixture, bolt: string): string {
  return join(fixture.env.root, `bolt-${bolt}`);
}

function launchCalls(fake: FakeExec): string[][] {
  return fake
    .orcaCalls()
    .filter(
      (call) =>
        (call[1] === "terminal" && call[2] === "create") ||
        (call[1] === "orchestration" && call[2] === "worker-start"),
    );
}

async function backendOf(
  options: RunFixtureOptions,
  bolt: string,
  orca: "reachable" | "missing" = "reachable",
): Promise<{ run: RunResult; result: Record<string, unknown> }> {
  const fixture = makeRunFixture(options);
  const fake = makeFakeExec(fixture, { orca });
  const run = await start(fixture, bolt, ["--dry-run"], fake);
  return { run, result: resultOf(run) };
}

describe("aidlc-run start contract", () => {
  it("bolt-runner-contract#AC-2 an orca start exits 0 with the result fields and the worker-start argv of the resolved binary", async () => {
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture);
    const run = await start(fixture, B.long, ["--backend", "orca"], fake);
    expect(run.code, run.stderr).toBe(0);
    const result = resultOf(run);
    const worktree = worktreeOf(fixture, B.long);
    expect(result).toMatchObject({
      bolt: B.long,
      backend: "orca",
      rule: "flag",
      model: "sonnet",
      effort: "medium",
      worktree,
      branch: `bolt/${B.long}`,
      brief: briefPath(fixture.root, B.long),
      permission_profile: profilePath(fixture.root, B.long),
    });
    expect(isAbsolute(String(result["worktree"]))).toBe(true);
    expect(existsSync(worktree)).toBe(true);
    const argv = field(result, "launch")["argv"] as unknown[];
    expect(Array.isArray(argv)).toBe(true);
    expect(argv.every((word) => typeof word === "string")).toBe(true);
    expect(argv[0]).toBe("orca-ide");
    expect(argv.slice(1, 3)).toEqual(["orchestration", "worker-start"]);
    expect(argv[argv.indexOf("--worktree") + 1]).toBe(`path:${worktree}`);
    expect(argv[argv.indexOf("--spec") + 1]).toBe(
      briefPath(fixture.root, B.long),
    );
    expect(argv).not.toContain("current");
    expect(fake.gitCalls()).toHaveLength(1);
    expect(fake.gitCalls()[0]).toEqual(
      expect.arrayContaining(["bolt", "start", B.long, "--isolated"]),
    );
    expect(launchCalls(fake)).toEqual([]);
  });

  it("runner-plan#PC-10 an orca start prints the prepare array of the terminal and the takeover argv with the terminal placeholder", async () => {
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture);
    const run = await start(fixture, B.long, ["--backend", "orca"], fake);
    expect(run.code, run.stderr).toBe(0);
    const launch = field(resultOf(run), "launch");
    const worktree = worktreeOf(fixture, B.long);
    const prepare = launch["prepare"] as string[];
    expect(prepare.slice(0, 7)).toEqual([
      "orca-ide",
      "terminal",
      "create",
      "--worktree",
      `path:${worktree}`,
      "--title",
      B.long,
    ]);
    expect(prepare.at(-1)).toBe("--json");
    expect(prepare[prepare.indexOf("--command") + 1]).toBe(
      `env AIDLC_ROLE=worker AIDLC_BACKEND=orca AIDLC_BOLT=${B.long} AIDLC_COORDINATOR_ROOT='${fixture.root}' claude --model sonnet --effort medium --permission-mode dontAsk --settings '${profilePath(fixture.root, B.long)}'`,
    );
    expect(launch["argv"]).toEqual([
      "orca-ide",
      "orchestration",
      "worker-start",
      "--terminal",
      "{terminal}",
      "--worktree",
      `path:${worktree}`,
      "--spec",
      briefPath(fixture.root, B.long),
    ]);
  });

  it("bolt-runner-contract#AC-3 a subagent start prints the spawn spec of the decision table and starts no process", async () => {
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture);
    const run = await start(fixture, B.long, ["--backend", "subagent"], fake);
    expect(run.code, run.stderr).toBe(0);
    const result = resultOf(run);
    const spawn = field(result, "spawn");
    expect(spawn).toMatchObject({
      agent_type: "aidlc-bolt-worker",
      model: "sonnet",
      effort: "medium",
      run_in_background: true,
      isolation: null,
      workdir: worktreeOf(fixture, B.long),
      prompt_file: briefPath(fixture.root, B.long),
    });
    expect(typeof spawn["description"]).toBe("string");
    expect(String(spawn["description"])).not.toBe("");
    expect(result).toMatchObject({ backend: "subagent", rule: "flag" });
    expect(fake.gitCalls()[0]).toEqual(
      expect.arrayContaining(["bolt", "start", B.long, "--isolated"]),
    );
    expect(launchCalls(fake)).toEqual([]);
    expect(
      fake.calls.some((call) =>
        call.some((word) => /(^|\/)claude$/.test(word)),
      ),
    ).toBe(false);
  });

  it("bolt-runner-contract#AC-5 an unknown bolt, a bolt not planned and a bolt with a missing required bolt exit 3 and create nothing", async () => {
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture);
    const unknown = await start(
      fixture,
      "core-nosuch-1a2b3c4d",
      ["--backend", "subagent"],
      fake,
    );
    expect(unknown.code).toBe(3);
    expect(unknown.stderr).toContain("core-nosuch-1a2b3c4d");
    expect(unknown.stderr).toMatch(/unknown|not found|does not exist/);
    expectNothingCreated(fixture, "core-nosuch-1a2b3c4d");
    const active = await start(
      fixture,
      B.active,
      ["--backend", "subagent"],
      fake,
    );
    expect(active.code).toBe(3);
    expect(active.stderr).toContain("in-progress");
    expectNothingCreated(fixture, B.active);
    const needs = await start(
      fixture,
      B.needs,
      ["--backend", "subagent"],
      fake,
    );
    expect(needs.code).toBe(3);
    expect(needs.stderr).toContain(B.missing);
    expectNothingCreated(fixture, B.needs);
    const ready = await start(
      fixture,
      B.ready,
      ["--backend", "subagent", "--dry-run"],
      fake,
    );
    expect(ready.code, ready.stderr).toBe(0);
  });

  it("bolt-runner-contract#AC-6 a dry run prints the same result with dry_run true and creates nothing", async () => {
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture);
    const run = await start(
      fixture,
      B.long,
      ["--backend", "orca", "--dry-run"],
      fake,
    );
    expect(run.code, run.stderr).toBe(0);
    const result = resultOf(run);
    expect(result).toMatchObject({
      dry_run: true,
      bolt: B.long,
      backend: "orca",
      rule: "flag",
      model: "sonnet",
      effort: "medium",
      brief: briefPath(fixture.root, B.long),
      permission_profile: profilePath(fixture.root, B.long),
    });
    expect(isAbsolute(String(result["worktree"]))).toBe(true);
    expect(field(result, "launch")["argv"]).toBeDefined();
    expect(fake.gitCalls()).toEqual([]);
    expectNothingCreated(fixture, B.long);
    const subagent = await start(
      fixture,
      B.short,
      ["--backend", "subagent", "--dry-run"],
      fake,
    );
    expect(subagent.code, subagent.stderr).toBe(0);
    expect(resultOf(subagent)["dry_run"]).toBe(true);
    expect(field(resultOf(subagent), "spawn")["agent_type"]).toBe(
      "aidlc-bolt-worker",
    );
    expectNothingCreated(fixture, B.short);
    // EN: Finding f-45133c0a7644: the dry run predicts the result of a real start of the same bolt.
    // RU: Замечание f-45133c0a7644: пробный прогон предсказывает результат настоящего запуска того же болта.
    const real = await start(fixture, B.long, ["--backend", "orca"], fake);
    expect(real.code, real.stderr).toBe(0);
    const withoutDryRun = (value: Record<string, unknown>) =>
      Object.fromEntries(
        Object.entries(value).filter(([key]) => key !== "dry_run"),
      );
    expect(withoutDryRun(result)).toEqual(withoutDryRun(resultOf(real)));
  });

  it("bolt-runner-contract#AC-8 the model and effort of a whole-bolt worker resolve from construction.worker", async () => {
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture);
    const expected: [string, string, string][] = [
      [B.long, "sonnet", "medium"],
      [B.many, "sonnet", "medium"],
      [B.short, "sonnet", "medium"],
    ];
    for (const [bolt, model, effort] of expected) {
      const run = await start(
        fixture,
        bolt,
        ["--backend", "subagent", "--dry-run"],
        fake,
      );
      expect(run.code, run.stderr).toBe(0);
      expect(resultOf(run), bolt).toMatchObject({ model, effort });
      expect(field(resultOf(run), "spawn"), bolt).toMatchObject({
        model,
        effort,
      });
    }
  });

  it("bolt-runner-contract#EC-1 a bolt that is already running exits 3 and creates nothing more", async () => {
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture);
    const first = await start(
      fixture,
      B.ready,
      ["--backend", "subagent"],
      fake,
    );
    expect(first.code, first.stderr).toBe(0);
    const gitCalls = fake.gitCalls().length;
    const second = await start(
      fixture,
      B.ready,
      ["--backend", "subagent"],
      fake,
    );
    expect(second.code).toBe(3);
    expect(second.stderr).toContain(`bolt ${B.ready} is already running`);
    expect(fake.gitCalls()).toHaveLength(gitCalls);
    expect(runEntryOf(fixture.root, B.ready)?.["ended"] ?? null).toBeNull();
  });

  it("bolt-runner-contract#EC-4 a failed aidlc-git bolt start rolls back the brief, the profile and the run state and reports its exit code", async () => {
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture, { gitExit: 4 });
    const run = await start(fixture, B.short, ["--backend", "subagent"], fake);
    expect(run.code).not.toBe(0);
    expect(fake.gitCalls()).toHaveLength(1);
    expect(run.stderr).toMatch(/\b4\b/);
    expect(existsSync(briefPath(fixture.root, B.short))).toBe(false);
    expect(existsSync(profilePath(fixture.root, B.short))).toBe(false);
    expect(runEntryOf(fixture.root, B.short)).toBeUndefined();
    expect(hasBoltBranch(fixture, B.short)).toBe(false);
  });

  it("worker-permission-profile#EC-2 an owned_paths entry with a parent segment or an absolute path exits 3", async () => {
    const fixture = makeRunFixture({ unsafeOwnedPaths: true });
    const fake = makeFakeExec(fixture);
    for (const bolt of [B.dotdot, B.absolute]) {
      const run = await start(fixture, bolt, ["--backend", "subagent"], fake);
      expect(run.code, bolt).toBe(3);
      expect(run.stderr).toMatch(/owned_paths|\.\.\/outside|\/etc/);
      expectNothingCreated(fixture, bolt);
    }
  });

  it("runner-plan#PC-12 the run state has schema aidlc-run-state/v1 and keeps concurrent starts without temporary files", async () => {
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture);
    const [one, two] = await Promise.all([
      start(fixture, B.short, ["--backend", "subagent"], fake),
      start(fixture, B.simple, ["--backend", "subagent"], fake),
    ]);
    expect(one.code, one.stderr).toBe(0);
    expect(two.code, two.stderr).toBe(0);
    const state = JSON.parse(
      readFileSync(runStateFile(fixture.root), "utf8"),
    ) as Record<string, unknown>;
    expect(state["schema"]).toBe("aidlc-run-state/v1");
    expect(runEntryOf(fixture.root, B.short)).toMatchObject({
      backend: "subagent",
    });
    expect(runEntryOf(fixture.root, B.simple)).toMatchObject({
      backend: "subagent",
    });
    const leftovers = readdirSync(dirname(runStateFile(fixture.root))).filter(
      (name) => name.includes("run-state") && name !== "run-state.json",
    );
    expect(leftovers).toEqual([]);
  });
});

describe("aidlc-run start backend selection", () => {
  it("backend-selection#AC-1 without a flag the intent setting, the project setting and the table rules decide, with the rule in the result", async () => {
    const auto = await backendOf({}, B.long);
    expect(auto.run.code, auto.run.stderr).toBe(0);
    expect(auto.result).toMatchObject({ backend: "orca", rule: "long-bolt" });
    const intent = await backendOf({ intentBackend: "subagent" }, B.long);
    expect(intent.result).toMatchObject({
      backend: "subagent",
      rule: "intent-setting",
    });
    const project = await backendOf({ projectBackend: "orca" }, B.short);
    expect(project.result).toMatchObject({
      backend: "orca",
      rule: "project-setting",
    });
    const short = await backendOf({}, B.short);
    expect(short.result).toMatchObject({
      backend: "subagent",
      rule: "short-bolt",
    });
  });

  it("backend-selection#AC-2 the flag wins over every setting with rule flag", async () => {
    const fixture = makeRunFixture({
      intentBackend: "orca",
      projectBackend: "orca",
      personal: "orca",
    });
    const fake = makeFakeExec(fixture);
    for (const backend of ["subagent", "session", "orca"]) {
      const run = await start(
        fixture,
        B.long,
        ["--backend", backend, "--dry-run"],
        fake,
      );
      expect(run.code, run.stderr).toBe(0);
      expect(resultOf(run)).toMatchObject({ backend, rule: "flag" });
    }
  });

  it("backend-selection#AC-3 a forced orca with Orca unreachable exits 3 with the probe notes and creates nothing", async () => {
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture, { orca: "missing" });
    const flag = await start(fixture, B.short, ["--backend", "orca"], fake);
    expect(flag.code).toBe(3);
    expect(flag.stderr).toContain("orca unreachable");
    expectNothingCreated(fixture, B.short);
    const setting = makeRunFixture({ projectBackend: "orca" });
    const settingFake = makeFakeExec(setting, { orca: "missing" });
    const run = await start(setting, B.short, [], settingFake);
    expect(run.code).toBe(3);
    expect(run.stderr).toContain("orca unreachable");
    expectNothingCreated(setting, B.short);
  });

  it("backend-selection#AC-3 without a forced backend an unreachable Orca falls back to subagent with the notes in the result", async () => {
    const { run, result } = await backendOf({}, B.long, "missing");
    expect(run.code, run.stderr).toBe(0);
    expect(result).toMatchObject({
      backend: "subagent",
      rule: "subagent-fallback",
    });
    expect(result["notes"]).toEqual(
      expect.arrayContaining(["orca unreachable: orca-ide not found"]),
    );
  });

  it("backend-selection#AC-4 a forced subagent for a codex assignment exits 3 naming the client; auto selects orca by non-claude-client", async () => {
    const fixture = makeRunFixture({ client: "codex" });
    const fake = makeFakeExec(fixture);
    const forced = await start(
      fixture,
      B.short,
      ["--backend", "subagent", "--dry-run"],
      fake,
    );
    expect(forced.code).toBe(3);
    expect(forced.stderr).toContain("codex");
    const auto = await start(fixture, B.short, ["--dry-run"], fake);
    expect(auto.code, auto.stderr).toBe(0);
    expect(resultOf(auto)).toMatchObject({
      backend: "orca",
      rule: "non-claude-client",
    });
  });

  it("backend-selection#AC-5 an intent setting outside auto|orca|subagent|session exits 5 naming the file and the key without falling back", async () => {
    for (const value of ["fast", "Orca"]) {
      const fixture = makeRunFixture({
        intentBackend: value,
        projectBackend: "subagent",
      });
      const fake = makeFakeExec(fixture);
      const run = await start(fixture, B.short, ["--dry-run"], fake);
      expect(run.code, value).toBe(5);
      expect(run.stderr).toContain(
        `memory-bank/intents/${INTENT}/requirements.md`,
      );
      expect(run.stderr).toContain("execution.backend");
      expect(run.stdout).not.toContain('"backend":"subagent"');
    }
  });

  it("backend-selection#AC-7 the same plan of bolts with backend auto, Orca reachable and unreachable, probes at most once per start", async () => {
    const plan: [string, [string, string] | null, [string, string] | null][] = [
      [B.long, ["orca", "long-bolt"], ["subagent", "subagent-fallback"]],
      [B.many, ["orca", "long-bolt"], ["subagent", "subagent-fallback"]],
      [B.short, ["subagent", "short-bolt"], ["subagent", "short-bolt"]],
      [B.simple, ["subagent", "short-bolt"], ["subagent", "short-bolt"]],
      [B.visible, ["orca", "visible-terminal"], null],
      [B.restart, ["orca", "survive-restart"], null],
    ];
    for (const orca of ["reachable", "missing"] as const) {
      const fixture = makeRunFixture({ projectBackend: "auto" });
      for (const [bolt, reachable, unreachable] of plan) {
        const fake = makeFakeExec(fixture, { orca });
        const expected = orca === "reachable" ? reachable : unreachable;
        const run = await start(fixture, bolt, ["--dry-run"], fake);
        expect(
          fake.statusCalls().length,
          `${orca} ${bolt}`,
        ).toBeLessThanOrEqual(1);
        if (expected === null) {
          expect(run.code, `${orca} ${bolt}`).toBe(3);
          continue;
        }
        expect(run.code, `${orca} ${bolt}: ${run.stderr}`).toBe(0);
        expect(resultOf(run), `${orca} ${bolt}`).toMatchObject({
          backend: expected[0],
          rule: expected[1],
        });
      }
    }
  });

  it("backend-selection#EC-1 intent auto wins over project orca: the decision-table rule applies", async () => {
    const { run, result } = await backendOf(
      { intentBackend: "auto", projectBackend: "orca" },
      B.short,
    );
    expect(run.code, run.stderr).toBe(0);
    expect(result).toMatchObject({ backend: "subagent", rule: "short-bolt" });
  });

  it("backend-selection#EC-2 a missing execution.yaml is backend auto", async () => {
    const long = await backendOf({ projectBackend: null }, B.long);
    expect(long.run.code, long.run.stderr).toBe(0);
    expect(long.result).toMatchObject({ backend: "orca", rule: "long-bolt" });
    const short = await backendOf({ projectBackend: null }, B.short);
    expect(short.result).toMatchObject({
      backend: "subagent",
      rule: "short-bolt",
    });
  });

  it("backend-selection#EC-4 a client other than claude-code with Orca unreachable exits 3 with rule non-claude-client", async () => {
    const fixture = makeRunFixture({ client: "codex" });
    const fake = makeFakeExec(fixture, { orca: "missing" });
    const run = await start(fixture, B.short, ["--dry-run"], fake);
    expect(run.code).toBe(3);
    expect(run.stderr).toContain("non-claude-client");
  });

  it("backend-selection#EC-5 a dry run with Orca reachable runs the probe and creates nothing", async () => {
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture);
    const run = await start(fixture, B.long, ["--dry-run"], fake);
    expect(run.code, run.stderr).toBe(0);
    expect(resultOf(run)).toMatchObject({ backend: "orca", dry_run: true });
    expect(fake.statusCalls()).toHaveLength(1);
    expectNothingCreated(fixture, B.long);
  });

  it("runner-plan#PC-11 a start by an Orca worker refuses forced orca and runs a long bolt on subagent", async () => {
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture);
    const env = cleanEnv({ AIDLC_ROLE: "worker" });
    const forced = await start(
      fixture,
      B.long,
      ["--backend", "orca", "--dry-run"],
      fake,
      env,
    );
    expect(forced.code).toBe(3);
    expect(forced.stderr).toContain(
      "orca unavailable: caller is an Orca worker",
    );
    const auto = await start(fixture, B.long, ["--dry-run"], fake, env);
    expect(auto.code, auto.stderr).toBe(0);
    expect(resultOf(auto)).toMatchObject({
      backend: "subagent",
      rule: "subagent-fallback",
    });
    const dispatched = makeFakeExec(fixture, { orca: "dispatch" });
    const live = await start(
      fixture,
      B.long,
      ["--dry-run"],
      dispatched,
      cleanEnv({ ORCA_TERMINAL_HANDLE: "term_abc" }),
    );
    expect(live.code, live.stderr).toBe(0);
    expect(resultOf(live)).toMatchObject({ backend: "subagent" });
    expect(dispatched.statusCalls().length).toBeLessThanOrEqual(1);
  });

  it("stage-delegation-reconcile#AC-7 the personal executor selects the backend with rule personal-override", async () => {
    const orca = await backendOf(
      { personal: "orca", projectBackend: "subagent" },
      B.short,
    );
    expect(orca.run.code, orca.run.stderr).toBe(0);
    expect(orca.result).toMatchObject({
      backend: "orca",
      rule: "personal-override",
    });
    const subagent = await backendOf(
      { personal: "subagent", projectBackend: "orca" },
      B.long,
    );
    expect(subagent.result).toMatchObject({
      backend: "subagent",
      rule: "personal-override",
    });
    const auto = await backendOf({ personal: "auto" }, B.long);
    expect(auto.result).toMatchObject({ backend: "orca", rule: "long-bolt" });
  });

  it("stage-delegation-reconcile#EC-2 a personal executor orca is honoured and never silently ignored", async () => {
    const fixture = makeRunFixture({ personal: "orca" });
    const fake = makeFakeExec(fixture, { orca: "missing" });
    const run = await start(fixture, B.short, ["--dry-run"], fake);
    expect(run.code).toBe(3);
    expect(run.stderr).toContain("orca unreachable");
    expect(existsSync(runDir(fixture.root, B.short))).toBe(false);
  });
});

// EN: State of a start that the admission must leave untouched: the run state text, the run directory, the git calls,
// EN: the work trees and the branches of the repository.
// RU: Состояние запуска, которое допуск должен оставить нетронутым: текст состояния запусков, каталог запуска, вызовы
// RU: git, рабочие деревья и ветки репозитория.
interface Snapshot {
  readonly runState: string | null;
  readonly gitCalls: number;
  readonly worktrees: string;
  readonly branches: string;
}

function snapshot(fixture: RunFixture, fake: FakeExec): Snapshot {
  return {
    runState: runStateText(fixture.root),
    gitCalls: fake.gitCalls().length,
    worktrees: gitSync(fixture.root, "worktree", "list", "--porcelain"),
    branches: gitSync(fixture.root, "branch", "--list"),
  };
}

function expectUnchanged(
  fixture: RunFixture,
  fake: FakeExec,
  before: Snapshot,
  bolt: string,
): void {
  expect(snapshot(fixture, fake)).toEqual(before);
  expect(existsSync(runDir(fixture.root, bolt)), "run directory").toBe(false);
  expect(launchCalls(fake)).toEqual([]);
}

interface StartRefusal {
  readonly reason: string;
  readonly options: RunFixtureOptions;
  // EN: Bolt started (simulated git step) before the refused one, or null.
  // RU: Болт, запущенный (с имитацией шага git) до отклоненного, или null.
  readonly first: string | null;
  readonly bolt: string;
  readonly ports: TestPorts;
  readonly expected: string;
}

const START_REFUSALS: readonly StartRefusal[] = [
  {
    reason: "limit",
    options: { limits: { max_parallel_bolts: 1 } },
    first: B.long,
    bolt: B.short,
    ports: {},
    expected: "limit:max_parallel_bolts=1",
  },
  {
    reason: "memory",
    options: {},
    first: null,
    bolt: B.short,
    ports: { scheduler: { memAvailableMb: () => Promise.resolve(100) } },
    expected: "memory:available=100MB<1024MB",
  },
  {
    reason: "overlapping owned_paths",
    options: {},
    first: B.short,
    bolt: B.overlap,
    ports: {},
    expected: `overlap:${B.short}:`,
  },
  {
    reason: "unmet dependency",
    options: {},
    first: null,
    bolt: B.ready,
    ports: { scheduler: { isIntegrated: () => Promise.resolve(false) } },
    expected: `requires:${B.done}`,
  },
];

describe("aidlc-run start admission by the scheduler", () => {
  it.each(START_REFUSALS)(
    "aidlc-run-wiring#AC-2 a scheduler refusal for $reason exits 3 with the scheduler message and launches nothing",
    async (refusal) => {
      const fixture = makeRunFixture(refusal.options);
      const fake = makeFakeExec(fixture, { gitStart: "simulated" });
      if (refusal.first !== null) {
        const first = await start(
          fixture,
          refusal.first,
          ["--backend", "subagent"],
          fake,
          cleanEnv(),
          refusal.ports,
        );
        expect(first.code, first.stderr).toBe(0);
      }
      const before = snapshot(fixture, fake);

      const run = await start(
        fixture,
        refusal.bolt,
        ["--backend", "subagent"],
        fake,
        cleanEnv(),
        refusal.ports,
      );

      expect(run.code, run.stderr).toBe(3);
      expect(run.stderr).toContain(`bolt ${refusal.bolt} cannot start:`);
      expect(run.stderr).toContain(refusal.expected);
      expectUnchanged(fixture, fake, before, refusal.bolt);
      expect(runEntryOf(fixture.root, refusal.bolt)).toBeUndefined();
    },
  );

  it("aidlc-run-wiring#AC-2 an admitted start records the run in the scheduler shape with the limits snapshot and sets the given handle", async () => {
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture);

    const run = await start(
      fixture,
      B.short,
      ["--backend", "subagent", "--handle", "agent-7"],
      fake,
    );

    expect(run.code, run.stderr).toBe(0);
    const runs = await schedulerRuns(fixture.root);
    expect(runs).toHaveLength(1);
    const entry = runs[0];
    expect(entry).toMatchObject({
      bolt: B.short,
      backend: "subagent",
      rule: "flag",
      model: "sonnet",
      effort: "medium",
      worktree: worktreeOf(fixture, B.short),
      branch: `bolt/${B.short}`,
      handle: "agent-7",
      status: "running",
      started: NOW,
      ended: null,
    });
    expect(entry?.limits).toEqual(
      limitsFromConfig(await loadExecutionConfig(fixture.root)),
    );
    expect(Array.isArray(entry?.notes)).toBe(true);
  });

  it("aidlc-run-wiring#AC-2 without --handle the admitted run stays starting with no handle until the handle is set", async () => {
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture);

    const run = await start(fixture, B.simple, ["--backend", "subagent"], fake);

    expect(run.code, run.stderr).toBe(0);
    const runs = await schedulerRuns(fixture.root);
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({
      bolt: B.simple,
      status: "starting",
      handle: null,
      worktree: worktreeOf(fixture, B.simple),
      branch: `bolt/${B.simple}`,
      ended: null,
    });
  });

  it("aidlc-run-wiring#EC-1 a dry run of a refused bolt exits 3 with the scheduler message and writes nothing", async () => {
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture);
    const before = snapshot(fixture, fake);

    const run = await start(
      fixture,
      B.short,
      ["--backend", "subagent", "--dry-run"],
      fake,
      cleanEnv(),
      { scheduler: { memAvailableMb: () => Promise.resolve(10) } },
    );

    expect(run.code, run.stderr).toBe(3);
    expect(run.stderr).toContain(`bolt ${B.short} cannot start:`);
    expect(run.stderr).toContain("memory:available=10MB<1024MB");
    expectUnchanged(fixture, fake, before, B.short);
    expectNothingCreated(fixture, B.short);
  });

  it("aidlc-run-wiring#EC-2 a start that fails after the git step removes its recorded run and leaves no starting run", async () => {
    const fixture = makeRunFixture();
    let during: string | null = null;
    const fake = makeFakeExec(fixture, {
      gitStart: "no-json",
      onBoltStart: () => {
        during = runStateText(fixture.root);
      },
    });

    const run = await start(fixture, B.short, ["--backend", "subagent"], fake);

    expect(run.code).not.toBe(0);
    expect(fake.gitCalls()).toHaveLength(1);
    // EN: The run was recorded by recordRun before the git step: a scheduler-shape starting entry.
    // RU: Запуск записан recordRun до шага git: запись starting в форме планировщика.
    expect(during, "run state during the git step").not.toBeNull();
    const recorded = (
      JSON.parse(String(during)) as { runs?: Record<string, unknown>[] }
    ).runs;
    expect(recorded).toEqual([
      expect.objectContaining({
        bolt: B.short,
        status: "starting",
        handle: null,
        ended: null,
        limits: expect.objectContaining({ max_parallel_bolts: 5 }) as unknown,
        notes: expect.any(Array) as unknown,
      }),
    ]);
    const runs = await schedulerRuns(fixture.root);
    expect(runs.filter((entry) => entry.bolt === B.short)).toEqual([]);
    expect(existsSync(briefPath(fixture.root, B.short))).toBe(false);
    expect(existsSync(profilePath(fixture.root, B.short))).toBe(false);
  });
});

describe("aidlc-run start --resume", () => {
  it("aidlc-run-wiring#AC-3 resume appends a run with resumeRun on the recorded worktree and branch without a new git step", async () => {
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture);
    const first = await start(
      fixture,
      B.short,
      ["--backend", "subagent", "--handle", "agent-1"],
      fake,
    );
    expect(first.code, first.stderr).toBe(0);
    const worktree = worktreeOf(fixture, B.short);
    rmSync(briefPath(fixture.root, B.short));
    const startCalls = fake.gitCalls().length;

    const run = await start(
      fixture,
      B.short,
      ["--backend", "subagent", "--resume"],
      fake,
    );

    expect(run.code, run.stderr).toBe(0);
    expect(fake.gitCalls()).toHaveLength(startCalls);
    const runs = await schedulerRuns(fixture.root);
    expect(runs).toHaveLength(2);
    expect(runs[0]).toMatchObject({
      bolt: B.short,
      status: "failed",
      ended: NOW,
    });
    expect(runs[0]?.notes).toContain("superseded by resume 1");
    expect(runs[1]).toMatchObject({
      bolt: B.short,
      resumes: 0,
      worktree,
      branch: `bolt/${B.short}`,
      ended: null,
    });
    expect(resultOf(run)["worktree"]).toBe(worktree);
    expect(readFileSync(briefPath(fixture.root, B.short), "utf8")).toContain(
      worktree,
    );
  });

  it("aidlc-run-wiring#AC-3 resume refuses a recorded worktree that is not registered in git worktree list", async () => {
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture);
    const stray = makeTempDir("aidlc-run-unregistered-");
    writeSchedulerRuns(fixture.root, [
      schedulerRun(B.short, {
        backend: "subagent",
        worktree: stray,
        branch: `bolt/${B.short}`,
        handle: "agent-1",
      }),
    ]);
    const before = snapshot(fixture, fake);

    const run = await start(
      fixture,
      B.short,
      ["--backend", "subagent", "--resume"],
      fake,
    );

    expect(run.code, run.stderr).toBe(3);
    expect(run.stderr).toContain(stray);
    expectUnchanged(fixture, fake, before, B.short);
  });
});

// EN: Bolts that may hold a run in the property: `overlap` shares the owned path of the started bolt `short`.
// RU: Болты, которые могут иметь запуск в свойстве: `overlap` разделяет путь владения запускаемого болта `short`.
const OTHERS = [B.long, B.many, B.simple, B.ddd, B.overlap] as const;

const LIMIT_KEYS: readonly LimitKey[] = [
  "backend",
  "max_parallel_bolts",
  "verifiers_per_bolt",
  "max_parallel_refuters",
  "min_free_memory_mb",
  "tests.max_parallel_runs",
  "tests.max_workers",
];

const otherRun = fc.record({
  bolt: fc.constantFrom(...OTHERS),
  status: fc.constantFrom("starting", "running", "finished", "failed"),
});

describe("aidlc-run start admission property", () => {
  it("aidlc-run-wiring#AC-2 property: start records a run iff admitStart admits the bolt, and a refused start changes no run state, work tree or branch", async () => {
    const fixture = makeRunFixture();
    const integrated = new Set<string>([B.done]);
    const details = await fc.check(
      fc.asyncProperty(
        fc.uniqueArray(otherRun, {
          maxLength: OTHERS.length,
          selector: (item) => item.bolt,
        }),
        fc.integer({ min: 1, max: 4 }),
        fc.constantFrom(0, 512, 1024, 2048),
        fc.option(fc.integer({ min: 0, max: 4096 }), { nil: undefined }),
        async (others, maxParallel, minFree, memory) => {
          rmSync(runDir(fixture.root, B.short), {
            recursive: true,
            force: true,
          });
          rmSync(runStateFile(fixture.root), { force: true });
          writeFileSync(
            join(fixture.root, "memory-bank", "execution.yaml"),
            `schema: aidlc-execution/v1\nmax_parallel_bolts: ${String(maxParallel)}\nmin_free_memory_mb: ${String(minFree)}\n`,
          );
          const runs: SchedulerRunEntry[] = others.map((item) =>
            schedulerRun(item.bolt, {
              backend: "subagent",
              status: item.status,
              ended:
                item.status === "starting" || item.status === "running"
                  ? null
                  : "2026-10-20T13:30:00Z",
            }),
          );
          if (runs.length > 0) {
            writeSchedulerRuns(fixture.root, runs);
          }
          const config = await loadExecutionConfig(fixture.root);
          const limits: LoadedLimits = {
            limits: limitsFromConfig(config),
            sources: Object.fromEntries(
              LIMIT_KEYS.map((key) => [key, "file"]),
            ) as LoadedLimits["sources"],
            file: "memory-bank/execution.yaml",
          };
          const expected = admitStart({
            bolt: B.short,
            nodes: await readIntentBolts(fixture.root, INTENT),
            state: await readSchedulerState(fixture.root, INTENT),
            integrated,
            limits,
            memAvailableMb: memory,
            ignoreLimits: false,
          });
          const fake = makeFakeExec(fixture, { gitStart: "simulated" });
          const before = snapshot(fixture, fake);

          const run = await start(
            fixture,
            B.short,
            ["--backend", "subagent"],
            fake,
            cleanEnv(),
            {
              scheduler: {
                memAvailableMb: () => Promise.resolve(memory),
                isIntegrated: (_root, _intent, bolt) =>
                  Promise.resolve(integrated.has(bolt)),
              },
            },
          );

          const after = await schedulerRuns(fixture.root);
          if (expected.admitted) {
            expect(run.code, run.stderr).toBe(0);
            expect(after).toHaveLength(runs.length + 1);
            expect(after.slice(0, runs.length)).toEqual(runs);
            expect(after.at(-1)).toMatchObject({
              bolt: B.short,
              ended: null,
            });
          } else {
            expect(run.code, run.stderr).toBe(3);
            expect(run.stderr).toContain(expected.message);
            expectUnchanged(fixture, fake, before, B.short);
          }
        },
      ),
      { numRuns: 15, seed: 20261028 },
    );
    // EN: The outcome of the property is checked as an assertion with the counterexample in the message.
    // RU: Итог свойства проверяется как утверждение с контрпримером в сообщении.
    expect(
      details.failed,
      `counterexample ${JSON.stringify(details.counterexample)}: ${String(details.errorInstance)}`,
    ).toBe(false);
  }, 120_000);
});
