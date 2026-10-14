import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { catalogueStageKeys } from "../catalog/catalogue.js";
import { loadPersonalSettings } from "../config/personal.js";
import type { Complexity, Effort, Tier } from "../config/scales.js";
import type { StageRule } from "../config/types.js";
import { readBoltModels } from "./bolt.js";
import { mergeStage } from "./merge.js";
import type { MergeInput, MergeResult } from "./merge.js";
import {
  IMPLEMENT,
  RESOLVE_FIXTURES,
  ROUTE,
  TEST_STAGE,
  configError,
  personalWith,
  projectWith,
  testCatalogue,
  thrown,
} from "./test-helpers.js";
import type { Layer, Pin } from "./types.js";

interface Setting {
  tier?: Tier;
  effort?: Effort;
  model?: string;
}

const LAYERS: readonly Layer[] = ["catalogue", "project", "pin", "personal"];

// EN: Builds merge input where each listed layer sets the given fields for IMPLEMENT.
// RU: Строит вход слияния, где каждый указанный слой задает заданные поля для IMPLEMENT.
function inputWith(
  settings: Partial<Record<Layer, Setting>>,
  level: Complexity = "medium",
  stage: string = IMPLEMENT,
  pinStages?: string[],
): MergeInput {
  const catalogue = testCatalogue();
  const rule = (setting: Setting | undefined): StageRule => ({
    ...(setting?.tier === undefined ? {} : { tier: setting.tier }),
    ...(setting?.effort === undefined ? {} : { effort: setting.effort }),
    ...(setting?.model === undefined ? {} : { model: setting.model }),
  });
  const fromCatalogue = settings.catalogue;
  const catalogueEntry = {
    tier: fromCatalogue?.tier ?? "standard",
    ...(fromCatalogue?.effort === undefined
      ? {}
      : { effort: fromCatalogue.effort }),
  };
  const pinSetting = settings.pin;
  const pin: Pin | null =
    pinSetting === undefined
      ? null
      : {
          ...rule(pinSetting),
          ...(pinStages === undefined ? {} : { stages: pinStages }),
        };
  return {
    catalogue: {
      ...catalogue,
      stages: { ...catalogue.stages, [stage]: catalogueEntry },
    },
    project: projectWith({
      stages:
        settings.project === undefined
          ? {}
          : { [stage]: rule(settings.project) },
    }),
    personal: personalWith({
      stages:
        settings.personal === undefined
          ? {}
          : { [stage]: rule(settings.personal) },
    }),
    pin,
    stage,
    level,
  };
}

const merged = (input: MergeInput): MergeResult => mergeStage(input);

describe("layer merge", () => {
  it("higher layer wins for each pair and provenance names it", () => {
    for (let i = 0; i < LAYERS.length; i += 1) {
      for (let j = i + 1; j < LAYERS.length; j += 1) {
        const lower = LAYERS[i] as Layer;
        const higher = LAYERS[j] as Layer;
        const label = `${lower}<${higher}`;
        const tierResult = merged(
          inputWith({ [lower]: { tier: "fast" }, [higher]: { tier: "deep" } }),
        );
        expect(tierResult.tier, label).toBe("deep");
        expect(tierResult.tierSource, label).toBe(higher);
        const effortResult = merged(
          inputWith({
            [lower]: { effort: "low" },
            [higher]: { effort: "max" },
          }),
        );
        expect(effortResult.effort, label).toBe("max");
        expect(effortResult.effortSource, label).toBe(higher);
        if (lower !== "catalogue") {
          const modelResult = merged(
            inputWith({
              [lower]: { model: "model-x" },
              [higher]: { model: "model-y" },
            }),
          );
          expect(modelResult.model, label).toBe("model-y");
          expect(modelResult.modelSource, label).toBe(higher);
        }
      }
    }
    const all = merged(
      inputWith({
        catalogue: { tier: "fast", effort: "low" },
        project: { tier: "standard", effort: "medium", model: "model-p" },
        pin: { tier: "deep", effort: "high", model: "model-q" },
        personal: { tier: "fast", effort: "max", model: "model-r" },
      }),
    );
    expect(all).toEqual({
      tier: "fast",
      tierSource: "personal",
      effort: "max",
      effortSource: "personal",
      model: "model-r",
      modelSource: "personal",
    });
  });

  it("catalogue alone supplies the tier and no model", () => {
    const result = merged(inputWith({ catalogue: { tier: "deep" } }));
    expect(result).toEqual({
      tier: "deep",
      tierSource: "catalogue",
      effort: null,
      effortSource: null,
      model: null,
      modelSource: null,
    });
    const withEffort = merged(
      inputWith({ catalogue: { tier: "deep", effort: "high" } }),
    );
    expect(withEffort.effort).toBe("high");
    expect(withEffort.effortSource).toBe("catalogue");
  });

  it("project fixed tier overrides catalogue by_complexity at every level", () => {
    const levels: Complexity[] = ["low", "medium", "high"];
    const byComplexity = testCatalogue();
    const expectedCatalogue: Record<Complexity, Tier> = {
      low: "fast",
      medium: "standard",
      high: "deep",
    };
    for (const level of levels) {
      const base: MergeInput = {
        catalogue: byComplexity,
        project: projectWith(),
        personal: personalWith(),
        pin: null,
        stage: IMPLEMENT,
        level,
      };
      const plain = merged(base);
      expect(plain.tier, level).toBe(expectedCatalogue[level]);
      expect(plain.tierSource, level).toBe("catalogue");
      const fixed = merged({
        ...base,
        project: projectWith({ stages: { [IMPLEMENT]: { tier: "fast" } } }),
      });
      expect(fixed.tier, level).toBe("fast");
      expect(fixed.tierSource, level).toBe("project");
    }
  });

  it("by_complexity of a layer selects the tier of the level", () => {
    for (const [level, tier] of [
      ["low", "deep"],
      ["medium", "standard"],
      ["high", "fast"],
    ] as const) {
      const input = inputWith({}, level);
      const result = merged({
        ...input,
        project: projectWith({
          stages: {
            [IMPLEMENT]: {
              by_complexity: { low: "deep", medium: "standard", high: "fast" },
            },
          },
        }),
      });
      expect(result.tier, level).toBe(tier);
      expect(result.tierSource, level).toBe("project");
    }
  });

  it("unknown personal stage key is a validation error", () => {
    const options = { knownStages: catalogueStageKeys(testCatalogue()) };
    const error = thrown(() =>
      loadPersonalSettings(
        join(RESOLVE_FIXTURES, "personal-unknown-stage.yaml"),
        options,
      ),
    );
    const typed = configError(error);
    expect(typed.issues.map((issue) => issue.path)).toContain(
      "stages.construction.ddd.unknown-stage",
    );
    const personal = loadPersonalSettings(
      join(RESOLVE_FIXTURES, "personal-valid.yaml"),
      options,
    );
    const result = merged({
      ...inputWith({}),
      personal,
    });
    expect(result.tier).toBe("deep");
    expect(result.tierSource).toBe("personal");
  });

  it("pin with stages applies only to listed stages", () => {
    const listed = merged(
      inputWith({ pin: { tier: "deep" } }, "medium", IMPLEMENT, [IMPLEMENT]),
    );
    expect(listed.tier).toBe("deep");
    expect(listed.tierSource).toBe("pin");
    const other = merged(
      inputWith({ pin: { tier: "deep" } }, "medium", TEST_STAGE, [IMPLEMENT]),
    );
    expect(other.tier).toBe("standard");
    expect(other.tierSource).toBe("catalogue");
    const unlimited = merged(
      inputWith({ pin: { tier: "deep" } }, "medium", ROUTE),
    );
    expect(unlimited.tier).toBe("deep");
    expect(unlimited.tierSource).toBe("pin");
  });

  it("bolt models default to medium without a pin", () => {
    expect(readBoltModels({ id: "bolt-x" })).toEqual({
      complexity: { level: "medium", source: "defaulted" },
      pin: null,
    });
    expect(readBoltModels({ models: { pin: null } }).pin).toBeNull();
  });

  it("bolt models carry the stored level and a valid pin", () => {
    const frontmatter = {
      models: {
        complexity: {
          level: "high",
          source: "override",
          score: 5,
          risk: [],
          rationale: "r",
          override_reason: "manual",
        },
        pin: { tier: "deep", effort: "high", stages: [IMPLEMENT] },
      },
    };
    const known = new Set([IMPLEMENT]);
    expect(readBoltModels(frontmatter, { knownStages: known })).toEqual({
      complexity: { level: "high", source: "override" },
      pin: { tier: "deep", effort: "high", stages: [IMPLEMENT] },
    });
    const byModel = readBoltModels({ models: { pin: { model: "model-a" } } });
    expect(byModel.pin).toEqual({ model: "model-a" });
  });

  it("invalid pin is a validation error", () => {
    const pins: unknown[] = [
      {},
      { effort: "high" },
      { tier: "deep", unknown_key: 1 },
      { tier: "ultra" },
      { tier: "deep", effort: "extreme" },
      { model: "bad id" },
      { tier: "deep", stages: ["no.such-stage"] },
    ];
    for (const pin of pins) {
      const error = configError(
        thrown(() =>
          readBoltModels(
            { models: { pin } },
            { knownStages: new Set([IMPLEMENT]) },
          ),
        ),
      );
      expect(error.file, JSON.stringify(pin)).toBe("bolt.md");
      expect(
        error.issues.some((issue) => issue.path.startsWith("models.pin")),
      ).toBe(true);
    }
  });
});
