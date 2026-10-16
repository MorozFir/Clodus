import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadBuiltinCatalogue } from "./catalogue.js";
import { STAGE_MAPPING } from "./coverage.js";
import { AGENTS_DIR, ROOT } from "./test-helpers.js";

describe("coverage findings", () => {
  it("f-8023012700e7 every role definition file matches the catalogue at medium", () => {
    // EN: Fixture discovery: deep -> opus, standard -> sonnet.
    // RU: Фикстурное обнаружение: deep -> opus, standard -> sonnet.
    const discovered: Record<string, string> = {
      deep: "opus",
      standard: "sonnet",
    };
    const catalogue = loadBuiltinCatalogue(ROOT);
    const files = readdirSync(AGENTS_DIR)
      .filter((name) => /^aidlc-.*\.md$/.test(name))
      .sort();
    expect(files.length).toBeGreaterThan(0);
    for (const name of files) {
      const text = readFileSync(join(AGENTS_DIR, name), "utf8");
      const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? "";
      const model = /^model:[ \t]*(\S+)/m.exec(block)?.[1];
      const source = `.claude/agents/${name}`;
      const key = STAGE_MAPPING[source];
      expect(key, source).toBeDefined();
      const entry = catalogue.stages[key ?? ""];
      expect(entry, source).toBeDefined();
      const tier = entry?.tier ?? entry?.by_complexity?.medium;
      expect(discovered[tier ?? ""], source).toBe(model);
    }
  });
});
