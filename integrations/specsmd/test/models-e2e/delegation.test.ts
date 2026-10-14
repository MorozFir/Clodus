// EN: End-to-end delegation: the `aidlc-models` command line against a fixture repository and a stub `orca` executable
// EN: that records its argument arrays. Nothing touches the network.
// RU: Сквозное делегирование: командная строка `aidlc-models` на репозитории-фикстуре и заглушке исполняемого файла
// RU: `orca`, записывающей свои массивы аргументов. Сеть не используется.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  parseJson,
  runIn,
  writeIn,
} from "../../src/models/cli/test-helpers.js";
import {
  BOLT,
  VERIFY_IMPLEMENTER,
  envWithoutOrca,
  makeDelegateRepo,
  makeStubOrca,
  type StubOrca,
} from "../../src/models/delegate/test-helpers.js";

afterEach(cleanupTempDirs);

const PERSONAL = `schema: aidlc-models-local/v1
executor: auto
tiers:
  standard: { effort: high }
`;

const briefOf = (root: string): string =>
  join(
    root,
    "memory-bank",
    "bolts",
    BOLT,
    "models",
    "briefs",
    `${VERIFY_IMPLEMENTER}.md`,
  );

function delegate(
  root: string,
  env: Record<string, string>,
  extra: readonly string[] = [],
): ReturnType<typeof runIn> {
  return runIn(
    root,
    [
      "delegate",
      "--stage",
      VERIFY_IMPLEMENTER,
      "--bolt",
      BOLT,
      "--json",
      ...extra,
    ],
    env,
  );
}

// EN: Every file below the bolt directory, relative to it.
// RU: Все файлы под каталогом болта относительно него.
function boltFiles(root: string): string[] {
  return readdirSync(join(root, "memory-bank", "bolts", BOLT), {
    recursive: true,
    encoding: "utf8",
  }).sort();
}

function stubAfter(stub: StubOrca): string[] {
  return stub.calls().map((call) => call.slice(1, 3).join(" "));
}

describe("delegation e2e", () => {
  it("records the expected worker-start argv with Orca reachable", async () => {
    const root = makeDelegateRepo({ personal: PERSONAL });
    const stub = makeStubOrca("reachable");
    const run = await delegate(root, stub.env);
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
      "h",
      "--spec",
      briefOf(root),
    ];
    expect(stub.starts()).toEqual([expected]);
    expect(stubAfter(stub)).toEqual([
      "status --json",
      "worktree current",
      "orchestration worker-start",
    ]);
    const parsed = parseJson(run.stdout);
    expect(parsed).toMatchObject({
      ok: true,
      executor: "orca",
      model: "mira",
      client_effort: "h",
      argv: expected,
    });
  });

  it("returns the subagent decision with the native model when Orca is unreachable", async () => {
    const root = makeDelegateRepo({ personal: PERSONAL });
    const stub = makeStubOrca("unreachable");
    const run = await delegate(root, stub.env);
    expect(run.code).toBe(0);
    expect(stub.starts()).toEqual([]);
    const parsed = parseJson(run.stdout);
    expect(parsed).toMatchObject({
      ok: true,
      executor: "subagent",
      model: "mira",
      argv: null,
      spawn: { model: "mira", effort: "h" },
    });
    expect(parsed["notes"]).toEqual([
      "orca unreachable: runtime not reachable",
    ]);
    const missing = await delegate(root, envWithoutOrca());
    expect(missing.code).toBe(0);
    expect(parseJson(missing.stdout)).toMatchObject({
      executor: "subagent",
      spawn: { model: "mira", effort: "h" },
    });
  });

  it("uses and notes the fallback model when the tier's only model is unavailable", async () => {
    const root = makeDelegateRepo();
    const stub = makeStubOrca("reachable");
    const resolved = await runIn(
      root,
      ["resolve", "--stage", VERIFY_IMPLEMENTER, "--bolt", BOLT, "--json"],
      stub.env,
    );
    expect(resolved.code).toBe(0);
    expect(parseJson(resolved.stdout)["model"]).toBe("mira");
    writeIn(
      root,
      "memory-bank/model-selection.local.yaml",
      "schema: aidlc-models-local/v1\nexecutor: auto\nunavailable_models: [mira]\n",
    );
    const run = await delegate(root, stub.env);
    expect(run.code).toBe(0);
    const parsed = parseJson(run.stdout);
    expect(parsed).toMatchObject({
      executor: "orca",
      tier: "deep",
      model: "zorn",
    });
    expect(parsed["notes"]).toEqual(["fallback: standard -> deep"]);
    const start = stub.starts()[0];
    expect(start).toBeDefined();
    const at = (start ?? []).indexOf("--model");
    expect((start ?? [])[at + 1]).toBe("zorn");
  });

  it("reports a failing worker-start without a completion record", async () => {
    const root = makeDelegateRepo();
    const stub = makeStubOrca("fail-start");
    const before = boltFiles(root);
    const run = await delegate(root, stub.env);
    expect(run.code).toBe(1);
    expect(run.stderr).toContain(
      "orca worker-start failed: exited 1: worker refused: no capacity",
    );
    expect(run.stderr).not.toContain("second line");
    expect(stub.starts()).toHaveLength(1);
    expect(parseJson(run.stdout)).toMatchObject({ ok: false, exit_code: 1 });
    expect(boltFiles(root)).toEqual(before);
  });
});
