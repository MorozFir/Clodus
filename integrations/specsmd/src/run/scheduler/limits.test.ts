// EN: Execution limits: the scheduler reads `memory-bank/execution.yaml` through the runner loader
// EN: (`loadExecutionConfig` and `limitsFromConfig`, one schema and one loader): accepted keys, defaults and sources,
// EN: invalid values (exit 5, reported once by the runner loader), the precedence of `max_parallel_refuters` and
// EN: `MemAvailable` (stories execution-limits, aidlc-run-wiring AC-6).
// RU: Лимиты выполнения: планировщик читает `memory-bank/execution.yaml` через загрузчик исполнителя
// RU: (`loadExecutionConfig` и `limitsFromConfig`, одна схема и один загрузчик): допустимые ключи, значения по умолчанию
// RU: и источники, неверные значения (код 5, сообщаются один раз загрузчиком исполнителя), приоритет
// RU: `max_parallel_refuters` и `MemAvailable` (истории execution-limits, aidlc-run-wiring AC-6).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, makeTempDir } from "../../shared/test-helpers.js";
import { loadExecutionConfig } from "../execution-config.js";
import { RunConfigError } from "../types.js";
import {
  limitsFromConfig,
  loadExecutionLimits,
  readMemAvailableMb,
  resolveRefuters,
} from "./limits.js";
import {
  A,
  errorOf,
  EXECUTION_PATH,
  executionYaml,
  FIXTURES,
  INTENT,
  makeIntentRoot,
  run,
  VERIFICATION_PATH,
} from "./test-helpers.js";
import type { ExecutionLimits, LimitKey } from "./types.js";

afterEach(cleanupTempDirs);

const ALL_KEYS: readonly LimitKey[] = [
  "backend",
  "max_parallel_bolts",
  "verifiers_per_bolt",
  "max_parallel_refuters",
  "min_free_memory_mb",
  "tests.max_parallel_runs",
  "tests.max_workers",
];

// EN: Defaults of the runner loader, the single schema of `memory-bank/execution.yaml`.
// RU: Значения по умолчанию загрузчика исполнителя, единственной схемы `memory-bank/execution.yaml`.
const RUNNER_DEFAULTS: ExecutionLimits = {
  backend: "auto",
  max_parallel_bolts: 5,
  verifiers_per_bolt: 3,
  max_parallel_refuters: 4,
  min_free_memory_mb: 1024,
  tests: { max_parallel_runs: 1, max_workers: 2 },
};

// EN: A root whose `execution.yaml` has the given text.
// RU: Корень, чей `execution.yaml` содержит заданный текст.
function rootWith(text: string): string {
  return makeIntentRoot({}, { [EXECUTION_PATH]: text });
}

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  return promise.then(
    () => undefined,
    (error: unknown) => error,
  );
}

describe("execution-limits single loader", () => {
  it("aidlc-run-wiring#AC-6 the scheduler limits equal limitsFromConfig of the runner loadExecutionConfig", async () => {
    const roots = [
      makeTempDir("aidlc-scheduler-"),
      rootWith(readFileSync(join(FIXTURES, "execution-full.yaml"), "utf8")),
      rootWith(
        executionYaml("max_parallel_bolts: 2", "tests:", "  max_workers: 3"),
      ),
      rootWith(
        [
          "backend: orca",
          "min_free_memory_mb: 0",
          "orca_required: {}",
          "accept_coordinator_prompts: true",
          "subagent_resume: false",
          "",
        ].join("\n"),
      ),
    ];
    for (const root of roots) {
      const loaded = await loadExecutionLimits(root);
      expect(loaded.limits, root).toEqual(
        limitsFromConfig(await loadExecutionConfig(root)),
      );
    }
  });

  it("aidlc-run-wiring#AC-6 an invalid file is reported once with the error of the runner loader", async () => {
    for (const text of [
      executionYaml("max_parallel_bolts: 0"),
      executionYaml("max_parallel_bolt: 2"),
      "schema: aidlc-execution/v2\n",
    ]) {
      const root = rootWith(text);
      const runner = await rejection(loadExecutionConfig(root));
      const scheduler = await rejection(loadExecutionLimits(root));
      expect(runner, text).toBeInstanceOf(RunConfigError);
      expect(scheduler, text).toBeInstanceOf(RunConfigError);
      expect(scheduler, text).toMatchObject({ exitCode: 5 });
      expect((scheduler as Error).message, text).toBe(
        (runner as Error).message,
      );
    }
  });
});

describe("execution-limits file", () => {
  it("execution-limits#AC-1 every key of aidlc-execution/v1 is accepted", async () => {
    const root = rootWith(
      readFileSync(join(FIXTURES, "execution-full.yaml"), "utf8"),
    );

    const loaded = await loadExecutionLimits(root);

    expect(loaded.limits).toEqual({
      backend: "subagent",
      max_parallel_bolts: 3,
      verifiers_per_bolt: 1,
      max_parallel_refuters: 6,
      min_free_memory_mb: 2048,
      tests: { max_parallel_runs: 2, max_workers: 4 },
    });
    expect(loaded.sources).toEqual(
      Object.fromEntries(ALL_KEYS.map((key) => [key, "file"])),
    );
  });

  it("execution-limits#AC-1 every backend value is accepted", async () => {
    for (const backend of ["auto", "orca", "subagent", "session"] as const) {
      const root = rootWith(executionYaml(`backend: ${backend}`));
      expect((await loadExecutionLimits(root)).limits.backend).toBe(backend);
    }
  });

  it("execution-limits#AC-1 the limits of a loaded runner configuration are adopted", () => {
    const config = {
      backend: "orca" as const,
      max_parallel_bolts: 2,
      verifiers_per_bolt: 3,
      max_parallel_refuters: 1,
      min_free_memory_mb: 512,
      tests: { max_parallel_runs: 2, max_workers: 1 },
      orca_required: {},
      accept_coordinator_prompts: false,
      subagent_resume: true,
    };

    expect(limitsFromConfig(config)).toEqual({
      backend: "orca",
      max_parallel_bolts: 2,
      verifiers_per_bolt: 3,
      max_parallel_refuters: 1,
      min_free_memory_mb: 512,
      tests: { max_parallel_runs: 2, max_workers: 1 },
    });
  });

  it("execution-limits#AC-2 a missing file gives the defaults of the runner loader", async () => {
    const root = makeTempDir("aidlc-scheduler-");

    const loaded = await loadExecutionLimits(root);

    expect(loaded.limits).toEqual(RUNNER_DEFAULTS);
    expect(loaded.sources).toEqual(
      Object.fromEntries(ALL_KEYS.map((key) => [key, "default"])),
    );
  });

  it("execution-limits#AC-2 absent keys take their defaults and present keys come from the file", async () => {
    const root = rootWith(
      executionYaml("max_parallel_bolts: 3", "tests:", "  max_workers: 4"),
    );

    const loaded = await loadExecutionLimits(root);

    expect(loaded.limits).toEqual({
      ...RUNNER_DEFAULTS,
      max_parallel_bolts: 3,
      tests: { max_parallel_runs: 1, max_workers: 4 },
    });
    expect(loaded.sources).toEqual({
      backend: "default",
      max_parallel_bolts: "file",
      verifiers_per_bolt: "default",
      max_parallel_refuters: "default",
      min_free_memory_mb: "default",
      "tests.max_parallel_runs": "default",
      "tests.max_workers": "file",
    });
  });

  it("execution-limits#AC-3 invalid values and unknown keys exit 5 naming the file, the key and the type", async () => {
    const cases: readonly { lines: string[]; key: string; type?: string }[] = [
      {
        lines: ["max_parallel_bolts: 0"],
        key: "max_parallel_bolts",
        type: "integer",
      },
      {
        lines: ["verifiers_per_bolt: 1.5"],
        key: "verifiers_per_bolt",
        type: "integer",
      },
      {
        lines: ["max_parallel_refuters: 0"],
        key: "max_parallel_refuters",
        type: "integer",
      },
      {
        lines: ["min_free_memory_mb: -1"],
        key: "min_free_memory_mb",
        type: "integer",
      },
      {
        lines: ["tests:", "  max_parallel_runs: 0"],
        key: "max_parallel_runs",
        type: "integer",
      },
      {
        lines: ["tests:", "  max_workers: 0"],
        key: "max_workers",
        type: "integer",
      },
      { lines: ["tests: 2"], key: "tests" },
      { lines: ["backend: docker"], key: "backend", type: "subagent" },
      { lines: ["max_parallel_bolt: 2"], key: "max_parallel_bolt" },
      { lines: ["tests:", "  max_runs: 1"], key: "max_runs" },
    ];
    for (const { lines, key, type } of cases) {
      const label = lines.join(" ");
      const error = await rejection(
        loadExecutionLimits(rootWith(executionYaml(...lines))),
      );
      expect(error, label).toMatchObject({ exitCode: 5 });
      const message = (error as Error).message;
      expect(message, label).toContain(EXECUTION_PATH);
      expect(message, label).toContain(key);
      if (type !== undefined) {
        expect(message, label).toContain(type);
      }
    }
  });

  it("execution-limits#AC-3 a wrong schema or broken YAML exits 5 naming the file", async () => {
    for (const text of [
      "schema: aidlc-execution/v2\n",
      "schema: aidlc-execution/v1\nmax_parallel_bolts: [\n",
      "- 1\n- 2\n",
    ]) {
      const error = await rejection(loadExecutionLimits(rootWith(text)));
      expect(error, text).toMatchObject({ exitCode: 5 });
      expect((error as Error).message, text).toContain(EXECUTION_PATH);
    }
  });

  it("execution-limits#AC-3 next and state exit 5 on an invalid file", async () => {
    const root = makeIntentRoot(
      { [A]: {} },
      { [EXECUTION_PATH]: executionYaml("max_parallel_bolts: 0") },
    );

    for (const command of ["next", "state"]) {
      const error = errorOf(
        await run(root, [command, "--intent", INTENT, "--json"]),
        5,
      );
      expect(error.message, command).toContain(EXECUTION_PATH);
      expect(error.message, command).toContain("max_parallel_bolts");
    }
  });

  it("execution-limits#EC-4 a quoted number is a type error without coercion", async () => {
    const error = await rejection(
      loadExecutionLimits(rootWith(executionYaml('max_parallel_bolts: "5"'))),
    );

    expect(error).toMatchObject({ exitCode: 5 });
    expect((error as Error).message).toContain("max_parallel_bolts");
    expect((error as Error).message).toContain("integer");
  });
});

describe("execution-limits refuters", () => {
  it("execution-limits#AC-6 the value of execution.yaml wins and a differing verification value warns naming both files", async () => {
    const execution = await loadExecutionLimits(
      rootWith(executionYaml("max_parallel_refuters: 3")),
    );

    const differing = resolveRefuters(execution, {
      file: VERIFICATION_PATH,
      value: 4,
    });
    const equal = resolveRefuters(execution, {
      file: VERIFICATION_PATH,
      value: 3,
    });
    const unset = resolveRefuters(execution, {
      file: VERIFICATION_PATH,
      value: undefined,
    });

    expect(differing.value).toBe(3);
    expect(differing.warnings).toHaveLength(1);
    expect(differing.warnings[0]).toContain(EXECUTION_PATH);
    expect(differing.warnings[0]).toContain(VERIFICATION_PATH);
    expect(equal).toEqual({ value: 3, warnings: [] });
    expect(unset).toEqual({ value: 3, warnings: [] });
  });
});

describe("execution-limits memory", () => {
  it("execution-limits#AC-5 MemAvailable is read in MB and is unknown without the file or the line", async () => {
    expect(await readMemAvailableMb(join(FIXTURES, "meminfo"))).toBe(3000);
    expect(
      await readMemAvailableMb(join(FIXTURES, "meminfo-without-available")),
    ).toBeUndefined();
    expect(
      await readMemAvailableMb(
        join(makeTempDir("aidlc-scheduler-"), "meminfo"),
      ),
    ).toBeUndefined();
  });
});
