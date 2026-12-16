// EN: Tests of init, status, phase and checkpoint (loop-state-and-phases AC-1, AC-2, AC-5, edge cases).
// RU: Тесты init, status, phase и checkpoint (loop-state-and-phases AC-1, AC-2, AC-5, граничные случаи).
import { mkdirSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { withLock } from "../../shared/fs-atomic.js";
import {
  cleanupTempDirs,
  SELECTION_BLOCK,
  SELECTION_KEYS,
} from "../../shared/test-helpers.js";
import { BOLT, Project } from "./test-helpers.js";
import { validateLoopState } from "./state.js";

afterEach(cleanupTempDirs);

const VERIFICATION = `memory-bank/bolts/${BOLT}/verification`;

describe("init (AC-1)", () => {
  it("creates verification/ and state.json in phase planning with base_commit and the config snapshot", async () => {
    const project = new Project();
    const head = project.git("rev-parse", "HEAD");
    const result = await project.run("init", "--bolt", BOLT);
    expect(result.code).toBe(0);
    expect(result.json).toMatchObject({
      schema: "aidlc-gate-result/v1",
      command: "init",
      bolt: BOLT,
      ok: true,
      exit_code: 0,
      phase: "planning",
    });
    expect(project.exists(`${VERIFICATION}/state.json`)).toBe(true);
    const state = project.state();
    expect(validateLoopState(state)).toEqual([]);
    expect(state).toMatchObject({
      schema: "aidlc-loop-state/v1",
      phase: "planning",
      round: 0,
      base_commit: head,
    });
    expect(state.config.profile).toBe("ts");
    // EN: A new snapshot selects the single review round: one fix pass, rule version 2, no round limits.
    // RU: Новый снимок выбирает единственный раунд проверки: один проход исправлений, версия правила 2, без лимитов раундов.
    const loop = state.config.loop as unknown as Record<string, unknown>;
    expect(loop["max_fix_passes"]).toBe(1);
    expect(loop["rule_version"]).toBe(2);
    expect(loop).not.toHaveProperty("max_rounds");
    expect(loop).not.toHaveProperty("max_extra_rounds");
    expect(state.config.exclusions).toEqual([
      { id: "dos-volume", role: "security", category: "^dos" },
    ]);
    expect(result.json["artifacts"]).toContain(`${VERIFICATION}/state.json`);
  });

  it("applies the verification block of bolt.md over the project config", async () => {
    const project = new Project();
    project.write({
      [`memory-bank/bolts/${BOLT}/bolt.md`]: `---\nid: ${BOLT}\ntype: tdd-verified-construction-bolt\nverification:\n${SELECTION_KEYS}  loop:\n    max_fix_passes: 2\n---\n`,
    });
    project.commitAll();
    await project.must("init", "--bolt", BOLT);
    const loop = project.state().config.loop as unknown as Record<
      string,
      unknown
    >;
    expect(loop["max_fix_passes"]).toBe(2);
    expect(loop["rule_version"]).toBe(2);
  });

  it("refuses an already initialized bolt with exit 2 (edge case)", async () => {
    const project = new Project();
    await project.must("init", "--bolt", BOLT);
    const again = await project.run("init", "--bolt", BOLT);
    expect(again.code).toBe(2);
    expect(again.stderr).toContain("already");
    const reinit = await project.run("init", "--bolt", BOLT, "--reinit");
    expect(reinit.code).toBe(2);
  });

  it("re-initializes an aborted bolt and keeps the old directory (edge case)", async () => {
    const project = new Project();
    await project.must("init", "--bolt", BOLT);
    await project.must(
      "abort",
      "--bolt",
      BOLT,
      "--reason",
      "wrong scope",
      "--approved-by",
      "hana",
    );
    const result = await project.run("init", "--bolt", BOLT, "--reinit");
    expect(result.code).toBe(0);
    expect(project.state().phase).toBe("planning");
    const archived = result.json["archived"];
    expect(typeof archived).toBe("string");
    expect(String(archived)).toMatch(/verification\.aborted-/);
    expect(project.exists(`${String(archived)}/state.json`)).toBe(true);
  });

  it("exits 2 when the bolt type is not tdd-verified-construction-bolt (edge case)", async () => {
    const project = new Project({ boltType: "simple-construction-bolt" });
    const result = await project.run("init", "--bolt", BOLT);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("tdd-verified-construction-bolt");
    expect(project.exists(`${VERIFICATION}/state.json`)).toBe(false);
  });

  it("exits 2 for an unknown bolt and for an id that is not a slug", async () => {
    const project = new Project();
    expect((await project.run("init", "--bolt", "no-such-bolt")).code).toBe(2);
    expect((await project.run("init", "--bolt", "../etc")).code).toBe(2);
  });

  it("exits 3 when production or test files in scope are uncommitted", async () => {
    const project = new Project();
    project.write({ "src/new.ts": "export const n = 1;\n" });
    const result = await project.run("init", "--bolt", BOLT);
    expect(result.code).toBe(3);
    expect(result.stderr).toContain("src/new.ts");
    expect(project.exists(`${VERIFICATION}/state.json`)).toBe(false);
  });

  it("ignores uncommitted files outside the scope and the bolt documents", async () => {
    const project = new Project();
    project.write({
      "notes/todo.md": "x\n",
      [`memory-bank/bolts/${BOLT}/vc-01-plan.md`]: "# plan\n",
    });
    expect((await project.run("init", "--bolt", BOLT)).code).toBe(0);
  });

  it("exits 5 when memory-bank/verification.yaml is missing", async () => {
    const project = new Project();
    project.git("rm", "-q", "memory-bank/verification.yaml");
    project.commitAll();
    expect((await project.run("init", "--bolt", BOLT)).code).toBe(5);
  });
});

describe("status", () => {
  it("reports phase, round, checkpoints and the next command", async () => {
    const project = new Project();
    await project.must("init", "--bolt", BOLT);
    const result = await project.run("status", "--bolt", BOLT);
    expect(result.code).toBe(0);
    expect(result.json).toMatchObject({
      command: "status",
      bolt: BOLT,
      phase: "planning",
      round: 0,
      open_load_bearing: 0,
      open_conflicts: 0,
      next: `aidlc-gate checkpoint --bolt ${BOLT} --name plan --approved-by <name>`,
    });
  });

  it("exits 2 when the bolt is not initialized and exits 4 for a corrupt state file", async () => {
    const project = new Project();
    expect((await project.run("status", "--bolt", BOLT)).code).toBe(2);
    mkdirSync(project.paths.verificationDir, { recursive: true });
    project.write({ [`${VERIFICATION}/state.json`]: "{broken" });
    expect((await project.run("status", "--bolt", BOLT)).code).toBe(4);
  });

  it("prints a plain summary with the next command without --json", async () => {
    const project = new Project();
    await project.must("init", "--bolt", BOLT);
    const result = await project.runPlain("status", "--bolt", BOLT);
    expect(result.code).toBe(0);
    expect(result.stdout).toContain("planning");
    expect(result.stdout).toContain("next:");
  });
});

describe("phase (AC-2)", () => {
  it("exits 2 for planning -> implementing", async () => {
    const project = new Project();
    await project.must("init", "--bolt", BOLT);
    const result = await project.run(
      "phase",
      "--bolt",
      BOLT,
      "--set",
      "implementing",
    );
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("planning");
    expect(project.state().phase).toBe("planning");
  });

  it("requires CP-A before test-authoring, then performs the change", async () => {
    const project = new Project();
    await project.must("init", "--bolt", BOLT);
    expect(
      (await project.run("phase", "--bolt", BOLT, "--set", "test-authoring"))
        .code,
    ).toBe(2);
    await project.must(
      "checkpoint",
      "--bolt",
      BOLT,
      "--name",
      "plan",
      "--approved-by",
      "hana",
    );
    const result = await project.run(
      "phase",
      "--bolt",
      BOLT,
      "--set",
      "test-authoring",
    );
    expect(result.code).toBe(0);
    expect(result.json).toMatchObject({
      phase: "test-authoring",
      next: `aidlc-gate red --bolt ${BOLT}`,
    });
    expect(project.state().history.at(-1)).toMatchObject({
      event: "phase",
      from: "planning",
      to: "test-authoring",
    });
  });

  it("names the owning command for a transition that has one", async () => {
    const project = new Project();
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
    const result = await project.run(
      "phase",
      "--bolt",
      BOLT,
      "--set",
      "locking",
    );
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("red");
  });

  it("is an idempotent no-op for the current phase and rejects an unknown phase", async () => {
    const project = new Project();
    await project.must("init", "--bolt", BOLT);
    const same = await project.run(
      "phase",
      "--bolt",
      BOLT,
      "--set",
      "planning",
    );
    expect(same.code).toBe(0);
    expect(project.state().history).toHaveLength(1);
    expect(
      (await project.run("phase", "--bolt", BOLT, "--set", "sleeping")).code,
    ).toBe(2);
  });

  it("never leaves a final phase", async () => {
    const project = new Project();
    await project.must("init", "--bolt", BOLT);
    await project.must(
      "abort",
      "--bolt",
      BOLT,
      "--reason",
      "stop",
      "--approved-by",
      "hana",
    );
    expect(
      (await project.run("phase", "--bolt", BOLT, "--set", "planning")).code,
    ).toBe(2);
  });
});

describe("checkpoint (AC-3)", () => {
  it("records CP-A with the approver and a timestamp and keeps the phase", async () => {
    const project = new Project();
    await project.must("init", "--bolt", BOLT);
    const result = await project.run(
      "checkpoint",
      "--bolt",
      BOLT,
      "--name",
      "plan",
      "--approved-by",
      "hana",
    );
    expect(result.code).toBe(0);
    const state = project.state();
    expect(state.phase).toBe("planning");
    expect(state.checkpoints.plan).toMatchObject({ approved_by: "hana" });
    expect(state.checkpoints.plan?.at).toMatch(/^2026-10-05T14:00:\d\dZ$/);
    expect(result.json["next"]).toBe(
      `aidlc-gate phase --bolt ${BOLT} --set test-authoring`,
    );
  });

  it("rejects a checkpoint in the wrong phase, a repeated checkpoint and a blank approver", async () => {
    const project = new Project();
    await project.must("init", "--bolt", BOLT);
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
    expect(
      (
        await project.run(
          "checkpoint",
          "--bolt",
          BOLT,
          "--name",
          "report",
          "--approved-by",
          "hana",
        )
      ).code,
    ).toBe(2);
    expect(
      (
        await project.run(
          "checkpoint",
          "--bolt",
          BOLT,
          "--name",
          "plan",
          "--approved-by",
          "  ",
        )
      ).code,
    ).toBe(2);
    await project.must(
      "checkpoint",
      "--bolt",
      BOLT,
      "--name",
      "plan",
      "--approved-by",
      "hana",
    );
    expect(
      (
        await project.run(
          "checkpoint",
          "--bolt",
          BOLT,
          "--name",
          "plan",
          "--approved-by",
          "hana",
        )
      ).code,
    ).toBe(2);
    expect(
      (
        await project.run(
          "checkpoint",
          "--bolt",
          BOLT,
          "--name",
          "design",
          "--approved-by",
          "hana",
        )
      ).code,
    ).toBe(2);
  });
});

describe("serialization (edge case)", () => {
  it("a command waits for verification/.lock and fails when it stays taken", async () => {
    const project = new Project();
    await project.must("init", "--bolt", BOLT);
    const result = await withLock(project.paths.verificationDir, async () =>
      project.run(
        "checkpoint",
        "--bolt",
        BOLT,
        "--name",
        "plan",
        "--approved-by",
        "hana",
      ),
    );
    expect(result.code).not.toBe(0);
    expect(result.stderr).toContain("lock");
    expect(project.state().checkpoints.plan).toBeUndefined();
  });
});

describe("every command with --json returns a result with a next hint (AC-5)", () => {
  it("init, status, phase and checkpoint", async () => {
    const project = new Project();
    const results = [
      await project.must("init", "--bolt", BOLT),
      await project.must("status", "--bolt", BOLT),
      await project.must(
        "checkpoint",
        "--bolt",
        BOLT,
        "--name",
        "plan",
        "--approved-by",
        "hana",
      ),
      await project.must("phase", "--bolt", BOLT, "--set", "test-authoring"),
    ];
    for (const result of results) {
      expect(result.json).toMatchObject({
        schema: "aidlc-gate-result/v1",
        bolt: BOLT,
        ok: true,
      });
      expect(typeof result.json["next"]).toBe("string");
      expect(Array.isArray(result.json["artifacts"])).toBe(true);
    }
  });

  it("an error also yields a parseable result with the exit code", async () => {
    const project = new Project();
    const result = await project.run("status", "--bolt", BOLT);
    expect(result.json).toMatchObject({ ok: false, exit_code: 2 });
  });
});

// EN: Tests of story gate-init-base-commit (AC-1..AC-3, EC-1): `init` takes the base commit from the `git:` block of
// EN: `bolt.md` and refuses when HEAD does not belong to the recorded work.
// RU: Тесты истории gate-init-base-commit (AC-1..AC-3, EC-1): `init` берет базовый коммит из блока `git:` файла
// RU: `bolt.md` и отказывает, если HEAD не принадлежит записанной работе.

const OTHER_BOLT = "other-bolt";
const MISSING_OBJECT = "0123456789abcdef0123456789abcdef01234567";

function boltFile(bolt: string, git?: Record<string, string>): string {
  const lines = [
    "---",
    `id: ${bolt}`,
    "status: in-progress",
    "type: tdd-verified-construction-bolt",
  ];
  if (git !== undefined) {
    lines.push("git:");
    for (const [key, value] of Object.entries(git)) {
      lines.push(`  ${key}: ${value}`);
    }
  }
  lines.push(SELECTION_BLOCK.trimEnd(), "---", "", "# Bolt", "");
  return lines.join("\n");
}

function otherState(project: Project): { base_commit: string } {
  return JSON.parse(
    project.read(`memory-bank/bolts/${OTHER_BOLT}/verification/state.json`),
  ) as { base_commit: string };
}

describe("init with the git block of bolt.md (gate-init-base-commit)", () => {
  it("gate-init-base-commit AC-1 the loop base_commit equals git.base_commit when HEAD descends from it on git.branch", async () => {
    const project = new Project();
    const first = project.git("rev-parse", "HEAD");
    project.write({ "notes/one.md": "one\n" });
    project.commitAll("second commit");
    project.write({
      [`memory-bank/bolts/${BOLT}/bolt.md`]: boltFile(BOLT, {
        provider: "git",
        branch: "main",
        base_commit: first,
      }),
    });
    project.commitAll("record the git block");
    const head = project.git("rev-parse", "HEAD");
    expect(head).not.toBe(first);
    const result = await project.run("init", "--bolt", BOLT);
    expect(result.code, result.stderr).toBe(0);
    expect(project.state().base_commit).toBe(first);
    expect(result.json).toMatchObject({ base_commit: first });
  });

  it("gate-init-base-commit AC-2 init refuses with exit 3 when HEAD does not descend from git.base_commit", async () => {
    const project = new Project();
    project.git("checkout", "-q", "-b", "side");
    project.write({ "notes/side.md": "side\n" });
    project.commitAll("side work");
    const side = project.git("rev-parse", "HEAD");
    project.git("checkout", "-q", "main");
    project.write({
      [`memory-bank/bolts/${BOLT}/bolt.md`]: boltFile(BOLT, {
        provider: "git",
        branch: "main",
        base_commit: side,
      }),
    });
    project.commitAll("record the git block");
    const result = await project.run("init", "--bolt", BOLT);
    expect(result.code).toBe(3);
    expect(result.stderr).toMatch(/descend/i);
    expect(result.stderr).toContain(side.slice(0, 7));
    expect(project.exists(`${VERIFICATION}/state.json`)).toBe(false);
  });

  it("gate-init-base-commit AC-2 init refuses with exit 3 naming both branches when the current branch differs from git.branch", async () => {
    const project = new Project();
    const first = project.git("rev-parse", "HEAD");
    project.write({
      [`memory-bank/bolts/${BOLT}/bolt.md`]: boltFile(BOLT, {
        provider: "git",
        branch: "feature/other",
        base_commit: first,
      }),
    });
    project.commitAll("record the git block");
    const result = await project.run("init", "--bolt", BOLT);
    expect(result.code).toBe(3);
    expect(result.stderr).toContain("feature/other");
    expect(result.stderr).toContain("main");
    expect(project.exists(`${VERIFICATION}/state.json`)).toBe(false);
  });

  it("gate-init-base-commit AC-3 a bolt.md without a git block keeps HEAD as the base while a recorded bolt of the same repository takes its git.base_commit", async () => {
    const project = new Project();
    const first = project.git("rev-parse", "HEAD");
    project.write({
      [`memory-bank/bolts/${OTHER_BOLT}/bolt.md`]: boltFile(OTHER_BOLT, {
        provider: "git",
        branch: "main",
        base_commit: first,
      }),
    });
    project.commitAll("second bolt with a git block");
    const head = project.git("rev-parse", "HEAD");
    expect((await project.run("init", "--bolt", BOLT)).code).toBe(0);
    expect(project.state().base_commit).toBe(head);
    const recorded = await project.run("init", "--bolt", OTHER_BOLT);
    expect(recorded.code, recorded.stderr).toBe(0);
    expect(otherState(project).base_commit).toBe(first);
  });

  it("gate-init-base-commit EC-1 a git.base_commit that is not an object of the repository is refused with exit 3", async () => {
    const project = new Project();
    project.write({
      [`memory-bank/bolts/${BOLT}/bolt.md`]: boltFile(BOLT, {
        provider: "git",
        branch: "main",
        base_commit: MISSING_OBJECT,
      }),
    });
    project.commitAll("record the git block");
    const result = await project.run("init", "--bolt", BOLT);
    expect(result.code).toBe(3);
    expect(result.stderr).toContain(MISSING_OBJECT.slice(0, 7));
    expect(project.exists(`${VERIFICATION}/state.json`)).toBe(false);
  });

  it("gate-init-base-commit EC-1 a detached HEAD is refused with exit 3 when git.base_commit and git.branch are recorded", async () => {
    const project = new Project();
    const first = project.git("rev-parse", "HEAD");
    project.write({
      [`memory-bank/bolts/${BOLT}/bolt.md`]: boltFile(BOLT, {
        provider: "git",
        branch: "main",
        base_commit: first,
      }),
    });
    project.commitAll("record the git block");
    project.git("checkout", "-q", "--detach");
    const result = await project.run("init", "--bolt", BOLT);
    expect(result.code).toBe(3);
    expect(project.exists(`${VERIFICATION}/state.json`)).toBe(false);
  });

  it("gate-init-base-commit EC-1 a git block without base_commit keeps HEAD whatever branch it names, next to a recorded bolt that takes git.base_commit", async () => {
    const project = new Project();
    const first = project.git("rev-parse", "HEAD");
    project.write({
      [`memory-bank/bolts/${BOLT}/bolt.md`]: boltFile(BOLT, {
        provider: "git",
        branch: "feature/other",
      }),
      [`memory-bank/bolts/${OTHER_BOLT}/bolt.md`]: boltFile(OTHER_BOLT, {
        provider: "git",
        branch: "main",
        base_commit: first,
      }),
    });
    project.commitAll("partial and complete git blocks");
    const head = project.git("rev-parse", "HEAD");
    const partial = await project.run("init", "--bolt", BOLT);
    expect(partial.code, partial.stderr).toBe(0);
    expect(project.state().base_commit).toBe(head);
    expect((await project.run("init", "--bolt", OTHER_BOLT)).code).toBe(0);
    expect(otherState(project).base_commit).toBe(first);
  });
});
