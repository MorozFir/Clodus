// EN: Green gate (design 4.14).
// RU: Зеленые ворота (п. 4.14 дизайна).
import { readFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { GATE_EXIT } from "../../shared/exit-codes.js";
import { hashObject, revParse, showFileAt } from "../../shared/git.js";
import { analyzeChangedLines, readLines } from "./changed-lines.js";
import { classifyTests } from "./classify.js";
import { computeChangedCoverage, type CoverageData } from "./coverage.js";
import { preflightTools } from "./config.js";
import { writeGateReport } from "./gate-report.js";
import { checkTamper, findSpecialCasing, findTestFileSignals } from "./lock.js";
import { parseGoCoverprofile } from "./parse-go-coverprofile.js";
import { parseLcov } from "./parse-lcov.js";
import { parseMutationReport } from "./parse-mutation.js";
import { runStep } from "./run-step.js";
import { runTestCommand } from "./run-tests.js";
import { selectionFor } from "./select.js";
import type { ParsedTestReport } from "./test-report.js";
import type {
  CommandName,
  CoverageSummary,
  EffectiveConfig,
  GateOutcome,
  GateReport,
  GateStep,
  GateSignal,
  SurvivingMutant,
  TamperResult,
  TestLock,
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

async function changedLockedTests(
  options: GreenGateOptions,
): Promise<string[]> {
  const ids: string[] = [];
  for (const [path, entry] of Object.entries(options.lock.files)) {
    if (entry.tests.length === 0) {
      continue;
    }
    const baseBlob = await revParse(
      options.cwd,
      `${options.baseCommit}:${path}`,
    ).catch(() => "");
    const current = await hashObject(
      options.cwd,
      await readFile(join(options.cwd, path)),
    );
    if (baseBlob !== current) {
      ids.push(...entry.tests.map((name) => `${path}::${name}`));
    }
  }
  return ids;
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

    const ids = await changedLockedTests(options);
    if (ids.length === 0) {
      steps.push({
        name: "stability",
        status: "n/a",
        detail: { reason: "no new or changed tests" },
      });
    } else {
      const selected = profile.commands.test_selected;
      const selection = selectionFor(profile.report_format, ids);
      const flakyIds = new Set<string>();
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
          ids.forEach((id) => flakyIds.add(id));
        } else {
          for (const item of classifyTests(
            ids.map((id) => ({ id, criteria: [] })),
            rerun.report,
            profile.sentinel,
          )) {
            if (item.class !== "passed") {
              flakyIds.add(item.test);
            }
          }
        }
      }
      flaky = [...flakyIds].sort();
      steps.push({
        name: "stability",
        status: flaky.length === 0 ? "pass" : "fail",
        detail: { runs: config.thresholds.stability_runs, tests: ids.length },
      });
      if (flaky.length > 0) {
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
          detail: {
            timed_out: result.timedOut,
            output_tail: result.outputTail,
          },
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
