// EN: Effort of delegated stages by bolt complexity with the built-in catalogue, its precedence over the layers,
// EN: the nearest supported client effort and the default of the whole-bolt worker.
// RU: Усилие делегируемых стадий по сложности болта со встроенным каталогом, его приоритет относительно слоев,
// RU: ближайшее поддерживаемое усилие клиента и значение по умолчанию для исполнителя всего болта.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { catalogueStageKeys } from "../catalog/catalogue.js";
import type { Catalogue } from "../catalog/types.js";
import { validateProjectRules } from "../config/project.js";
import {
  COMPLEXITIES,
  type Complexity,
  type Effort,
} from "../config/scales.js";
import type { EffortMap, ProjectRules } from "../config/types.js";
import { resolveStage } from "./resolve.js";
import {
  CLAUDE_MODELS,
  IMPLEMENT,
  builtinCatalogue,
  builtinContext,
  claudeProfile,
  claudeProject,
  contextWith,
  personalWith,
  projectWith,
  testCatalogue,
} from "./test-helpers.js";
import type { Assignment, Pin } from "./types.js";

// EN: Ordinary stages of the criterion: plan, implement, test, test author, implementer and the
// EN: functional and edge-case verifiers.
// RU: Обычные стадии критерия: план, реализация, тесты, автор тестов, реализатор и
// RU: функциональный верификатор и аудитор граничных случаев.
const ORDINARY: readonly string[] = [
  "construction.simple.plan",
  "construction.simple.implement",
  "construction.simple.test",
  "construction.ddd.implement",
  "construction.ddd.test",
  "construction.tdd.plan",
  "verify.test-author",
  "verify.implementer",
  "verify.functional-verifier",
  "verify.edge-case-auditor",
];

// EN: Stages declared high by nature.
// RU: Стадии, объявленные высокими по своей природе.
const HIGH_BY_NATURE: readonly string[] = [
  "verify.security-verifier",
  "verify.finding-refuter",
  "construction.spike.explore",
  "inception.requirements",
];

// EN: Stages declared low.
// RU: Стадии, объявленные низкими.
const DECLARED_LOW: readonly string[] = [
  "construction.tdd.report",
  "master.route",
  "operations.build",
  "operations.monitor",
];

const WORKER = "construction.worker";

// EN: Expected effort of an ordinary stage by complexity.
// RU: Ожидаемое усилие обычной стадии по сложности.
const BY_LEVEL: Readonly<Record<Complexity, Effort>> = {
  low: "medium",
  medium: "medium",
  high: "high",
};

// EN: Project rules parsed by the loader with the stage keys of the built-in catalogue.
// RU: Правила проекта, разобранные загрузчиком с ключами стадий встроенного каталога.
function loadedRules(document: Record<string, unknown>): ProjectRules {
  const options = { knownStages: catalogueStageKeys(builtinCatalogue()) };
  const value = { schema: "aidlc-models/v1", ...document };
  expect(() =>
    validateProjectRules(value, "memory-bank/model-selection.yaml", options),
  ).not.toThrow();
  const rules = validateProjectRules(
    value,
    "memory-bank/model-selection.yaml",
    options,
  );
  return {
    ...rules,
    default_client: "claude-code",
    clients: { "claude-code": claudeProfile() },
  };
}

const atLevel = (
  stage: string,
  level: Complexity,
  patch: Parameters<typeof builtinContext>[1] = {},
): Assignment => resolveStage(builtinContext(level, patch), stage);

const boltWith = (level: Complexity, pin: Pin | null) => ({
  complexity: { level, source: "rubric" as const },
  pin,
});

describe("effort by complexity of ordinary stages", () => {
  it("the built-in catalogue maps low and medium complexity to medium and high to high", () => {
    const catalogue = builtinCatalogue();
    expect(catalogue.effort_by_complexity).toEqual({
      low: "medium",
      medium: "medium",
      high: "high",
    });
    for (const stage of ORDINARY) {
      expect(catalogue.stages[stage], stage).toBeDefined();
      expect(catalogue.stages[stage]?.effort, stage).toBeUndefined();
    }
  });

  it("ordinary stages resolve to medium for low and medium complexity and to high for high complexity", () => {
    for (const stage of ORDINARY) {
      for (const level of COMPLEXITIES) {
        const result = atLevel(stage, level);
        const label = `${stage}/${level}`;
        expect(result.effort, label).toBe(BY_LEVEL[level]);
        expect(result.client_effort, label).toBe(BY_LEVEL[level]);
        expect(result.provenance.effort, label).toBe("catalogue");
        expect(result.model, label).toBe(CLAUDE_MODELS[result.tier]);
        expect(result.complexity, label).toEqual({ level, source: "rubric" });
      }
    }
  });

  it("every stage without a declared effort follows the catalogue map at each complexity", () => {
    const catalogue = builtinCatalogue();
    const undeclared = Object.entries(catalogue.stages)
      .filter(([, entry]) => entry.effort === undefined)
      .map(([key]) => key);
    expect(undeclared).toEqual(expect.arrayContaining([...ORDINARY]));
    for (const stage of undeclared) {
      for (const level of COMPLEXITIES) {
        const result = atLevel(stage, level);
        expect(result.effort, `${stage}/${level}`).toBe(BY_LEVEL[level]);
        expect(result.provenance.effort, `${stage}/${level}`).toBe("catalogue");
      }
    }
  });

  it("for any ordinary stage and complexity the catalogue effort follows the complexity (property)", () => {
    const catalogue = builtinCatalogue();
    // EN: One sample of the domain first, so a failure reports the observed effort directly.
    // RU: Сначала один пример из области, чтобы падение сразу показывало полученное усилие.
    const sample = resolveStage(
      builtinContext("low", { catalogue }),
      "construction.simple.implement",
    );
    expect(sample.effort).toBe("medium");
    expect(sample.provenance.effort).toBe("catalogue");
    fc.assert(
      fc.property(
        fc.constantFrom(...ORDINARY),
        fc.constantFrom(...COMPLEXITIES),
        (stage, level) => {
          const result = resolveStage(
            builtinContext(level, { catalogue }),
            stage,
          );
          expect(result.effort).toBe(level === "high" ? "high" : "medium");
          expect(result.provenance.effort).toBe("catalogue");
        },
      ),
    );
  });
});

describe("stages with a declared effort", () => {
  it("stages high by nature resolve to high at every complexity while ordinary stages follow it", () => {
    for (const stage of HIGH_BY_NATURE) {
      for (const level of COMPLEXITIES) {
        const result = atLevel(stage, level);
        expect(result.effort, `${stage}/${level}`).toBe("high");
        expect(result.client_effort, `${stage}/${level}`).toBe("high");
        expect(result.provenance.effort, `${stage}/${level}`).toBe("catalogue");
      }
    }
    expect(atLevel("verify.implementer", "low").effort).toBe("medium");
  });

  it("a project stage rule overrides a stage high by nature and the project map does not", () => {
    const project = loadedRules({
      effort_by_complexity: { low: "low", medium: "low", high: "low" },
      stages: { "verify.security-verifier": { effort: "medium" } },
    });
    for (const level of COMPLEXITIES) {
      const overridden = atLevel("verify.security-verifier", level, {
        project,
      });
      expect(overridden.effort, level).toBe("medium");
      expect(overridden.provenance.effort, level).toBe("project");
      for (const stage of HIGH_BY_NATURE.filter(
        (key) => key !== "verify.security-verifier",
      )) {
        const kept = atLevel(stage, level, { project });
        expect(kept.effort, `${stage}/${level}`).toBe("high");
        expect(kept.provenance.effort, `${stage}/${level}`).toBe("catalogue");
      }
      const ordinary = atLevel("verify.test-author", level, { project });
      expect(ordinary.effort, level).toBe("low");
      expect(ordinary.provenance.effort, level).toBe("project");
    }
  });

  it("stages declared low keep their declared effort at every complexity", () => {
    const project = loadedRules({
      effort_by_complexity: { low: "high", medium: "high", high: "high" },
    });
    for (const stage of DECLARED_LOW) {
      for (const level of COMPLEXITIES) {
        for (const rules of [claudeProject(), project]) {
          const result = atLevel(stage, level, { project: rules });
          expect(result.effort, `${stage}/${level}`).toBe("low");
          expect(result.client_effort, `${stage}/${level}`).toBe("low");
          expect(result.provenance.effort, `${stage}/${level}`).toBe(
            "catalogue",
          );
        }
      }
    }
    expect(atLevel("verify.implementer", "low").effort).toBe("medium");
    expect(atLevel("verify.implementer", "low", { project }).effort).toBe(
      "high",
    );
  });
});

describe("project effort rules", () => {
  it("project effort by complexity wins over the catalogue map and names provenance project", () => {
    const project = loadedRules({
      effort_by_complexity: { low: "low", medium: "medium", high: "high" },
    });
    for (const stage of ORDINARY) {
      for (const level of COMPLEXITIES) {
        const result = atLevel(stage, level, { project });
        const expected = { low: "low", medium: "medium", high: "high" }[level];
        expect(result.effort, `${stage}/${level}`).toBe(expected);
        expect(result.provenance.effort, `${stage}/${level}`).toBe("project");
      }
    }
  });

  it("a partial project map overrides only its levels", () => {
    const project = loadedRules({ effort_by_complexity: { high: "medium" } });
    const high = atLevel("verify.implementer", "high", { project });
    expect(high.effort).toBe("medium");
    expect(high.provenance.effort).toBe("project");
    const low = atLevel("verify.implementer", "low", { project });
    expect(low.effort).toBe("medium");
    expect(low.provenance.effort).toBe("catalogue");
    const medium = atLevel("verify.implementer", "medium", { project });
    expect(medium.effort).toBe("medium");
    expect(medium.provenance.effort).toBe("catalogue");
  });

  it("a project stage effort wins over the project map and the catalogue", () => {
    const project = loadedRules({
      effort_by_complexity: { low: "high", medium: "high", high: "high" },
      stages: {
        "verify.test-author": { effort: "low" },
        "master.route": { effort: "max" },
      },
    });
    for (const level of COMPLEXITIES) {
      const author = atLevel("verify.test-author", level, { project });
      expect(author.effort, level).toBe("low");
      expect(author.provenance.effort, level).toBe("project");
      const route = atLevel("master.route", level, { project });
      expect(route.effort, level).toBe("max");
      expect(route.client_effort, level).toBe("max");
      expect(route.provenance.effort, level).toBe("project");
    }
  });

  it("resolve names the effort provenance as catalogue, project or pin", () => {
    const stage = "verify.test-author";
    expect(atLevel(stage, "medium").provenance.effort).toBe("catalogue");
    const mapped = loadedRules({ effort_by_complexity: { medium: "low" } });
    expect(
      atLevel(stage, "medium", { project: mapped }).provenance.effort,
    ).toBe("project");
    const staged = loadedRules({ stages: { [stage]: { effort: "high" } } });
    expect(
      atLevel(stage, "medium", { project: staged }).provenance.effort,
    ).toBe("project");
    const pinned = atLevel(stage, "medium", {
      bolt: boltWith("medium", { effort: "low" }),
    });
    expect(pinned.effort).toBe("low");
    expect(pinned.provenance.effort).toBe("pin");
  });
});

describe("effort precedence", () => {
  it("effort precedence runs from personal stage to the catalogue map", () => {
    // EN: Each step adds one higher layer with an effort different from the previous step.
    // RU: Каждый шаг добавляет один более приоритетный слой с усилием, отличным от предыдущего шага.
    const stage = "verify.implementer";
    const level: Complexity = "high";
    const builtin = builtinCatalogue();
    const entry = builtin.stages[stage];
    expect(entry).toBeDefined();
    const declared: Catalogue = {
      ...builtin,
      stages: { ...builtin.stages, [stage]: { ...entry, effort: "medium" } },
    };
    const mapProject = claudeProject({
      effort_by_complexity: { high: "low" },
    });
    const stageProject = claudeProject({
      effort_by_complexity: { high: "low" },
      stages: { [stage]: { effort: "low" } },
    });
    const personalTier = personalWith({ tiers: { deep: { effort: "max" } } });
    const personalStage = personalWith({
      tiers: { deep: { effort: "max" } },
      stages: { [stage]: { effort: "high" } },
    });
    const pinned = boltWith(level, { effort: "max" });
    const steps: [
      string,
      Parameters<typeof builtinContext>[1],
      Effort,
      string,
    ][] = [
      ["catalogue map", {}, "high", "catalogue"],
      ["project map", { project: mapProject }, "low", "project"],
      [
        "personal tier",
        { project: mapProject, personal: personalTier },
        "max",
        "personal-tier",
      ],
      [
        "catalogue stage",
        { catalogue: declared, project: mapProject, personal: personalTier },
        "medium",
        "catalogue",
      ],
      [
        "project stage",
        {
          catalogue: declared,
          project: stageProject,
          personal: personalTier,
        },
        "low",
        "project",
      ],
      [
        "pin",
        {
          catalogue: declared,
          project: stageProject,
          personal: personalTier,
          bolt: pinned,
        },
        "max",
        "pin",
      ],
      [
        "personal stage",
        {
          catalogue: declared,
          project: stageProject,
          personal: personalStage,
          bolt: pinned,
        },
        "high",
        "personal",
      ],
    ];
    for (const [name, patch, effort, source] of steps) {
      const result = atLevel(stage, level, patch);
      expect(result.tier, name).toBe("deep");
      expect(result.effort, name).toBe(effort);
      expect(result.provenance.effort, name).toBe(source);
    }
  });

  it("tier_effort applies only when the catalogue has no effort by complexity map", () => {
    const plain = resolveStage(contextWith(), IMPLEMENT);
    expect(plain.tier).toBe("standard");
    expect(plain.effort).toBe("medium");
    expect(plain.provenance.effort).toBe("tier_effort");
    const projectMap = resolveStage(
      contextWith({
        project: projectWith({ effort_by_complexity: { medium: "high" } }),
      }),
      IMPLEMENT,
    );
    expect(projectMap.effort).toBe("high");
    expect(projectMap.client_effort).toBe("h");
    expect(projectMap.provenance.effort).toBe("project");
    const catalogueMap = resolveStage(
      contextWith({
        catalogue: {
          ...testCatalogue(),
          effort_by_complexity: { low: "max", medium: "max", high: "max" },
        },
      }),
      IMPLEMENT,
    );
    expect(catalogueMap.effort).toBe("max");
    expect(catalogueMap.client_effort).toBe("x");
    expect(catalogueMap.provenance.effort).toBe("catalogue");
  });
});

describe("bolt pin effort", () => {
  it("a bolt pin effort wins over project rules and catalogue defaults", () => {
    const project = loadedRules({
      effort_by_complexity: { low: "high", medium: "high", high: "high" },
      stages: { "verify.implementer": { effort: "high" } },
    });
    for (const level of COMPLEXITIES) {
      for (const stage of [
        "verify.implementer",
        "verify.security-verifier",
        "construction.tdd.plan",
        "master.route",
      ]) {
        const result = atLevel(stage, level, {
          project,
          bolt: boltWith(level, { effort: "max" }),
        });
        expect(result.effort, `${stage}/${level}`).toBe("max");
        expect(result.client_effort, `${stage}/${level}`).toBe("max");
        expect(result.provenance.effort, `${stage}/${level}`).toBe("pin");
      }
    }
  });

  it("a pin limited to listed stages leaves the other stages on the catalogue map", () => {
    const bolt = boltWith("low", {
      effort: "max",
      stages: ["verify.test-author"],
    });
    const pinned = atLevel("verify.test-author", "low", { bolt });
    expect(pinned.effort).toBe("max");
    expect(pinned.provenance.effort).toBe("pin");
    const other = atLevel("verify.implementer", "low", { bolt });
    expect(other.effort).toBe("medium");
    expect(other.provenance.effort).toBe("catalogue");
  });
});

describe("nearest supported client effort", () => {
  it("an effort the client does not support uses the nearest supported value and reports it", () => {
    interface Case {
      readonly name: string;
      // EN: Effort map of the client profile.
      // RU: Карта усилий профиля клиента.
      readonly map: EffortMap;
      readonly level: Complexity;
      readonly pin: Pin | null;
      readonly stage: string;
      // EN: Effort the layers ask for before the client support is applied.
      // RU: Усилие, которое задают слои до учета поддержки клиента.
      readonly requested: Effort;
      readonly effort: Effort;
      readonly client: string;
    }
    const cases: readonly Case[] = [
      {
        name: "high without high",
        map: { low: "l", medium: "m" },
        level: "high",
        pin: null,
        stage: "verify.implementer",
        requested: "high",
        effort: "medium",
        client: "m",
      },
      {
        name: "max without high and max",
        map: { low: "l", medium: "m" },
        level: "medium",
        pin: { effort: "max" },
        stage: "verify.implementer",
        requested: "max",
        effort: "medium",
        client: "m",
      },
      {
        name: "max without max",
        map: { low: "l", medium: "m", high: "h" },
        level: "medium",
        pin: { effort: "max" },
        stage: "verify.implementer",
        requested: "max",
        effort: "high",
        client: "h",
      },
      {
        name: "low without low",
        map: { medium: "m", high: "h" },
        level: "medium",
        pin: null,
        stage: "master.route",
        requested: "low",
        effort: "medium",
        client: "m",
      },
    ];
    for (const item of cases) {
      const project = claudeProject({
        clients: { "claude-code": claudeProfile(item.map) },
      });
      const result = atLevel(item.stage, item.level, {
        project,
        bolt: boltWith(item.level, item.pin),
      });
      expect(result.effort, item.name).toBe(item.effort);
      expect(result.client_effort, item.name).toBe(item.client);
      expect(
        result.notes.some(
          (note) =>
            note.includes("effort") &&
            note.includes(item.requested) &&
            note.includes(item.effort),
        ),
        `${item.name}: ${JSON.stringify(result.notes)}`,
      ).toBe(true);
    }
  });

  it("a supported effort is used as is without an effort note", () => {
    const result = atLevel("verify.implementer", "high", {
      project: claudeProject({
        clients: {
          "claude-code": claudeProfile({ low: "l", medium: "m", high: "h" }),
        },
      }),
    });
    expect(result.effort).toBe("high");
    expect(result.client_effort).toBe("h");
    expect(result.provenance.effort).toBe("catalogue");
    expect(result.notes.filter((note) => note.includes("effort"))).toEqual([]);
  });
});

describe("whole-bolt worker default", () => {
  it("the worker resolves to the standard tier with medium effort at every complexity", () => {
    const catalogue = builtinCatalogue();
    expect(catalogue.stages[WORKER]).toEqual({
      tier: "standard",
      effort: "medium",
    });
    for (const level of COMPLEXITIES) {
      const result = atLevel(WORKER, level, { catalogue });
      expect(result.tier, level).toBe("standard");
      expect(result.model, level).toBe("sonnet");
      expect(result.effort, level).toBe("medium");
      expect(result.client_effort, level).toBe("medium");
      expect(result.provenance, level).toEqual({
        tier: "catalogue",
        effort: "catalogue",
        model: "profile",
      });
    }
  });

  it("a project stage rule for the worker wins over the catalogue default", () => {
    const project = loadedRules({
      stages: { [WORKER]: { tier: "deep", effort: "high" } },
    });
    for (const level of COMPLEXITIES) {
      const result = atLevel(WORKER, level, { project });
      expect(result.tier, level).toBe("deep");
      expect(result.model, level).toBe("opus");
      expect(result.effort, level).toBe("high");
      expect(result.client_effort, level).toBe("high");
      expect(result.provenance, level).toEqual({
        tier: "project",
        effort: "project",
        model: "profile",
      });
    }
  });
});
