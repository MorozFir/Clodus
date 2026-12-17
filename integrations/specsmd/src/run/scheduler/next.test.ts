// EN: `aidlc-run next`: ready and blocked bolts from dependencies, status and running bolts, `owned_paths` overlaps,
// EN: `max_parallel_bolts` and the free memory threshold; determinism and the shared integration check; properties.
// RU: `aidlc-run next`: готовые и заблокированные болты по зависимостям, статусу и запущенным болтам, пересечениям
// RU: `owned_paths`, `max_parallel_bolts` и порогу свободной памяти; детерминизм и общая проверка интеграции; свойства.
import { realpathSync } from "node:fs";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { IntegrationHistory } from "../../git/state/integration.js";
import {
  cleanupTempDirs,
  gitSync,
  makeTempDir,
  writeFiles,
} from "../../shared/test-helpers.js";
import { computeNext } from "./next.js";
import { defaultPorts } from "./ports.js";
import {
  A,
  B,
  boltMd,
  boltPath,
  C,
  D,
  E,
  emptyState,
  errorOf,
  EXECUTION_PATH,
  executionYaml,
  expectSortedKeys,
  F,
  fakePorts,
  finishedRun,
  FOREIGN,
  hasResult,
  INTENT,
  intentFiles,
  loadedLimits,
  makeIntentRoot,
  makeTopicRepo,
  node,
  OTHER_INTENT,
  reasonsOf,
  resultOf,
  run,
  runEntry,
  TOPIC,
  writeRunState,
  type BoltOptions,
} from "./test-helpers.js";
import type { NextResult, Plan, RunEntry } from "./types.js";

afterEach(cleanupTempDirs);

const next = (root: string, ports = fakePorts().ports) =>
  run(root, ["next", "--intent", INTENT, "--json"], ports);

const nextOf = async (
  root: string,
  ports = fakePorts().ports,
): Promise<NextResult> => resultOf<NextResult>(await next(root, ports));

function diamondRoot(extra: Readonly<Record<string, string>> = {}): string {
  return makeIntentRoot({ [A]: {}, [B]: {}, [C]: { requires: [A, B] } }, extra);
}

describe("bolt-dag-plan next", () => {
  it("bolt-dag-plan#AC-2 independent bolts are ready and the dependent bolt waits for both", async () => {
    const result = await nextOf(diamondRoot());

    expect(result.ready).toEqual([A, B]);
    expect(result.blocked).toEqual([
      { bolt: C, reasons: [`requires:${A}`, `requires:${B}`] },
    ]);
    expect(result.running).toEqual([]);
  });

  it("bolt-dag-plan#AC-2 the dependent bolt is ready once both are integrated", async () => {
    const root = diamondRoot();
    writeRunState(root, [
      finishedRun(A),
      finishedRun(B, { started: "2026-10-20T12:01:00Z" }),
    ]);

    const result = await nextOf(root, fakePorts({ integrated: [A, B] }).ports);

    expect(result.ready).toEqual([C]);
    expect(result.running).toEqual([]);
  });

  it("bolt-dag-plan#AC-4 next refuses a cycle with its path", async () => {
    const root = makeIntentRoot({
      [A]: { requires: [B] },
      [B]: { requires: [A] },
    });

    const outcome = await next(root);

    expect(errorOf(outcome, 3).message).toContain(`${A} -> ${B} -> ${A}`);
    expect(hasResult(outcome)).toBe(false);
  });

  it("bolt-dag-plan#AC-6 integrated bolts are never ready, running bolts are listed and blocked status is a reason", async () => {
    const root = makeIntentRoot({
      [A]: { status: "complete" },
      [B]: { status: "in-progress" },
      [D]: { status: "blocked" },
      [E]: {},
      [F]: {},
    });
    writeRunState(root, [finishedRun(A), runEntry(B)]);

    const result = await nextOf(root, fakePorts({ integrated: [A, F] }).ports);

    expect(result.ready).toEqual([E]);
    expect(result.running).toEqual([B]);
    expect(reasonsOf(result.blocked, D)).toContain("status:blocked");
    expect(result.ready).not.toContain(A);
    expect(result.ready).not.toContain(F);
  });

  it("bolt-dag-plan#AC-7 repeated runs print the same bytes with sorted keys", async () => {
    const root = makeIntentRoot({
      [A]: { ownedPaths: ["src/run/**"] },
      [B]: { ownedPaths: ["src/run/plan.ts"] },
      [C]: { requires: [A, B] },
      [D]: { ownedPaths: null },
      [E]: {},
    });
    writeRunState(root, [runEntry(A)]);

    const firstNext = await next(root);
    const secondNext = await next(root);
    const firstPlan = await run(root, ["plan", "--intent", INTENT, "--json"]);
    const secondPlan = await run(root, ["plan", "--intent", INTENT, "--json"]);

    expect(firstNext.exitCode).toBe(0);
    expect(secondNext.stdout).toBe(firstNext.stdout);
    expect(firstPlan.exitCode).toBe(0);
    expect(secondPlan.stdout).toBe(firstPlan.stdout);
    expectSortedKeys(JSON.parse(firstNext.stdout));
    expectSortedKeys(JSON.parse(firstPlan.stdout));
  });

  it("bolt-dag-plan#AC-7 the default integration port answers like the history check of aidlc-git bolt start", async () => {
    const repo = makeTopicRepo({ [A]: {}, [B]: {}, [C]: {}, [D]: {} });
    gitSync(
      repo,
      "commit",
      "-q",
      "--allow-empty",
      "-m",
      "feat(core): work",
      "-m",
      `Bolt: ${A}\nIntent: ${INTENT}`,
    );
    gitSync(
      repo,
      "commit",
      "-q",
      "--allow-empty",
      "-m",
      `merge(${INTENT}): integrate bolt ${B}`,
    );
    gitSync(
      repo,
      "commit",
      "-q",
      "--allow-empty",
      "-m",
      "feat(core): other",
      "-m",
      `Bolt: ${D}-extra`,
    );
    const history = await IntegrationHistory.read(repo, `refs/heads/${TOPIC}`);

    const ports = defaultPorts();
    const answers: [string, boolean, boolean][] = [];
    for (const id of [A, B, C, D]) {
      answers.push([
        id,
        await ports.isIntegrated(repo, INTENT, id),
        history.find(id, INTENT) !== null,
      ]);
    }

    expect(answers).toEqual([
      [A, true, true],
      [B, true, true],
      [C, false, false],
      [D, false, false],
    ]);
  });
});

describe("owned-paths-overlap next", () => {
  it("owned-paths-overlap#AC-3 of two overlapping ready bolts the first in id order is ready", async () => {
    const root = makeIntentRoot({
      [A]: { ownedPaths: ["src/run/**"] },
      [B]: { ownedPaths: ["src/run/plan.ts"] },
    });

    const result = await nextOf(root);

    expect(result.ready).toEqual([A]);
    expect(result.blocked).toEqual([
      { bolt: B, reasons: [`overlap:${A}:src/run/plan.ts~src/run/**`] },
    ]);
  });

  it("owned-paths-overlap#AC-4 a started bolt blocks an overlapping bolt until it is integrated", async () => {
    const root = makeIntentRoot({
      [A]: { ownedPaths: ["src/run/**"] },
      [B]: { ownedPaths: ["src/run/plan.ts"] },
    });
    const reason = `overlap:${A}:src/run/plan.ts~src/run/**`;

    writeRunState(root, [runEntry(A)]);
    const running = await nextOf(root);
    writeRunState(root, [finishedRun(A)]);
    const finished = await nextOf(root);
    const integrated = await nextOf(root, fakePorts({ integrated: [A] }).ports);

    expect(running.running).toEqual([A]);
    expect(running.ready).toEqual([]);
    expect(reasonsOf(running.blocked, B)).toEqual([reason]);
    expect(finished.ready).toEqual([]);
    expect(reasonsOf(finished.blocked, B)).toEqual([reason]);
    expect(integrated.ready).toEqual([B]);
  });

  it("owned-paths-overlap#AC-5 a bolt without owned_paths runs only alone", async () => {
    const root = makeIntentRoot({
      [A]: { ownedPaths: ["src/a/**"] },
      [B]: { ownedPaths: null },
      [C]: { ownedPaths: [] },
      [D]: { ownedPaths: ["src/d/**"] },
    });
    writeRunState(root, [runEntry(A)]);

    const result = await nextOf(root);

    expect(result.ready).toEqual([D]);
    expect(reasonsOf(result.blocked, B)).toContain("owned-paths-missing");
    expect(reasonsOf(result.blocked, C)).toContain("owned-paths-missing");
  });

  it("owned-paths-overlap#EC-4 of three pairwise overlapping bolts one is ready and each reason names the first", async () => {
    const root = makeIntentRoot({
      [A]: { ownedPaths: ["src/x/**"] },
      [B]: { ownedPaths: ["src/x/*.ts"] },
      [C]: { ownedPaths: ["src/**"] },
    });

    const result = await nextOf(root);

    expect(result.ready).toEqual([A]);
    expect(result.blocked).toEqual([
      { bolt: B, reasons: [`overlap:${A}:src/x/*.ts~src/x/**`] },
      { bolt: C, reasons: [`overlap:${A}:src/**~src/x/**`] },
    ]);
  });

  it("owned-paths-overlap#EC-5 a running bolt of another intent is not compared", async () => {
    const root = makeIntentRoot(
      { [A]: { ownedPaths: ["src/run/**"] } },
      {
        [boltPath(FOREIGN)]: boltMd(FOREIGN, {
          intent: OTHER_INTENT,
          unit: "other",
          ownedPaths: ["src/run/**"],
        }),
      },
    );
    writeRunState(root, [runEntry(FOREIGN)], OTHER_INTENT);

    const result = await nextOf(root);

    expect(result.ready).toEqual([A]);
    expect(result.blocked).toEqual([]);
  });
});

describe("execution-limits next", () => {
  it("execution-limits#AC-4 max_parallel_bolts counts running bolts and limits are reported with their source", async () => {
    const root = makeIntentRoot(
      { [A]: {}, [B]: {}, [C]: {}, [D]: {} },
      { [EXECUTION_PATH]: executionYaml("max_parallel_bolts: 2") },
    );
    writeRunState(root, [runEntry(D)]);

    const result = await nextOf(root);

    expect(result.running).toEqual([D]);
    expect(result.ready).toHaveLength(1);
    const waiting = [A, B, C].filter((id) => !result.ready.includes(id));
    expect(result.ready.concat(waiting).sort()).toEqual([A, B, C]);
    for (const id of waiting) {
      expect(reasonsOf(result.blocked, id), id).toContain(
        "limit:max_parallel_bolts=2",
      );
    }
    expect(result.limits).toEqual({
      backend: { value: "auto", source: "default" },
      max_parallel_bolts: { value: 2, source: "file" },
      verifiers_per_bolt: { value: 3, source: "default" },
      max_parallel_refuters: { value: 4, source: "default" },
      min_free_memory_mb: { value: 1024, source: "default" },
      "tests.max_parallel_runs": { value: 1, source: "default" },
      "tests.max_workers": { value: 2, source: "default" },
    });
  });

  it("execution-limits#EC-1 a limit above the number of ready bolts gives no limit reason", async () => {
    const root = makeIntentRoot(
      { [A]: {}, [B]: {}, [C]: {} },
      { [EXECUTION_PATH]: executionYaml("max_parallel_bolts: 4") },
    );

    const result = await nextOf(root);

    expect(result.ready).toEqual([A, B, C]);
    expect(result.blocked).toEqual([]);
  });

  it("execution-limits#AC-5 free memory below the threshold blocks every candidate", async () => {
    const root = diamondRoot({
      [EXECUTION_PATH]: executionYaml("min_free_memory_mb: 4096"),
    });

    const result = await nextOf(root, fakePorts({ memMb: 3000 }).ports);

    expect(result.ready).toEqual([]);
    expect(reasonsOf(result.blocked, A)).toContain(
      "memory:available=3000MB<4096MB",
    );
    expect(reasonsOf(result.blocked, B)).toContain(
      "memory:available=3000MB<4096MB",
    );
  });

  it("execution-limits#AC-5 unknown free memory skips the check with a note", async () => {
    const root = diamondRoot({
      [EXECUTION_PATH]: executionYaml("min_free_memory_mb: 4096"),
    });

    const result = await nextOf(root, fakePorts({ memMb: null }).ports);

    expect(result.ready).toEqual([A, B]);
    expect(result.notes).toContain("memory:unavailable");
  });

  it("execution-limits#EC-3 a zero threshold disables the memory check", async () => {
    const root = diamondRoot({
      [EXECUTION_PATH]: executionYaml("min_free_memory_mb: 0"),
    });

    const result = await nextOf(root, fakePorts({ memMb: 1 }).ports);

    expect(result.ready).toEqual([A, B]);
    const reasons = result.blocked.flatMap((item) => item.reasons);
    expect(reasons.filter((reason) => reason.startsWith("memory"))).toEqual([]);
    expect(result.notes.filter((note) => note.startsWith("memory"))).toEqual(
      [],
    );
  });
});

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

describe("execution-limits properties", () => {
  it("execution-limits#AC-4 ready respects max_parallel_bolts and never overlaps ready or running bolts", () => {
    const boltArb = fc.record({
      paths: fc.uniqueArray(fc.constantFrom(...POOL), {
        minLength: 1,
        maxLength: 2,
      }),
      running: fc.boolean(),
    });
    fc.assert(
      fc.property(
        fc.array(boltArb, { minLength: 1, maxLength: 7 }),
        fc.integer({ min: 1, max: 6 }),
        (bolts, max) => {
          const nodes = bolts.map((bolt, index) =>
            node(`q-${String(index)}`, { ownedPaths: bolt.paths }),
          );
          const runs: RunEntry[] = bolts.flatMap((bolt, index) =>
            bolt.running ? [runEntry(`q-${String(index)}`)] : [],
          );
          const running = runs.map((entry) => entry.bolt);

          const result = computeNext({
            nodes,
            integrated: new Set(),
            state: { ...emptyState(), runs },
            limits: loadedLimits({ max_parallel_bolts: max }),
            memAvailableMb: undefined,
          });

          expect([...result.running].sort()).toEqual([...running].sort());
          expect(result.ready.length).toBeLessThanOrEqual(
            Math.max(0, max - running.length),
          );
          const pathsOf = (id: string): readonly string[] =>
            nodes.find((item) => item.id === id)?.ownedPaths ?? [];
          for (const id of result.ready) {
            expect(running).not.toContain(id);
            for (const other of [...result.ready, ...running]) {
              if (other !== id) {
                expect(
                  pathsOverlap(pathsOf(id), pathsOf(other)),
                  `${id} ~ ${other}`,
                ).toBe(false);
              }
            }
          }
        },
      ),
      { numRuns: 200, includeErrorInReport: true },
    );
  });
});

describe("bolt-dag-plan properties", () => {
  it("bolt-dag-plan#AC-7 plan and next print the same bytes on repeated runs", async () => {
    const dagArb = fc.array(
      fc.record({
        requires: fc.array(fc.boolean(), { minLength: 6, maxLength: 6 }),
        path: fc.constantFrom(...POOL),
        running: fc.boolean(),
      }),
      { minLength: 1, maxLength: 6 },
    );
    await fc.assert(
      fc.asyncProperty(dagArb, async (bolts) => {
        const ids = bolts.map((_, index) => `r-${String(index)}`);
        const options: Record<string, BoltOptions> = {};
        bolts.forEach((bolt, index) => {
          options[ids[index] ?? ""] = {
            requires: ids.filter(
              (_, other) => other < index && bolt.requires[other] === true,
            ),
            ownedPaths: [bolt.path],
          };
        });
        const root = realpathSync(makeTempDir("aidlc-scheduler-prop-"));
        writeFiles(root, intentFiles(options));
        writeRunState(
          root,
          bolts.flatMap((bolt, index) =>
            bolt.running ? [runEntry(ids[index] ?? "")] : [],
          ),
        );

        const outputs: string[] = [];
        for (const command of ["plan", "next", "plan", "next"]) {
          const outcome = await run(root, [
            command,
            "--intent",
            INTENT,
            "--json",
          ]);
          expect(outcome.exitCode, outcome.stderr).toBe(0);
          outputs.push(outcome.stdout);
        }

        expect(outputs[2]).toBe(outputs[0]);
        expect(outputs[3]).toBe(outputs[1]);
        const planned = JSON.parse(outputs[0] ?? "") as { result: Plan };
        expect(planned.result.waves.flat().sort()).toEqual([...ids].sort());
      }),
      { numRuns: 25, includeErrorInReport: true },
    );
  });
});
