import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { TIERS } from "../config/scales.js";
import type { Tier } from "../config/scales.js";
import type {
  EffectiveProfile,
  OnUnavailable,
  TierCandidates,
} from "../config/types.js";
import { selectModel, tierCandidates } from "./availability.js";
import type { SelectInput } from "./availability.js";
import { resolveStage } from "./resolve.js";
import {
  DESCRIPTOR,
  IMPLEMENT,
  ROUTE,
  TEST_STAGE,
  contextWith,
  effectiveProfile,
  personalWith,
  projectWith,
  resolutionError,
  testCatalogue,
  thrown,
} from "./test-helpers.js";

const FULL = { min: "fast", max: "deep" } as const;
const STAGE = IMPLEMENT;

function selectInput(patch: Partial<SelectInput> = {}): SelectInput {
  return {
    stage: STAGE,
    tier: "standard",
    bounds: FULL,
    policy: "nearest-higher",
    profile: effectiveProfile(),
    project: projectWith(),
    personal: personalWith(),
    ...patch,
  };
}

describe("availability fallback", () => {
  it("first available candidate of the tier is chosen without a note", () => {
    expect(selectModel(selectInput())).toEqual({
      tier: "standard",
      model: "model-b",
      note: null,
    });
    expect(
      selectModel(
        selectInput({
          personal: personalWith({ unavailable_models: ["model-b"] }),
        }),
      ),
    ).toEqual({ tier: "standard", model: "model-c", note: null });
  });

  it("nearest-higher falls back from standard to deep within max_tier", () => {
    const personal = personalWith({
      unavailable_models: ["model-b", "model-c"],
    });
    expect(selectModel(selectInput({ personal }))).toEqual({
      tier: "deep",
      model: "model-d",
      note: "fallback: standard -> deep",
    });
    const capped = resolutionError(
      thrown(() =>
        selectModel(
          selectInput({ personal, bounds: { min: "fast", max: "standard" } }),
        ),
      ),
    );
    expect(capped.stage).toBe(STAGE);
    expect(capped.tier).toBe("standard");
    const skipsEmptyTier = selectModel(
      selectInput({
        tier: "fast",
        profile: effectiveProfile({ fast: ["model-a"], deep: ["model-d"] }),
        personal: personalWith({ unavailable_models: ["model-a"] }),
      }),
    );
    expect(skipsEmptyTier).toEqual({
      tier: "deep",
      model: "model-d",
      note: "fallback: fast -> deep",
    });
  });

  it("nearest-lower walks down within min_tier", () => {
    const personal = personalWith({
      unavailable_models: ["model-d", "model-e"],
    });
    expect(
      selectModel(
        selectInput({ tier: "deep", policy: "nearest-lower", personal }),
      ),
    ).toEqual({
      tier: "standard",
      model: "model-b",
      note: "fallback: deep -> standard",
    });
    const twoSteps = selectModel(
      selectInput({
        tier: "deep",
        policy: "nearest-lower",
        personal: personalWith({
          unavailable_models: ["model-d", "model-e", "model-b", "model-c"],
        }),
      }),
    );
    expect(twoSteps).toEqual({
      tier: "fast",
      model: "model-a",
      note: "fallback: deep -> fast",
    });
    const floor = resolutionError(
      thrown(() =>
        selectModel(
          selectInput({
            tier: "deep",
            policy: "nearest-lower",
            bounds: { min: "deep", max: "deep" },
            personal,
          }),
        ),
      ),
    );
    expect(floor.tier).toBe("deep");
    const noUpwardWalk = resolutionError(
      thrown(() =>
        selectModel(
          selectInput({
            tier: "standard",
            policy: "nearest-lower",
            profile: effectiveProfile({
              standard: ["model-b"],
              deep: ["model-d"],
            }),
            personal: personalWith({ unavailable_models: ["model-b"] }),
          }),
        ),
      ),
    );
    expect(noUpwardWalk.unavailable).toEqual(["model-b"]);
  });

  it("fail policy and exhausted walk exit 3 naming stage tier and models", () => {
    const personal = personalWith({
      unavailable_models: ["model-b", "model-c"],
    });
    const refused = resolutionError(
      thrown(() => selectModel(selectInput({ policy: "fail", personal }))),
    );
    expect(refused.stage).toBe(STAGE);
    expect(refused.tier).toBe("standard");
    expect(refused.unavailable).toEqual(["model-b", "model-c"]);
    expect(refused.message).toContain(STAGE);
    expect(refused.message).toContain("tier standard");
    expect(refused.message).toContain("model-b");
    expect(refused.message).toContain("model-c");
    const exhausted = resolutionError(
      thrown(() =>
        selectModel(
          selectInput({
            personal: personalWith({
              unavailable_models: ["model-c", "model-e", "model-b", "model-d"],
            }),
          }),
        ),
      ),
    );
    expect(exhausted.unavailable).toEqual([
      "model-b",
      "model-c",
      "model-d",
      "model-e",
    ]);
    const none = resolutionError(
      thrown(() =>
        selectModel(
          selectInput({
            policy: "fail",
            profile: effectiveProfile({ deep: ["model-d"] }),
          }),
        ),
      ),
    );
    expect(none.unavailable).toEqual([]);
    expect(none.message).toContain("unavailable: none");
  });

  it("resolved model respects personal availability for any policy (property)", () => {
    const pool = [
      "model-a",
      "model-b",
      "model-c",
      "model-d",
      "model-e",
      "model-f",
    ];
    const example = selectModel(
      selectInput({
        personal: personalWith({ unavailable_models: ["model-b"] }),
      }),
    );
    expect(example.model).not.toBe("model-b");
    const subset = fc.subarray(pool);
    fc.assert(
      fc.property(
        fc.record({
          fast: subset,
          standard: subset,
          deep: subset,
          unavailable: subset,
          available: fc.option(subset, { nil: null }),
          policy: fc.constantFrom<OnUnavailable>(
            "nearest-higher",
            "nearest-lower",
            "fail",
          ),
          tier: fc.constantFrom(...TIERS),
          a: fc.constantFrom(...TIERS),
          b: fc.constantFrom(...TIERS),
        }),
        ({
          fast,
          standard,
          deep,
          unavailable,
          available,
          policy,
          tier,
          a,
          b,
        }) => {
          const lowIndex = Math.min(TIERS.indexOf(a), TIERS.indexOf(b));
          const highIndex = Math.max(TIERS.indexOf(a), TIERS.indexOf(b));
          const bounds = {
            min: TIERS[lowIndex] as Tier,
            max: TIERS[highIndex] as Tier,
          };
          const blocked = new Set(unavailable);
          const listed = (available ?? []).filter((id) => !blocked.has(id));
          const input = selectInput({
            tier,
            bounds,
            policy,
            profile: effectiveProfile({ fast, standard, deep }),
            personal: personalWith({
              unavailable_models: unavailable,
              available_models: available === null ? null : listed,
            }),
          });
          let outcome: ReturnType<typeof selectModel> | Error;
          try {
            outcome = selectModel(input);
          } catch (error) {
            outcome = error as Error;
          }
          if (outcome instanceof Error) {
            const typed = resolutionError(outcome);
            expect(typed.exitCode).toBe(3);
          } else {
            expect(blocked.has(outcome.model)).toBe(false);
            if (available !== null) {
              expect(listed).toContain(outcome.model);
            }
            expect([...fast, ...standard, ...deep]).toContain(outcome.model);
          }
        },
      ),
    );
  });

  it("unsupported tier without models is treated as empty", () => {
    const shape = { unsupported: true } as unknown as TierCandidates;
    const profile: EffectiveProfile = {
      ...DESCRIPTOR,
      tiers: {
        fast: shape,
        standard: { models: ["model-b"], unsupported: true },
        deep: { models: ["model-d"] },
      },
    };
    expect(tierCandidates(profile, "fast")).toEqual([]);
    expect(tierCandidates(profile, "standard")).toEqual([]);
    expect(tierCandidates(profile, "deep")).toEqual(["model-d"]);
    expect(tierCandidates({ ...DESCRIPTOR, tiers: {} }, "deep")).toEqual([]);
    const walked = selectModel(selectInput({ tier: "standard", profile }));
    expect(walked).toEqual({
      tier: "deep",
      model: "model-d",
      note: "fallback: standard -> deep",
    });
    const refused = resolutionError(
      thrown(() =>
        selectModel(selectInput({ tier: "fast", policy: "fail", profile })),
      ),
    );
    expect(refused.tier).toBe("fast");
  });

  it("empty available_models fails every stage with exit 3", () => {
    const stages = Object.keys(testCatalogue().stages);
    expect(stages.length).toBeGreaterThan(3);
    for (const policy of ["nearest-higher", "nearest-lower", "fail"] as const) {
      for (const stage of [...stages, IMPLEMENT, TEST_STAGE, ROUTE]) {
        const error = resolutionError(
          thrown(() =>
            resolveStage(
              contextWith({
                project: projectWith({ on_unavailable: policy }),
                personal: personalWith({ available_models: [] }),
              }),
              stage,
            ),
          ),
        );
        expect(error.stage, `${policy}/${stage}`).toBe(stage);
      }
    }
    const withExplicit = resolutionError(
      thrown(() =>
        resolveStage(
          contextWith({
            personal: personalWith({
              available_models: [],
              stages: { [IMPLEMENT]: { model: "model-b" } },
            }),
          }),
          IMPLEMENT,
        ),
      ),
    );
    expect(withExplicit.stage).toBe(IMPLEMENT);
  });

  it("default policy is nearest-higher", () => {
    const result = resolveStage(
      contextWith({
        project: projectWith({
          constraints: { forbidden_models: ["model-b", "model-c"] },
        }),
      }),
      IMPLEMENT,
    );
    expect(result.tier).toBe("deep");
    expect(result.notes).toEqual(["fallback: standard -> deep"]);
    const lower = resolveStage(
      contextWith({
        project: projectWith({
          on_unavailable: "nearest-lower",
          constraints: { forbidden_models: ["model-b", "model-c"] },
        }),
      }),
      IMPLEMENT,
    );
    expect(lower.tier).toBe("fast");
    expect(lower.model).toBe("model-a");
    expect(lower.notes).toEqual(["fallback: standard -> fast"]);
  });
});
