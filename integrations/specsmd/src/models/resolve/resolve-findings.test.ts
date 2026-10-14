import { describe, expect, it } from "vitest";
import { mergeStage } from "./merge.js";
import { resolveStage } from "./resolve.js";
import {
  IMPLEMENT,
  VERIFY_IMPLEMENTER,
  contextWith,
  personalWith,
  projectWith,
  resolutionError,
  testCatalogue,
} from "./test-helpers.js";

// EN: Returns what `fn` throws; an assertion failure when nothing is thrown.
// RU: Возвращает то, что выбросила `fn`; падение проверки, если ничего не выброшено.
function thrown(fn: () => unknown): unknown {
  try {
    fn();
  } catch (error) {
    return error;
  }
  return expect.fail("expected the call to throw");
}

// EN: Repro tests of the round 1 findings of the resolution pipeline.
// RU: Тесты-воспроизведения замечаний раунда 1 для конвейера разрешения.
describe("resolve findings", () => {
  it("f-00820611ab6b definition fallback applies the clamp and personal tier effort", () => {
    const result = resolveStage(
      contextWith({
        project: projectWith({
          clients: {},
          constraints: {
            stages: { [VERIFY_IMPLEMENTER]: { min_tier: "deep" } },
          },
        }),
        personal: personalWith({ tiers: { deep: { effort: "max" } } }),
      }),
      VERIFY_IMPLEMENTER,
    );
    expect(result.source).toBe("definition");
    expect(result.model).toBe("model-def");
    expect(result.tier).toBe("deep");
    expect(result.notes).toEqual(["clamped: standard -> deep (min_tier)"]);
    expect(result.effort).toBe("max");
    expect(result.provenance.effort).toBe("personal-tier");
    expect(result.provenance.model).toBe("definition");
  });

  it("f-00820611ab6b definition fallback derives effort from tier_effort of the final tier", () => {
    const result = resolveStage(
      contextWith({
        project: projectWith({
          clients: {},
          constraints: {
            stages: { [VERIFY_IMPLEMENTER]: { min_tier: "deep" } },
          },
        }),
      }),
      VERIFY_IMPLEMENTER,
    );
    expect(result.tier).toBe("deep");
    expect(result.effort).toBe("high");
    expect(result.provenance.effort).toBe("tier_effort");
  });

  it("f-f015b6248e82 definition fallback clamps the tier to min_tier with a note", () => {
    const result = resolveStage(
      contextWith({
        project: projectWith({
          clients: {},
          constraints: {
            stages: { [VERIFY_IMPLEMENTER]: { min_tier: "deep" } },
          },
        }),
      }),
      VERIFY_IMPLEMENTER,
    );
    expect(result.source).toBe("definition");
    expect(result.tier).toBe("deep");
    expect(result.notes).toContain("clamped: standard -> deep (min_tier)");
  });

  it("f-f015b6248e82 definition fallback clamps the tier to max_tier with a note", () => {
    const result = resolveStage(
      contextWith({
        project: projectWith({
          clients: {},
          constraints: {
            stages: { [VERIFY_IMPLEMENTER]: { max_tier: "fast" } },
          },
        }),
      }),
      VERIFY_IMPLEMENTER,
    );
    expect(result.tier).toBe("fast");
    expect(result.notes).toContain("clamped: standard -> fast (max_tier)");
  });

  it("f-2fa1399e9596 explicit model listed only below min_tier is dropped", () => {
    const result = resolveStage(
      contextWith({
        project: projectWith({
          constraints: { stages: { [IMPLEMENT]: { min_tier: "standard" } } },
        }),
        personal: personalWith({
          stages: { [IMPLEMENT]: { tier: "fast", model: "model-a" } },
        }),
      }),
      IMPLEMENT,
    );
    expect(result.tier).toBe("standard");
    expect(result.model).toBe("model-b");
    expect(result.provenance.model).toBe("profile");
    expect(result.notes).toContain("clamped: fast -> standard (min_tier)");
    expect(result.notes).toContain("dropped: model-a (min_tier)");
  });

  it("f-2fa1399e9596 explicit model listed only above max_tier is dropped", () => {
    const result = resolveStage(
      contextWith({
        project: projectWith({
          constraints: { stages: { [IMPLEMENT]: { max_tier: "standard" } } },
        }),
        personal: personalWith({
          stages: { [IMPLEMENT]: { tier: "deep", model: "model-e" } },
        }),
      }),
      IMPLEMENT,
    );
    expect(result.tier).toBe("standard");
    expect(result.model).toBe("model-b");
    expect(result.notes).toContain("dropped: model-e (max_tier)");
  });

  it("f-2fa1399e9596 explicit model inside the bounds or unlisted is kept", () => {
    const constraints = {
      stages: { [IMPLEMENT]: { min_tier: "standard" as const } },
    };
    const inside = resolveStage(
      contextWith({
        project: projectWith({ constraints }),
        personal: personalWith({
          stages: { [IMPLEMENT]: { tier: "fast", model: "model-c" } },
        }),
      }),
      IMPLEMENT,
    );
    const unlisted = resolveStage(
      contextWith({
        project: projectWith({ constraints }),
        personal: personalWith({
          stages: { [IMPLEMENT]: { tier: "fast", model: "model-z" } },
        }),
      }),
      IMPLEMENT,
    );
    // EN: The same setup drops a model listed only below min_tier.
    // RU: Та же настройка отбрасывает модель, перечисленную только ниже min_tier.
    const below = resolveStage(
      contextWith({
        project: projectWith({ constraints }),
        personal: personalWith({
          stages: { [IMPLEMENT]: { tier: "fast", model: "model-a" } },
        }),
      }),
      IMPLEMENT,
    );
    expect(below.model).not.toBe("model-a");
    expect(inside.model).toBe("model-c");
    expect(unlisted.model).toBe("model-z");
  });

  it("f-50dc06865d28 definition model rejected by forbidden_models is named in the error", () => {
    const error = resolutionError(
      thrown(() =>
        resolveStage(
          contextWith({
            project: projectWith({
              clients: {},
              constraints: { forbidden_models: ["model-def"] },
            }),
          }),
          VERIFY_IMPLEMENTER,
        ),
      ),
    );
    expect(error.message).toContain(VERIFY_IMPLEMENTER);
    expect(error.message).toContain("dropped: model-def (forbidden_models)");
  });

  it("f-2f7396639d28 definition model in unavailable_models is not returned", () => {
    const error = resolutionError(
      thrown(() =>
        resolveStage(
          contextWith({
            project: projectWith({ clients: {} }),
            personal: personalWith({ unavailable_models: ["model-def"] }),
          }),
          VERIFY_IMPLEMENTER,
        ),
      ),
    );
    expect(error.exitCode).toBe(3);
    expect(error.message).toContain("dropped: model-def (unavailable_models)");
  });

  it("f-2f7396639d28 definition model outside available_models is not returned", () => {
    const error = resolutionError(
      thrown(() =>
        resolveStage(
          contextWith({
            project: projectWith({ clients: {} }),
            personal: personalWith({ available_models: ["model-x"] }),
          }),
          VERIFY_IMPLEMENTER,
        ),
      ),
    );
    expect(error.exitCode).toBe(3);
    expect(error.message).toContain("dropped: model-def (available_models)");
  });

  it("f-764ba5fa4614 effort of the higher layer wins even when it is the lower value", () => {
    const base = {
      catalogue: testCatalogue(),
      project: projectWith(),
      personal: personalWith(),
      stage: IMPLEMENT,
      level: "medium" as const,
    };
    const catalogue = testCatalogue();
    const projectOverCatalogue = mergeStage({
      ...base,
      catalogue: {
        ...catalogue,
        stages: {
          ...catalogue.stages,
          [IMPLEMENT]: { tier: "standard", effort: "max" },
        },
      },
      project: projectWith({ stages: { [IMPLEMENT]: { effort: "low" } } }),
      pin: null,
    });
    expect(projectOverCatalogue.effort).toBe("low");
    expect(projectOverCatalogue.effortSource).toBe("project");

    const pinOverProject = mergeStage({
      ...base,
      project: projectWith({ stages: { [IMPLEMENT]: { effort: "max" } } }),
      pin: { tier: "standard", effort: "low" },
    });
    expect(pinOverProject.effort).toBe("low");
    expect(pinOverProject.effortSource).toBe("pin");

    const personalOverPin = mergeStage({
      ...base,
      personal: personalWith({ stages: { [IMPLEMENT]: { effort: "low" } } }),
      pin: { tier: "standard", effort: "high" },
    });
    expect(personalOverPin.effort).toBe("low");
    expect(personalOverPin.effortSource).toBe("personal");
  });

  it("f-764ba5fa4614 model of the higher layer wins even when its id sorts lower", () => {
    const base = {
      catalogue: testCatalogue(),
      stage: IMPLEMENT,
      level: "medium" as const,
    };
    const pinOverProject = mergeStage({
      ...base,
      project: projectWith({ stages: { [IMPLEMENT]: { model: "model-z" } } }),
      personal: personalWith(),
      pin: { model: "model-a" },
    });
    expect(pinOverProject.model).toBe("model-a");
    expect(pinOverProject.modelSource).toBe("pin");
    const personalOverPin = mergeStage({
      ...base,
      project: projectWith(),
      personal: personalWith({
        stages: { [IMPLEMENT]: { model: "model-a" } },
      }),
      pin: { model: "model-z" },
    });
    expect(personalOverPin.model).toBe("model-a");
    expect(personalOverPin.modelSource).toBe("personal");
  });
});
