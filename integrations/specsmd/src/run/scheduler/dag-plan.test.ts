// EN: `aidlc-run plan`: bolts, edges and waves of the DAG of an intent, enables-only edges, cycles, missing and foreign
// EN: bolts, edge cases of `requires_bolts`, overlaps and notes; property of the wave layering.
// RU: `aidlc-run plan`: болты, ребра и волны DAG интента, ребра только из enables, циклы, отсутствующие и чужие болты,
// RU: краевые случаи `requires_bolts`, пересечения и заметки; свойство разбиения на волны.
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  makeTempDir,
  writeFiles,
} from "../../shared/test-helpers.js";
import { buildPlan } from "./dag.js";
import {
  A,
  B,
  boltMd,
  boltPath,
  C,
  D,
  E,
  errorOf,
  fakePorts,
  FOREIGN,
  hasResult,
  INTENT,
  makeIntentRoot,
  MISSING,
  node,
  OTHER_INTENT,
  reasonsOf,
  resultOf,
  run,
  VERIFIED,
} from "./test-helpers.js";
import type { BoltNode, NextResult, Plan } from "./types.js";

afterEach(cleanupTempDirs);

const plan = (root: string, ports = fakePorts().ports) =>
  run(root, ["plan", "--intent", INTENT, "--json"], ports);

// EN: A and B independent, C requires both; A and B also declare C in `enables_bolts`.
// RU: A и B независимы, C требует оба; A и B также объявляют C в `enables_bolts`.
function diamondRoot(): string {
  return makeIntentRoot({
    [A]: { enables: [C] },
    [B]: { enables: [C] },
    [C]: { requires: [A, B] },
  });
}

describe("bolt-dag-plan plan", () => {
  it("bolt-dag-plan#AC-1 plan prints bolts, edges and waves", async () => {
    const root = diamondRoot();

    const result = resultOf<Plan>(await plan(root));

    expect(result.bolts.map((bolt) => bolt.id)).toEqual([A, B, C]);
    expect(result.bolts[0]).toMatchObject({
      id: A,
      type: VERIFIED,
      status: "planned",
      requires: [],
      enables: [C],
      integrated: false,
    });
    expect(result.bolts[1]).toMatchObject({
      id: B,
      type: VERIFIED,
      status: "planned",
      requires: [],
      enables: [C],
      integrated: false,
    });
    expect(result.bolts[2]).toMatchObject({
      id: C,
      type: VERIFIED,
      status: "planned",
      requires: [A, B],
      enables: [],
      integrated: false,
    });
    expect(result.edges).toEqual([
      { from: A, to: C },
      { from: B, to: C },
    ]);
    expect(result.waves).toEqual([[A, B], [C]]);
    expect(result.overlaps).toEqual([]);
    expect(result.notes).toEqual([]);
  });

  it("bolt-dag-plan#AC-1 plan reports integration from the integration check", async () => {
    const root = diamondRoot();

    const result = resultOf<Plan>(
      await plan(root, fakePorts({ integrated: [A] }).ports),
    );

    expect(result.bolts.map((bolt) => [bolt.id, bolt.integrated])).toEqual([
      [A, true],
      [B, false],
      [C, false],
    ]);
  });

  it("bolt-dag-plan#AC-3 an enables-only edge is part of the DAG with a note", async () => {
    const root = makeIntentRoot({
      [A]: { enables: [C] },
      [B]: {},
      [C]: {},
    });

    const result = resultOf<Plan>(await plan(root));

    expect(result.edges).toEqual([{ from: A, to: C }]);
    expect(result.notes).toContain(`enables-without-requires:${A}->${C}`);
    expect(result.waves).toEqual([[A, B], [C]]);
  });

  it("bolt-dag-plan#AC-4 a cycle is refused with its path and no waves", async () => {
    const root = makeIntentRoot({
      [A]: { requires: [B] },
      [B]: { requires: [A] },
    });

    const outcome = await plan(root);

    const error = errorOf(outcome, 3);
    expect(error.message).toContain(`${A} -> ${B} -> ${A}`);
    expect(hasResult(outcome)).toBe(false);
  });

  it("bolt-dag-plan#AC-5 a required bolt without bolt.md is refused naming both ids", async () => {
    const root = makeIntentRoot({
      [A]: {},
      [C]: { requires: [A, MISSING] },
    });

    const error = errorOf(await plan(root), 3);

    expect(error.message).toContain(C);
    expect(error.message).toContain(MISSING);
  });

  it("bolt-dag-plan#AC-5 a required bolt of another intent is outside the waves and satisfied only when integrated", async () => {
    const root = makeIntentRoot(
      { [A]: {}, [C]: { requires: [FOREIGN] } },
      {
        [boltPath(FOREIGN)]: boltMd(FOREIGN, {
          intent: OTHER_INTENT,
          unit: "other",
        }),
      },
    );

    const planned = resultOf<Plan>(await plan(root));
    const pending = resultOf<NextResult>(
      await run(root, ["next", "--intent", INTENT, "--json"]),
    );
    const satisfied = resultOf<NextResult>(
      await run(
        root,
        ["next", "--intent", INTENT, "--json"],
        fakePorts({ integrated: [FOREIGN] }).ports,
      ),
    );

    expect(planned.waves.flat()).not.toContain(FOREIGN);
    expect(planned.waves.flat().sort()).toEqual([A, C]);
    expect(pending.ready).toEqual([A]);
    expect(reasonsOf(pending.blocked, C)).toEqual([`requires:${FOREIGN}`]);
    expect(satisfied.ready).toEqual([A, C]);
  });
});

describe("bolt-dag-plan edge cases", () => {
  it("bolt-dag-plan#EC-1 an intent without bolts has an empty plan", async () => {
    const root = makeIntentRoot({});

    const result = resultOf<Plan>(await plan(root));

    expect(result.bolts).toEqual([]);
    expect(result.waves).toEqual([]);
  });

  it("bolt-dag-plan#EC-2 requires_bolts that is not a list of strings is refused like aidlc-git bolt start", async () => {
    const shapes: readonly (readonly string[])[] = [
      [`requires_bolts: ${A}`],
      ["requires_bolts:", "  - 7"],
      ["requires_bolts:", `  - id: ${A}`],
    ];
    for (const requiresRaw of shapes) {
      const root = makeIntentRoot({ [A]: {}, [C]: { requiresRaw } });

      const error = errorOf(await plan(root), 3);

      expect(error.message, requiresRaw.join(" ")).toContain(
        `bolt ${C}: requires_bolts must be a list of bolt ids`,
      );
    }
  });

  it("bolt-dag-plan#EC-3 a self-dependency is a cycle", async () => {
    const root = makeIntentRoot({ [A]: { requires: [A] }, [B]: {} });

    const outcome = await plan(root);

    expect(errorOf(outcome, 3).message).toContain(`${A} -> ${A}`);
    expect(hasResult(outcome)).toBe(false);
  });

  it("bolt-dag-plan#EC-4 duplicate requires entries are de-duplicated with a note", async () => {
    const root = makeIntentRoot({ [A]: {}, [C]: { requires: [A, A] } });

    const result = resultOf<Plan>(await plan(root));

    expect(result.bolts.find((bolt) => bolt.id === C)?.requires).toEqual([A]);
    expect(result.edges).toEqual([{ from: A, to: C }]);
    expect(result.notes).toContain(`duplicate-requires:${A}`);
  });

  it("bolt-dag-plan#EC-5 an unknown intent is refused", async () => {
    const root = makeTempDir("aidlc-scheduler-");
    writeFiles(root, { [boltPath(A)]: boltMd(A, { intent: OTHER_INTENT }) });

    const error = errorOf(
      await run(root, ["plan", "--intent", INTENT, "--json"]),
      3,
    );

    expect(error.message).toContain(`no bolts found for intent ${INTENT}`);
  });
});

describe("owned-paths-overlap plan", () => {
  it("owned-paths-overlap#AC-3 plan lists overlapping pairs", async () => {
    const root = makeIntentRoot({
      [A]: { ownedPaths: ["src/run/**"] },
      [B]: { ownedPaths: ["src/run/plan.ts"] },
      [C]: { ownedPaths: ["docs/**"] },
    });

    const result = resultOf<Plan>(await plan(root));

    expect(result.overlaps).toEqual([
      { bolts: [A, B], patterns: ["src/run/**", "src/run/plan.ts"] },
    ]);
  });

  it("owned-paths-overlap#AC-5 plan notes bolts without owned_paths", async () => {
    const root = makeIntentRoot({
      [A]: {},
      [D]: { ownedPaths: null },
      [E]: { ownedPaths: [] },
    });

    const result = resultOf<Plan>(await plan(root));

    expect(result.notes).toContain(`owned-paths-missing:${D}`);
    expect(result.notes).toContain(`owned-paths-missing:${E}`);
    expect(result.notes).not.toContain(`owned-paths-missing:${A}`);
  });

  it("owned-paths-overlap#AC-1 plan refuses an owned_paths entry outside the repository", async () => {
    const root = makeIntentRoot({ [A]: { ownedPaths: ["../outside/**"] } });

    const error = errorOf(await plan(root), 3);

    expect(error.message).toContain("../outside/**");
  });
});

// EN: Acyclic sets: `requires` point to lower indices, `enables` to higher indices.
// RU: Ациклические множества: `requires` указывают на меньшие индексы, `enables` - на большие.
const dagArb = fc
  .integer({ min: 1, max: 8 })
  .chain((size) =>
    fc.tuple(
      fc.constant(size),
      fc.array(fc.array(fc.boolean(), { minLength: size, maxLength: size }), {
        minLength: size,
        maxLength: size,
      }),
      fc.array(fc.array(fc.boolean(), { minLength: size, maxLength: size }), {
        minLength: size,
        maxLength: size,
      }),
    ),
  )
  .map(([size, requires, enables]) => {
    const ids = Array.from(
      { length: size },
      (_, index) => `p-${String(index)}`,
    );
    return ids.map((id, index): BoltNode =>
      node(id, {
        requires: ids.filter(
          (_, other) => other < index && requires[index]?.[other] === true,
        ),
        enables: ids.filter(
          (_, other) => other > index && enables[index]?.[other] === true,
        ),
      }),
    );
  });

describe("bolt-dag-plan properties", () => {
  it("bolt-dag-plan#AC-1 every edge goes from a lower to a higher wave and each bolt is in one wave", () => {
    fc.assert(
      fc.property(dagArb, (nodes) => {
        const result = buildPlan(nodes, new Set());
        const waveOf = new Map<string, number>();
        result.waves.forEach((wave, index) => {
          expect([...wave]).toEqual([...wave].sort());
          for (const id of wave) {
            expect(waveOf.has(id), id).toBe(false);
            waveOf.set(id, index);
          }
        });
        expect([...waveOf.keys()].sort()).toEqual(
          nodes.map((item) => item.id).sort(),
        );
        for (const item of nodes) {
          for (const required of item.requires) {
            expect(result.edges).toContainEqual({
              from: required,
              to: item.id,
            });
          }
          for (const enabled of item.enables) {
            expect(result.edges).toContainEqual({ from: item.id, to: enabled });
          }
        }
        for (const edge of result.edges) {
          expect(waveOf.get(edge.from) ?? -1).toBeLessThan(
            waveOf.get(edge.to) ?? -1,
          );
        }
      }),
      { numRuns: 200, includeErrorInReport: true },
    );
  });
});
