import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { sha256Hex } from "../../shared/hash.js";
import {
  baselineStates,
  dedupeFindings,
  findingId,
  fingerprintOf,
  groupOf,
  normalizeSnippet,
  type BaselineEntry,
} from "./fingerprint.js";
import { makeFinding } from "./test-helpers.js";

// EN: Acceptance criteria and edge cases of story fingerprint-and-dedup.
// RU: Критерии приемки и граничные случаи истории fingerprint-and-dedup.

describe("normalizeSnippet", () => {
  it("collapses runs of whitespace and trims", () => {
    expect(normalizeSnippet("  a \t b\n\n  c  ")).toBe("a b c");
  });

  it("is idempotent", () => {
    fc.assert(
      fc.property(fc.string(), (text) => {
        expect(normalizeSnippet(normalizeSnippet(text))).toBe(
          normalizeSnippet(text),
        );
      }),
    );
  });
});

describe("fingerprint, id and group", () => {
  const finding = makeFinding({
    category: "sql-injection",
    location: { file: "src/a.ts", symbol: "find", snippet: "x  =  y" },
  });

  it("computes fingerprint = sha256(category|file|symbol|normalized_snippet)", () => {
    expect(fingerprintOf(finding)).toBe(
      sha256Hex("sql-injection|src/a.ts|find|x = y"),
    );
  });

  it("derives id from the first 12 hex digits with the f- prefix", () => {
    const fingerprint = fingerprintOf(finding);
    expect(findingId(fingerprint)).toBe(`f-${fingerprint.slice(0, 12)}`);
    expect(findingId(fingerprint)).toMatch(/^f-[0-9a-f]{12}$/);
  });

  it("computes group = sha256(file|symbol|normalized_snippet)[:12]", () => {
    expect(groupOf(finding)).toBe(
      sha256Hex("src/a.ts|find|x = y").slice(0, 12),
    );
  });

  it("treats a missing symbol as an empty string", () => {
    const noSymbol = makeFinding({ location: { symbol: "", snippet: "s" } });
    expect(fingerprintOf(noSymbol)).toBe(
      sha256Hex(`${noSymbol.category}|${noSymbol.location.file}||s`),
    );
  });

  it("ignores line numbers: shifted lines keep fingerprint, id and group (property)", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 100_000 }),
        fc.integer({ min: 0, max: 500 }),
        fc.integer({ min: 1, max: 100_000 }),
        (start, length, otherStart) => {
          const a = makeFinding({
            location: { line_start: start, line_end: start + length },
          });
          const b = makeFinding({
            location: {
              line_start: otherStart,
              line_end: otherStart + length + 3,
            },
          });
          expect(fingerprintOf(a)).toBe(fingerprintOf(b));
          expect(groupOf(a)).toBe(groupOf(b));
          expect(findingId(fingerprintOf(a))).toBe(findingId(fingerprintOf(b)));
        },
      ),
    );
  });

  it("ignores whitespace-only differences in the snippet (property)", () => {
    fc.assert(
      fc.property(
        fc.array(fc.stringMatching(/^[a-z0-9()=+]{1,6}$/), {
          minLength: 1,
          maxLength: 8,
        }),
        fc.array(fc.constantFrom(" ", "  ", "\t", "\n", " \n "), {
          minLength: 8,
          maxLength: 8,
        }),
        (words, separators) => {
          const tight = words.join(" ");
          const loose = ` ${words.map((word, i) => word + (separators[i] ?? " ")).join("")}`;
          const a = makeFinding({ location: { snippet: tight } });
          const b = makeFinding({ location: { snippet: loose } });
          expect(fingerprintOf(a)).toBe(fingerprintOf(b));
        },
      ),
    );
  });

  it("separates different snippets, files, symbols and categories", () => {
    const base = fingerprintOf(finding);
    expect(
      fingerprintOf(
        makeFinding({ ...finding, location: { snippet: "other" } }),
      ),
    ).not.toBe(base);
    expect(
      fingerprintOf(
        makeFinding({ ...finding, location: { file: "src/b.ts" } }),
      ),
    ).not.toBe(base);
    expect(
      fingerprintOf(makeFinding({ ...finding, location: { symbol: "other" } })),
    ).not.toBe(base);
    expect(
      fingerprintOf(makeFinding({ ...finding, category: "xss" })),
    ).not.toBe(base);
  });

  it("gives findings of different categories at one location the same group", () => {
    const a = makeFinding({ category: "sql-injection" });
    const b = makeFinding({ category: "ac-not-met" });
    expect(fingerprintOf(a)).not.toBe(fingerprintOf(b));
    expect(groupOf(a)).toBe(groupOf(b));
  });

  it("gives a renamed file a new fingerprint", () => {
    const a = makeFinding();
    const b = makeFinding({ location: { file: "src/repo/user-renamed.ts" } });
    expect(fingerprintOf(a)).not.toBe(fingerprintOf(b));
  });
});

describe("dedupeFindings", () => {
  it("merges the same fingerprint of two roles into one record with the maximum severity and confidence", () => {
    const security = makeFinding({ severity: "medium", confidence: 0.6 });
    const edge = makeFinding({ severity: "high", confidence: 0.9 });
    const merged = dedupeFindings([
      { role: "edge-case", finding: edge },
      { role: "security", finding: security },
    ]);
    expect(merged).toHaveLength(1);
    const [record] = merged;
    expect(record?.reporters).toEqual(["security", "edge-case"]);
    expect(record?.severity).toBe("high");
    expect(record?.confidence).toBe(0.9);
    expect(record?.id).toBe(findingId(fingerprintOf(security)));
    expect(record?.body.severity).toBe("high");
  });

  it("takes severity and confidence maxima independently", () => {
    const merged = dedupeFindings([
      {
        role: "security",
        finding: makeFinding({ severity: "critical", confidence: 0.4 }),
      },
      {
        role: "functional",
        finding: makeFinding({ severity: "low", confidence: 0.95 }),
      },
    ]);
    expect(merged[0]?.severity).toBe("critical");
    expect(merged[0]?.confidence).toBe(0.95);
  });

  it("keeps findings with different snippets distinct and merges identical snippets (documented limitation)", () => {
    const merged = dedupeFindings([
      {
        role: "security",
        finding: makeFinding({ location: { snippet: "a(x)" } }),
      },
      {
        role: "security",
        finding: makeFinding({ location: { snippet: "b(x)" } }),
      },
      {
        role: "edge-case",
        finding: makeFinding({ location: { snippet: "a(x)" } }),
      },
    ]);
    expect(merged).toHaveLength(2);
    expect(
      merged.find((m) => m.body.location.snippet === "a(x)")?.reporters,
    ).toEqual(["security", "edge-case"]);
  });

  it("keeps a role once even when it reports the same fingerprint twice", () => {
    const merged = dedupeFindings([
      { role: "security", finding: makeFinding() },
      { role: "security", finding: makeFinding({ severity: "low" }) },
    ]);
    expect(merged[0]?.reporters).toEqual(["security"]);
    expect(merged[0]?.severity).toBe("high");
  });

  it("is independent of input order and sorted by id (property)", () => {
    const pool = ["a", "b", "c", "d"].flatMap((snippet) =>
      (["security", "functional", "edge-case"] as const).map((role) => ({
        role,
        finding: makeFinding({
          location: { snippet },
          confidence: role === "security" ? 0.5 : 0.7,
        }),
      })),
    );
    fc.assert(
      fc.property(fc.shuffledSubarray(pool, { minLength: 1 }), (items) => {
        const forward = dedupeFindings(items);
        const backward = dedupeFindings([...items].reverse());
        expect(backward).toEqual(forward);
        const ids = forward.map((item) => item.id);
        expect(ids).toEqual([...ids].sort());
      }),
    );
  });

  it("returns nothing for no input", () => {
    expect(dedupeFindings([])).toEqual([]);
  });
});

describe("baselineStates", () => {
  const entry = (
    snippet: string,
    category = "x",
    severity: BaselineEntry["severity"] = "high",
  ): BaselineEntry => {
    const body = makeFinding({ category, severity, location: { snippet } });
    return { fingerprint: fingerprintOf(body), group: groupOf(body), severity };
  };

  it("marks a fingerprint seen in both rounds as unchanged", () => {
    const a = entry("a");
    const { states, absent } = baselineStates([a], [a]);
    expect(states.get(a.fingerprint)).toBe("unchanged");
    expect(absent).toEqual([]);
  });

  it("marks a round-1 fingerprint not reported in round 2 as absent", () => {
    const a = entry("a");
    const b = entry("b");
    const { states, absent } = baselineStates([a, b], [b]);
    expect(absent).toEqual([a.fingerprint]);
    expect(states.get(b.fingerprint)).toBe("unchanged");
  });

  it("marks a first-seen fingerprint as new", () => {
    const { states } = baselineStates([entry("a")], [entry("c")]);
    expect(states.get(entry("c").fingerprint)).toBe("new");
  });

  it("marks the same group with a different category as updated", () => {
    const before = entry("a", "sql-injection");
    const after = entry("a", "ac-not-met");
    expect(before.group).toBe(after.group);
    const { states, absent } = baselineStates([before], [after]);
    expect(states.get(after.fingerprint)).toBe("updated");
    expect(absent).toEqual([before.fingerprint]);
  });

  it("marks the same fingerprint with another severity as updated", () => {
    const before = entry("a", "x", "high");
    const after = entry("a", "x", "medium");
    const { states } = baselineStates([before], [after]);
    expect(states.get(after.fingerprint)).toBe("updated");
  });

  it("treats a renamed file as new and the old fingerprint as absent", () => {
    const old = entry("a");
    const body = makeFinding({
      location: { snippet: "a", file: "src/renamed.ts" },
    });
    const renamed: BaselineEntry = {
      fingerprint: fingerprintOf(body),
      group: groupOf(body),
      severity: "high",
    };
    const { states, absent } = baselineStates([old], [renamed]);
    expect(states.get(renamed.fingerprint)).toBe("new");
    expect(absent).toEqual([old.fingerprint]);
  });

  it("has no previous round on the first round: everything is new", () => {
    const a = entry("a");
    const { states, absent } = baselineStates([], [a]);
    expect(states.get(a.fingerprint)).toBe("new");
    expect(absent).toEqual([]);
  });

  it("returns absent fingerprints sorted", () => {
    const previous = ["a", "b", "c", "d"].map((snippet) => entry(snippet));
    const { absent } = baselineStates(previous, []);
    expect(absent).toEqual(previous.map((p) => p.fingerprint).sort());
  });
});
