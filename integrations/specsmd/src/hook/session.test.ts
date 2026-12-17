import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { withLock } from "../shared/fs-atomic.js";
import { cleanupTempDirs, makeRepo } from "../shared/test-helpers.js";
import { Project, acFinding } from "../gate/loop/test-helpers.js";
import { PHASES, type LoopState } from "../gate/loop/types.js";
import { mainStop, sessionStart } from "./session.js";
import {
  BOLT,
  input,
  makeEnv,
  makeHookRepo,
  NOW,
  V,
  writeState,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const AUTOMATIC = [
  "implementing",
  "verifying",
  "triaging",
  "deciding",
  "extending-tests",
] as const;
const MANUAL = PHASES.filter(
  (phase) =>
    !(AUTOMATIC as readonly string[]).includes(phase) &&
    phase !== "complete" &&
    phase !== "aborted",
);

function stateOf(root: string, bolt = BOLT): LoopState {
  return JSON.parse(
    readFileSync(
      join(root, `memory-bank/bolts/${bolt}/verification/state.json`),
      "utf8",
    ),
  ) as LoopState;
}

const stopInput = (root: string, extra: { stopHookActive?: boolean } = {}) =>
  input({ event: "Stop", cwd: root, ...extra });

describe("stop (AC-1, AC-2, AC-4)", () => {
  it.each(AUTOMATIC)(
    "blocks once in phase %s with the next command",
    async (phase) => {
      const root = makeHookRepo({ [BOLT]: { phase, round: 1 } });
      const first = await mainStop(stopInput(root), makeEnv());
      expect(first.kind).toBe("block");
      if (first.kind === "block") {
        expect(first.reason).toContain("aidlc-gate");
        expect(first.reason).toContain(`--bolt ${BOLT}`);
        expect(first.reason).toContain(`aidlc-gate escalate --bolt ${BOLT}`);
      }
      expect((await mainStop(stopInput(root), makeEnv())).kind).toBe("allow");
      const events = stateOf(root).history.filter(
        (entry) => entry.event === "stop-blocked",
      );
      expect(events).toHaveLength(1);
      expect(events[0]?.at).toBe(NOW);
    },
  );

  it("names the command of the phase: verifying -> ingest, deciding -> decide", async () => {
    const verifying = makeHookRepo({
      [BOLT]: { phase: "verifying", round: 2 },
    });
    const a = await mainStop(stopInput(verifying), makeEnv());
    if (a.kind === "block")
      expect(a.reason).toContain(`aidlc-gate ingest --bolt ${BOLT} --round 2`);
    const deciding = makeHookRepo({ [BOLT]: { phase: "deciding", round: 1 } });
    const b = await mainStop(stopInput(deciding), makeEnv());
    if (b.kind === "block")
      expect(b.reason).toContain(`aidlc-gate decide --bolt ${BOLT}`);
  });

  it.each(MANUAL)(
    "allows a stop in phase %s without touching the state",
    async (phase) => {
      const root = makeHookRepo({ [BOLT]: { phase } });
      const before = readFileSync(join(root, V, "state.json"), "utf8");
      expect((await mainStop(stopInput(root), makeEnv())).kind).toBe("allow");
      expect(readFileSync(join(root, V, "state.json"), "utf8")).toBe(before);
    },
  );

  it("blocks again after the loop entered the phase anew", async () => {
    const root = makeHookRepo({ [BOLT]: { phase: "verifying", round: 1 } });
    expect((await mainStop(stopInput(root), makeEnv())).kind).toBe("block");
    expect((await mainStop(stopInput(root), makeEnv())).kind).toBe("allow");
    const state = stateOf(root);
    writeState(root, {
      ...state,
      history: [
        ...state.history,
        { at: NOW, event: "green", from: "implementing", to: "verifying" },
      ],
    });
    expect((await mainStop(stopInput(root), makeEnv())).kind).toBe("block");
    expect((await mainStop(stopInput(root), makeEnv())).kind).toBe("allow");
  });

  it("blocks once more for the next phase", async () => {
    const root = makeHookRepo({ [BOLT]: { phase: "verifying", round: 1 } });
    await mainStop(stopInput(root), makeEnv());
    const state = stateOf(root);
    writeState(root, {
      ...state,
      phase: "triaging",
      history: [
        ...state.history,
        { at: NOW, event: "ingest", from: "verifying", to: "triaging" },
      ],
    });
    expect((await mainStop(stopInput(root), makeEnv())).kind).toBe("block");
  });

  it("allows when stop_hook_active is set and writes nothing", async () => {
    const root = makeHookRepo({ [BOLT]: { phase: "verifying", round: 1 } });
    const before = readFileSync(join(root, V, "state.json"), "utf8");
    expect(
      (await mainStop(stopInput(root, { stopHookActive: true }), makeEnv()))
        .kind,
    ).toBe("allow");
    expect(readFileSync(join(root, V, "state.json"), "utf8")).toBe(before);
  });

  it("allows without an active bolt", async () => {
    expect((await mainStop(stopInput(makeRepo({})), makeEnv())).kind).toBe(
      "allow",
    );
    const done = makeHookRepo({ [BOLT]: { phase: "complete" } });
    expect((await mainStop(stopInput(done), makeEnv())).kind).toBe("allow");
    expect((await mainStop(input({ event: "Stop" }), makeEnv())).kind).toBe(
      "allow",
    );
  });

  it("allows and logs when the state is unreadable", async () => {
    const root = makeHookRepo({ [BOLT]: { phase: "verifying", round: 1 } });
    writeFileSync(join(root, V, "state.json"), "{ broken");
    const env = makeEnv();
    expect((await mainStop(stopInput(root), env)).kind).toBe("allow");
    expect(env.lines.join("")).toMatch(/aidlc-hook/);
  });

  it("blocks for the first eligible bolt of several", async () => {
    const root = makeHookRepo({
      "alpha-bolt": { phase: "awaiting-human" },
      "beta-bolt": { phase: "verifying", round: 1 },
    });
    const result = await mainStop(stopInput(root), makeEnv());
    expect(result.kind).toBe("block");
    if (result.kind === "block") expect(result.reason).toContain("beta-bolt");
    expect(
      stateOf(root, "alpha-bolt").history.some(
        (e) => e.event === "stop-blocked",
      ),
    ).toBe(false);
  });

  it("keeps the state valid so that aidlc-gate still reads it", async () => {
    const project = new Project();
    await project.toVerifying();
    const result = await mainStop(stopInput(project.root), makeEnv());
    expect(result.kind).toBe("block");
    const status = await project.run("status", "--bolt", BOLT);
    expect(status.code).toBe(0);
    expect(status.json["phase"]).toBe("verifying");
  });

  it("does not touch the state when the lock cannot be taken, and allows", async () => {
    const root = makeHookRepo({ [BOLT]: { phase: "verifying", round: 1 } });
    const before = readFileSync(join(root, V, "state.json"), "utf8");
    const env = makeEnv(100);
    const result = await withLock(join(root, V), () =>
      mainStop(stopInput(root), env),
    );
    expect(result.kind).toBe("allow");
    expect(readFileSync(join(root, V, "state.json"), "utf8")).toBe(before);
  });
});

describe("session-start (AC-3, AC-4)", () => {
  async function deciding(): Promise<Project> {
    const project = new Project();
    await project.toVerifying();
    project.writeAllRoles(1, { functional: [acFinding()] });
    await project.must("ingest", "--bolt", BOLT, "--round", "1");
    const plan = await project.must("triage-plan", "--bolt", BOLT);
    for (const item of plan.json["plan"] as { finding: string }[]) {
      project.writeVerdict(1, item.finding, { verdict: "confirm" });
    }
    await project.must("tally", "--bolt", BOLT, "--round", "1");
    return project;
  }

  it("returns the bolt, phase, round, open load-bearing count and next step", async () => {
    const project = await deciding();
    const text = await sessionStart(
      input({ event: "SessionStart", source: "compact", cwd: project.root }),
      makeEnv(),
    );
    expect(text).not.toBeNull();
    expect(text).toContain(BOLT);
    expect(text).toContain("deciding");
    expect(text).toMatch(/round[^\n]*1/i);
    expect(text).toMatch(/load-bearing[^\n]*1/i);
    expect(text).toContain(`aidlc-gate decide --bolt ${BOLT}`);
  });

  it.each(["compact", "resume", "clear", "startup", undefined])(
    "answers for source %s",
    async (source) => {
      const root = makeHookRepo({ [BOLT]: { phase: "verifying", round: 1 } });
      const text = await sessionStart(
        input({
          event: "SessionStart",
          cwd: root,
          ...(source === undefined ? {} : { source }),
        }),
        makeEnv(),
      );
      expect(text).toContain(BOLT);
    },
  );

  it("reports zero load-bearing findings when no ledger exists yet", async () => {
    const root = makeHookRepo({ [BOLT]: { phase: "implementing" } });
    const text = await sessionStart(input({ cwd: root }), makeEnv());
    expect(text).toMatch(/load-bearing[^\n]*0/i);
    expect(text).toContain(`aidlc-gate green --bolt ${BOLT}`);
  });

  it("says the count is unknown when the ledger is unreadable", async () => {
    const root = makeHookRepo({ [BOLT]: { phase: "verifying", round: 1 } });
    writeFileSync(join(root, V, "findings.json"), "{ broken");
    const text = await sessionStart(input({ cwd: root }), makeEnv());
    expect(text).toMatch(/unknown/i);
  });

  it("describes every active bolt", async () => {
    const root = makeHookRepo({
      "alpha-bolt": { phase: "implementing" },
      "beta-bolt": {
        phase: "awaiting-human",
        state: {
          escalation: {
            kind: "decision" as const,
            reasons: ["budget"],
            summary: "round limit reached",
            at: NOW,
            resume_phase: "deciding",
          },
        },
      },
    });
    const text = await sessionStart(input({ cwd: root }), makeEnv());
    expect(text).toContain("alpha-bolt");
    expect(text).toContain("beta-bolt");
    expect(text).toContain("awaiting-human");
  });

  it("returns null without an active bolt", async () => {
    expect(
      await sessionStart(input({ cwd: makeRepo({}) }), makeEnv()),
    ).toBeNull();
    const done = makeHookRepo({ [BOLT]: { phase: "aborted" } });
    expect(await sessionStart(input({ cwd: done }), makeEnv())).toBeNull();
    expect(await sessionStart(input({}), makeEnv())).toBeNull();
  });

  it("returns null and logs when the only state is unreadable", async () => {
    const root = makeHookRepo({ [BOLT]: { phase: "verifying", round: 1 } });
    writeFileSync(join(root, V, "state.json"), "{ broken");
    const env = makeEnv();
    expect(await sessionStart(input({ cwd: root }), env)).toBeNull();
    expect(env.lines.join("")).toMatch(/aidlc-hook/);
  });

  it("does not write anything", async () => {
    const root = makeHookRepo({ [BOLT]: { phase: "verifying", round: 1 } });
    const before = readFileSync(join(root, V, "state.json"), "utf8");
    await sessionStart(input({ cwd: root }), makeEnv());
    expect(readFileSync(join(root, V, "state.json"), "utf8")).toBe(before);
  });
});
