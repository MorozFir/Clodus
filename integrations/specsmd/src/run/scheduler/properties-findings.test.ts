// EN: Property tests for the invariant criteria of `next` and of the overlap of bolts (finding f-9bf554f392b6):
// EN: integrated bolts are never ready, a zero memory threshold never gives a memory reason, ready respects the free
// EN: slots and never overlaps a started bolt, and the implicit bolt and unit directories are never compared.
// RU: Тесты свойств для критериев-инвариантов `next` и пересечения болтов (замечание f-9bf554f392b6): интегрированные
// RU: болты никогда не готовы, нулевой порог памяти никогда не дает причины memory, готовые болты укладываются в
// RU: свободные слоты и не пересекаются с запущенными болтами, а неявные каталоги болта и модуля никогда не сравниваются.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { computeNext } from "./next.js";
import { boltsOverlap } from "./overlap.js";
import {
  A,
  B,
  emptyState,
  finishedRun,
  INTENT,
  loadedLimits,
  node,
  runEntry,
  UNIT,
} from "./test-helpers.js";
import type { BoltNode, NextResult, RunEntry } from "./types.js";

// EN: Patterns with a known overlap relation: only `src/a/**` and `src/a/x.ts` overlap (besides equal patterns).
// RU: Шаблоны с известным отношением пересечения: пересекаются только `src/a/**` и `src/a/x.ts` (кроме равных).
const POOL = [
  "src/a/**",
  "src/a/x.ts",
  "src/b/**",
  "docs/en/*.md",
  "docs/ru/*.md",
  "src/c/y.ts",
] as const;
const refOverlap = (p: string, q: string): boolean =>
  p === q || (p.startsWith("src/a/") && q.startsWith("src/a/"));
const pathsOverlap = (a: readonly string[], b: readonly string[]): boolean =>
  a.some((p) => b.some((q) => refOverlap(p, q)));

type RunKind = "none" | "open" | "finished" | "failed" | "cleaned";

interface GeneratedBolt {
  readonly paths: readonly string[];
  readonly status: string;
  readonly integrated: boolean;
  readonly run: RunKind;
}

const boltArb: fc.Arbitrary<GeneratedBolt> = fc.record({
  paths: fc.uniqueArray(fc.constantFrom(...POOL), {
    minLength: 1,
    maxLength: 2,
  }),
  status: fc.constantFrom("planned", "blocked", "in-progress", "complete"),
  integrated: fc.boolean(),
  run: fc.constantFrom<RunKind>(
    "none",
    "open",
    "finished",
    "failed",
    "cleaned",
  ),
});

const idOf = (index: number): string => `p-${String(index)}`;

function runsOf(bolts: readonly GeneratedBolt[]): RunEntry[] {
  return bolts.flatMap((bolt, index): RunEntry[] => {
    const id = idOf(index);
    switch (bolt.run) {
      case "none":
        return [];
      case "open":
        return [runEntry(id)];
      case "finished":
        return [finishedRun(id)];
      case "failed":
        return [finishedRun(id, { status: "failed" })];
      case "cleaned":
        return [finishedRun(id, { status: "cleaned" })];
    }
  });
}

interface Scenario {
  readonly nodes: readonly BoltNode[];
  readonly integrated: ReadonlySet<string>;
  readonly result: NextResult;
}

function scenario(
  bolts: readonly GeneratedBolt[],
  max: number,
  threshold: number,
  mem: number | undefined,
): Scenario {
  const nodes = bolts.map((bolt, index) =>
    node(idOf(index), { ownedPaths: bolt.paths, status: bolt.status }),
  );
  const integrated = new Set(
    bolts.flatMap((bolt, index) => (bolt.integrated ? [idOf(index)] : [])),
  );
  const result = computeNext({
    nodes,
    integrated,
    state: { ...emptyState(), runs: runsOf(bolts) },
    limits: loadedLimits({
      max_parallel_bolts: max,
      min_free_memory_mb: threshold,
    }),
    memAvailableMb: mem,
  });
  return { nodes, integrated, result };
}

const memArb = fc.option(fc.integer({ min: 0, max: 65_536 }), {
  nil: undefined,
});

describe("next invariant properties", () => {
  it("f-9bf554f392b6 bolt-dag-plan#AC-6 integrated bolts are never ready, open runs are running and a blocked status is a reason", () => {
    fc.assert(
      fc.property(
        fc.array(boltArb, { minLength: 1, maxLength: 7 }),
        fc.integer({ min: 1, max: 6 }),
        fc.constantFrom(0, 4096),
        memArb,
        (bolts, max, threshold, mem) => {
          const { integrated, result } = scenario(bolts, max, threshold, mem);

          expect(result.ready.filter((id) => integrated.has(id))).toEqual([]);
          const open = bolts.flatMap((bolt, index) =>
            bolt.run === "open" ? [idOf(index)] : [],
          );
          expect([...result.running].sort()).toEqual([...open].sort());
          bolts.forEach((bolt, index) => {
            const id = idOf(index);
            if (
              bolt.status === "blocked" &&
              bolt.run === "none" &&
              !bolt.integrated
            ) {
              const entry = result.blocked.find((item) => item.bolt === id);
              expect(entry?.reasons ?? [], id).toContain("status:blocked");
              expect(result.ready, id).not.toContain(id);
            }
          });
        },
      ),
      { numRuns: 300, includeErrorInReport: true },
    );
  });

  it("f-9bf554f392b6 execution-limits#EC-3 a zero memory threshold never gives a memory reason or note", () => {
    fc.assert(
      fc.property(
        fc.array(boltArb, { minLength: 1, maxLength: 7 }),
        fc.integer({ min: 1, max: 6 }),
        memArb,
        (bolts, max, mem) => {
          const { result } = scenario(bolts, max, 0, mem);

          const memory = result.blocked
            .flatMap((item) => item.reasons)
            .concat(result.notes)
            .filter((text) => text.startsWith("memory"));
          expect(memory).toEqual([]);
        },
      ),
      { numRuns: 300, includeErrorInReport: true },
    );
  });

  it("f-9bf554f392b6 execution-limits#AC-4 ready fits the free slots and overlaps no ready, running or started bolt for any run history", () => {
    fc.assert(
      fc.property(
        fc.array(boltArb, { minLength: 1, maxLength: 7 }),
        fc.integer({ min: 1, max: 6 }),
        (bolts, max) => {
          const { nodes, result } = scenario(bolts, max, 0, undefined);

          expect(result.ready.length).toBeLessThanOrEqual(
            Math.max(0, max - result.running.length),
          );
          const pathsOf = (id: string): readonly string[] =>
            nodes.find((item) => item.id === id)?.ownedPaths ?? [];
          // EN: A started bolt holds its paths until it is integrated; a failed or cleaned run holds nothing.
          // RU: Запущенный болт удерживает свои пути до интеграции; запуск со сбоем или очищенный ничего не держит.
          const started = bolts.flatMap((bolt, index) =>
            (bolt.run === "open" || bolt.run === "finished") && !bolt.integrated
              ? [idOf(index)]
              : [],
          );
          for (const id of result.ready) {
            expect(started, id).not.toContain(id);
            for (const other of [...result.ready, ...started]) {
              if (other !== id) {
                expect(
                  pathsOverlap(pathsOf(id), pathsOf(other)),
                  `${id} with ${other}`,
                ).toBe(false);
              }
            }
          }
        },
      ),
      { numRuns: 300, includeErrorInReport: true },
    );
  });
});

// EN: Declared patterns with a known overlap relation, including broad `memory-bank` patterns that cover the implicit
// EN: directories of every bolt.
// RU: Объявленные шаблоны с известным отношением пересечения, включая широкие шаблоны `memory-bank`, покрывающие
// RU: неявные каталоги каждого болта.
const DECLARED = [
  "src/a/**",
  "src/a/x.ts",
  "src/b/**",
  "docs/en/*.md",
  "memory-bank/**",
  "memory-bank/bolts/**",
] as const;
const declaredOverlap = (p: string, q: string): boolean =>
  p === q ||
  (p.startsWith("src/a/") && q.startsWith("src/a/")) ||
  (p.startsWith("memory-bank/") && q.startsWith("memory-bank/"));

const UNIT_DIR = `memory-bank/intents/${INTENT}/units/${UNIT}`;

const implicitForms = (id: string): string[] => [
  `memory-bank/bolts/${id}`,
  `memory-bank/bolts/${id}/`,
  `memory-bank/bolts/${id}/**`,
  `./memory-bank/bolts/${id}/**`,
  `memory-bank/bolts/${id}/bolt.md`,
  `memory-bank/bolts/${id}/verification/*.json`,
  `${UNIT_DIR}/`,
  `${UNIT_DIR}/**`,
  `./${UNIT_DIR}/**`,
  `${UNIT_DIR}/stories/x.md`,
];

interface Pattern {
  readonly text: string;
  readonly implicit: boolean;
}

const patternsArb = (id: string): fc.Arbitrary<Pattern[]> =>
  fc.array(
    fc.oneof(
      fc
        .constantFrom(...DECLARED)
        .map((text): Pattern => ({ text, implicit: false })),
      fc
        .constantFrom(...implicitForms(id))
        .map((text): Pattern => ({ text, implicit: true })),
    ),
    { minLength: 1, maxLength: 5 },
  );

describe("overlap invariant properties", () => {
  it("f-9bf554f392b6 owned-paths-overlap#AC-6 the bolt directory and the shared unit directory are never compared", () => {
    fc.assert(
      fc.property(patternsArb(A), patternsArb(B), (left, right) => {
        const a = {
          id: A,
          intent: INTENT,
          unit: UNIT,
          ownedPaths: left.map((pattern) => pattern.text),
        };
        const b = {
          id: B,
          intent: INTENT,
          unit: UNIT,
          ownedPaths: right.map((pattern) => pattern.text),
        };
        const declared = (patterns: readonly Pattern[]): string[] =>
          patterns.filter((p) => !p.implicit).map((p) => p.text);
        const expected = declared(left).some((p) =>
          declared(right).some((q) => declaredOverlap(p, q)),
        );
        const implicit = new Set(
          [...left, ...right].filter((p) => p.implicit).map((p) => p.text),
        );

        for (const [x, y] of [
          [a, b],
          [b, a],
        ] as const) {
          const found = boltsOverlap(x, y);
          expect(found !== undefined, `${x.id} with ${y.id}`).toBe(expected);
          if (found !== undefined) {
            expect(implicit.has(found.a), found.a).toBe(false);
            expect(implicit.has(found.b), found.b).toBe(false);
          }
        }
      }),
      { numRuns: 400, includeErrorInReport: true },
    );
  });
});
