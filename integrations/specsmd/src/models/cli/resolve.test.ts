import fc from "fast-check";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { modelsCliSpec } from "./main.js";
import {
  CATALOGUE_REL,
  PERSONAL_REL,
  PROJECT_REL,
  STAGES,
  assignmentFile,
  cleanupTempDirs,
  keysSortedDeep,
  makeRoot,
  makeTempDir,
  parseJson,
  patchIn,
  runIn,
  writeIn,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const ASSIGNMENT_KEYS = [
  "client",
  "client_effort",
  "complexity",
  "effort",
  "model",
  "notes",
  "provenance",
  "routing",
  "source",
  "stage",
  "tier",
];

const IMPLEMENT = "construction.ddd.implement";

describe("resolve command", () => {
  it("resolve --json prints one sorted assignment object", async () => {
    const root = makeRoot();
    const argv = ["resolve", "--stage", IMPLEMENT, "--bolt", "alpha", "--json"];
    const first = await runIn(root, argv);
    expect(first.code).toBe(0);
    expect(first.stderr).toBe("");
    expect(first.stdout.endsWith("\n")).toBe(true);
    const parsed = parseJson(first.stdout);
    expect(Object.keys(parsed)).toEqual(ASSIGNMENT_KEYS);
    expect(keysSortedDeep(parsed)).toBe(true);
    expect(first.stdout).toBe(`${JSON.stringify(parsed, null, 2)}\n`);
    expect(parsed).toEqual({
      client: "client-a",
      client_effort: "h",
      complexity: { level: "high", source: "override" },
      effort: "high",
      model: "model-d",
      notes: [],
      provenance: {
        effort: "tier_effort",
        model: "profile",
        tier: "catalogue",
      },
      routing: { blocked_until: null, reason: "disabled", routed: false },
      source: "resolved",
      stage: IMPLEMENT,
      tier: "deep",
    });
    const second = await runIn(root, argv);
    expect(second.code).toBe(0);
    expect(second.stdout).toBe(first.stdout);
  });

  it("resolve without a bolt uses the defaulted medium level", async () => {
    const root = makeRoot();
    const run = await runIn(root, ["resolve", "--stage", IMPLEMENT, "--json"]);
    expect(run.code).toBe(0);
    const parsed = parseJson(run.stdout);
    expect(parsed["tier"]).toBe("standard");
    expect(parsed["model"]).toBe("model-b");
    expect(parsed["complexity"]).toEqual({
      level: "medium",
      source: "defaulted",
    });
  });

  it("resolve output keys are sorted and stable for any stage and bolt (property)", async () => {
    const root = makeRoot();
    const example = await runIn(root, [
      "resolve",
      "--stage",
      "master.route",
      "--json",
    ]);
    expect(example.code).toBe(0);
    expect(keysSortedDeep(parseJson(example.stdout))).toBe(true);
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(...STAGES),
        fc.constantFrom(
          undefined,
          "alpha",
          "rubric-bolt",
          "no-block-bolt",
          "legacy-planned",
          "both-fields",
          "unknown-exec",
        ),
        async (stage, bolt) => {
          const argv = [
            "resolve",
            "--stage",
            stage,
            ...(bolt === undefined ? [] : ["--bolt", bolt]),
            "--json",
          ];
          const first = await runIn(root, argv);
          const second = await runIn(root, argv);
          expect(first.code).toBe(0);
          expect(keysSortedDeep(parseJson(first.stdout))).toBe(true);
          expect(second.stdout).toBe(first.stdout);
        },
      ),
      { numRuns: 25 },
    );
  });

  it("unknown stage key exits 5 with close matches", async () => {
    const root = makeRoot();
    const near = await runIn(root, [
      "resolve",
      "--stage",
      "construction.ddd.implment",
    ]);
    expect(near.code).toBe(5);
    expect(near.stdout).toBe("");
    expect(near.stderr).toContain(
      'unknown stage key "construction.ddd.implment"',
    );
    expect(near.stderr).toContain("close matches: construction.ddd.implement");
    const far = await runIn(root, ["resolve", "--stage", "zzz.nothing.here"]);
    expect(far.code).toBe(5);
    expect(far.stderr).toContain('unknown stage key "zzz.nothing.here"');
    expect(far.stderr).toContain("no close matches");
    const json = await runIn(root, [
      "resolve",
      "--stage",
      "zzz.nothing.here",
      "--json",
    ]);
    expect(json.code).toBe(5);
    expect(json.stdout).not.toContain('"provenance"');
  });

  it("configuration error in each layer exits 5 naming file and key path", async () => {
    const cases: {
      name: string;
      apply: (root: string) => void;
      file: string;
      key: string;
    }[] = [
      {
        name: "catalogue",
        apply: (root) => {
          patchIn(
            root,
            CATALOGUE_REL,
            "master.route: { tier: fast,",
            "master.route: { tier: huge,",
          );
        },
        file: "model-catalog.yaml",
        key: "stages.master.route.tier",
      },
      {
        name: "project",
        apply: (root) => {
          patchIn(
            root,
            PROJECT_REL,
            "on_unavailable: nearest-higher",
            "on_unavailable: sometimes",
          );
        },
        file: "model-selection.yaml",
        key: "on_unavailable",
      },
      {
        name: "personal",
        apply: (root) => {
          writeIn(
            root,
            PERSONAL_REL,
            "schema: aidlc-models-local/v1\nexecutor: nothing\n",
          );
        },
        file: "model-selection.local.yaml",
        key: "executor",
      },
      {
        name: "bolt",
        apply: (root) => {
          patchIn(
            root,
            "memory-bank/bolts/alpha/bolt.md",
            "level: high",
            "level: extreme",
          );
        },
        file: "alpha/bolt.md",
        key: "models.complexity.level",
      },
      {
        name: "assignment",
        apply: (root) => {
          writeIn(
            root,
            "memory-bank/bolts/alpha/models/assignment.json",
            '{"schema":"wrong"}\n',
          );
        },
        file: "models/assignment.json",
        key: "schema",
      },
    ];
    for (const item of cases) {
      const root = makeRoot();
      item.apply(root);
      const run = await runIn(root, [
        "resolve",
        "--stage",
        "master.route",
        "--bolt",
        "alpha",
      ]);
      expect(run.code, item.name).toBe(5);
      expect(run.stdout, item.name).toBe("");
      expect(run.stderr, item.name).toContain(item.file);
      expect(run.stderr, item.name).toContain(item.key);
    }
  });

  it("client outside the catalogue exits 5", async () => {
    const root = makeRoot();
    const run = await runIn(root, [
      "resolve",
      "--stage",
      "master.route",
      "--client",
      "client-zz",
    ]);
    expect(run.code).toBe(5);
    expect(run.stderr).toContain("client-zz");
  });

  it("twenty resolve runs stay below 500 ms at p95", async () => {
    const root = makeRoot();
    const argv = ["resolve", "--stage", IMPLEMENT, "--bolt", "alpha", "--json"];
    const times: number[] = [];
    for (let run = 0; run < 20; run += 1) {
      const started = performance.now();
      const result = await runIn(root, argv);
      times.push(performance.now() - started);
      expect(result.code).toBe(0);
      expect(parseJson(result.stdout)["model"]).toBe("model-d");
    }
    times.sort((a, b) => a - b);
    expect(times).toHaveLength(20);
    expect(times[18]).toBeLessThan(500);
  });

  it("missing bolt exits 5", async () => {
    const root = makeRoot();
    const missing = await runIn(root, [
      "resolve",
      "--stage",
      "master.route",
      "--bolt",
      "no-such-bolt",
    ]);
    expect(missing.code).toBe(5);
    expect(missing.stdout).toBe("");
    expect(missing.stderr).toContain("no-such-bolt");
    mkdirSync(join(root, "memory-bank", "bolts", "empty-dir"), {
      recursive: true,
    });
    const noFile = await runIn(root, [
      "resolve",
      "--stage",
      "master.route",
      "--bolt",
      "empty-dir",
    ]);
    expect(noFile.code).toBe(5);
    expect(noFile.stderr).toContain("bolt.md");
    for (const id of ["../alpha", "Alpha", "a/b", "/etc", "a..b/../c"]) {
      const run = await runIn(root, [
        "resolve",
        "--stage",
        "master.route",
        "--bolt",
        id,
      ]);
      expect(run.code, id).toBe(5);
      expect(run.stdout, id).toBe("");
    }
  });

  it("resolve without --json prints a table", async () => {
    const root = makeRoot();
    const run = await runIn(root, [
      "resolve",
      "--stage",
      IMPLEMENT,
      "--bolt",
      "alpha",
    ]);
    expect(run.code).toBe(0);
    expect(() => {
      JSON.parse(run.stdout);
    }).toThrow();
    expect(run.stdout).toMatch(/^\s*stage\s+construction\.ddd\.implement\s*$/m);
    expect(run.stdout).toMatch(/^\s*client\s+client-a\s*$/m);
    expect(run.stdout).toMatch(/^\s*tier\s+deep\b/m);
    expect(run.stdout).toMatch(/^\s*model\s+model-d\b/m);
    expect(run.stdout).toMatch(/^\s*effort\s+high\b/m);
    expect(run.stdout).toContain("catalogue");
    expect(run.stdout).toContain("profile");
    expect(run.stdout).toContain("override");
  });

  it("a note of the assignment is printed as one line in the table", async () => {
    const root = makeRoot();
    writeIn(
      root,
      PERSONAL_REL,
      "schema: aidlc-models-local/v1\nunavailable_models: [model-a]\n",
    );
    const run = await runIn(root, ["resolve", "--stage", "master.route"]);
    expect(run.code).toBe(0);
    expect(run.stdout).toContain("fallback: fast -> standard");
    expect(run.stdout).toMatch(/^\s*model\s+model-b\b/m);
  });

  it("stage that cannot resolve exits 3 and prints no assignment", async () => {
    const root = makeRoot();
    patchIn(
      root,
      PROJECT_REL,
      "on_unavailable: nearest-higher",
      "on_unavailable: fail",
    );
    patchIn(
      root,
      PROJECT_REL,
      "standard: { models: [model-b, model-c] }",
      "standard: { unsupported: true }",
    );
    const run = await runIn(root, [
      "resolve",
      "--stage",
      "verify.implementer",
      "--json",
    ]);
    expect(run.code).toBe(3);
    expect(run.stdout).not.toContain('"provenance"');
    expect(run.stderr).toContain("error:");
    expect(run.stderr).toContain("verify.implementer");
  });

  it("client option selects the client and the definition fallback applies", async () => {
    const root = makeRoot();
    const run = await runIn(root, [
      "resolve",
      "--stage",
      "verify.implementer",
      "--client",
      "client-b",
      "--json",
    ]);
    expect(run.code).toBe(0);
    const parsed = parseJson(run.stdout);
    expect(parsed["client"]).toBe("client-b");
    expect(parsed["model"]).toBe("model-def");
    expect(parsed["source"]).toBe("definition");
    expect((parsed["provenance"] as Record<string, unknown>)["model"]).toBe(
      "definition",
    );
  });

  it("root is found from a nested directory and a missing catalogue exits 5", async () => {
    const root = makeRoot();
    const nested = join(root, "memory-bank", "bolts", "alpha");
    const found = await runIn(nested, ["resolve", "--stage", "master.route"]);
    expect(found.code).toBe(0);
    expect(found.stdout).toContain("master.route");
    const empty = makeTempDir("aidlc-models-empty-");
    const lost = await runIn(empty, ["resolve", "--stage", "master.route"]);
    expect(lost.code).toBe(5);
    expect(lost.stderr).toContain(".specsmd/aidlc/model-catalog.yaml");
  });

  it("command line exposes the four commands and rejects wrong usage", async () => {
    expect(modelsCliSpec.name).toBe("aidlc-models");
    expect(
      modelsCliSpec.commands.map((command) => command.name).sort(),
    ).toEqual(
      expect.arrayContaining(["complexity", "doctor", "freeze", "resolve"]),
    );
    const root = makeRoot();
    const none = await runIn(root, []);
    expect(none.code).toBe(2);
    const missing = await runIn(root, ["resolve"]);
    expect(missing.code).toBe(2);
    expect(missing.stderr).toContain("--stage");
    const unknown = await runIn(root, ["no-such-command"]);
    expect(unknown.code).toBe(2);
  });

  it("frozen file is read for the requested bolt", async () => {
    const root = makeRoot();
    const frozen = await runIn(root, ["freeze", "--bolt", "alpha"]);
    expect(frozen.code).toBe(0);
    const text = readFileSync(assignmentFile(root, "alpha"), "utf8");
    expect(text).toContain('"bolt": "alpha"');
    patchIn(
      root,
      PROJECT_REL,
      "construction.tdd.plan: { tier: deep }",
      "construction.tdd.plan: { tier: fast }",
    );
    const run = await runIn(root, [
      "resolve",
      "--stage",
      "construction.tdd.plan",
      "--bolt",
      "alpha",
      "--json",
    ]);
    expect(run.code).toBe(0);
    const parsed = parseJson(run.stdout);
    expect(parsed["source"]).toBe("frozen");
    expect(parsed["tier"]).toBe("deep");
  });
});
