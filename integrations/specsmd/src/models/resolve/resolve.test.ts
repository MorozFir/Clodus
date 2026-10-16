import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { OnUnavailable } from "../config/types.js";
import { resolveStage, serializeAssignment } from "./resolve.js";
import {
  IMPLEMENT,
  ROUTE,
  TEST_STAGE,
  VERIFY_IMPLEMENTER,
  VERIFY_SECURITY,
  configError,
  contextWith,
  personalWith,
  profileOf,
  projectWith,
  resolutionError,
  testCatalogue,
  thrown,
} from "./test-helpers.js";
import type { Assignment, FrozenAssignment } from "./types.js";

// EN: Independent canonical form: keys sorted at every level, two spaces, trailing newline.
// RU: Независимая каноническая форма: ключи отсортированы на каждом уровне, два пробела, перевод строки в конце.
function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortKeys);
  }
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([key, item]) => [key, sortKeys(item)]),
    );
  }
  return value;
}
const canonical = (value: unknown): string =>
  `${JSON.stringify(sortKeys(value), null, 2)}\n`;

const reverseKeys = <T>(record: Record<string, T>): Record<string, T> =>
  Object.fromEntries(Object.entries(record).reverse());

describe("stage resolution", () => {
  it("resolves a stage to the full assignment", () => {
    const result = resolveStage(contextWith(), IMPLEMENT);
    expect(result).toEqual({
      stage: IMPLEMENT,
      client: "client-a",
      tier: "standard",
      model: "model-b",
      effort: "medium",
      client_effort: "m",
      complexity: { level: "medium", source: "defaulted" },
      provenance: {
        tier: "catalogue",
        effort: "tier_effort",
        model: "profile",
      },
      notes: [],
      source: "resolved",
    } satisfies Assignment);
  });

  it("stored bolt level selects the tier and is reported", () => {
    const context = contextWith({
      bolt: { complexity: { level: "high", source: "override" }, pin: null },
    });
    const result = resolveStage(context, IMPLEMENT);
    expect(result.tier).toBe("deep");
    expect(result.model).toBe("model-d");
    expect(result.complexity).toEqual({ level: "high", source: "override" });
  });

  it("bolt pin and personal stage provenance are reported", () => {
    const pinned = resolveStage(
      contextWith({
        bolt: {
          complexity: { level: "medium", source: "rubric" },
          pin: { tier: "deep", model: "model-e", effort: "max" },
        },
      }),
      IMPLEMENT,
    );
    expect(pinned.tier).toBe("deep");
    expect(pinned.model).toBe("model-e");
    expect(pinned.effort).toBe("max");
    expect(pinned.client_effort).toBe("x");
    expect(pinned.provenance).toEqual({
      tier: "pin",
      effort: "pin",
      model: "pin",
    });
    const personal = resolveStage(
      contextWith({
        personal: personalWith({
          stages: { [IMPLEMENT]: { tier: "fast", effort: "low" } },
        }),
      }),
      IMPLEMENT,
    );
    expect(personal.tier).toBe("fast");
    expect(personal.model).toBe("model-a");
    expect(personal.provenance.tier).toBe("personal");
    expect(personal.provenance.effort).toBe("personal");
  });

  it("effort falls back to personal tier effort then tier_effort", () => {
    const plain = resolveStage(contextWith(), IMPLEMENT);
    expect(plain.effort).toBe("medium");
    expect(plain.provenance.effort).toBe("tier_effort");
    const personalTier = resolveStage(
      contextWith({
        personal: personalWith({ tiers: { standard: { effort: "high" } } }),
      }),
      IMPLEMENT,
    );
    expect(personalTier.effort).toBe("high");
    expect(personalTier.client_effort).toBe("h");
    expect(personalTier.provenance.effort).toBe("personal-tier");
    const otherTier = resolveStage(
      contextWith({
        personal: personalWith({ tiers: { deep: { effort: "max" } } }),
      }),
      IMPLEMENT,
    );
    expect(otherTier.effort).toBe("medium");
    expect(otherTier.provenance.effort).toBe("tier_effort");
    const catalogue = testCatalogue();
    const changed = resolveStage(
      contextWith({
        catalogue: {
          ...catalogue,
          tier_effort: { fast: "max", standard: "max", deep: "max" },
        },
      }),
      IMPLEMENT,
    );
    expect(changed.effort).toBe("max");
    expect(changed.provenance.effort).toBe("tier_effort");
    const layer = resolveStage(contextWith(), TEST_STAGE);
    expect(layer.effort).toBe("low");
    expect(layer.provenance.effort).toBe("catalogue");
  });

  it("derived effort follows the tier actually used", () => {
    const context = contextWith({
      project: projectWith({
        constraints: { stages: { [IMPLEMENT]: { min_tier: "deep" } } },
      }),
      personal: personalWith({ tiers: { deep: { effort: "max" } } }),
    });
    const result = resolveStage(context, IMPLEMENT);
    expect(result.tier).toBe("deep");
    expect(result.effort).toBe("max");
    expect(result.provenance.effort).toBe("personal-tier");
  });

  it("verify role without discovery resolves to its definition", () => {
    const context = contextWith({
      project: projectWith({ clients: {} }),
    });
    const result = resolveStage(context, VERIFY_IMPLEMENTER);
    expect(result).toEqual({
      stage: VERIFY_IMPLEMENTER,
      client: "client-a",
      tier: "standard",
      model: "model-def",
      effort: "medium",
      client_effort: null,
      complexity: { level: "medium", source: "defaulted" },
      provenance: {
        tier: "catalogue",
        effort: "tier_effort",
        model: "definition",
      },
      notes: [],
      source: "definition",
    } satisfies Assignment);
  });

  it("other stage without discovery exits 3", () => {
    const context = contextWith({ project: projectWith({ clients: {} }) });
    for (const stage of [IMPLEMENT, ROUTE]) {
      const error = resolutionError(thrown(() => resolveStage(context, stage)));
      expect(error.message, stage).toContain(
        "run model discovery (model-setup)",
      );
    }
    const missingDefinition = resolutionError(
      thrown(() => resolveStage(context, VERIFY_SECURITY)),
    );
    expect(missingDefinition.message).toContain(
      "run model discovery (model-setup)",
    );
  });

  it("explicit allowed model is returned without discovery", () => {
    const context = contextWith({
      project: projectWith({ clients: {} }),
      personal: personalWith({ stages: { [IMPLEMENT]: { model: "model-z" } } }),
    });
    const result = resolveStage(context, IMPLEMENT);
    expect(result.model).toBe("model-z");
    expect(result.source).toBe("resolved");
    expect(result.provenance.model).toBe("personal");
  });

  it("client comes from the option, the personal file, the project default or the catalogue", () => {
    const both = {
      "client-a": profileOf({
        fast: ["model-a"],
        standard: ["model-b"],
        deep: ["model-d"],
      }),
      "client-b": profileOf({
        fast: ["model-f"],
        standard: ["model-g"],
        deep: ["model-h"],
      }),
    };
    const project = projectWith({ clients: both });
    expect(resolveStage(contextWith({ project }), IMPLEMENT).client).toBe(
      "client-a",
    );
    const projectB = projectWith({ clients: both, default_client: "client-b" });
    const byDefault = resolveStage(
      contextWith({ project: projectB }),
      IMPLEMENT,
    );
    expect(byDefault.client).toBe("client-b");
    expect(byDefault.model).toBe("model-g");
    const byPersonal = resolveStage(
      contextWith({
        project: projectB,
        personal: personalWith({ client: "client-a" }),
      }),
      IMPLEMENT,
    );
    expect(byPersonal.client).toBe("client-a");
    const byOption = resolveStage(
      contextWith({
        project: projectB,
        personal: personalWith({ client: "client-a" }),
        client: "client-b",
      }),
      IMPLEMENT,
    );
    expect(byOption.client).toBe("client-b");
    const first = projectWith({ clients: both });
    const { default_client: _unused, ...withoutDefault } = first;
    expect(_unused).toBe("client-a");
    expect(
      resolveStage(contextWith({ project: withoutDefault }), IMPLEMENT).client,
    ).toBe("client-a");
  });

  it("client absent from the catalogue is a validation error", () => {
    const error = configError(
      thrown(() =>
        resolveStage(contextWith({ client: "client-zzz" }), IMPLEMENT),
      ),
    );
    expect(error.message).toContain("client-zzz");
  });

  it("personal tier override replaces the project candidates", () => {
    const context = contextWith({
      personal: personalWith({
        clients: {
          "client-a": { tiers: { standard: { models: ["model-q"] } } },
        },
      }),
    });
    expect(resolveStage(context, IMPLEMENT).model).toBe("model-q");
  });

  it("frozen entry is returned with source frozen", () => {
    const stored: Assignment = {
      ...resolveStage(contextWith(), IMPLEMENT),
      tier: "deep",
      model: "model-e",
      source: "resolved",
    };
    const frozen: FrozenAssignment = {
      schema: "aidlc-model-assignment/v1",
      bolt: "bolt-x",
      created: "2026-01-01T00:00:00.000Z",
      stages: { [IMPLEMENT]: stored },
    };
    const result = resolveStage(contextWith({ frozen }), IMPLEMENT);
    expect(result).toEqual({ ...stored, source: "frozen" });
    const other = resolveStage(contextWith({ frozen }), TEST_STAGE);
    expect(other.source).toBe("resolved");
    const none = resolveStage(contextWith({ frozen: null }), IMPLEMENT);
    expect(none.source).toBe("resolved");
  });

  it("serialized resolution is byte identical", () => {
    const first = serializeAssignment(resolveStage(contextWith(), IMPLEMENT));
    const second = serializeAssignment(resolveStage(contextWith(), IMPLEMENT));
    expect(second).toBe(first);
    expect(first).toBe(canonical(resolveStage(contextWith(), IMPLEMENT)));
    expect(first.endsWith("}\n")).toBe(true);
  });

  it("serialization sorts keys at every level and keeps array order", () => {
    const value: Assignment = {
      ...resolveStage(contextWith(), IMPLEMENT),
      notes: ["z note", "a note"],
    };
    const text = serializeAssignment(value);
    expect(text).toBe(canonical(value));
    expect(text.indexOf('"client"')).toBeLessThan(text.indexOf('"stage"'));
    expect(text.indexOf("z note")).toBeLessThan(text.indexOf("a note"));
    const frozen: FrozenAssignment = {
      schema: "aidlc-model-assignment/v1",
      bolt: "bolt-x",
      created: "2026-01-01T00:00:00.000Z",
      stages: { [TEST_STAGE]: value, [IMPLEMENT]: value },
    };
    expect(serializeAssignment(frozen)).toBe(canonical(frozen));
  });

  it("serialized resolution is identical across calls and key insertion orders (property)", () => {
    const pool = ["model-a", "model-b", "model-c", "model-d", "model-e"];
    const same = serializeAssignment(resolveStage(contextWith(), IMPLEMENT));
    expect(serializeAssignment(resolveStage(contextWith(), IMPLEMENT))).toBe(
      same,
    );
    const subset = fc.subarray(pool);
    fc.assert(
      fc.property(
        subset,
        subset,
        subset,
        subset,
        fc.constantFrom<OnUnavailable>(
          "nearest-higher",
          "nearest-lower",
          "fail",
        ),
        fc.constantFrom(...Object.keys(testCatalogue().stages)),
        (fast, standard, deep, unavailable, policy, stage) => {
          const build = (reverse: boolean) => {
            const catalogue = testCatalogue();
            const profile = profileOf({ fast, standard, deep });
            const clients = { "client-a": profile, "client-b": profile };
            return contextWith({
              catalogue: reverse
                ? { ...catalogue, stages: reverseKeys(catalogue.stages) }
                : catalogue,
              project: projectWith({
                on_unavailable: policy,
                clients: reverse ? reverseKeys(clients) : clients,
              }),
              personal: personalWith({ unavailable_models: unavailable }),
            });
          };
          const run = (reverse: boolean): string => {
            try {
              return serializeAssignment(resolveStage(build(reverse), stage));
            } catch (error) {
              return `error:${(error as Error).message}`;
            }
          };
          const first = run(false);
          expect(run(false)).toBe(first);
          expect(run(true)).toBe(first);
          expect(first.startsWith("error:not implemented")).toBe(false);
        },
      ),
    );
  });
});
