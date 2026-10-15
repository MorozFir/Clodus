// EN: Repro tests of the verify findings on delegation: stderr of a failed start, the probe for a client without the
// EN: `orca` kind and an empty `--spec`.
// RU: Повторяющие тесты замечаний проверки делегирования: stderr неудачного запуска, проверка для клиента без вида
// RU: `orca` и пустой `--spec`.
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, parseJson, runIn } from "../cli/test-helpers.js";
import {
  BOLT,
  CATALOGUE_CLIENT_A_SUBAGENT_ONLY,
  VERIFY_IMPLEMENTER,
  makeDelegateRepo,
  makeStubOrca,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

function delegate(
  root: string,
  env: Record<string, string>,
  extra: readonly string[],
): ReturnType<typeof runIn> {
  return runIn(
    root,
    ["delegate", "--stage", VERIFY_IMPLEMENTER, "--bolt", BOLT, ...extra],
    env,
  );
}

describe("delegate failed start", () => {
  it("names the first non-empty stderr line when stderr starts with blank lines", async () => {
    const root = makeDelegateRepo();
    const stub = makeStubOrca("fail-start-blank");
    const run = await delegate(root, stub.env, ["--json"]);
    expect(run.code).toBe(1);
    expect(stub.starts()).toHaveLength(1);
    expect(run.stderr).toContain(
      "orca worker-start failed: exited 1: error: worktree not registered",
    );
  });
});

describe("delegate probe for a client without the orca kind", () => {
  it("runs no orca probe and adds no unreachable note", async () => {
    const root = makeDelegateRepo({
      catalogue: CATALOGUE_CLIENT_A_SUBAGENT_ONLY,
    });
    const stub = makeStubOrca("unreachable");
    const run = await delegate(root, stub.env, ["--json"]);
    expect(run.code).toBe(0);
    expect(stub.calls()).toEqual([]);
    const parsed = parseJson(run.stdout);
    expect(parsed).toMatchObject({ ok: true, executor: "subagent" });
    expect(JSON.stringify(parsed["notes"])).not.toContain("orca unreachable");
  });
});

describe("delegate empty spec", () => {
  it.each([
    ["an empty string", ""],
    ["spaces only", "   "],
    ["a tab and a space", "\t "],
  ])("exits 5 and starts nothing for %s", async (_name, spec) => {
    const root = makeDelegateRepo();
    const stub = makeStubOrca("reachable");
    const run = await delegate(root, stub.env, ["--spec", spec, "--json"]);
    expect(run.code).toBe(5);
    expect(stub.starts()).toEqual([]);
    expect(parseJson(run.stdout)).toMatchObject({ ok: false, exit_code: 5 });
    expect(run.stdout).not.toContain("worker-start");
  });

  it("exits 5 for an empty spec in a dry run without printing an array", async () => {
    const root = makeDelegateRepo();
    const stub = makeStubOrca("reachable");
    const run = await delegate(root, stub.env, [
      "--spec",
      "",
      "--dry-run",
      "--json",
    ]);
    expect(run.code).toBe(5);
    expect(run.stdout).not.toContain("worker-start");
  });
});
