import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../shared/test-helpers.js";
import { discoverActive } from "./active.js";
import {
  hookState,
  makeHookRepo,
  tempRoot,
  writeState,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

describe("discoverActive (design 6.2)", () => {
  it("returns nothing when no bolt has a state", () => {
    expect(discoverActive(tempRoot())).toEqual([]);
    const root = tempRoot();
    mkdirSync(join(root, "memory-bank", "bolts", "plain-bolt"), {
      recursive: true,
    });
    writeFileSync(
      join(root, "memory-bank", "bolts", "plain-bolt", "bolt.md"),
      "x",
    );
    expect(discoverActive(root)).toEqual([]);
  });

  it("reads phase, round, globs, stubs and pending outputs of an active bolt", () => {
    const root = makeHookRepo({
      "alpha-bolt": {
        phase: "verifying",
        round: 2,
        stubFiles: ["src/stub.ts"],
        pending: {
          "a-1": {
            role: "security",
            round: 2,
            output:
              "memory-bank/bolts/alpha-bolt/verification/round-2/security.json",
            hook_blocks: 0,
            status: "pending",
          },
        },
      },
    });
    const [only, ...rest] = discoverActive(root);
    expect(rest).toEqual([]);
    expect(only).toMatchObject({
      bolt: "alpha-bolt",
      phase: "verifying",
      round: 2,
      testGlobs: ["**/*.test.ts", "testdata/**"],
      productionGlobs: ["src/**/*.ts"],
      stubFiles: ["src/stub.ts"],
      problem: null,
    });
    expect(Object.keys(only?.pendingOutputs ?? {})).toEqual(["a-1"]);
    expect(only?.paths.verificationDir).toBe(
      join(root, "memory-bank", "bolts", "alpha-bolt", "verification"),
    );
  });

  it.each(["complete", "aborted"] as const)(
    "does not report a bolt in the final phase %s",
    (phase) => {
      expect(discoverActive(makeHookRepo({ "done-bolt": { phase } }))).toEqual(
        [],
      );
    },
  );

  it("lists every active bolt sorted by id", () => {
    const root = makeHookRepo({
      "zeta-bolt": { phase: "implementing" },
      "alpha-bolt": { phase: "test-authoring" },
      "mid-bolt": { phase: "complete" },
    });
    expect(discoverActive(root).map((item) => item.bolt)).toEqual([
      "alpha-bolt",
      "zeta-bolt",
    ]);
  });

  it("keeps a state that is not valid JSON as active and reports the problem", () => {
    const root = makeHookRepo({});
    const dir = join(
      root,
      "memory-bank",
      "bolts",
      "broken-bolt",
      "verification",
    );
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "state.json"), "{ not json");
    const warnings: string[] = [];
    const [view] = discoverActive(root, (message) => warnings.push(message));
    expect(view).toMatchObject({
      bolt: "broken-bolt",
      phase: "unknown",
      state: null,
      testGlobs: [],
      productionGlobs: [],
    });
    expect(view?.problem).toMatch(/not valid JSON/);
    expect(warnings.join("\n")).toMatch(/broken-bolt/);
  });

  it("keeps a schema-invalid state active and reads the globs it still holds", () => {
    const root = makeHookRepo({});
    const state = hookState({ phase: "implementing" }) as unknown as Record<
      string,
      unknown
    >;
    state["bolt"] = "odd-bolt";
    delete state["history"];
    const dir = join(root, "memory-bank", "bolts", "odd-bolt", "verification");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "state.json"), JSON.stringify(state));
    const [view] = discoverActive(root);
    expect(view).toMatchObject({
      bolt: "odd-bolt",
      phase: "implementing",
      state: null,
      testGlobs: ["**/*.test.ts", "testdata/**"],
      productionGlobs: ["src/**/*.ts"],
    });
    expect(view?.problem).toMatch(/schema/);
  });

  it("does not report a schema-invalid state whose phase is final", () => {
    const root = makeHookRepo({});
    const dir = join(root, "memory-bank", "bolts", "odd-bolt", "verification");
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      join(dir, "state.json"),
      JSON.stringify({ phase: "complete" }),
    );
    expect(discoverActive(root)).toEqual([]);
  });

  it("ignores directories that are not bolt ids and bolts without a state file", () => {
    const root = makeHookRepo({ "real-bolt": {} });
    mkdirSync(
      join(root, "memory-bank", "bolts", "Not_A_Slug", "verification"),
      {
        recursive: true,
      },
    );
    writeFileSync(
      join(
        root,
        "memory-bank",
        "bolts",
        "Not_A_Slug",
        "verification",
        "state.json",
      ),
      "{}",
    );
    mkdirSync(join(root, "memory-bank", "bolts", "empty-bolt"), {
      recursive: true,
    });
    expect(discoverActive(root).map((item) => item.bolt)).toEqual([
      "real-bolt",
    ]);
  });

  it("uses the bolt directory name as the id", () => {
    const root = makeHookRepo({});
    writeState(
      root,
      { ...hookState({ phase: "implementing" }), bolt: "named-in-file" },
      "dir-bolt",
    );
    expect(discoverActive(root).map((item) => item.bolt)).toEqual(["dir-bolt"]);
  });
});
