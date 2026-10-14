import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { TIERS } from "../config/scales.js";
import type { Tier } from "../config/scales.js";
import {
  checkExplicitModel,
  clampTier,
  filterCandidates,
  stageBounds,
} from "./constraints.js";
import { resolveStage } from "./resolve.js";
import {
  IMPLEMENT,
  configError,
  contextWith,
  personalWith,
  projectWith,
  resolutionError,
  thrown,
} from "./test-helpers.js";

describe("constraint clamping", () => {
  it("personal tier below min_tier is clamped with a note", () => {
    const context = contextWith({
      project: projectWith({
        constraints: { stages: { [IMPLEMENT]: { min_tier: "standard" } } },
      }),
      personal: personalWith({ stages: { [IMPLEMENT]: { tier: "fast" } } }),
    });
    const result = resolveStage(context, IMPLEMENT);
    expect(result.tier).toBe("standard");
    expect(result.model).toBe("model-b");
    expect(result.notes).toEqual(["clamped: fast -> standard (min_tier)"]);
    expect(result.provenance.tier).toBe("personal");
    const above = resolveStage(
      contextWith({
        project: projectWith({
          constraints: { stages: { [IMPLEMENT]: { max_tier: "standard" } } },
        }),
        personal: personalWith({ stages: { [IMPLEMENT]: { tier: "deep" } } }),
      }),
      IMPLEMENT,
    );
    expect(above.tier).toBe("standard");
    expect(above.notes).toEqual(["clamped: deep -> standard (max_tier)"]);
  });

  it("constraints of another stage do not apply", () => {
    const context = contextWith({
      project: projectWith({
        constraints: {
          stages: { "construction.ddd.test": { min_tier: "deep" } },
        },
      }),
      personal: personalWith({ stages: { [IMPLEMENT]: { tier: "fast" } } }),
    });
    const result = resolveStage(context, IMPLEMENT);
    expect(result.tier).toBe("fast");
    expect(result.notes).toEqual([]);
  });

  it("clamped tier lies within the bounds (property)", () => {
    expect(clampTier("fast", { min: "standard", max: "deep" })).toEqual({
      tier: "standard",
      note: "clamped: fast -> standard (min_tier)",
    });
    fc.assert(
      fc.property(
        fc.constantFrom(...TIERS),
        fc.constantFrom(...TIERS),
        fc.constantFrom(...TIERS),
        (tier, a, b) => {
          const lowIndex = Math.min(TIERS.indexOf(a), TIERS.indexOf(b));
          const highIndex = Math.max(TIERS.indexOf(a), TIERS.indexOf(b));
          const min = TIERS[lowIndex] as Tier;
          const max = TIERS[highIndex] as Tier;
          const index = TIERS.indexOf(tier);
          const expected =
            TIERS[Math.min(Math.max(index, lowIndex), highIndex)];
          const result = clampTier(tier, { min, max });
          expect(result.tier).toBe(expected);
          if (result.tier === tier) {
            expect(result.note).toBeNull();
          } else {
            const bound = index < lowIndex ? "min_tier" : "max_tier";
            expect(result.note).toBe(
              `clamped: ${tier} -> ${result.tier} (${bound})`,
            );
          }
        },
      ),
    );
  });

  it("forbidden explicit model is dropped and tier candidates are used", () => {
    const constraints = { forbidden_models: ["model-c"] };
    const viaPin = resolveStage(
      contextWith({
        project: projectWith({ constraints }),
        bolt: {
          complexity: { level: "medium", source: "rubric" },
          pin: { model: "model-c" },
        },
      }),
      IMPLEMENT,
    );
    expect(viaPin.model).toBe("model-b");
    expect(viaPin.notes).toEqual(["dropped: model-c (forbidden_models)"]);
    expect(viaPin.provenance.model).toBe("profile");
    const viaPersonal = resolveStage(
      contextWith({
        project: projectWith({ constraints }),
        personal: personalWith({
          stages: { [IMPLEMENT]: { model: "model-c" } },
        }),
      }),
      IMPLEMENT,
    );
    expect(viaPersonal.model).toBe("model-b");
    expect(viaPersonal.notes).toEqual(["dropped: model-c (forbidden_models)"]);
    const viaProject = resolveStage(
      contextWith({
        project: projectWith({
          constraints,
          stages: { [IMPLEMENT]: { model: "model-c" } },
        }),
      }),
      IMPLEMENT,
    );
    expect(viaProject.model).toBe("model-b");
    const kept = resolveStage(
      contextWith({
        project: projectWith({
          constraints: { forbidden_models: ["model-e"] },
        }),
        personal: personalWith({
          stages: { [IMPLEMENT]: { model: "model-c" } },
        }),
      }),
      IMPLEMENT,
    );
    expect(kept.model).toBe("model-c");
    expect(kept.provenance.model).toBe("personal");
    expect(kept.notes).toEqual([]);
  });

  it("explicit model outside the lists is dropped with the list name", () => {
    const project = projectWith({
      constraints: { allowed_models: ["model-a", "model-b"] },
    });
    expect(checkExplicitModel("model-a", project, personalWith())).toEqual({
      model: "model-a",
      note: null,
    });
    expect(checkExplicitModel(null, project, personalWith())).toEqual({
      model: null,
      note: null,
    });
    expect(checkExplicitModel("model-q", project, personalWith())).toEqual({
      model: null,
      note: "dropped: model-q (allowed_models)",
    });
    expect(
      checkExplicitModel(
        "model-a",
        projectWith(),
        personalWith({ unavailable_models: ["model-a"] }),
      ),
    ).toEqual({ model: null, note: "dropped: model-a (unavailable_models)" });
    expect(
      checkExplicitModel(
        "model-a",
        projectWith(),
        personalWith({ available_models: ["model-b"] }),
      ),
    ).toEqual({ model: null, note: "dropped: model-a (available_models)" });
  });

  it("allowed_models keeps only allowed candidates", () => {
    const project = projectWith({
      constraints: { allowed_models: ["model-c", "model-a"] },
    });
    expect(
      filterCandidates(
        ["model-a", "model-b", "model-c"],
        project,
        personalWith(),
      ),
    ).toEqual(["model-a", "model-c"]);
    expect(
      filterCandidates(["model-a", "model-b"], projectWith(), personalWith()),
    ).toEqual(["model-a", "model-b"]);
    expect(
      filterCandidates(
        ["model-a", "model-b", "model-c", "model-d"],
        projectWith({ constraints: { forbidden_models: ["model-b"] } }),
        personalWith({
          unavailable_models: ["model-c"],
          available_models: ["model-a", "model-b", "model-c"],
        }),
      ),
    ).toEqual(["model-a"]);
    const resolved = resolveStage(
      contextWith({
        project: projectWith({
          constraints: { allowed_models: ["model-c", "model-e"] },
        }),
      }),
      IMPLEMENT,
    );
    expect(resolved.tier).toBe("standard");
    expect(resolved.model).toBe("model-c");
    expect(resolved.notes).toEqual([]);
  });

  it("equal min_tier and max_tier force the tier", () => {
    const project = projectWith({
      constraints: {
        stages: { [IMPLEMENT]: { min_tier: "standard", max_tier: "standard" } },
      },
    });
    expect(stageBounds(project, IMPLEMENT)).toEqual({
      min: "standard",
      max: "standard",
    });
    for (const level of ["low", "medium", "high"] as const) {
      const result = resolveStage(
        contextWith({
          project,
          bolt: { complexity: { level, source: "rubric" }, pin: null },
        }),
        IMPLEMENT,
      );
      expect(result.tier, level).toBe("standard");
    }
    const forcedDown = resolveStage(
      contextWith({
        project,
        personal: personalWith({ stages: { [IMPLEMENT]: { tier: "deep" } } }),
      }),
      IMPLEMENT,
    );
    expect(forcedDown.tier).toBe("standard");
    expect(forcedDown.notes).toEqual(["clamped: deep -> standard (max_tier)"]);
  });

  it("stage bounds default to the full scale and reject inverted bounds", () => {
    expect(stageBounds(projectWith(), IMPLEMENT)).toEqual({
      min: "fast",
      max: "deep",
    });
    expect(
      stageBounds(
        projectWith({
          constraints: { stages: { [IMPLEMENT]: { min_tier: "standard" } } },
        }),
        IMPLEMENT,
      ),
    ).toEqual({ min: "standard", max: "deep" });
    const error = configError(
      thrown(() =>
        stageBounds(
          projectWith({
            constraints: {
              stages: { [IMPLEMENT]: { min_tier: "deep", max_tier: "fast" } },
            },
          }),
          IMPLEMENT,
        ),
      ),
    );
    expect(error.message).toContain(IMPLEMENT);
  });

  it("all candidates forbidden falls back to another tier", () => {
    const base = projectWith({
      constraints: { forbidden_models: ["model-b", "model-c"] },
    });
    const result = resolveStage(contextWith({ project: base }), IMPLEMENT);
    expect(result.tier).toBe("deep");
    expect(result.model).toBe("model-d");
    expect(result.notes).toEqual(["fallback: standard -> deep"]);
    const withDrop = resolveStage(
      contextWith({
        project: base,
        personal: personalWith({
          stages: { [IMPLEMENT]: { model: "model-b" } },
        }),
      }),
      IMPLEMENT,
    );
    expect(withDrop.notes).toEqual([
      "dropped: model-b (forbidden_models)",
      "fallback: standard -> deep",
    ]);
    const refused = resolutionError(
      thrown(() =>
        resolveStage(
          contextWith({
            project: projectWith({
              on_unavailable: "fail",
              constraints: { forbidden_models: ["model-b", "model-c"] },
            }),
          }),
          IMPLEMENT,
        ),
      ),
    );
    expect(refused.stage).toBe(IMPLEMENT);
  });
});
