import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  MODEL_ID_PATTERN,
  mapEffort,
  mergeProfiles,
  validateClientDescriptor,
  validateClientProfile,
} from "./profiles.js";
import type { ClientDescriptor, ClientProfile } from "./types.js";

// EN: Neutral placeholder model ids; real ids live only in testdata.
// RU: Нейтральные идентификаторы моделей; настоящие идентификаторы только в testdata.
const DESCRIPTOR: ClientDescriptor = {
  executor_kinds: ["subagent", "orca"],
  orca_agent: "client-x",
  native_model_kind: "alias",
  list_command: null,
  probe_command: ["client-x", "--model", "{model}"],
};

const PROFILE = {
  tiers: {
    deep: { models: ["model-a"] },
    standard: { models: ["model-b", "model-c"] },
    fast: { models: ["model-d"] },
  },
  effort: { low: "e-low", medium: "e-mid", high: "e-high", max: "e-max" },
};

function withTiers(tiers: unknown): unknown {
  return { ...PROFILE, tiers };
}

describe("MODEL_ID_PATTERN", () => {
  it("accepts the documented character set only", () => {
    expect(MODEL_ID_PATTERN.source).toBe("^[A-Za-z0-9._:/@-]+$");
    for (const id of ["model-a", "a.b_c:d/e@f-1", "X9"]) {
      expect(MODEL_ID_PATTERN.test(id)).toBe(true);
    }
    for (const id of ["", "a b", "a;b", "a$(b)", "a\nb", "a`b`"]) {
      expect(MODEL_ID_PATTERN.test(id)).toBe(false);
    }
  });
});

describe("client profile validation", () => {
  it("profile passes when every tier has candidates or is unsupported", () => {
    expect(validateClientProfile(PROFILE, "clients.client-x")).toEqual([]);
    const withUnsupported = withTiers({
      deep: { models: ["model-a"] },
      standard: { models: ["model-b"] },
      fast: { models: [], unsupported: true },
    });
    expect(validateClientProfile(withUnsupported, "clients.client-x")).toEqual(
      [],
    );
  });

  it("profile with an empty tier fails", () => {
    const issues = validateClientProfile(
      withTiers({
        deep: { models: ["model-a"] },
        standard: { models: ["model-b"] },
        fast: { models: [] },
      }),
      "clients.client-x",
    );
    expect(issues.length).toBeGreaterThan(0);
    expect(
      issues.some((i) => i.path.includes("clients.client-x.tiers.fast")),
    ).toBe(true);
  });

  it("unknown tier name fails naming the path", () => {
    const issues = validateClientProfile(
      withTiers({ ...PROFILE.tiers, turbo: { models: ["model-a"] } }),
      "clients.client-x",
    );
    expect(issues.some((i) => i.path.includes("turbo"))).toBe(true);
  });

  it("model id outside the pattern fails naming the id", () => {
    for (const bad of ["model a", "model;rm", "$(x)", "модель"]) {
      const issues = validateClientProfile(
        withTiers({ ...PROFILE.tiers, deep: { models: [bad] } }),
        "clients.client-x",
      );
      expect(issues.length).toBeGreaterThan(0);
      expect(
        issues.some((i) => i.message.includes(bad) || i.path.includes(bad)),
      ).toBe(true);
    }
  });

  it("any id with a character outside the set fails naming the id (property)", () => {
    const example = validateClientProfile(
      withTiers({ ...PROFILE.tiers, deep: { models: ["bad id"] } }),
      "clients.client-x",
    );
    expect(
      example.some(
        (i) => i.message.includes("bad id") || i.path.includes("bad id"),
      ),
    ).toBe(true);
    const outside = fc
      .tuple(
        fc.string({ unit: "grapheme-ascii", maxLength: 6 }),
        fc.constantFrom(" ", ";", "$", "`", "(", ")", "'", '"', "\n", "é", "|"),
        fc.string({ unit: "grapheme-ascii", maxLength: 6 }),
      )
      .map(([head, ch, tail]) => `${head}${ch}${tail}`)
      .filter((id) => !MODEL_ID_PATTERN.test(id));
    fc.assert(
      fc.property(outside, (bad) => {
        const issues = validateClientProfile(
          withTiers({ ...PROFILE.tiers, deep: { models: [bad] } }),
          "clients.client-x",
        );
        expect(issues.length).toBeGreaterThan(0);
        expect(
          issues.some((i) => i.message.includes(bad) || i.path.includes(bad)),
        ).toBe(true);
      }),
    );
  });

  it("duplicate model in one tier fails", () => {
    const issues = validateClientProfile(
      withTiers({
        ...PROFILE.tiers,
        deep: { models: ["model-a", "model-a"] },
      }),
      "clients.client-x",
    );
    expect(issues.length).toBeGreaterThan(0);
    expect(issues.some((i) => i.message.includes("model-a"))).toBe(true);
  });

  it("same model in two tiers is allowed", () => {
    const issues = validateClientProfile(
      withTiers({
        deep: { models: ["model-a"] },
        standard: { models: ["model-a"] },
        fast: { models: ["model-d"] },
      }),
      "clients.client-x",
    );
    expect(issues).toEqual([]);
  });
});

describe("effort mapping", () => {
  it("mapEffort returns null without an effort map", () => {
    expect(
      mapEffort({ tiers: PROFILE.tiers } as ClientProfile, "high"),
    ).toBeNull();
    expect(mapEffort({}, "low")).toBeNull();
  });

  it("mapEffort returns the client string for a mapped level", () => {
    expect(mapEffort(PROFILE, "max")).toBe("e-max");
    expect(mapEffort(PROFILE, "low")).toBe("e-low");
  });

  it("mapEffort returns null for a level missing from the map", () => {
    expect(mapEffort({ effort: { low: "e-low" } }, "max")).toBeNull();
  });
});

describe("catalogue descriptor validation", () => {
  it("accepts a capability descriptor without model data", () => {
    expect(validateClientDescriptor(DESCRIPTOR, "clients.client-x")).toEqual(
      [],
    );
  });

  it("catalogue descriptor rejects models, tiers and effort keys", () => {
    const extras: Record<string, unknown> = {
      models: { "model-a": {} },
      tiers: { deep: { models: ["model-a"] } },
      effort: { low: "e-low" },
    };
    for (const [key, value] of Object.entries(extras)) {
      const issues = validateClientDescriptor(
        { ...DESCRIPTOR, [key]: value },
        "clients.client-x",
      );
      expect(issues.length).toBeGreaterThan(0);
      expect(issues.some((i) => i.path.includes(key))).toBe(true);
    }
  });
});

describe("profile merge", () => {
  const project = PROFILE as unknown as ClientProfile;

  it("personal override replaces only one tier list", () => {
    const merged = mergeProfiles(DESCRIPTOR, project, {
      tiers: { deep: { models: ["model-z", "model-y"] } },
    });
    expect(merged.tiers.deep?.models).toEqual(["model-z", "model-y"]);
    expect(merged.tiers.standard?.models).toEqual(["model-b", "model-c"]);
    expect(merged.tiers.fast?.models).toEqual(["model-d"]);
    expect(merged.effort).toEqual(PROFILE.effort);
    expect(merged.orca_agent).toBe("client-x");
    expect(merged.executor_kinds).toEqual(["subagent", "orca"]);
    expect(merged.list_command).toBeNull();
  });

  it("without a personal override the project profile applies", () => {
    const merged = mergeProfiles(DESCRIPTOR, project);
    expect(merged.tiers).toEqual(PROFILE.tiers);
    expect(merged.orca_agent).toBe("client-x");
  });

  it("without project and personal layers the tiers are empty", () => {
    const merged = mergeProfiles(DESCRIPTOR);
    expect(merged.tiers).toEqual({});
    expect(merged.effort).toBeUndefined();
    expect(merged.probe_command).toEqual(["client-x", "--model", "{model}"]);
  });

  it("merge does not modify its inputs", () => {
    const before = structuredClone(PROFILE);
    mergeProfiles(DESCRIPTOR, project, {
      tiers: { deep: { models: ["model-z"] } },
    });
    expect(PROFILE).toEqual(before);
  });
});
