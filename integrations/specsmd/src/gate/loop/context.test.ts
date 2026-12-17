// EN: Tests of story validate-bolt-before-lock: a mistyped bolt id leaves no directory behind.
// RU: Тесты истории validate-bolt-before-lock: опечатка в идентификаторе болта не оставляет каталога.
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import { BOLT, Project } from "./test-helpers.js";

afterEach(cleanupTempDirs);

describe("a bolt that does not exist", () => {
  it.each([
    ["init"],
    ["phase", "--set", "test-authoring"],
    ["checkpoint", "--name", "plan", "--approved-by", "hana"],
    ["red"],
    ["green"],
    ["ingest", "--round", "1"],
    ["abort", "--reason", "x", "--approved-by", "hana"],
  ])("exits 2 for `%s` and creates nothing", async (...command) => {
    const project = new Project();
    const [name, ...rest] = command as [string, ...string[]];
    const result = await project.run(name, "--bolt", "typo", ...rest);
    expect(result.code).toBe(2);
    expect(result.stdout + result.stderr).toMatch(/bolt typo does not exist/);
    expect(project.exists("memory-bank/bolts/typo")).toBe(false);
    expect(project.exists("memory-bank/bolts/typo/verification")).toBe(false);
  });

  it("does not disturb an existing bolt", async () => {
    const project = new Project();
    await project.must("init", "--bolt", BOLT);
    expect(
      project.exists(`memory-bank/bolts/${BOLT}/verification/state.json`),
    ).toBe(true);
  });
});
