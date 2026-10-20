import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  PERSONAL_REL,
  cleanupTempDirs,
  parseJson,
  runIn,
  writeIn,
  type CliRun,
} from "../cli/test-helpers.js";
import {
  BOLT,
  PERSONAL_AUTO,
  ROUTE,
  VERIFY_IMPLEMENTER,
  VERIFY_SECURITY,
  envWithoutOrca,
  makeDelegateRepo,
  makeStubOrca,
  projectYaml,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const briefOf = (root: string, stage: string): string =>
  join(root, "memory-bank", "bolts", BOLT, "models", "briefs", `${stage}.md`);

function delegate(
  root: string,
  env: Record<string, string>,
  args: readonly string[],
  stage = VERIFY_IMPLEMENTER,
): Promise<CliRun> {
  return runIn(
    root,
    ["delegate", "--stage", stage, "--bolt", BOLT, ...args],
    env,
  );
}

describe("delegate", () => {
  it("dry run prints the orca array", async () => {
    const root = makeDelegateRepo();
    const stub = makeStubOrca("reachable");
    const run = await delegate(root, stub.env, ["--dry-run", "--json"]);
    expect(run.code).toBe(0);
    const expected = [
      "orca",
      "orchestration",
      "worker-start",
      "--worktree",
      "current",
      "--agent",
      "worker-a",
      "--model",
      "mira",
      "--effort",
      "m",
      "--spec",
      briefOf(root, VERIFY_IMPLEMENTER),
    ];
    expect(parseJson(run.stdout)).toMatchObject({
      schema: "aidlc-models-result/v1",
      command: "delegate",
      ok: true,
      stage: VERIFY_IMPLEMENTER,
      bolt: BOLT,
      client: "client-a",
      executor: "orca",
      tier: "standard",
      model: "mira",
      effort: "medium",
      client_effort: "m",
      argv: expected,
      spawn: null,
      recommendation: null,
      notes: [],
    });
    expect(stub.starts()).toEqual([]);
  });

  it("prints the executor and the array as text", async () => {
    const root = makeDelegateRepo();
    const stub = makeStubOrca("reachable");
    const run = await delegate(root, stub.env, ["--dry-run"]);
    expect(run.code).toBe(0);
    expect(run.stdout.startsWith("executor orca\n")).toBe(true);
    expect(run.stdout).toContain(
      JSON.stringify([
        "orca",
        "orchestration",
        "worker-start",
        "--worktree",
        "current",
        "--agent",
        "worker-a",
        "--model",
        "mira",
        "--effort",
        "m",
        "--spec",
        briefOf(root, VERIFY_IMPLEMENTER),
      ]),
    );
  });

  it("resolves a relative spec path against the working directory", async () => {
    const root = makeDelegateRepo();
    const stub = makeStubOrca("reachable");
    const run = await delegate(root, stub.env, [
      "--dry-run",
      "--json",
      "--spec",
      "briefs/one.md",
    ]);
    expect(run.code).toBe(0);
    const argv = parseJson(run.stdout)["argv"] as string[];
    expect(argv.at(-2)).toBe("--spec");
    expect(argv.at(-1)).toBe(join(root, "briefs", "one.md"));
  });

  it("keeps a spec path with spaces as one argument", async () => {
    const root = makeDelegateRepo();
    const stub = makeStubOrca("reachable");
    const run = await delegate(root, stub.env, [
      "--dry-run",
      "--json",
      "--spec",
      "my briefs/brief one.md",
    ]);
    expect(run.code).toBe(0);
    const argv = parseJson(run.stdout)["argv"] as string[];
    expect(argv).toHaveLength(13);
    expect(argv.at(-1)).toBe(join(root, "my briefs", "brief one.md"));
  });

  it("uses the nearest supported effort when the effort is not in the map", async () => {
    // EN: client-c maps only low and medium; the stage asks for high, so the nearest supported value m is used.
    // RU: client-c отображает только low и medium; стадия запрашивает high, поэтому берется ближайшее значение m.
    const root = makeDelegateRepo();
    const stub = makeStubOrca("reachable");
    const run = await delegate(
      root,
      stub.env,
      ["--dry-run", "--json", "--client", "client-c"],
      VERIFY_SECURITY,
    );
    expect(run.code).toBe(0);
    const parsed = parseJson(run.stdout);
    expect(parsed["client_effort"]).toBe("m");
    expect(parsed["argv"]).toEqual([
      "orca",
      "orchestration",
      "worker-start",
      "--worktree",
      "current",
      "--agent",
      "worker-c",
      "--model",
      "vendor-d1",
      "--effort",
      "m",
      "--spec",
      briefOf(root, VERIFY_SECURITY),
    ]);
  });

  it("exits 5 for a model id starting with a dash", async () => {
    const root = makeDelegateRepo({
      project: projectYaml({ standard: ["--x"] }),
    });
    const stub = makeStubOrca("reachable");
    const run = await delegate(root, stub.env, ["--dry-run", "--json"]);
    expect(run.code).toBe(5);
    expect(run.stderr).toContain("--x");
    expect(parseJson(run.stdout)).not.toHaveProperty("argv");
    expect(stub.starts()).toEqual([]);
  });

  it("prints a recommendation for an interactive stage", async () => {
    const root = makeDelegateRepo();
    const stub = makeStubOrca("reachable");
    const run = await delegate(root, stub.env, ["--dry-run", "--json"], ROUTE);
    expect(run.code).toBe(0);
    const parsed = parseJson(run.stdout);
    expect(parsed["executor"]).toBe("session");
    expect(parsed["argv"]).toBeNull();
    expect(parsed["spawn"]).toBeNull();
    expect(parsed["recommendation"]).toMatch(
      /^run stage master\.route in the main session on model kenta \(effort [^)]+\)$/,
    );
    expect(stub.calls()).toEqual([]);
    const text = await delegate(root, stub.env, ["--dry-run"], ROUTE);
    expect(text.stdout.startsWith("executor session\n")).toBe(true);
    expect(text.stdout).toContain("run stage master.route in the main session");
  });

  it("chooses session when the session model equals the resolved model", async () => {
    const root = makeDelegateRepo();
    const stub = makeStubOrca("reachable");
    const run = await delegate(root, stub.env, [
      "--dry-run",
      "--json",
      "--session-model",
      "mira",
    ]);
    expect(run.code).toBe(0);
    expect(parseJson(run.stdout)["executor"]).toBe("session");
    expect(stub.calls()).toEqual([]);
  });

  it("names the model switch when the session model differs", async () => {
    const root = makeDelegateRepo();
    const stub = makeStubOrca("reachable");
    const run = await delegate(
      root,
      stub.env,
      ["--dry-run", "--json", "--session-model", "other"],
      ROUTE,
    );
    expect(run.code).toBe(0);
    const parsed = parseJson(run.stdout);
    expect(parsed["executor"]).toBe("session");
    expect(String(parsed["recommendation"])).toMatch(
      /; switch the session model from other to kenta$/,
    );
  });

  it("returns the subagent decision when Orca is unreachable", async () => {
    const root = makeDelegateRepo();
    const run = await delegate(root, envWithoutOrca(), ["--dry-run", "--json"]);
    expect(run.code).toBe(0);
    const parsed = parseJson(run.stdout);
    expect(parsed["executor"]).toBe("subagent");
    expect(parsed["argv"]).toBeNull();
    expect(parsed["recommendation"]).toBeNull();
    expect(parsed["spawn"]).toEqual({ model: "mira", effort: "m" });
    expect(parsed["notes"]).toEqual(["orca unreachable: binary not found"]);
  });

  it("exits 3 when Orca is unreachable and the client has no native model kind", async () => {
    const root = makeDelegateRepo();
    const run = await delegate(root, envWithoutOrca(), [
      "--dry-run",
      "--client",
      "client-b",
    ]);
    expect(run.code).toBe(3);
    expect(run.stderr).toContain(VERIFY_IMPLEMENTER);
    expect(run.stderr).toContain("Orca");
  });

  it("exits 3 for an explicit orca choice when Orca is unreachable", async () => {
    const root = makeDelegateRepo();
    writeIn(
      root,
      PERSONAL_REL,
      PERSONAL_AUTO.replace("executor: auto", "executor: orca"),
    );
    const run = await delegate(root, envWithoutOrca(), ["--dry-run"]);
    expect(run.code).toBe(3);
    expect(run.stderr.toLowerCase()).toContain("orca");
  });

  it("exits 5 for an unknown stage", async () => {
    const root = makeDelegateRepo();
    const run = await delegate(
      root,
      makeStubOrca("reachable").env,
      ["--dry-run"],
      "verify.implementr",
    );
    expect(run.code).toBe(5);
    expect(run.stderr).toContain("verify.implementer");
  });

  it("exits 5 for an unknown bolt", async () => {
    const root = makeDelegateRepo();
    const run = await runIn(
      root,
      [
        "delegate",
        "--stage",
        VERIFY_IMPLEMENTER,
        "--bolt",
        "missing-bolt",
        "--dry-run",
      ],
      makeStubOrca("reachable").env,
    );
    expect(run.code).toBe(5);
    expect(run.stderr).toContain("missing-bolt");
  });
});
