// EN: Red gate (design 4.5 step 3, 4.12).
// RU: Красные ворота (п. 4.5, шаг 3, и п. 4.12 дизайна).
import { readFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { GATE_EXIT } from "../../shared/exit-codes.js";
import { classifyTests, type PlannedTest } from "./classify.js";
import { preflightTools } from "./config.js";
import { writeGateReport } from "./gate-report.js";
import { extractPlanCriteria } from "./plan-criteria.js";
import { runTestCommand } from "./run-tests.js";
import { selectionFor } from "./select.js";
import {
  extensionTests,
  extractTraceability,
  plannedTests,
  TraceabilityError,
  type Traceability,
} from "./traceability.js";
import type {
  Classification,
  EffectiveConfig,
  GateOutcome,
  GateReport,
} from "./types.js";

export interface RedGateOptions {
  readonly cwd: string;
  readonly bolt: string;
  readonly round: number;
  readonly attempt: number;
  readonly config: EffectiveConfig;
  /** EN: Relative to `cwd` or absolute. RU: Относительно `cwd` или абсолютный. */
  readonly testPlanPath: string;
  /** EN: Directory of `red-<round>-<attempt>.json`, relative to `cwd` or absolute. RU: Каталог `red-<round>-<attempt>.json`, относительно `cwd` или абсолютный. */
  readonly gatesDir: string;
  readonly findings?: boolean;
  /** EN: Only extensions of this lock epoch (findings mode). RU: Только расширения этой эпохи блокировки (режим замечаний). */
  readonly epoch?: number;
  readonly expectedCriteria?: readonly string[];
  /**
   * EN: `vc-01-plan.md`, relative to `cwd` or absolute: its criteria are expected in the traceability block. A missing file
   * EN: adds no expectation; a file without criteria is a problem.
   * RU: `vc-01-plan.md`, относительно `cwd` или абсолютный: его критерии ожидаются в блоке трассировки. Отсутствие файла
   * RU: не добавляет ожиданий; файл без критериев - проблема.
   */
  readonly criteriaPlanPath?: string;
  readonly timeoutMs?: number;
  readonly now?: () => Date;
}

function resolvePath(cwd: string, path: string): string {
  return isAbsolute(path) ? path : join(cwd, path);
}

function mappingProblems(
  traceability: Traceability,
  expected: readonly string[] | undefined,
): string[] {
  const problems: string[] = [];
  for (const [ref, entry] of Object.entries(traceability.criteria)) {
    const hasProperty = traceability.properties.some(
      (property) => property.ref === ref,
    );
    if (
      entry.tests.length === 0 &&
      entry.manual === undefined &&
      !hasProperty
    ) {
      problems.push(`criterion ${ref} has no test and is not marked manual`);
    }
  }
  for (const ref of expected ?? []) {
    const covered =
      ref in traceability.criteria ||
      traceability.properties.some((property) => property.ref === ref);
    if (!covered) {
      problems.push(`criterion ${ref} is not in the traceability block`);
    }
  }
  return problems;
}

/**
 * EN: Runs the planned (or finding-linked) tests and requires each to fail for an accepted reason.
 * EN: Plan or run problems produce a failing report (exit 3); a command that cannot start throws a configuration error.
 * RU: Запускает запланированные (или связанные с замечаниями) тесты и требует, чтобы каждый падал по допустимой причине.
 * RU: Проблемы плана или запуска дают отчет с отказом (код 3); команда, не способная запуститься, вызывает ошибку конфигурации.
 */
export async function runRedGate(
  options: RedGateOptions,
): Promise<GateOutcome> {
  const { config, cwd } = options;
  const profile = config.profile_config;
  const findingsMode = options.findings === true;
  const problems: string[] = [];
  let planned: PlannedTest[] = [];
  const steps: GateReport["steps"][number][] = [];
  let classifications: Classification[] = [];
  let command: readonly string[] | undefined;

  const planPath = resolvePath(cwd, options.testPlanPath);
  let traceability: Traceability | null = null;
  try {
    traceability = extractTraceability(await readFile(planPath, "utf8"));
  } catch (error) {
    problems.push(
      error instanceof TraceabilityError
        ? error.message
        : `cannot read test plan ${options.testPlanPath}`,
    );
  }
  if (traceability !== null) {
    if (findingsMode) {
      planned = extensionTests(traceability, options.epoch).map((item) => ({
        id: item.id,
        criteria: [],
        finding: item.finding,
      }));
      if (planned.length === 0) {
        problems.push(
          "the test plan lists no finding-linked tests for this epoch",
        );
      }
    } else {
      planned = plannedTests(traceability);
      const expected = [...(options.expectedCriteria ?? [])];
      if (options.criteriaPlanPath !== undefined) {
        const text = await readFile(
          resolvePath(cwd, options.criteriaPlanPath),
          "utf8",
        ).catch(() => undefined);
        if (text !== undefined) {
          const listed = extractPlanCriteria(text);
          if (listed.length === 0) {
            problems.push(
              `${options.criteriaPlanPath} lists no criteria under "## Criteria"`,
            );
          }
          expected.push(...listed);
        }
      }
      problems.push(...mappingProblems(traceability, expected));
      if (planned.length === 0) {
        problems.push("the test plan lists no planned tests");
      }
    }
  }
  steps.push({
    name: "traceability",
    status: traceability !== null && problems.length === 0 ? "pass" : "fail",
  });

  if (planned.length > 0) {
    const selected = profile.commands.test_selected;
    command = selected ?? profile.commands.test ?? undefined;
    preflightTools(config, [selected === null ? "test" : "test_selected"]);
    const selection = selectionFor(
      profile.report_format,
      planned.map((item) => item.id),
    );
    const run = await runTestCommand({
      cwd,
      config,
      command: command ?? [],
      ...(selected === null
        ? {}
        : { regex: selection.regex, packages: selection.packages }),
      ...(options.timeoutMs === undefined
        ? {}
        : { timeoutMs: options.timeoutMs }),
    });
    if (run.report !== null) {
      classifications = classifyTests(planned, run.report, profile.sentinel);
    } else {
      const reason = run.timedOut ? "timeout" : "missing";
      classifications = planned.map((item) => ({
        test: item.id,
        class: reason,
        accepted: false,
        message: run.problem ?? "",
        criteria: item.criteria,
        finding: item.finding ?? null,
      }));
      if (!run.timedOut && run.problem !== null) {
        problems.push(run.problem);
      }
    }
    steps.push({
      name: "tests",
      status: "pass",
      command: command ?? [],
      exit_status: run.exitStatus,
    });
  }

  const notReproduced: string[] = [];
  let failing: string[];
  if (findingsMode) {
    const findings = [
      ...new Set(classifications.map((item) => item.finding ?? "")),
    ].filter((finding) => finding !== "");
    for (const finding of findings.sort()) {
      const own = classifications.filter((item) => item.finding === finding);
      if (own.every((item) => item.class === "passed")) {
        notReproduced.push(finding);
      }
    }
    failing = classifications
      .filter((item) => !item.accepted && item.class !== "passed")
      .map((item) => item.test);
  } else {
    failing = classifications
      .filter((item) => !item.accepted)
      .map((item) => item.test);
  }
  const ok = problems.length === 0 && failing.length === 0;
  const testsStep = steps.find((step) => step.name === "tests");
  if (testsStep !== undefined) {
    steps[steps.indexOf(testsStep)] = {
      ...testsStep,
      status: failing.length === 0 ? "pass" : "fail",
    };
  }
  const report: GateReport = {
    schema: "aidlc-gate-report/v1",
    gate: "red",
    bolt: options.bolt,
    round: options.round,
    attempt: options.attempt,
    created: (options.now ?? (() => new Date()))().toISOString(),
    ok,
    exit_code: ok ? GATE_EXIT.PASS : GATE_EXIT.FAIL,
    profile: config.profile,
    mode: findingsMode ? "findings" : "planned",
    steps,
    classifications,
    problems: [...problems].sort(),
    failing_tests: failing,
    ...(findingsMode ? { not_reproduced: notReproduced } : {}),
    reviewed_tree: null,
  };
  const reportPath = await writeGateReport(
    resolvePath(cwd, options.gatesDir),
    report,
  );
  return { exitCode: report.exit_code, report, reportPath };
}
