// EN: Tests of the SPEC_TEST_CONFLICT channel (spec-test-conflict-channel AC-1..4, edge cases).
// RU: Тесты канала SPEC_TEST_CONFLICT (spec-test-conflict-channel AC-1..4, граничные случаи).
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import type { ConflictsFile } from "./types.js";
import { BOLT, Project, T_ONE, TEST_FILE } from "./test-helpers.js";

afterEach(cleanupTempDirs);

const V = `memory-bank/bolts/${BOLT}/verification`;

async function implementing(): Promise<Project> {
  const project = new Project();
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
  return project;
}

const record = (project: Project, test = T_ONE) =>
  project.run(
    "conflict",
    "--bolt",
    BOLT,
    "--test",
    test,
    "--ref",
    "s#AC-1",
    "--reason",
    "the test expects 2, the story says 1",
  );

function conflictsOf(project: Project): ConflictsFile {
  return project.readJson(`${V}/conflicts.json`) as unknown as ConflictsFile;
}

describe("conflict (AC-1)", () => {
  it("records an open c-<hash> record and stops the loop for a human", async () => {
    const project = await implementing();
    const result = await record(project);
    expect(result.code).toBe(0);
    const file = conflictsOf(project);
    expect(file).toMatchObject({ schema: "aidlc-conflicts/v1", bolt: BOLT });
    expect(file.conflicts).toHaveLength(1);
    expect(file.conflicts[0]).toMatchObject({
      test: T_ONE,
      ref: "s#AC-1",
      status: "open",
      reason: "the test expects 2, the story says 1",
    });
    expect(file.conflicts[0]?.id).toMatch(/^c-[0-9a-f]{12}$/);
    expect(project.state()).toMatchObject({
      phase: "awaiting-human",
      escalation: {
        kind: "conflict",
        reasons: ["conflict"],
        resume_phase: "implementing",
      },
    });
    expect(result.json["conflict"]).toBe(file.conflicts[0]?.id);
    expect(String(result.json["next"])).toContain("conflict resolve");
  });

  it("exits 2 for a test that is not in the lock (edge case)", async () => {
    const project = await implementing();
    expect((await record(project, "src/other.test.ts::nothing")).code).toBe(2);
    expect((await record(project, `${TEST_FILE}::no such test`)).code).toBe(2);
    expect((await record(project, "no-separator")).code).toBe(2);
    expect(project.exists(`${V}/conflicts.json`)).toBe(false);
    expect(project.state().phase).toBe("implementing");
  });

  it("is only accepted in phase implementing", async () => {
    const project = new Project();
    await project.must("init", "--bolt", BOLT);
    expect((await record(project)).code).toBe(2);
  });

  it("requires a reference and a reason", async () => {
    const project = await implementing();
    const blank = await project.run(
      "conflict",
      "--bolt",
      BOLT,
      "--test",
      T_ONE,
      "--ref",
      "s#AC-1",
      "--reason",
      " ",
    );
    expect(blank.code).toBe(2);
  });
});

describe("conflict resolve", () => {
  async function opened(): Promise<{ project: Project; id: string }> {
    const project = await implementing();
    await project.must(
      "conflict",
      "--bolt",
      BOLT,
      "--test",
      T_ONE,
      "--ref",
      "s#AC-1",
      "--reason",
      "wrong expectation",
    );
    return { project, id: conflictsOf(project).conflicts[0]?.id ?? "" };
  }

  const resolve = (
    project: Project,
    id: string,
    as: string,
    approver = "hana",
  ) =>
    project.run(
      "conflict",
      "resolve",
      "--bolt",
      BOLT,
      "--conflict",
      id,
      "--as",
      as,
      "--approved-by",
      approver,
    );

  it("test-wrong moves to extending-tests and records an amendment right for the file (AC-2)", async () => {
    const { project, id } = await opened();
    const result = await resolve(project, id, "test-wrong");
    expect(result.code).toBe(0);
    expect(project.state()).toMatchObject({
      phase: "extending-tests",
      escalation: null,
    });
    expect(conflictsOf(project).conflicts[0]).toMatchObject({
      status: "resolved",
      resolution: {
        as: "test-wrong",
        approved_by: "hana",
        files: [TEST_FILE],
        amendment_consumed: false,
      },
    });
    expect(result.json["next"]).toBe(`aidlc-gate lock --bolt ${BOLT}`);
  });

  it("the amendment lets the next lock accept a non-additive change and is recorded in the lock", async () => {
    const { project, id } = await opened();
    await resolve(project, id, "test-wrong");
    project.write({
      [TEST_FILE]:
        'it("splits by heading", () => {});\n\nit("joins parts", () => {\n  expect(true).toBe(true);\n});\n',
    });
    const locked = await project.run("lock", "--bolt", BOLT);
    expect(locked.code).toBe(0);
    const lock = project.readJson(`${V}/test-lock.json`);
    expect(lock["epoch"]).toBe(2);
    expect(lock["amendments"]).toEqual([
      {
        epoch: 2,
        kind: "amendment",
        conflict: id,
        approved_by: "hana",
        files: [TEST_FILE],
      },
    ]);
    expect(project.state()).toMatchObject({
      phase: "implementing",
      lock_epoch: 2,
    });
    expect(
      conflictsOf(project).conflicts[0]?.resolution?.amendment_consumed,
    ).toBe(true);
  });

  it("without an amendment the same non-additive change is refused by the lock", async () => {
    const { project, id } = await opened();
    await resolve(project, id, "implementation-wrong");
    project.patchState((state) => {
      state.phase = "extending-tests";
      state.lock_pending = true;
    });
    project.write({
      [TEST_FILE]:
        'it("splits by heading", () => {});\n\nit("joins parts", () => {\n  expect(true).toBe(true);\n});\n',
    });
    const locked = await project.run("lock", "--bolt", BOLT);
    expect(locked.code).toBe(3);
  });

  it("spec-wrong aborts the bolt and points to bolt-replan (AC-3)", async () => {
    const { project, id } = await opened();
    const result = await resolve(project, id, "spec-wrong");
    expect(result.code).toBe(0);
    const state = project.state();
    expect(state.phase).toBe("aborted");
    expect(state.abort?.reason).toContain("spec-wrong");
    expect(state.abort?.reason).toContain(id);
    expect(String(result.json["next"])).toContain("bolt-replan");
    expect(readFileSync(project.paths.boltFile, "utf8")).toMatch(
      /status: blocked/,
    );
  });

  it("implementation-wrong returns to implementing (edge case)", async () => {
    const { project, id } = await opened();
    const result = await resolve(project, id, "implementation-wrong");
    expect(result.code).toBe(0);
    expect(project.state().phase).toBe("implementing");
    expect(result.json["next"]).toBe(`aidlc-gate green --bolt ${BOLT}`);
  });

  it("rejects an unknown conflict, a resolved conflict, a blank approver and an unknown resolution", async () => {
    const { project, id } = await opened();
    expect((await resolve(project, "c-000000000000", "test-wrong")).code).toBe(
      2,
    );
    expect((await resolve(project, id, "test-wrong", " ")).code).toBe(2);
    expect((await resolve(project, id, "nobody-wrong")).code).toBe(2);
    await resolve(project, id, "implementation-wrong");
    expect((await resolve(project, id, "test-wrong")).code).toBe(2);
  });

  it("lock in extending-tests with nothing to lock is refused", async () => {
    const { project, id } = await opened();
    await resolve(project, id, "test-wrong");
    project.patchState((state) => {
      state.lock_pending = false;
    });
    // EN: The amendment is consumed once; a second lock has neither an amendment nor a red pass.
    // RU: Поправка используется один раз; у второго lock нет ни поправки, ни пройденного red.
    await project.must("lock", "--bolt", BOLT);
    project.patchState((state) => {
      state.phase = "extending-tests";
    });
    expect((await project.run("lock", "--bolt", BOLT)).code).toBe(3);
  });
});
