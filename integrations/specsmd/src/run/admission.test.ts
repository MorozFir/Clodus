// EN: Tests of the admission of `aidlc-run start` by the scheduler (`admitRun`): a refusal for each reason of the
// EN: scheduler (limit, memory, overlapping `owned_paths`, unmet dependency) is a `RunRefusedError` (exit 3) with the
// EN: scheduler message and writes nothing; an admitted bolt gets the limits of the runner loader (story
// EN: aidlc-run-wiring AC-2).
// RU: Тесты допуска `aidlc-run start` планировщиком (`admitRun`): отказ по каждой причине планировщика (лимит, память,
// RU: пересекающиеся `owned_paths`, невыполненная зависимость) - `RunRefusedError` (код 3) с сообщением планировщика,
// RU: без записи; допущенный болт получает лимиты загрузчика исполнителя (история aidlc-run-wiring AC-2).
import { existsSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../shared/test-helpers.js";
import { admitRun } from "./admission.js";
import { loadExecutionConfig } from "./execution-config.js";
import { limitsFromConfig } from "./scheduler/limits.js";
import {
  A,
  B,
  EXECUTION_PATH,
  INTENT,
  executionYaml,
  fakePorts,
  makeIntentRoot,
  runEntry,
  runStateFile,
  writeRunState,
  type BoltOptions,
  type FakePortsOptions,
} from "./scheduler/test-helpers.js";
import type { RunEntry } from "./scheduler/types.js";
import { RunRefusedError } from "./types.js";

afterEach(cleanupTempDirs);

interface RefusalCase {
  readonly reason: string;
  readonly bolts: Readonly<Record<string, BoltOptions>>;
  readonly execution: readonly string[];
  readonly runs: readonly RunEntry[];
  readonly ports: FakePortsOptions;
  // EN: Reason text of the scheduler expected in the message.
  // RU: Текст причины планировщика, ожидаемый в сообщении.
  readonly expected: string;
}

const REFUSALS: readonly RefusalCase[] = [
  {
    reason: "limit",
    bolts: { [A]: {}, [B]: {} },
    execution: ["max_parallel_bolts: 1"],
    runs: [runEntry(A)],
    ports: {},
    expected: "limit:max_parallel_bolts=1",
  },
  {
    reason: "memory",
    bolts: { [A]: {}, [B]: {} },
    execution: ["min_free_memory_mb: 4096"],
    runs: [],
    ports: { memMb: 3000 },
    expected: "memory:available=3000MB<4096MB",
  },
  {
    reason: "overlapping owned_paths",
    bolts: {
      [A]: { ownedPaths: ["src/shared/**"] },
      [B]: { ownedPaths: ["src/shared/b.ts"] },
    },
    execution: [],
    runs: [runEntry(A)],
    ports: {},
    expected: `overlap:${A}:src/shared/b.ts~src/shared/**`,
  },
  {
    reason: "unmet dependency",
    bolts: { [A]: {}, [B]: { requires: [A] } },
    execution: [],
    runs: [],
    ports: { integrated: [] },
    expected: `requires:${A}`,
  },
];

describe("admission of aidlc-run start", () => {
  it.each(REFUSALS)(
    "aidlc-run-wiring#AC-2 a refusal for $reason is a RunRefusedError with exit 3 and the scheduler message, and writes nothing",
    async (refusal) => {
      const root = makeIntentRoot(refusal.bolts, {
        [EXECUTION_PATH]: executionYaml(...refusal.execution),
      });
      if (refusal.runs.length > 0) {
        writeRunState(root, refusal.runs);
      }
      const before = existsSync(runStateFile(root))
        ? readFileSync(runStateFile(root), "utf8")
        : null;

      const error = await admitRun(
        { root, intent: INTENT, bolt: B },
        fakePorts(refusal.ports).ports,
      ).then(
        () => undefined,
        (reason: unknown) => reason,
      );

      expect(error).toBeInstanceOf(RunRefusedError);
      expect(error).toMatchObject({ exitCode: 3 });
      const message = (error as Error).message;
      expect(message).toContain(`bolt ${B} cannot start:`);
      expect(message).toContain(refusal.expected);
      const after = existsSync(runStateFile(root))
        ? readFileSync(runStateFile(root), "utf8")
        : null;
      expect(after).toBe(before);
    },
  );

  it("aidlc-run-wiring#AC-2 an admitted bolt gets the limits of the runner loader and no run is written", async () => {
    const root = makeIntentRoot(
      { [A]: {}, [B]: {} },
      {
        [EXECUTION_PATH]: executionYaml(
          "max_parallel_bolts: 2",
          "min_free_memory_mb: 512",
          "orca_required: {}",
          "accept_coordinator_prompts: false",
        ),
      },
    );
    writeRunState(root, [runEntry(A)]);
    const before = readFileSync(runStateFile(root), "utf8");

    const admission = await admitRun(
      { root, intent: INTENT, bolt: B },
      fakePorts({ memMb: 4096 }).ports,
    );

    expect(admission.limits).toEqual(
      limitsFromConfig(await loadExecutionConfig(root)),
    );
    expect(admission.limits).toMatchObject({
      max_parallel_bolts: 2,
      min_free_memory_mb: 512,
    });
    expect(admission.notes).toEqual([]);
    expect(readFileSync(runStateFile(root), "utf8")).toBe(before);
  });
});
