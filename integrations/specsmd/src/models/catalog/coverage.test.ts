import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadBuiltinCatalogue } from "./catalogue.js";
import {
  NON_STAGE_SKILLS,
  STAGE_MAPPING,
  checkCoverage,
  formatCoverage,
} from "./coverage.js";
import { roleStageKey } from "./definition.js";
import type { Catalogue } from "./types.js";
import { ALL_KEYS, FIXTURES, ROLE_MODELS, ROOT } from "./test-helpers.js";

const BOLT_TYPES = ".specsmd/aidlc/templates/construction/bolt-types";

// EN: Catalogue with the given keys only, built in memory.
// RU: Каталог только с заданными ключами, собранный в памяти.
function catalogueOf(keys: readonly string[]): Catalogue {
  return {
    schema: "aidlc-models-catalog/v1",
    tier_effort: { fast: "low", standard: "medium", deep: "high" },
    clients: {},
    stages: Object.fromEntries(keys.map((key) => [key, { tier: "standard" }])),
  };
}

describe("catalogue coverage", () => {
  it("every definition stage maps to a catalogue key", () => {
    const result = checkCoverage({
      root: ROOT,
      catalogue: loadBuiltinCatalogue(ROOT),
    });
    expect(result).toEqual({
      missing: [],
      orphans: [],
      unmapped: [],
      staleExemptions: [],
    });
    expect(
      STAGE_MAPPING[`${BOLT_TYPES}/tdd-verified-construction-bolt.md#Plan`],
    ).toBe("construction.tdd.plan");
    expect(
      STAGE_MAPPING[`${BOLT_TYPES}/tdd-verified-construction-bolt.md#Test`],
    ).toBe("verify.test-author");
    expect(
      STAGE_MAPPING[
        `${BOLT_TYPES}/tdd-verified-construction-bolt.md#Implement`
      ],
    ).toBe("verify.implementer");
    expect(
      STAGE_MAPPING[`${BOLT_TYPES}/tdd-verified-construction-bolt.md#Verify`],
    ).toBe("verify.functional-verifier");
    expect(
      STAGE_MAPPING[`${BOLT_TYPES}/tdd-verified-construction-bolt.md#Report`],
    ).toBe("construction.tdd.report");
    expect(STAGE_MAPPING[".specsmd/aidlc/skills/master/route-request.md"]).toBe(
      "master.route",
    );
    expect(
      STAGE_MAPPING[".specsmd/aidlc/skills/inception/story-create.md"],
    ).toBe("inception.stories");
    for (const role of Object.keys(ROLE_MODELS)) {
      expect(STAGE_MAPPING[`.claude/agents/${role}.md`]).toBe(
        roleStageKey(role),
      );
    }
    expect(NON_STAGE_SKILLS).toContain(
      ".specsmd/aidlc/skills/construction/bolt-start.md",
    );
    expect(NON_STAGE_SKILLS).toContain(
      ".specsmd/aidlc/skills/master/project-init.md",
    );
    expect(
      Object.values(STAGE_MAPPING).every((key) => ALL_KEYS.includes(key)),
    ).toBe(true);
  });

  it("missing key is listed", () => {
    const keys = ALL_KEYS.filter((key) => key !== "verify.test-author");
    const result = checkCoverage({ root: ROOT, catalogue: catalogueOf(keys) });
    expect(result.missing).toEqual(["verify.test-author"]);
    expect(result.orphans).toEqual([]);
    expect(formatCoverage(result)).toContain("verify.test-author");
  });

  it("orphan key is listed", () => {
    const result = checkCoverage({
      root: ROOT,
      catalogue: catalogueOf([...ALL_KEYS, "construction.extra.unused"]),
    });
    expect(result.orphans).toEqual(["construction.extra.unused"]);
    expect(result.missing).toEqual([]);
    expect(formatCoverage(result)).toContain("construction.extra.unused");
  });

  it("definition without a mapping is listed as unmapped", () => {
    const result = checkCoverage({
      root: join(FIXTURES, "tree-unmapped"),
      catalogue: catalogueOf(ALL_KEYS),
    });
    expect(result.unmapped).toEqual([
      ".claude/agents/aidlc-newrole.md",
      ".specsmd/aidlc/skills/master/new-skill.md",
      `${BOLT_TYPES}/tdd-verified-construction-bolt.md#Surprise`,
    ]);
    const text = formatCoverage(result);
    expect(text).toContain("aidlc-newrole.md");
    expect(text).toContain("#Surprise");
    expect(text).toContain("new-skill.md");
  });

  it("clean coverage formats to an empty report", () => {
    expect(
      formatCoverage({
        missing: [],
        orphans: [],
        unmapped: [],
        staleExemptions: [],
      }),
    ).toBe("");
  });

  it("role frontmatter equals the catalogue at medium", () => {
    const catalogue = loadBuiltinCatalogue(ROOT);
    const discovered: Record<string, string> = {
      deep: "opus",
      standard: "sonnet",
      fast: "haiku",
    };
    expect(Object.keys(ROLE_MODELS)).toHaveLength(6);
    for (const [role, model] of Object.entries(ROLE_MODELS)) {
      const entry = catalogue.stages[roleStageKey(role)];
      expect(entry, role).toBeDefined();
      const tier = entry?.tier ?? entry?.by_complexity?.medium;
      expect(discovered[tier ?? ""], role).toBe(model);
    }
  });

  it("optional ddd adr stage requires a key", () => {
    const keys = ALL_KEYS.filter((key) => key !== "construction.ddd.adr");
    const result = checkCoverage({ root: ROOT, catalogue: catalogueOf(keys) });
    expect(result.missing).toEqual(["construction.ddd.adr"]);
    expect(
      STAGE_MAPPING[
        `${BOLT_TYPES}/ddd-construction-bolt.md#ADR Analysis (Optional)`
      ],
    ).toBe("construction.ddd.adr");
  });
});
