// EN: Text contracts of the R10 id format in `CLAUDE.md`, `memory-bank.yaml` and four skills.
// RU: Текстовые контракты формата id R10 в `CLAUDE.md`, `memory-bank.yaml` и четырех навыках.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { REPOSITORY_ROOT } from "../src/shared/test-helpers.js";

function read(rel: string): string {
  return readFileSync(join(REPOSITORY_ROOT, rel), "utf8");
}

function section4(): string {
  const text = read("CLAUDE.md");
  const start = text.search(/^## 4\. /m);
  expect(start).toBeGreaterThanOrEqual(0);
  const rest = text.slice(start + 1);
  const next = rest.search(/^## /m);
  return next < 0 ? rest : rest.slice(0, next);
}

describe("hashed id rules in project docs", () => {
  test("CLAUDE.md section 4 describes the R10 formats", () => {
    const body = section4();
    expect(body).toContain("<intent-slug>-<hash>");
    expect(body).toContain("<unit-slug>-<bolt-slug>-<intent-hash>");
    expect(body).toContain("<unit-slug>");
    expect(body).toContain("<story-slug>.md");
    expect(body).toMatch(/8 lowercase hex/i);
    expect(body).toContain("aidlc-git id new");
    expect(body).toMatch(/legacy/i);
    expect(body).toMatch(/verification-agents/);
    expect(body).toMatch(
      /hash[^\n]*once[^\n]*end[^\n]*branch|branch[^\n]*hash[^\n]*once/i,
    );
  });

  test("memory-bank.yaml naming carries the R10 formats and examples", () => {
    const text = read(".specsmd/aidlc/memory-bank.yaml");
    const start = text.search(/^naming:/m);
    expect(start).toBeGreaterThanOrEqual(0);
    const rest = text.slice(start);
    const end = rest.search(/^# Schema Definition|^schema:/m);
    const naming = end < 0 ? rest : rest.slice(0, end);
    expect(naming).toContain("{intent-slug}-{intent-hash}");
    expect(naming).toContain("{unit-slug}-{bolt-slug}-{intent-hash}");
    expect(naming).toContain("{unit-slug}");
    expect(naming).toContain("{story-slug}.md");
    expect(naming).toMatch(/example:\s*"[a-z0-9-]+-[0-9a-f]{8}"/);
    expect(naming).toMatch(/example:\s*"[a-z0-9-]+-[0-9a-f]{8}\/?"/);
    expect(naming).toMatch(/legacy/i);
    expect(naming).toMatch(/8 lowercase hex/i);
  });

  test("intent-create, units, story-create and bolt-plan state the id format and aidlc-git id new", () => {
    const skills: [string, string][] = [
      [
        ".specsmd/aidlc/skills/inception/intent-create.md",
        "{intent-slug}-{intent-hash}",
      ],
      [".specsmd/aidlc/skills/inception/units.md", "{unit-slug}"],
      [".specsmd/aidlc/skills/inception/story-create.md", "{story-slug}.md"],
      [
        ".specsmd/aidlc/skills/inception/bolt-plan.md",
        "{unit-slug}-{bolt-slug}-{intent-hash}",
      ],
    ];
    for (const [file, format] of skills) {
      const text = read(file);
      expect(text, file).toContain(format);
      expect(text, file).toContain("aidlc-git id new");
    }
  });
});
