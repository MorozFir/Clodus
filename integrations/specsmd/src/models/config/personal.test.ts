import fc from "fast-check";
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { parse } from "yaml";
import { cleanupTempDirs, makeTempDir } from "../../shared/test-helpers.js";
import { ModelConfigError } from "./errors.js";
import {
  LOCAL_SCHEMA,
  emptyPersonalSettings,
  loadPersonalSettings,
  validatePersonalSettings,
} from "./personal.js";

afterEach(cleanupTempDirs);

const fixture = (name: string): string =>
  fileURLToPath(new URL(`../../../testdata/models/${name}`, import.meta.url));

const FILE = "memory-bank/model-selection.local.yaml";
const OPTIONS = {
  knownStages: new Set([
    "verify.implementer",
    "construction.ddd.technical-design",
  ]),
};

function failure(run: () => unknown): ModelConfigError {
  let caught: unknown;
  try {
    run();
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(ModelConfigError);
  return caught as ModelConfigError;
}

const doc = (extra: Record<string, unknown>): Record<string, unknown> => ({
  schema: LOCAL_SCHEMA,
  ...extra,
});

describe("personal settings file", () => {
  it("schema identifier is aidlc-models-local/v1", () => {
    expect(LOCAL_SCHEMA).toBe("aidlc-models-local/v1");
  });

  it("design 2.4 example loads as typed settings", () => {
    const settings = loadPersonalSettings(
      fixture("local-example.yaml"),
      OPTIONS,
    );
    expect(settings).toMatchObject({
      client: "claude-code",
      executor: "auto",
      available_models: null,
      unavailable_models: ["opus"],
      clients: {
        "claude-code": { tiers: { deep: { models: ["opus", "sonnet"] } } },
      },
      tiers: { deep: { effort: "max" } },
      stages: {
        "construction.ddd.technical-design": {
          tier: "standard",
          effort: "high",
        },
      },
    });
  });

  it("validatePersonalSettings accepts the parsed example", () => {
    const value = parse(
      readFileSync(fixture("local-example.yaml"), "utf8"),
    ) as unknown;
    expect(validatePersonalSettings(value, FILE, OPTIONS).client).toBe(
      "claude-code",
    );
  });

  it("missing file yields empty settings", () => {
    const dir = makeTempDir("aidlc-models-");
    const settings = loadPersonalSettings(join(dir, "absent.yaml"), OPTIONS);
    expect(settings).toEqual(emptyPersonalSettings());
    expect(settings.available_models).toBeNull();
    expect(settings.unavailable_models).toEqual([]);
    expect(settings.clients).toEqual({});
    expect(settings.tiers).toEqual({});
    expect(settings.stages).toEqual({});
    expect(settings.client).toBeUndefined();
  });

  it("unknown effort names file, key path and allowed values", () => {
    const error = failure(() =>
      validatePersonalSettings(
        doc({ tiers: { deep: { effort: "extreme" } } }),
        FILE,
        OPTIONS,
      ),
    );
    expect(error.message).toContain(FILE);
    expect(error.message).toContain("tiers.deep.effort");
    for (const allowed of ["low", "medium", "high", "max"]) {
      expect(error.message).toContain(allowed);
    }
  });

  it("unknown tier in a stage names file, key path and allowed values", () => {
    const error = failure(() =>
      validatePersonalSettings(
        doc({ stages: { "verify.implementer": { tier: "Deep" } } }),
        FILE,
        OPTIONS,
      ),
    );
    expect(error.message).toContain("stages.verify.implementer.tier");
    expect(error.message).toContain("standard");
  });

  it("unknown stage key fails naming the key", () => {
    const error = failure(() =>
      validatePersonalSettings(
        doc({ stages: { "verify.no-such-stage": { tier: "deep" } } }),
        FILE,
        OPTIONS,
      ),
    );
    expect(error.message).toContain("verify.no-such-stage");
  });

  it.each([
    ["constraints", { stages: {} }],
    ["prices", {}],
    ["on_unavailable", "fail"],
    ["default_client", "client-x"],
  ])("project-only key fails naming the key (%s)", (key, value) => {
    const error = failure(() =>
      validatePersonalSettings(doc({ [key]: value }), FILE, OPTIONS),
    );
    expect(error.message).toContain(key);
    expect(error.message).toContain(FILE);
  });

  it("project-only key from a file fails naming the key", () => {
    const error = failure(() =>
      loadPersonalSettings(fixture("local-project-only-key.yaml"), OPTIONS),
    );
    expect(error.message).toContain("on_unavailable");
  });

  it("secret-like key fails without echoing the value", () => {
    const marker = "marker-7c1e-do-not-echo";
    const error = failure(() =>
      validatePersonalSettings(
        doc({
          clients: { "client-x": { tiers: {}, access_token: marker } },
        }),
        FILE,
        OPTIONS,
      ),
    );
    expect(error.message).toContain("access_token");
    expect(error.message).not.toContain(marker);
    expect(JSON.stringify(error.issues)).not.toContain(marker);
  });

  it("secret-like key from a file fails without echoing the value", () => {
    const error = failure(() =>
      loadPersonalSettings(fixture("local-secret-key.yaml"), OPTIONS),
    );
    expect(error.message).toContain("api_key");
    expect(error.message).not.toContain("marker-9f3a-do-not-echo");
  });

  it("secret-like key at any depth fails without echoing the value (property)", () => {
    const exampleError = failure(() =>
      validatePersonalSettings(
        doc({ clients: { "client-x": { api_key: "val-0123456789ab" } } }),
        FILE,
        OPTIONS,
      ),
    );
    expect(exampleError.message).toContain("api_key");
    expect(exampleError.message).not.toContain("val-0123456789ab");
    const word = fc.constantFrom("key", "token", "secret", "password");
    const flip = fc.boolean();
    const key = fc
      .tuple(
        fc.stringMatching(/^[a-z]{0,5}$/),
        word,
        flip,
        fc.stringMatching(/^[a-z]{0,5}$/),
      )
      .map(
        ([head, w, upper, tail]) =>
          `${head}${upper ? w.toUpperCase() : w}${tail}`,
      );
    const value = fc.stringMatching(/^[0-9a-f]{12}$/).map((s) => `val-${s}`);
    const depth = fc.integer({ min: 0, max: 3 });
    fc.assert(
      fc.property(key, value, depth, (k, v, d) => {
        let node: Record<string, unknown> = { [k]: v };
        for (let i = 0; i < d; i += 1) {
          node = { nested: node };
        }
        const error = failure(() =>
          validatePersonalSettings(
            doc({ clients: { "client-x": node } }),
            FILE,
            OPTIONS,
          ),
        );
        expect(error.message).not.toContain(v);
        expect(JSON.stringify(error.issues)).not.toContain(v);
        expect(error.message).toContain(k);
      }),
    );
  });

  it("id in available and unavailable fails naming the id", () => {
    const error = failure(() =>
      validatePersonalSettings(
        doc({
          available_models: ["model-a", "model-b"],
          unavailable_models: ["model-b"],
        }),
        FILE,
        OPTIONS,
      ),
    );
    expect(error.message).toContain("model-b");
  });

  it("disjoint available and unavailable lists are accepted", () => {
    const settings = validatePersonalSettings(
      doc({ available_models: ["model-a"], unavailable_models: ["model-b"] }),
      FILE,
      OPTIONS,
    );
    expect(settings.available_models).toEqual(["model-a"]);
    expect(settings.unavailable_models).toEqual(["model-b"]);
  });

  it("executor outside auto, orca, subagent fails", () => {
    const error = failure(() =>
      validatePersonalSettings(doc({ executor: "session" }), FILE, OPTIONS),
    );
    expect(error.message).toContain("executor");
    for (const allowed of ["auto", "orca", "subagent"]) {
      expect(error.message).toContain(allowed);
    }
  });

  it.each(["auto", "orca", "subagent"])("executor %s is accepted", (value) => {
    expect(
      validatePersonalSettings(doc({ executor: value }), FILE, OPTIONS)
        .executor,
    ).toBe(value);
  });

  it("model id outside the pattern fails naming the id", () => {
    const error = failure(() =>
      validatePersonalSettings(
        doc({ unavailable_models: ["bad id;"] }),
        FILE,
        OPTIONS,
      ),
    );
    expect(error.message).toContain("bad id;");
  });
});
