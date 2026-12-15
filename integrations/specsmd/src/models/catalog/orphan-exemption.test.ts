// EN: Stale orphan exemptions: keys that are absent from the catalogue or mapped by a source are reported, live
// EN: exemptions are not, and the shipped exemption list holds no stale entry.
// RU: Устаревшие исключения для лишних ключей: ключи, которых нет в каталоге или на которые отображается источник,
// RU: попадают в отчет, действующие исключения нет, а поставляемый список не содержит устаревших записей.
import { describe, expect, it } from "vitest";
import { loadBuiltinCatalogue } from "./catalogue.js";
import {
  ORPHAN_EXEMPT_KEYS,
  checkCoverage,
  formatCoverage,
} from "./coverage.js";
import type { Catalogue } from "./types.js";
import { ALL_KEYS, ROOT } from "./test-helpers.js";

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

const EXTRA = "custom.extra-stage";

describe("orphan exemption", () => {
  it("an exemption for a key absent from the catalogue is reported as stale", () => {
    const result = checkCoverage({
      root: ROOT,
      catalogue: catalogueOf(ALL_KEYS),
      exempt: ["no.such-key"],
    });
    expect(result.staleExemptions).toEqual(["no.such-key"]);
    expect(formatCoverage(result)).toContain(
      "stale orphan exemption: no.such-key",
    );
  });

  it("an exemption for a key that a source maps to is reported as stale", () => {
    const result = checkCoverage({
      root: ROOT,
      catalogue: catalogueOf(ALL_KEYS),
      exempt: ["master.route"],
    });
    expect(result.staleExemptions).toEqual(["master.route"]);
    expect(formatCoverage(result)).toContain(
      "stale orphan exemption: master.route",
    );
  });

  it("an exemption for an unmapped catalogue key is live and hides the orphan", () => {
    const result = checkCoverage({
      root: ROOT,
      catalogue: catalogueOf([...ALL_KEYS, EXTRA]),
      exempt: [EXTRA],
    });
    expect(result.staleExemptions).toEqual([]);
    expect(result.orphans).toEqual([]);
    expect(formatCoverage(result)).not.toContain("stale orphan exemption");
  });

  it("stale exemptions are sorted", () => {
    const result = checkCoverage({
      root: ROOT,
      catalogue: catalogueOf(ALL_KEYS),
      exempt: ["z.gone", "master.route", "a.gone"],
    });
    expect(result.staleExemptions).toEqual([
      "a.gone",
      "master.route",
      "z.gone",
    ]);
  });

  it("with the default exemption list nothing is stale", () => {
    const result = checkCoverage({
      root: ROOT,
      catalogue: loadBuiltinCatalogue(ROOT),
    });
    expect(result.staleExemptions).toEqual([]);
    expect(ORPHAN_EXEMPT_KEYS).not.toContain("construction.worker");
    expect(formatCoverage(result)).toBe("");
  });
});
