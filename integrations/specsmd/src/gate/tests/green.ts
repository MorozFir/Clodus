// EN: Green gate (design 4.14).
// RU: Зеленые ворота (п. 4.14 дизайна).
import { readFile } from "node:fs/promises";
import { isAbsolute, join, posix } from "node:path";
import { boltPaths } from "../loop/paths.js";
import { GATE_EXIT } from "../../shared/exit-codes.js";
import { showFileAt } from "../../shared/git.js";
import { analyzeChangedLines, readLines } from "./changed-lines.js";
import { classifyTests } from "./classify.js";
import { computeChangedCoverage, type CoverageData } from "./coverage.js";
import { preflightTools } from "./config.js";
import { writeGateReport } from "./gate-report.js";
import {
  checkTamper,
  findSpecialCasing,
  findTestFileSignals,
  namesSourceOf,
} from "./lock.js";
import { parseGoCoverprofile } from "./parse-go-coverprofile.js";
import { parseLcov } from "./parse-lcov.js";
import { parseMutationReport } from "./parse-mutation.js";
import { parseFailingTests } from "./failing-tests.js";
import { runStep, type StepRun } from "./run-step.js";
import { runTestCommand } from "./run-tests.js";
import { selectionFor } from "./select.js";
import type { ParsedTestReport } from "./test-report.js";
import {
  extensionTests,
  extractTraceability,
  plannedTests,
  splitTestId,
  TraceabilityError,
} from "./traceability.js";
import type {
  CommandName,
  CoverageSummary,
  EffectiveConfig,
  GateOutcome,
  GateReport,
  GateStep,
  GateSignal,
  NamesSource,
  SurvivingMutant,
  TamperResult,
  TestLock,
  UnreportedTest,
} from "./types.js";
import { listWorktreeFiles, reviewedTreeOf } from "./worktree.js";

export interface GreenGateOptions {
  readonly cwd: string;
  readonly bolt: string;
  readonly round: number;
  readonly attempt: number;
  readonly config: EffectiveConfig;
  readonly lock: TestLock;
  readonly baseCommit: string;
  /** EN: Directory of `green-<round>-<attempt>.json`, relative to `cwd` or absolute. RU: Каталог `green-<round>-<attempt>.json`, относительно `cwd` или абсолютный. */
  readonly gatesDir: string;
  readonly timeoutMs?: number;
  readonly now?: () => Date;
}

const STEP_ORDER = [
  "tamper",
  "build",
  "typecheck",
  "lint",
  "test",
  "stability",
  "coverage",
  "mutation",
];
// EN: Most failing tests named in the detail of a failed coverage step; the rest is counted in `failing_tests_omitted`.
// RU: Наибольшее число упавших тестов в детализации неуспешного шага покрытия; остальные считаются в
// RU: `failing_tests_omitted`.
const MAX_FAILING_TESTS = 50;

/**
 * EN: Detail of a coverage step that produced no coverage data: the reason (`timed out`, `tests failed`,
 * EN: `coverage command exited with status <n>`, `no coverage data`) and, only when the full output names failing
 * EN: tests, `failing_tests` with their file or package; the last lines of the output are kept as `output_tail`.
 * RU: Детализация шага покрытия без данных покрытия: причина (`timed out`, `tests failed`,
 * RU: `coverage command exited with status <n>`, `no coverage data`) и, только если полный вывод называет упавшие
 * RU: тесты, `failing_tests` с их файлом или пакетом; последние строки вывода сохраняются как `output_tail`.
 */
function coverageFailureDetail(result: StepRun): Record<string, unknown> {
  const base = { timed_out: result.timedOut, output_tail: result.outputTail };
  if (result.timedOut) {
    return { ...base, reason: "timed out" };
  }
  if (result.exitStatus === null) {
    return {
      ...base,
      reason: "coverage command did not report an exit status",
    };
  }
  if (result.exitStatus !== 0) {
    const failing = parseFailingTests(result.output);
    if (failing.length > 0) {
      const omitted = failing.length - MAX_FAILING_TESTS;
      return {
        ...base,
        reason: "tests failed",
        failing_tests: failing.slice(0, MAX_FAILING_TESTS),
        ...(omitted > 0 ? { failing_tests_omitted: omitted } : {}),
      };
    }
    return {
      ...base,
      reason: `coverage command exited with status ${String(result.exitStatus)}`,
    };
  }
  return { ...base, reason: "no coverage data" };
}

const signalKey = (signal: GateSignal): string =>
  signal.kind === "special-casing"
    ? [signal.production_file, signal.test_file, signal.literal].join("\0")
    : signal.test_file;

// EN: Deterministic order: by kind, then by file (and literal).
// RU: Детерминированный порядок: по виду, затем по файлу (и литералу).
function compareSignals(a: GateSignal, b: GateSignal): number {
  const left = `${a.kind}\0${signalKey(a)}`;
  const right = `${b.kind}\0${signalKey(b)}`;
  return left < right ? -1 : left > right ? 1 : 0;
}

const SCANNED = /\.(?:ts|tsx|js|jsx|mjs|cjs|go)$/;

function failingIds(report: ParsedTestReport): string[] {
  return report.tests
    .filter((test) => test.status === "failed" || test.status === "unfinished")
    .map((test) => `${test.scope}::${test.name}`);
}

// EN: Locked tests that belong to the bolt: ids of the planned and finding-linked tests of the traceability block, limited to lock entries.
// RU: Закрепленные тесты болта: идентификаторы запланированных и связанных с замечаниями тестов блока трассировки, ограниченные записями блокировки.
async function boltLockedTests(
  options: GreenGateOptions,
): Promise<{ id: string; source: NamesSource }[]> {
  let traceability;
  try {
    const plan = await readFile(
      boltPaths(options.cwd, options.bolt).testPlanPath,
      "utf8",
    );
    traceability = extractTraceability(plan);
  } catch (error) {
    if (error instanceof TraceabilityError || isMissingFile(error)) {
      return [];
    }
    throw error;
  }
  const boltIds = new Set([
    ...plannedTests(traceability).map((item) => item.id),
    ...extensionTests(traceability).map((item) => item.id),
  ]);
  const ids: { id: string; source: NamesSource }[] = [];
  for (const [path, entry] of Object.entries(options.lock.files)) {
    const source = namesSourceOf(entry);
    for (const name of new Set(entry.tests)) {
      if (boltIds.has(`${path}::${name}`)) {
        ids.push({ id: `${path}::${name}`, source });
      }
    }
  }
  return ids;
}

// EN: True for a read error of an absent file or a path below a regular file.
// RU: True для ошибки чтения отсутствующего файла или пути под обычным файлом.
function isMissingFile(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return code === "ENOENT" || code === "ENOTDIR";
}

// EN: True when the report holds an entry for the locked test id, in any status (passed, failed, skipped, unfinished).
// RU: True, если в отчете есть запись для идентификатора закрепленного теста в любом статусе (пройден, упал, пропущен, не завершен).
function isReported(id: string, report: ParsedTestReport): boolean {
  const { file, name: rawName } = splitTestId(id);
  if (report.format === "vitest-json") {
    const wanted = posix.normalize(file);
    return report.tests.some(
      (item) =>
        item.name === rawName &&
        report.scopes.some(
          (scope) => scope.scope === wanted && scope.scope === item.scope,
        ),
    );
  }
  const name = rawName.replace(/ /g, "_");
  const dir = posix.dirname(file);
  const scopes = report.scopes.filter((scope) =>
    dir === "."
      ? report.scopes.length === 1
      : scope.scope === dir || scope.scope.endsWith(`/${dir}`),
  );
  return report.tests.some(
    (item) =>
      item.name === name && scopes.some((scope) => scope.scope === item.scope),
  );
}

// EN: Test id on one line: control characters and line separators become visible escapes (`\n`, `\u0085`).
// RU: Идентификатор теста в одну строку: управляющие символы и разделители строк заменяются видимыми escape-последовательностями (`\n`, `\u0085`).
function singleLine(id: string): string {
  // eslint-disable-next-line no-control-regex
  return id.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, (char) => {
    if (char === "\n") {
      return "\\n";
    }
    if (char === "\r") {
      return "\\r";
    }
    return `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`;
  });
}

/**
 * EN: Tamper check, build, typecheck, lint, full tests, stability reruns, changed-line coverage and mutation.
 * EN: Tamper ends the gate with exit 4 before any command runs; any other unmet condition is exit 3.
 * RU: Проверка подмены, сборка, проверка типов, линтер, полный набор тестов, повторные запуски, покрытие измененных строк и мутации.
 * RU: Подмена завершает ворота кодом 4 до запуска любых команд; любое другое невыполненное условие - код 3.
 */
export async function runGreenGate(
  options: GreenGateOptions,
): Promise<GateOutcome> {
  const { config, cwd } = options;
  const profile = config.profile_config;
  const timeout =
    options.timeoutMs === undefined ? {} : { timeoutMs: options.timeoutMs };
  const configured: CommandName[] = [
    "build",
    "typecheck",
    "lint",
    "test",
    "test_selected",
    "coverage",
  ];
  if (config.mutation.mode !== "off") {
    configured.push("mutation");
  }
  preflightTools(config, configured);

  const steps: GateStep[] = [];
  const problems: string[] = [];
  let exitCode: number = GATE_EXIT.PASS;
  let failing: string[] | undefined;
  let flaky: string[] | undefined;
  let unreported: UnreportedTest[] | undefined;
  let tamper: TamperResult | undefined;
  let coverage: CoverageSummary | undefined;
  let mutation: GateReport["mutation"];
  let advisory: GateReport["advisory_findings"];
  let signals: GateSignal[] = [];
  let reviewedTree: string | null = null;
  let scope: GateReport["scope"];

  const fail = (code: number = GATE_EXIT.FAIL): void => {
    exitCode = code;
  };

  const run = async (): Promise<void> => {
    tamper = await checkTamper(cwd, options.lock);
    if (!tamper.ok) {
      steps.push({
        name: "tamper",
        status: "fail",
        detail: { reason: "locked tests changed" },
      });
      fail(GATE_EXIT.TAMPER);
      return;
    }
    steps.push({ name: "tamper", status: "pass" });

    const analysis = await analyzeChangedLines(
      cwd,
      options.baseCommit,
      profile.production_globs,
      profile.test_globs,
    );
    if (analysis.problems.length > 0) {
      problems.push(...analysis.problems);
      steps.push({
        name: "coverage",
        status: "fail",
        detail: { reason: "the diff cannot be matched with the changed files" },
      });
      fail();
      return;
    }
    const changed = analysis.changed;
    const testFiles = new Map<string, string>();
    for (const path of Object.keys(options.lock.files)) {
      if (SCANNED.test(path) && !/(^|\/)testdata\//.test(path)) {
        testFiles.set(path, await readFile(join(cwd, path), "utf8"));
      }
    }
    if (changed.size > 0) {
      signals = findSpecialCasing({
        testFiles,
        addedProductionLines: await readLines(cwd, changed),
      });
    }
    const compared = new Map<
      string,
      { current: string; base: string | null }
    >();
    for (const [path, current] of testFiles) {
      compared.set(path, {
        current,
        base: await showFileAt(cwd, options.baseCommit, path),
      });
    }
    signals = [...signals, ...findTestFileSignals(compared)].sort(
      compareSignals,
    );

    for (const name of ["build", "typecheck", "lint"] as const) {
      const command = profile.commands[name];
      if (command === null) {
        steps.push({
          name,
          status: "skipped",
          detail: { reason: "not configured" },
        });
        continue;
      }
      const result = await runStep({ cwd, command, ...timeout });
      const ok = result.exitStatus === 0 && !result.timedOut;
      steps.push({
        name,
        status: ok ? "pass" : "fail",
        command,
        exit_status: result.exitStatus,
        ...(ok
          ? {}
          : {
              detail: {
                timed_out: result.timedOut,
                output_tail: result.outputTail,
              },
            }),
      });
      if (!ok) {
        fail();
        return;
      }
    }

    const testRun = await runTestCommand({
      cwd,
      config,
      command: profile.commands.test ?? [],
      ...timeout,
    });
    failing = testRun.report === null ? [] : failingIds(testRun.report);
    if (testRun.report === null) {
      problems.push(
        testRun.timedOut
          ? "test command timed out"
          : (testRun.problem ?? "no report"),
      );
    } else {
      for (const scope of testRun.report.scopes) {
        if (scope.setupFailure !== null) {
          problems.push(
            `suite failed to load: ${scope.scope}: ${scope.setupFailure.message.split("\n")[0] ?? ""}`,
          );
        }
      }
      if (
        failing.length === 0 &&
        problems.length === 0 &&
        testRun.exitStatus !== 0
      ) {
        problems.push(
          `test command exited with status ${String(testRun.exitStatus)}`,
        );
      }
    }
    const testsOk = failing.length === 0 && problems.length === 0;
    steps.push({
      name: "test",
      status: testsOk ? "pass" : "fail",
      command: profile.commands.test ?? [],
      exit_status: testRun.exitStatus,
    });
    if (!testsOk) {
      fail();
      return;
    }

    const locked = await boltLockedTests(options);
    const ids = locked.map((item) => item.id);
    if (ids.length === 0) {
      steps.push({
        name: "stability",
        status: "n/a",
        detail: { reason: "no bolt tests" },
      });
    } else {
      const selected = profile.commands.test_selected;
      const selection = selectionFor(profile.report_format, ids);
      // EN: Per id: set of classes from reruns that produced a report; ids marked flaky by a missing report.
      // RU: Для каждого id: классы из повторных запусков с отчетом; id, ставшие нестабильными из-за отсутствия отчета.
      const seen = new Map<string, Set<string>>(
        ids.map((id) => [id, new Set()]),
      );
      let reported = 0;
      let noReport = false;
      for (let n = 0; n < config.thresholds.stability_runs; n += 1) {
        const rerun = await runTestCommand({
          cwd,
          config,
          command: selected ?? profile.commands.test ?? [],
          ...(selected === null
            ? {}
            : { regex: selection.regex, packages: selection.packages }),
          ...timeout,
        });
        if (rerun.report === null) {
          noReport = true;
          problems.push(
            `stability rerun ${String(n + 1)} produced no test report`,
          );
        } else {
          reported += 1;
          for (const item of classifyTests(
            ids.map((id) => ({ id, criteria: [] })),
            rerun.report,
            profile.sentinel,
          )) {
            // EN: An entry in the report (even skipped or unfinished) is presence; only a missing entry is absence.
            // RU: Запись в отчете (даже пропущенная или незавершенная) означает присутствие; отсутствием считается только нет записи.
            const absent =
              item.class === "missing" && !isReported(item.test, rerun.report);
            seen.get(item.test)?.add(absent ? "absent" : item.class);
          }
        }
      }
      const unreportedIds = new Set<string>();
      const flakyIds = new Set<string>();
      for (const { id } of locked) {
        const classes = seen.get(id) ?? new Set<string>();
        if (reported > 0 && [...classes].every((name) => name === "absent")) {
          unreportedIds.add(id);
        } else if (noReport || [...classes].some((name) => name !== "passed")) {
          flakyIds.add(id);
        }
      }
      flaky = [...flakyIds].sort();
      unreported = locked
        .filter((item) => unreportedIds.has(item.id))
        .map((item) => ({
          test: item.id,
          reason: "not-in-report" as const,
          names_source: item.source,
        }))
        .sort((a, b) => (a.test < b.test ? -1 : a.test > b.test ? 1 : 0));
      if (unreported.length > 0) {
        problems.push(
          `stability: locked tests not reported by the runner: ${unreported.map((item) => singleLine(item.test)).join(", ")}; re-lock the test names or amend them through aidlc-gate conflict`,
        );
      }
      const stable = flaky.length === 0 && unreported.length === 0;
      steps.push({
        name: "stability",
        status: stable ? "pass" : "fail",
        detail: {
          runs: config.thresholds.stability_runs,
          tests: ids.length,
          unreported: unreported.length,
        },
      });
      if (!stable) {
        fail();
        return;
      }
    }

    const coverageCommand = profile.commands.coverage;
    if (coverageCommand === null) {
      steps.push({
        name: "coverage",
        status: "skipped",
        detail: { reason: "not configured" },
      });
    } else if (changed.size === 0) {
      coverage = computeChangedCoverage({
        changed,
        coverage: { files: new Map(), hasBranches: false },
        thresholds: config.thresholds,
      });
      steps.push({
        name: "coverage",
        status: "n/a",
        detail: { reason: "no production lines changed" },
      });
    } else {
      const result = await runStep({
        cwd,
        command: coverageCommand,
        read: profile.coverage_format === "lcov" ? "lcov" : "out",
        testRun: true,
        ...timeout,
      });
      let data: CoverageData | null = null;
      if (
        result.content !== null &&
        result.exitStatus === 0 &&
        !result.timedOut
      ) {
        data =
          profile.coverage_format === "lcov"
            ? parseLcov(result.content)
            : parseGoCoverprofile(result.content);
      }
      if (data === null) {
        steps.push({
          name: "coverage",
          status: "fail",
          command: coverageCommand,
          exit_status: result.exitStatus,
          detail: coverageFailureDetail(result),
        });
        fail();
        return;
      }
      coverage = computeChangedCoverage({
        changed,
        coverage: data,
        thresholds: config.thresholds,
      });
      const failed =
        coverage.changed_line.status === "fail" ||
        coverage.changed_branch?.status === "fail";
      steps.push({
        name: "coverage",
        status: failed
          ? "fail"
          : coverage.changed_line.status === "n/a"
            ? "n/a"
            : "pass",
        command: coverageCommand,
      });
      if (failed) {
        fail();
        return;
      }
    }

    const mutationCommand = profile.commands.mutation;
    if (config.mutation.mode === "off") {
      steps.push({
        name: "mutation",
        status: "skipped",
        detail: { reason: "mutation.mode is off" },
      });
    } else if (mutationCommand === null) {
      steps.push({
        name: "mutation",
        status: "skipped",
        detail: { reason: "not configured" },
      });
    } else if (changed.size === 0) {
      steps.push({
        name: "mutation",
        status: "skipped",
        detail: { reason: "no production lines changed" },
      });
    } else {
      const result = await runStep({
        cwd,
        command: mutationCommand,
        read: "out",
        env: { AIDLC_CHANGED_FILES: [...changed.keys()].join("\n") },
        ...timeout,
      });
      let survivors: SurvivingMutant[] | null = null;
      if (result.content !== null) {
        try {
          survivors = parseMutationReport(result.content).filter((item) =>
            changed.has(item.file.replace(/^\.\//, "")),
          );
        } catch {
          survivors = null;
        }
      }
      if (survivors === null) {
        steps.push({
          name: "mutation",
          status: "fail",
          command: mutationCommand,
          exit_status: result.exitStatus,
          detail: {
            timed_out: result.timedOut,
            output_tail: result.outputTail,
          },
        });
        fail();
        return;
      }
      mutation = { mode: config.mutation.mode, surviving: survivors };
      const gate = config.mutation.mode === "gate";
      if (survivors.length > 0 && !gate) {
        advisory = survivors.map((item) => ({
          role: "gate" as const,
          category: "surviving-mutant" as const,
          file: item.file,
          line: item.line,
          mutator: item.mutator,
        }));
      }
      const status =
        survivors.length === 0 ? "pass" : gate ? "fail" : "advisory";
      steps.push({ name: "mutation", status, command: mutationCommand });
      if (status === "fail") {
        fail();
        return;
      }
    }

    const files = await listWorktreeFiles(cwd, [
      ...profile.production_globs,
      ...profile.test_globs,
    ]);
    reviewedTree = await reviewedTreeOf(cwd, options.baseCommit);
    scope = {
      production_globs: [...profile.production_globs],
      test_globs: [...profile.test_globs],
      files,
    };
  };

  await run();
  for (const name of STEP_ORDER) {
    if (!steps.some((step) => step.name === name)) {
      steps.push({
        name,
        status: "skipped",
        detail: { reason: "not run after failure" },
      });
    }
  }
  steps.sort((a, b) => STEP_ORDER.indexOf(a.name) - STEP_ORDER.indexOf(b.name));

  const report: GateReport = {
    schema: "aidlc-gate-report/v1",
    gate: "green",
    bolt: options.bolt,
    round: options.round,
    attempt: options.attempt,
    created: (options.now ?? (() => new Date()))().toISOString(),
    ok: exitCode === GATE_EXIT.PASS,
    exit_code: exitCode,
    profile: config.profile,
    steps,
    ...(problems.length > 0 ? { problems: [...problems].sort() } : {}),
    ...(failing === undefined ? {} : { failing_tests: failing }),
    ...(flaky === undefined ? {} : { flaky_tests: flaky }),
    ...(unreported === undefined ? {} : { unreported_tests: unreported }),
    ...(tamper === undefined ? {} : { tamper }),
    ...(coverage === undefined ? {} : { coverage }),
    ...(mutation === undefined ? {} : { mutation }),
    ...(advisory === undefined ? {} : { advisory_findings: advisory }),
    ...(signals.length > 0 ? { signals } : {}),
    lock_epoch: options.lock.epoch,
    ...(scope === undefined ? {} : { scope }),
    reviewed_tree: reviewedTree,
  };
  const dir = isAbsolute(options.gatesDir)
    ? options.gatesDir
    : join(cwd, options.gatesDir);
  const reportPath = await writeGateReport(dir, report);
  return { exitCode, report, reportPath };
}
