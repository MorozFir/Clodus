import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { loadBuiltinCatalogue } from "./catalogue.js";
import { CATALOGUE_FILE, ROOT, SPECSMD } from "./test-helpers.js";

const SRC = join(SPECSMD, "src");
const TEST_SOURCE = /(\.test\.ts|(^|\/)test-helpers\.[^/]+)$/;

function sourceFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...sourceFiles(path));
    } else if (!TEST_SOURCE.test(path)) {
      found.push(path);
    }
  }
  return found;
}

const escape = (text: string): string =>
  text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// EN: The id as a whole token, bounded by characters outside [A-Za-z0-9._:/@-], case-insensitive.
// RU: Идентификатор как целый токен, ограниченный символами вне [A-Za-z0-9._:/@-], без учета регистра.
const tokenPattern = (id: string): RegExp =>
  new RegExp(`(^|[^A-Za-z0-9._:/@-])${escape(id)}($|[^A-Za-z0-9._:/@-])`, "i");

describe("no hard-coded model ids", () => {
  it("catalogue and sources contain no fixture discovery id", () => {
    const fixture = parse(
      readFileSync(
        join(SPECSMD, "testdata", "models", "discovery-ids.yaml"),
        "utf8",
      ),
    ) as { ids: string[] };
    expect(fixture.ids.length).toBeGreaterThanOrEqual(7);
    expect(existsSync(CATALOGUE_FILE)).toBe(true);
    expect(loadBuiltinCatalogue(ROOT).schema).toBe("aidlc-models-catalog/v1");
    const files = [CATALOGUE_FILE, ...sourceFiles(SRC)];
    expect(files.length).toBeGreaterThan(50);
    const hits: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      for (const id of fixture.ids) {
        if (tokenPattern(id).test(text)) {
          hits.push(`${relative(ROOT, file)}: ${id}`);
        }
      }
    }
    expect(hits).toEqual([]);
  });
});
