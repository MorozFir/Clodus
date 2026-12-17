// EN: Tests of story refuter-limit-precedence (AC-1, AC-2): `max_parallel_refuters` of `memory-bank/execution.yaml`
// EN: wins over the bolt override, which wins over `memory-bank/verification.yaml`; a conflict is warned once.
// RU: Тесты истории refuter-limit-precedence (AC-1, AC-2): `max_parallel_refuters` из `memory-bank/execution.yaml`
// RU: важнее переопределения болта, оно важнее `memory-bank/verification.yaml`; о конфликте предупреждается один раз.
import fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanupTempDirs,
  makeTempDir,
  SELECTION_BLOCK,
  writeFiles,
} from "../../shared/test-helpers.js";
import { loadEffectiveConfig } from "./config.js";
import { resolveGateRefuters } from "./refuter-precedence.js";

afterEach(() => {
  vi.restoreAllMocks();
  cleanupTempDirs();
});

const BOLT = "b1";
const EXECUTION_FILE = "memory-bank/execution.yaml";
const PROJECT_FILE = "memory-bank/verification.yaml";
const BOLT_FILE = `memory-bank/bolts/${BOLT}/bolt.md`;

interface Values {
  // EN: `null` writes `execution.yaml` without the key; `undefined` writes no file.
  // RU: `null` пишет `execution.yaml` без ключа; `undefined` не пишет файл.
  readonly execution?: number | null;
  readonly project?: number;
  readonly bolt?: number;
  readonly boltForm?: "loop" | "flat";
}

function projectYaml(refuters: number | undefined): string {
  return `schema: aidlc-verification/v1
default_profile: ts
profiles:
  ts:
    detect: [package.json]
    production_globs: ["src/**/*.ts"]
    test_globs: ["**/*.test.ts"]
    commands:
      build: null
      typecheck: null
      lint: null
      test: [node, tools/test.mjs, "{out}"]
      test_selected: null
      coverage: null
      mutation: null
    report_format: vitest-json
    coverage_format: lcov
    sentinel: NotImplementedError
loop:
  max_fix_passes: 1
${refuters === undefined ? "" : `  max_parallel_refuters: ${String(refuters)}\n`}`;
}

function boltMd(refuters: number | undefined, form: "loop" | "flat"): string {
  if (refuters === undefined) {
    return `---\nid: ${BOLT}\n${SELECTION_BLOCK}---\n# Bolt\n`;
  }
  const block =
    form === "loop"
      ? `${SELECTION_BLOCK}  loop:\n    max_parallel_refuters: ${String(refuters)}\n`
      : `${SELECTION_BLOCK}  max_parallel_refuters: ${String(refuters)}\n`;
  return `---\nid: ${BOLT}\n${block}---\n# Bolt\n`;
}

function executionYaml(refuters: number | null): string {
  return `schema: aidlc-execution/v1\n${refuters === null ? "" : `max_parallel_refuters: ${String(refuters)}\n`}`;
}

// EN: A working root with the three files of the given values.
// RU: Рабочий корень с тремя файлами заданных значений.
function setup(values: Values): string {
  const root = makeTempDir();
  const files: Record<string, string> = {
    "package.json": "{}\n",
    [PROJECT_FILE]: projectYaml(values.project),
    [BOLT_FILE]: boltMd(values.bolt, values.boltForm ?? "loop"),
  };
  if (values.execution !== undefined) {
    files[EXECUTION_FILE] = executionYaml(values.execution);
  }
  writeFiles(root, files);
  return root;
}

function inputOf(
  root: string,
  values: Values,
): Parameters<typeof resolveGateRefuters>[0] {
  return {
    root,
    project: { file: PROJECT_FILE, value: values.project },
    bolt: { file: BOLT_FILE, value: values.bolt },
  };
}

function warning(execution: number, other: number, file: string): string {
  return `max_parallel_refuters is ${String(execution)} in ${EXECUTION_FILE} and ${String(other)} in ${file}; the value of ${EXECUTION_FILE} is used`;
}

// EN: Collects what the code under test writes to stderr (directly or through console.error / console.warn).
// RU: Собирает то, что тестируемый код пишет в stderr (напрямую или через console.error / console.warn).
function captureStderr(): () => string {
  const chunks: string[] = [];
  vi.spyOn(process.stderr, "write").mockImplementation((chunk: unknown) => {
    chunks.push(String(chunk));
    return true;
  });
  const collect = (...args: unknown[]): void => {
    chunks.push(`${args.map(String).join(" ")}\n`);
  };
  vi.spyOn(console, "error").mockImplementation(collect);
  vi.spyOn(console, "warn").mockImplementation(collect);
  return () => chunks.join("");
}

function occurrences(text: string, part: string): number {
  return text.split(part).length - 1;
}

describe("refuter-limit-precedence#AC-1 the documented precedence applies and the effective value is shown", () => {
  it("resolveGateRefuters gives execution.yaml over the bolt value over the project value over the default 4, with the source", async () => {
    const cases: readonly {
      readonly values: Values;
      readonly value: number;
      readonly source: string;
    }[] = [
      { values: {}, value: 4, source: "default" },
      { values: { execution: null }, value: 4, source: "default" },
      { values: { project: 6 }, value: 6, source: PROJECT_FILE },
      { values: { project: 6, bolt: 3 }, value: 3, source: BOLT_FILE },
      { values: { bolt: 5 }, value: 5, source: BOLT_FILE },
      {
        values: { execution: null, project: 6, bolt: 5 },
        value: 5,
        source: BOLT_FILE,
      },
      { values: { execution: 2 }, value: 2, source: EXECUTION_FILE },
      {
        values: { execution: 2, project: 6, bolt: 3 },
        value: 2,
        source: EXECUTION_FILE,
      },
      {
        values: { execution: 7, project: 7 },
        value: 7,
        source: EXECUTION_FILE,
      },
    ];
    for (const { values, value, source } of cases) {
      const root = setup(values);
      const resolved = await resolveGateRefuters(inputOf(root, values));
      expect({ value: resolved.value, source: resolved.source }).toEqual({
        value,
        source,
      });
    }
  });

  it("loadEffectiveConfig uses the execution.yaml value over the bolt override and prints the effective value with its source", async () => {
    const root = setup({ execution: 2, project: 6, bolt: 3 });
    const stderr = captureStderr();

    const config = await loadEffectiveConfig({ cwd: root, bolt: BOLT });

    expect(config.loop.max_parallel_refuters).toBe(2);
    expect(stderr()).toContain(
      `max_parallel_refuters: 2 (${EXECUTION_FILE})\n`,
    );
  });

  it("loadEffectiveConfig uses the bolt value over the project value when execution.yaml does not set the key", async () => {
    const root = setup({
      execution: null,
      project: 6,
      bolt: 3,
      boltForm: "flat",
    });
    const stderr = captureStderr();

    const config = await loadEffectiveConfig({ cwd: root, bolt: BOLT });

    expect(config.loop.max_parallel_refuters).toBe(3);
    expect(stderr()).toContain(`max_parallel_refuters: 3 (${BOLT_FILE})\n`);
  });

  it("loadEffectiveConfig uses the project value without a bolt value and the default 4 without any value", async () => {
    const withProject = setup({ project: 6 });
    const withNothing = setup({});
    const stderr = captureStderr();

    const project = await loadEffectiveConfig({ cwd: withProject, bolt: BOLT });
    const fallback = await loadEffectiveConfig({
      cwd: withNothing,
      bolt: BOLT,
    });

    expect(project.loop.max_parallel_refuters).toBe(6);
    expect(fallback.loop.max_parallel_refuters).toBe(4);
    expect(stderr()).toContain(`max_parallel_refuters: 6 (${PROJECT_FILE})\n`);
    expect(stderr()).toContain("max_parallel_refuters: 4 (default)\n");
  });

  it("property: for any values in execution.yaml, verification.yaml and the bolt override the effective value is execution.yaml, else bolt, else project, else 4", async () => {
    const value = fc.option(fc.integer({ min: 1, max: 16 }), {
      nil: undefined,
    });
    await fc.assert(
      fc.asyncProperty(
        fc.option(fc.integer({ min: 1, max: 16 }), { nil: null }),
        value,
        value,
        async (execution, project, bolt) => {
          const values: Values = {
            execution,
            ...(project === undefined ? {} : { project }),
            ...(bolt === undefined ? {} : { bolt }),
          };
          const root = setup(values);
          const resolved = await resolveGateRefuters(inputOf(root, values));
          expect(resolved.value).toBe(execution ?? bolt ?? project ?? 4);
        },
      ),
      { numRuns: 40, includeErrorInReport: true },
    );
  }, 60_000);
});

describe("refuter-limit-precedence#AC-2 a conflict prints the warning of execution-limits#AC-6 once", () => {
  it("resolveGateRefuters warns when the verification value differs from execution.yaml, naming the file that sets it", async () => {
    const cases: readonly {
      readonly values: Values;
      readonly warnings: readonly string[];
    }[] = [
      {
        values: { execution: 2, bolt: 3 },
        warnings: [warning(2, 3, BOLT_FILE)],
      },
      {
        values: { execution: 2, project: 6 },
        warnings: [warning(2, 6, PROJECT_FILE)],
      },
      {
        values: { execution: 2, project: 6, bolt: 3 },
        warnings: [warning(2, 3, BOLT_FILE)],
      },
      { values: { execution: 2, project: 6, bolt: 2 }, warnings: [] },
      { values: { execution: 2, project: 2 }, warnings: [] },
      { values: { execution: 2 }, warnings: [] },
      { values: { execution: null, project: 6, bolt: 3 }, warnings: [] },
      { values: { project: 6 }, warnings: [] },
    ];
    for (const { values, warnings } of cases) {
      const root = setup(values);
      const resolved = await resolveGateRefuters(inputOf(root, values));
      expect(resolved.warnings).toEqual(warnings);
    }
  });

  it("loadEffectiveConfig prints a conflict warning once for repeated loads", async () => {
    const root = setup({ execution: 5, project: 9 });
    const stderr = captureStderr();

    await loadEffectiveConfig({ cwd: root, bolt: BOLT });
    await loadEffectiveConfig({ cwd: root, bolt: BOLT });

    expect(occurrences(stderr(), warning(5, 9, PROJECT_FILE))).toBe(1);
  });

  it("loadEffectiveConfig prints no warning when the values are equal and shows the execution.yaml value", async () => {
    const root = setup({ execution: 8, project: 8, bolt: 8 });
    const stderr = captureStderr();

    const config = await loadEffectiveConfig({ cwd: root, bolt: BOLT });

    expect(config.loop.max_parallel_refuters).toBe(8);
    expect(stderr()).toContain(
      `max_parallel_refuters: 8 (${EXECUTION_FILE})\n`,
    );
    expect(stderr()).not.toContain("max_parallel_refuters is");
  });
});
