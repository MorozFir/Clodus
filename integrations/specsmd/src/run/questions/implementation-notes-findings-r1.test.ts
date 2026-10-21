// EN: Repro test of a verify round 1 finding: the implementation notes of the bolt agree with its verification record.
// RU: Тест-воспроизведение замечания первого раунда проверки: заметки реализации болта согласуются с записью проверки.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { REPOSITORY_ROOT } from "../../shared/test-helpers.js";

const BOLT_DIR = join(
  REPOSITORY_ROOT,
  "memory-bank",
  "bolts",
  "human-interface-questions-44ef99e2",
);

describe("implementation notes of the bolt", () => {
  it("name every recorded conflict and claim neither no conflicts nor no green gate run", () => {
    const notes = readFileSync(
      join(BOLT_DIR, "vc-03-implementation-notes.md"),
      "utf8",
    );
    const record = JSON.parse(
      readFileSync(join(BOLT_DIR, "verification", "conflicts.json"), "utf8"),
    ) as { conflicts: { id: string }[] };
    const ids = record.conflicts.map((conflict) => conflict.id);

    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      expect(notes, id).toContain(id);
    }
    expect(notes).not.toMatch(/##\s*Conflicts Raised\s*\n+\s*None\b/i);
    expect(notes).not.toMatch(/Last green report:\s*none yet/i);
    expect(notes).not.toMatch(/\b0 green gate runs\b/i);
  });
});
