// EN: Review-finding tests for the R10 id text in skills, `CLAUDE.md` and `memory-bank.yaml`.
// RU: Тесты по замечаниям ревью для текста id R10 в навыках, `CLAUDE.md` и `memory-bank.yaml`.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { parse } from "yaml";
import { REPOSITORY_ROOT } from "../src/shared/test-helpers.js";

function read(rel: string): string {
  return readFileSync(join(REPOSITORY_ROOT, rel), "utf8");
}

describe("hashed id rules findings", () => {
  test("bolt-plan examples, frontmatter template and summary use hashed ids", () => {
    const text = read(".specsmd/aidlc/skills/inception/bolt-plan.md");
    const dirs = [
      ...text.matchAll(/(?:bolts\/|── )([a-z0-9{}-]+)\/(?:bolt\.md)?/g),
    ].map((m) => m[1] ?? "");
    expect(dirs.length).toBeGreaterThan(0);
    for (const dir of dirs) {
      expect(dir, dir).toMatch(/-(?:[0-9a-f]{8}|\{intent-hash\})$/);
    }
    expect(text).not.toMatch(/^\s*intent: \{intent-slug\}\s*$/m);
    expect(text).toMatch(/^\s*intent: \{intent-slug\}-\{intent-hash\}\s*$/m);
  });

  test("units naming pattern keeps the intent id out of unit slugs", () => {
    const text = read(".specsmd/aidlc/skills/inception/units.md");
    expect(text).not.toContain("{intent}-ui");
    expect(text).not.toMatch(/naming_pattern:\s*"[^"]*\{intent/);
  });

  test("CLAUDE.md section 4 states that units and stories are slug-only", () => {
    const text = read("CLAUDE.md");
    const start = text.search(/^## 4\. /m);
    expect(start).toBeGreaterThanOrEqual(0);
    const rest = text.slice(start + 1);
    const next = rest.search(/^## /m);
    const body = next < 0 ? rest : rest.slice(0, next);
    expect(body).toMatch(/Unit: `<unit-slug>`[^\n]*slug only/);
    expect(body).toMatch(/Story: `<story-slug>\.md`[^\n]*slug only/);
  });

  test("memory-bank.yaml bolt example is checked on its own", () => {
    const doc = parse(read(".specsmd/aidlc/memory-bank.yaml")) as {
      naming: {
        intents: { example: string };
        bolts: { example: string };
      };
    };
    const intentExample = doc.naming.intents.example;
    const boltExample = doc.naming.bolts.example;
    expect(boltExample).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+){2,}-[0-9a-f]{8}\/$/);
    expect(intentExample).toMatch(/^[a-z0-9-]+-[0-9a-f]{8}$/);
    const slugParts = boltExample.replace(/-[0-9a-f]{8}\/$/, "").split("-");
    const intentParts = intentExample.replace(/-[0-9a-f]{8}$/, "").split("-");
    expect(slugParts.length).toBeGreaterThanOrEqual(2);
    expect(slugParts.filter((p) => !intentParts.includes(p)).length).toBe(
      slugParts.length,
    );
  });
});
