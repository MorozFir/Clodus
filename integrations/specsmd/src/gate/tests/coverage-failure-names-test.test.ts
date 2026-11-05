// EN: Tests of story coverage-failure-names-test (plan design decision 6): a failing coverage step of the green gate
// EN: records `detail.reason` and, only when the output names failing tests, `detail.failing_tests` with the test and
// EN: its file, read from the full bounded output rather than from the last lines.
// RU: Тесты истории coverage-failure-names-test (проектное решение 6 плана): неуспешный шаг покрытия зеленых ворот
// RU: записывает `detail.reason` и, только если вывод называет упавшие тесты, `detail.failing_tests` с тестом и его
// RU: файлом, прочитанными из полного ограниченного вывода, а не из последних строк.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  makeRepo,
  makeTempDir,
  writeFiles,
} from "../../shared/test-helpers.js";
import { validateGateReport } from "./gate-report.js";
import { runGreenGate } from "./green.js";
import { createLock } from "./lock.js";
import {
  FAKE_TOOL,
  makeEffective,
  makeProfile,
  vitestJson,
  type FakeTest,
} from "./test-helpers.js";
import type { GateOutcome, GateReport, GateStep } from "./types.js";

afterEach(cleanupTempDirs);

const SLOW = 60_000;
// EN: Reason of a coverage command stopped by the gate timeout (plan design decision 6).
// RU: Причина для команды покрытия, остановленной тайм-аутом ворот (проектное решение 6 плана).
const TIMEOUT_REASON = ["timed", "out"].join(" ");
const NODE = process.execPath;
const NOW = (): Date => new Date("2026-11-02T14:00:00.000Z");
const IMPL =
  "export function f(a: number): number {\n  if (a > 1) {\n    return a;\n  }\n  return 0;\n}\n";
const IMPL_TEST = `import { it, expect } from "vitest";
it("one", () => { expect(1).toBe(1); });
it("two", () => { expect(2).toBe(2); });
`;
const PASS_TESTS: FakeTest[] = [
  { file: "src/impl.test.ts", name: "one", status: "passed" },
  { file: "src/impl.test.ts", name: "two", status: "passed" },
];
const FULL_LCOV =
  "SF:src/impl.ts\nDA:1,1\nDA:2,1\nDA:3,1\nDA:5,1\nDA:6,1\nend_of_record\n";

// EN: Stand-in for a coverage command: `cov <output-file> <exit> <lcov-file|none> <lcov-target> <sleepMs>`. It prints
// EN: the output file, copies the lcov file to the target unless `none`, then exits with `exit` after `sleepMs`.
// RU: Замена команды покрытия: `cov <output-file> <exit> <lcov-file|none> <lcov-target> <sleepMs>`. Печатает файл
// RU: вывода, копирует файл lcov в цель, если не `none`, затем завершается с кодом `exit` через `sleepMs`.
const COVERAGE_TOOL = `import { copyFileSync, readFileSync, writeSync } from "node:fs";
const [output, exit, lcov, target, sleep] = process.argv.slice(2);
writeSync(1, readFileSync(output, "utf8"));
if (lcov !== "none") copyFileSync(lcov, target);
const finish = () => process.exit(Number(exit));
if (Number(sleep) > 0) setTimeout(finish, Number(sleep)); else finish();
`;

// EN: Forty lines after the failing test line, so it falls outside the last twenty lines of the output.
// RU: Сорок строк после строки упавшего теста, чтобы она оказалась вне последних двадцати строк вывода.
const NOISE = Array.from(
  { length: 40 },
  (_unused, index) => `  noise line ${String(index + 1)} of the coverage run`,
).join("\n");

interface CoverageRun {
  readonly output: string;
  readonly exit: number;
  readonly lcov: string | null;
  readonly sleepMs?: number;
  readonly timeoutMs?: number;
}

/**
 * EN: Green gate on a repository with a changed production file, passing tests, no bolt test plan (stability n/a) and
 * EN: the coverage stand-in configured by `run`.
 * RU: Зеленые ворота на репозитории с измененным production-файлом, проходящими тестами, без плана тестов болта
 * RU: (стабильность n/a) и заменой команды покрытия, настроенной через `run`.
 */
async function coverageGate(run: CoverageRun): Promise<GateOutcome> {
  const cwd = makeRepo({});
  const base = gitSync(cwd, "rev-parse", "HEAD");
  writeFiles(cwd, { "src/impl.ts": IMPL, "src/impl.test.ts": IMPL_TEST });
  const scratch = makeTempDir();
  const tool = join(scratch, "fake.mjs");
  const coverageTool = join(scratch, "cov.mjs");
  const tests = join(scratch, "tests.json");
  const output = join(scratch, "output.txt");
  const lcov = join(scratch, "lcov.src");
  writeFileSync(tool, FAKE_TOOL);
  writeFileSync(coverageTool, COVERAGE_TOOL);
  writeFileSync(tests, vitestJson(cwd, PASS_TESTS));
  writeFileSync(output, run.output);
  if (run.lcov !== null) {
    writeFileSync(lcov, run.lcov);
  }
  const lock = await createLock({
    cwd,
    bolt: "b1",
    config: makeEffective(),
    now: NOW,
    redReport: {
      schema: "aidlc-gate-report/v1",
      gate: "red",
      bolt: "b1",
      round: 0,
      attempt: 1,
      created: "x",
      ok: true,
      exit_code: 0,
      profile: "ts",
      steps: [],
      reviewed_tree: null,
    },
  });
  const profile = makeProfile({
    commands: {
      ...makeProfile().commands,
      test: [NODE, tool, "{out}", tests, "0"],
      coverage: [
        NODE,
        coverageTool,
        output,
        String(run.exit),
        run.lcov === null ? "none" : lcov,
        "{dir}/lcov.info",
        String(run.sleepMs ?? 0),
      ],
    },
  });
  return runGreenGate({
    cwd,
    bolt: "b1",
    round: 1,
    attempt: 1,
    config: makeEffective({
      profile_config: profile,
      mutation: { mode: "off" },
    }),
    lock,
    baseCommit: base,
    gatesDir: "memory-bank/bolts/b1/verification/gates",
    now: NOW,
    ...(run.timeoutMs === undefined ? {} : { timeoutMs: run.timeoutMs }),
  });
}

function coverageStep(report: GateReport): GateStep | undefined {
  return report.steps.find((step) => step.name === "coverage");
}

// EN: The report as written to disk, so the check covers what a reader of the gate sees.
// RU: Отчет в том виде, в каком он записан на диск, чтобы проверка охватывала то, что видит читатель ворот.
function writtenCoverageStep(outcome: GateOutcome): Record<string, unknown> {
  const report = JSON.parse(readFileSync(outcome.reportPath, "utf8")) as {
    steps: Record<string, unknown>[];
  };
  return report.steps.find((step) => step["name"] === "coverage") ?? {};
}

describe("coverage-failure-names-test AC-1 a coverage run failing on a test names the test and its file", () => {
  it(
    "coverage-failure-names-test AC-1 a vitest failure outside the last lines is named with its file in the coverage step",
    async () => {
      const outcome = await coverageGate({
        output: [
          " RUN  v3.2.7 /work/repo",
          " FAIL  src/impl.test.ts > impl > rejects zero",
          "AssertionError: expected 0 to be 1",
          " FAIL  src/gate/other.test.ts > parser > rejects empty input",
          "Error: NotImplementedError: parse",
          NOISE,
          " Test Files  2 failed (2)",
        ].join("\n"),
        exit: 1,
        lcov: null,
      });

      expect(outcome.exitCode).toBe(3);
      const step = coverageStep(outcome.report);
      expect(step?.status).toBe("fail");
      expect(step?.detail?.["reason"]).toBe("tests failed");
      expect(step?.detail?.["failing_tests"]).toEqual([
        { file: "src/impl.test.ts", name: "impl > rejects zero" },
        {
          file: "src/gate/other.test.ts",
          name: "parser > rejects empty input",
        },
      ]);
      expect(writtenCoverageStep(outcome)["detail"]).toMatchObject({
        reason: "tests failed",
        failing_tests: [
          { file: "src/impl.test.ts", name: "impl > rejects zero" },
          {
            file: "src/gate/other.test.ts",
            name: "parser > rejects empty input",
          },
        ],
      });
      expect(validateGateReport(outcome.report)).toEqual([]);
    },
    SLOW,
  );

  it(
    "coverage-failure-names-test AC-1 a Go failure is named with its package in the coverage step",
    async () => {
      const outcome = await coverageGate({
        output: [
          "--- FAIL: TestLedger_Empty (0.00s)",
          "    ledger_test.go:9: want 1, got 0",
          "FAIL",
          "coverage: 61.0% of statements",
          "FAIL\texample.com/clodus/internal/verify\t0.012s",
          NOISE,
        ].join("\n"),
        exit: 1,
        lcov: null,
      });

      expect(outcome.exitCode).toBe(3);
      const step = coverageStep(outcome.report);
      expect(step?.status).toBe("fail");
      expect(step?.detail?.["reason"]).toBe("tests failed");
      expect(step?.detail?.["failing_tests"]).toEqual([
        {
          file: "example.com/clodus/internal/verify",
          name: "TestLedger_Empty",
        },
      ]);
    },
    SLOW,
  );
});

describe("coverage-failure-names-test AC-2 a coverage run failing for another reason names the reason only", () => {
  it(
    "coverage-failure-names-test AC-2 a non-zero exit without a failing test names the exit status and lists no test",
    async () => {
      const outcome = await coverageGate({
        output: [
          " ✓ src/impl.test.ts (2 tests) 3ms",
          " Test Files  1 passed (1)",
          "      Tests  2 passed (2)",
          "ERROR: Coverage for lines (61%) does not meet global threshold (80%)",
        ].join("\n"),
        exit: 2,
        lcov: FULL_LCOV,
      });

      expect(outcome.exitCode).toBe(3);
      const step = coverageStep(outcome.report);
      expect(step?.status).toBe("fail");
      expect(step?.detail?.["reason"]).toBe(
        "coverage command exited with status 2",
      );
      expect(step?.detail).not.toHaveProperty("failing_tests");
      expect(writtenCoverageStep(outcome)["detail"]).not.toHaveProperty(
        "failing_tests",
      );
    },
    SLOW,
  );

  it(
    "coverage-failure-names-test AC-2 a timed out coverage command names the timeout and lists no test",
    async () => {
      const outcome = await coverageGate({
        output: " RUN  v3.2.7 /work/repo\n",
        exit: 0,
        lcov: null,
        sleepMs: 60_000,
        timeoutMs: 3_000,
      });

      expect(outcome.exitCode).toBe(3);
      const step = coverageStep(outcome.report);
      expect(step?.status).toBe("fail");
      // EN: Compared as a boolean, so a failing check prints no timeout wording that would read as a runner timeout.
      // RU: Сравнение как булево значение, чтобы упавшая проверка не печатала слов о тайм-ауте, похожих на тайм-аут раннера.
      const reason: unknown = step?.detail?.["reason"];
      expect(
        reason === TIMEOUT_REASON,
        `coverage step reason: ${typeof reason === "string" ? "other text" : "absent"}`,
      ).toBe(true);
      expect(step?.detail).not.toHaveProperty("failing_tests");
    },
    SLOW,
  );

  it(
    "coverage-failure-names-test AC-2 a successful coverage command without coverage data names the missing data and lists no test",
    async () => {
      const outcome = await coverageGate({
        output: " Test Files  1 passed (1)\n      Tests  2 passed (2)\n",
        exit: 0,
        lcov: null,
      });

      expect(outcome.exitCode).toBe(3);
      const step = coverageStep(outcome.report);
      expect(step?.status).toBe("fail");
      expect(step?.detail?.["reason"]).toBe("no coverage data");
      expect(step?.detail).not.toHaveProperty("failing_tests");
    },
    SLOW,
  );
});
