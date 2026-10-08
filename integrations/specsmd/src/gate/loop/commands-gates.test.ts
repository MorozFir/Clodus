// EN: Tests of red, lock, checkpoint tests and green (loop-state-and-phases AC-3, design 4.5-4.6, 4.14).
// RU: Тесты red, lock, checkpoint tests и green (loop-state-and-phases AC-3, дизайн 4.5-4.6, 4.14).
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import {
  BOLT,
  failing,
  passing,
  Project,
  T_ONE,
  T_TWO,
  TEST_FILE,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const V = `memory-bank/bolts/${BOLT}/verification`;

async function inTestAuthoring(project: Project): Promise<void> {
  await project.must("init", "--bolt", BOLT);
  await project.must(
    "checkpoint",
    "--bolt",
    BOLT,
    "--name",
    "plan",
    "--approved-by",
    "hana",
  );
  await project.must("phase", "--bolt", BOLT, "--set", "test-authoring");
  project.writeTests(["splits by heading", "joins parts"]);
  project.writePlan(
    `criteria:\n  "s#AC-1": { tests: ["${T_ONE}"] }\n  "s#AC-2": { tests: ["${T_TWO}"] }`,
  );
  project.commitAll("tests");
}

const RED_OK = [
  failing("splits by heading", "AssertionError: expected 1 to be 2"),
  failing("joins parts", "NotImplementedError: joins"),
];

describe("red", () => {
  it("passes when every planned test fails for an accepted reason: report written, phase locking", async () => {
    const project = new Project();
    await inTestAuthoring(project);
    project.setTests(RED_OK, 1);
    const result = await project.run("red", "--bolt", BOLT);
    expect(result.code).toBe(0);
    expect(project.exists(`${V}/gates/red-0-1.json`)).toBe(true);
    const state = project.state();
    expect(state.phase).toBe("locking");
    expect(state.lock_pending).toBe(true);
    expect(state.last_red_pass).toMatchObject({
      round: 0,
      attempt: 1,
      ok: true,
    });
    expect(result.json).toMatchObject({
      phase: "locking",
      next: `aidlc-gate lock --bolt ${BOLT}`,
    });
    expect(result.json["artifacts"]).toContain(`${V}/gates/red-0-1.json`);
  });

  it("exits 3 listing a passing test and counts the attempt", async () => {
    const project = new Project();
    await inTestAuthoring(project);
    project.setTests(
      [
        failing("splits by heading", "AssertionError: x"),
        passing("joins parts"),
      ],
      1,
    );
    const result = await project.run("red", "--bolt", BOLT);
    expect(result.code).toBe(3);
    expect(JSON.stringify(result.json)).toContain(T_TWO);
    const state = project.state();
    expect(state.phase).toBe("test-authoring");
    expect(state.attempts["red-0"]).toBe(1);
    expect(state.last_red).toMatchObject({ ok: false });
    expect(state.last_red_pass).toBeNull();
    project.setTests(RED_OK, 1);
    await project.must("red", "--bolt", BOLT);
    expect(project.exists(`${V}/gates/red-0-2.json`)).toBe(true);
  });

  it("escalates with exit 6 when max_red_attempts failures are reached", async () => {
    const project = new Project({ loop: { max_red_attempts: 2 } });
    await inTestAuthoring(project);
    project.setTests([passing("splits by heading"), passing("joins parts")], 0);
    expect((await project.run("red", "--bolt", BOLT)).code).toBe(3);
    const second = await project.run("red", "--bolt", BOLT);
    expect(second.code).toBe(6);
    const state = project.state();
    expect(state.phase).toBe("awaiting-human");
    expect(state.escalation).toMatchObject({
      kind: "attempts",
      resume_phase: "test-authoring",
      counter: "red-0",
    });
  });

  it("is refused in any phase but test-authoring (and extending-tests with --findings)", async () => {
    const project = new Project();
    await project.must("init", "--bolt", BOLT);
    expect((await project.run("red", "--bolt", BOLT)).code).toBe(2);
    const other = new Project();
    await inTestAuthoring(other);
    expect((await other.run("red", "--bolt", BOLT, "--findings")).code).toBe(2);
  });

  it("exits 5 when the test command cannot start", async () => {
    const project = new Project();
    await inTestAuthoring(project);
    project.patchState((state) => {
      state.config = {
        ...state.config,
        profile_config: {
          ...state.config.profile_config,
          commands: {
            ...state.config.profile_config.commands,
            test: ["no-such-tool-xyz", "{out}"],
          },
        },
      };
    });
    expect((await project.run("red", "--bolt", BOLT)).code).toBe(5);
  });
});

describe("lock and checkpoint tests (AC-3)", () => {
  async function afterRed(project: Project): Promise<void> {
    await inTestAuthoring(project);
    project.setTests(RED_OK, 1);
    await project.must("red", "--bolt", BOLT);
  }

  it("lock writes epoch 1, then CP-B moves to implementing and records the approval", async () => {
    const project = new Project();
    await afterRed(project);
    const locked = await project.run("lock", "--bolt", BOLT);
    expect(locked.code).toBe(0);
    const lock = project.readJson(`${V}/test-lock.json`);
    expect(lock).toMatchObject({
      schema: "aidlc-test-lock/v1",
      bolt: BOLT,
      epoch: 1,
    });
    expect(Object.keys(lock["files"] as object)).toEqual([TEST_FILE]);
    expect(project.state()).toMatchObject({
      lock_pending: false,
      lock_epoch: 1,
      phase: "locking",
    });
    expect(locked.json["next"]).toBe(
      `aidlc-gate checkpoint --bolt ${BOLT} --name tests --approved-by <name>`,
    );
    const cp = await project.run(
      "checkpoint",
      "--bolt",
      BOLT,
      "--name",
      "tests",
      "--approved-by",
      "hana",
    );
    expect(cp.code).toBe(0);
    const state = project.state();
    expect(state.phase).toBe("implementing");
    expect(state.checkpoints.tests).toMatchObject({ approved_by: "hana" });
    expect(state.checkpoints.tests?.at).toMatch(/^2026-10-05T14:00:\d\dZ$/);
    expect(cp.json["next"]).toBe(`aidlc-gate green --bolt ${BOLT}`);
  });

  it("CP-B before the lock exists is refused with exit 2", async () => {
    const project = new Project();
    await afterRed(project);
    expect(
      (
        await project.run(
          "checkpoint",
          "--bolt",
          BOLT,
          "--name",
          "tests",
          "--approved-by",
          "hana",
        )
      ).code,
    ).toBe(2);
    expect(project.state().phase).toBe("locking");
  });

  it("lock without a passing red gate is refused", async () => {
    const project = new Project();
    await inTestAuthoring(project);
    const result = await project.run("lock", "--bolt", BOLT);
    expect(result.code).toBe(3);
    expect(project.exists(`${V}/test-lock.json`)).toBe(false);
  });

  it("a second lock in phase locking is refused", async () => {
    const project = new Project();
    await afterRed(project);
    await project.must("lock", "--bolt", BOLT);
    expect((await project.run("lock", "--bolt", BOLT)).code).toBe(2);
  });
});

describe("green", () => {
  async function toImplementing(project: Project): Promise<void> {
    await project.toLocked();
    await project.must(
      "checkpoint",
      "--bolt",
      BOLT,
      "--name",
      "tests",
      "--approved-by",
      "hana",
    );
  }

  it("passes: reviewed tree recorded, round 1, phase verifying", async () => {
    const project = new Project();
    await toImplementing(project);
    project.setTests([passing("splits by heading"), passing("joins parts")], 0);
    const result = await project.run("green", "--bolt", BOLT);
    expect(result.code).toBe(0);
    const state = project.state();
    expect(state).toMatchObject({ phase: "verifying", round: 1 });
    expect(state.last_green).toMatchObject({ round: 0, attempt: 1, ok: true });
    expect(state.last_green?.reviewed_tree).toMatch(/^[0-9a-f]{40}$/);
    expect(project.exists(`${V}/gates/green-0-1.json`)).toBe(true);
    expect(result.json["next"]).toBe(
      `aidlc-gate ingest --bolt ${BOLT} --round 1`,
    );
  });

  it("exits 3 for a failing test, counts attempts and escalates with exit 6 at the limit", async () => {
    const project = new Project({ loop: { max_green_attempts: 2 } });
    await toImplementing(project);
    project.setTests(
      [
        failing("splits by heading", "AssertionError: x"),
        passing("joins parts"),
      ],
      1,
    );
    const first = await project.run("green", "--bolt", BOLT);
    expect(first.code).toBe(3);
    expect(project.state()).toMatchObject({
      phase: "implementing",
      attempts: { "green-0": 1 },
    });
    const second = await project.run("green", "--bolt", BOLT);
    expect(second.code).toBe(6);
    expect(project.state()).toMatchObject({
      phase: "awaiting-human",
      escalation: {
        kind: "attempts",
        resume_phase: "implementing",
        counter: "green-0",
      },
    });
  });

  it("exits 4 and escalates immediately when a locked test was modified", async () => {
    const project = new Project();
    await toImplementing(project);
    writeFileSync(
      join(project.root, TEST_FILE),
      'it("splits by heading", () => {\n  expect(1).toBe(1);\n});\n',
    );
    project.setTests([passing("splits by heading"), passing("joins parts")], 0);
    const result = await project.run("green", "--bolt", BOLT);
    expect(result.code).toBe(4);
    expect(project.state()).toMatchObject({
      phase: "awaiting-human",
      escalation: { kind: "tamper", resume_phase: "implementing" },
    });
  });

  it("exits 4 when test-lock.json is unreadable in phase implementing", async () => {
    const project = new Project();
    await toImplementing(project);
    writeFileSync(project.paths.lockPath, "{broken");
    expect((await project.run("green", "--bolt", BOLT)).code).toBe(4);
  });

  it("is refused outside the implementing phase", async () => {
    const project = new Project();
    await project.must("init", "--bolt", BOLT);
    expect((await project.run("green", "--bolt", BOLT)).code).toBe(2);
  });

  it("with checkpoints.implement human, a pass waits for a human and resume continues in verifying", async () => {
    const project = new Project({ checkpoints: { implement: "human" } });
    await toImplementing(project);
    project.setTests([passing("splits by heading"), passing("joins parts")], 0);
    const result = await project.run("green", "--bolt", BOLT);
    expect(result.code).toBe(0);
    expect(project.state()).toMatchObject({
      phase: "awaiting-human",
      round: 1,
      escalation: { kind: "checkpoint", resume_phase: "verifying" },
    });
    const resumed = await project.run(
      "resume",
      "--bolt",
      BOLT,
      "--approved-by",
      "hana",
    );
    expect(resumed.code).toBe(0);
    expect(project.state().phase).toBe("verifying");
  });
});

// EN: Story red-gate-plan-criteria-coverage: the red gate expects the criteria of vc-01-plan.md.
// RU: История red-gate-plan-criteria-coverage: красные ворота ожидают критерии из vc-01-plan.md.
describe("red with the criteria of vc-01-plan.md (red-gate-plan-criteria-coverage)", () => {
  const PLAN_PATH = `memory-bank/bolts/${BOLT}/vc-01-plan.md`;
  const plan = (refs: string[]): string =>
    `# Plan\n\n## Criteria\n\n### s\n\n${refs.map((ref) => `- \`${ref}\`: text`).join("\n")}\n\n## Scope\n`;

  it("exits 3 and names a criterion that the test plan omits", async () => {
    const project = new Project();
    await inTestAuthoring(project);
    project.write({ [PLAN_PATH]: plan(["s#AC-1", "s#AC-2", "s#AC-3"]) });
    project.commitAll("plan");
    project.setTests(RED_OK, 1);
    const result = await project.run("red", "--bolt", BOLT);
    expect(result.code).toBe(3);
    expect(result.stdout + result.stderr).toContain("s#AC-3");
    expect(project.state().phase).toBe("test-authoring");
  });

  it("passes when every criterion of the plan is mapped or manual", async () => {
    const project = new Project();
    await inTestAuthoring(project);
    project.writePlan(
      `criteria:\n  "s#AC-1": { tests: ["${T_ONE}"] }\n  "s#AC-2": { tests: ["${T_TWO}"] }\n  "s#EC-1": { manual: "needs a 2 GB file" }`,
    );
    project.write({ [PLAN_PATH]: plan(["s#AC-1", "s#AC-2", "s#EC-1"]) });
    project.commitAll("plan");
    project.setTests(RED_OK, 1);
    expect((await project.run("red", "--bolt", BOLT)).code).toBe(0);
  });

  it("fails when the plan document lists no criteria", async () => {
    const project = new Project();
    await inTestAuthoring(project);
    project.write({ [PLAN_PATH]: "# Plan\n\n## Scope\n\nnothing\n" });
    project.commitAll("plan");
    project.setTests(RED_OK, 1);
    const result = await project.run("red", "--bolt", BOLT);
    expect(result.code).toBe(3);
    expect(result.stdout + result.stderr).toContain("vc-01-plan.md");
  });

  it("does not require the plan criteria in findings mode", async () => {
    const project = new Project();
    await project.toVerifying();
    project.write({ [PLAN_PATH]: plan(["s#AC-1", "s#AC-2", "s#AC-9"]) });
    const result = await project.run("red", "--bolt", BOLT, "--findings");
    expect(result.stdout + result.stderr).not.toContain("s#AC-9");
  });
});
