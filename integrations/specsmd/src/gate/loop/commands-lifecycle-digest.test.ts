import { createHash } from "node:crypto";
import { mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import { validateLoopState } from "./state.js";
import { attachIntent, BOLT, Project, watchedFiles } from "./test-helpers.js";

afterEach(cleanupTempDirs);
const hash = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");
const args = [
  "checkpoint",
  "--bolt",
  BOLT,
  "--name",
  "plan",
  "--approved-by",
  "hana",
];
async function setup() {
  const project = new Project();
  attachIntent(project, "supervised");
  project.commitAll();
  await project.must("init", "--bolt", BOLT);
  return project;
}

describe("checkpoint digest", () => {
  it("persists the exact artifact binding with the approver and reloads it", async () => {
    const project = await setup();
    const bytes = Buffer.from([0, 255, 13, 10, 65]);
    const path = join(project.root, "review.bin");
    writeFileSync(path, bytes);
    const result = await project.run(
      ...args,
      "--artifact",
      "review.bin",
      "--expected-digest",
      hash(bytes),
    );
    expect(result.code, result.stderr).toBe(0);
    expect(project.state().checkpoints.plan).toMatchObject({
      approved_by: "hana",
      digest: {
        algorithm: "sha256",
        value: hash(bytes),
        subject: { kind: "artifact", path },
      },
    });
    expect(validateLoopState(project.state())).toEqual([]);
    expect((await project.run("status", "--bolt", BOLT)).code).toBe(0);
  });

  it("refuses changed missing and nonregular subjects without state or decision writes", async () => {
    for (const change of ["changed", "missing", "directory", "device"]) {
      const project = await setup();
      const path = join(project.root, "review.bin");
      const original = Buffer.from("reviewed");
      writeFileSync(path, original);
      if (change === "changed") writeFileSync(path, "PRIVATE_REPLACEMENT");
      else {
        rmSync(path);
        if (change === "directory") mkdirSync(path);
        if (change === "device") symlinkSync("/dev/null", path);
      }
      const before = watchedFiles(project);
      const result = await project.run(
        ...args,
        "--artifact",
        "review.bin",
        "--expected-digest",
        hash(original),
      );
      expect(result.code).not.toBe(0);
      expect(result.stderr).toContain("review.bin");
      expect(result.stderr).not.toContain("PRIVATE_REPLACEMENT");
      expect(watchedFiles(project)).toEqual(before);
    }
  });

  it("rejects partial malformed and rejection bindings as usage errors", async () => {
    for (const extra of [
      ["--artifact", "review.bin"],
      ["--expected-digest", "a".repeat(64)],
      ["--artifact", "review.bin", "--expected-digest", "xyz"],
      ["--artifact", "review.bin", "--expected-digest", "A".repeat(64)],
      [
        "--artifact",
        "review.bin",
        "--expected-digest",
        "a".repeat(64),
        "--reject",
        "--reason",
        "revise",
      ],
    ]) {
      const project = await setup();
      project.write({ "review.bin": "reviewed" });
      const before = watchedFiles(project);
      expect((await project.run(...args, ...extra)).code).toBe(2);
      expect(watchedFiles(project)).toEqual(before);
    }
  });

  it("property: distinct replacement bytes never record approval", async () => {
    const details = await fc.check(
      fc.asyncProperty(fc.uint8Array({ maxLength: 64 }), async (original) => {
        const project = await setup();
        const replacement = Buffer.concat([original, Buffer.from([0])]);
        writeFileSync(join(project.root, "review.bin"), replacement);
        const before = watchedFiles(project);
        const result = await project.run(
          ...args,
          "--artifact",
          "review.bin",
          "--expected-digest",
          hash(original),
        );
        expect(result.code).not.toBe(0);
        expect(result.stderr).toContain("review.bin");
        expect(watchedFiles(project)).toEqual(before);
      }),
      { seed: 672091, numRuns: 8 },
    );
    if (
      details.failed &&
      details.errorInstance instanceof Error &&
      details.errorInstance.name !== "AssertionError"
    )
      throw details.errorInstance;
    expect(
      details.failed,
      JSON.stringify({
        seed: details.seed,
        path: details.counterexamplePath,
        counterexample: details.counterexample,
        originalError: String(details.errorInstance),
      }),
    ).toBe(false);
  });

  it("state loading rejects malformed explicit checkpoint bindings", async () => {
    for (const digest of [
      null,
      {},
      {
        algorithm: "sha256",
        value: "xyz",
        subject: { kind: "artifact", path: "/review.bin" },
      },
    ]) {
      const project = await setup();
      await project.must(...args);
      const state = project.state();
      const checkpoint = state.checkpoints.plan as unknown as Record<
        string,
        unknown
      >;
      checkpoint["digest"] = digest;
      project.write({
        [project.rel(project.paths.statePath)]: JSON.stringify(state),
      });
      expect((await project.run("status", "--bolt", BOLT)).code).toBe(4);
    }
  });

  it("legacy digest-free state and checkpoint remain valid", async () => {
    const project = await setup();
    expect(validateLoopState(project.state())).toEqual([]);
    expect((await project.run(...args)).code).toBe(0);
    expect(project.state().checkpoints.plan).toMatchObject({
      approved_by: "hana",
    });
    expect(project.state().checkpoints.plan).not.toHaveProperty("digest");
    expect((await project.run("status", "--bolt", BOLT)).code).toBe(0);
  });
});
