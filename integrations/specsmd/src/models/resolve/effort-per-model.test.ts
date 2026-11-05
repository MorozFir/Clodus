// EN: Effort support decided from the effort levels of the resolved model: replacement by the nearest effort of that
// EN: model with a note, the client-wide map as the fallback, ties and the mapped client effort.
// RU: Поддержка усилия определяется по уровням усилия выбранной модели: замена ближайшим усилием этой модели с
// RU: примечанием, карта клиента как запасной вариант, равное расстояние и отображенное усилие клиента.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Catalogue } from "../catalog/types.js";
import { EFFORTS, type Effort } from "../config/scales.js";
import type { ProjectRules } from "../config/types.js";
import { resolveStage } from "./resolve.js";
import {
  DEFAULT_TIERS,
  EFFORT_MAP,
  TEST_STAGE,
  contextWith,
  profileOf,
  projectWith,
  testCatalogue,
} from "./test-helpers.js";

// EN: Model of the standard tier chosen by the placeholder profile.
// RU: Модель стандартного уровня, выбираемая условным профилем.
const MODEL = "model-b";

// EN: Placeholder catalogue where the test stage asks for `effort` on the standard tier.
// RU: Каталог с условными значениями, где тестовая стадия просит усилие `effort` на стандартном уровне.
function catalogueWith(effort: Effort): Catalogue {
  const base = testCatalogue();
  return {
    ...base,
    stages: { ...base.stages, [TEST_STAGE]: { tier: "standard", effort } },
  };
}

// EN: Project whose resolved model lists `levels` as supported efforts (undefined: no model entry).
// RU: Проект, где выбранная модель перечисляет `levels` как поддерживаемые усилия (undefined: записи модели нет).
function projectOf(
  levels: readonly Effort[] | undefined,
  patch: Partial<ProjectRules> = {},
): ProjectRules {
  const profile = profileOf(DEFAULT_TIERS);
  return projectWith({
    clients: {
      "client-a": {
        ...profile,
        ...(levels === undefined
          ? {}
          : { models: { [MODEL]: { effort: levels } } }),
      },
    },
    ...patch,
  });
}

function resolveWith(
  wanted: Effort,
  levels: readonly Effort[] | undefined,
  patch: Partial<ProjectRules> = {},
) {
  return resolveStage(
    contextWith({
      catalogue: catalogueWith(wanted),
      project: projectOf(levels, patch),
    }),
    TEST_STAGE,
  );
}

const effortNotes = (notes: readonly string[]): string[] =>
  notes.filter((note) => note.startsWith("effort:"));

describe("effort support of the resolved model", () => {
  it("effort not in the per-model list is replaced by the nearest effort of that model with a note", () => {
    const result = resolveWith("low", ["medium", "high"]);
    expect(result.model).toBe(MODEL);
    expect(result.effort).toBe("medium");
    expect(result.notes).toContain(
      `effort: low -> medium (not supported by model ${MODEL})`,
    );
  });

  it("effort in the client map but not in the model list is replaced", () => {
    const result = resolveWith("max", ["low", "medium", "high"]);
    expect(EFFORT_MAP.max).toBe("x");
    expect(result.effort).toBe("high");
    expect(result.notes).toContain(
      `effort: max -> high (not supported by model ${MODEL})`,
    );
  });

  it("effort inside the per-model list is kept without a note", () => {
    const result = resolveWith("medium", ["low", "medium"]);
    expect(result.effort).toBe("medium");
    expect(effortNotes(result.notes)).toEqual([]);
    // EN: The same request is replaced as soon as the list of the model excludes it.
    // RU: Тот же запрос заменяется, как только список модели его исключает.
    const excluded = resolveWith("medium", ["low"]);
    expect(excluded.effort).toBe("low");
    expect(excluded.notes).toContain(
      `effort: medium -> low (not supported by model ${MODEL})`,
    );
  });

  it("a model without a list keeps the client map behaviour", () => {
    const kept = resolveWith("high", undefined);
    expect(kept.effort).toBe("high");
    expect(kept.client_effort).toBe("h");
    expect(effortNotes(kept.notes)).toEqual([]);
    // EN: A list on the resolved model changes the outcome of the same request; the client map does not.
    // RU: Список у выбранной модели меняет результат того же запроса; карта клиента не меняет.
    const listed = resolveWith("high", ["low"]);
    expect(listed.effort).toBe("low");
    expect(listed.client_effort).toBe("l");
    expect(listed.notes).toContain(
      `effort: high -> low (not supported by model ${MODEL})`,
    );
    const reduced = resolveStage(
      contextWith({
        catalogue: catalogueWith("max"),
        project: projectWith({
          clients: {
            "client-a": {
              ...profileOf(DEFAULT_TIERS),
              effort: { low: "l", medium: "m" },
            },
          },
        }),
      }),
      TEST_STAGE,
    );
    expect(reduced.effort).toBe("medium");
    expect(reduced.notes).toContain(
      "effort: max -> medium (not supported by client client-a)",
    );
  });

  it("an empty per-model list is treated as no list and the client map applies", () => {
    const result = resolveWith("max", []);
    expect(result.effort).toBe("max");
    expect(result.client_effort).toBe("x");
    expect(effortNotes(result.notes)).toEqual([]);
    // EN: A one-element list on the same model does apply and replaces the request.
    // RU: Список из одного элемента у той же модели применяется и заменяет запрос.
    const listed = resolveWith("max", ["low"]);
    expect(listed.effort).toBe("low");
    expect(listed.notes).toContain(
      `effort: max -> low (not supported by model ${MODEL})`,
    );
  });

  it("equal distance between two supported efforts takes the higher one", () => {
    const result = resolveWith("medium", ["low", "high"]);
    expect(result.effort).toBe("high");
    expect(result.notes).toContain(
      `effort: medium -> high (not supported by model ${MODEL})`,
    );
  });

  it("equal distance takes the lower one with on_unavailable nearest-lower", () => {
    const result = resolveWith("medium", ["low", "high"], {
      on_unavailable: "nearest-lower",
    });
    expect(result.effort).toBe("low");
    expect(result.notes).toContain(
      `effort: medium -> low (not supported by model ${MODEL})`,
    );
  });

  it("client_effort is the client map value of the replacement effort", () => {
    const result = resolveWith("low", ["high"]);
    expect(result.effort).toBe("high");
    expect(result.client_effort).toBe("h");
  });

  it("for any effort and non-empty list the resolved effort belongs to the list and none is nearer (property)", () => {
    // EN: One sample first, so a failure reports the observed effort directly.
    // RU: Сначала один пример, чтобы падение сразу показывало полученное усилие.
    expect(resolveWith("low", ["high", "max"]).effort).toBe("high");
    fc.assert(
      fc.property(
        fc.constantFrom(...EFFORTS),
        fc.subarray([...EFFORTS], { minLength: 1 }),
        (wanted, levels) => {
          const result = resolveWith(wanted, levels);
          const index = (level: Effort): number => EFFORTS.indexOf(level);
          expect(levels).toContain(result.effort);
          const gap = Math.abs(index(result.effort) - index(wanted));
          for (const level of levels) {
            expect(
              Math.abs(index(level) - index(wanted)),
            ).toBeGreaterThanOrEqual(gap);
          }
        },
      ),
    );
  });
});
