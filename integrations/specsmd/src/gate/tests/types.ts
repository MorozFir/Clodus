// EN: Shared types of the test gates (design sections 4.12-4.15).
// RU: Общие типы тестовых ворот (разделы 4.12-4.15 дизайна).
import type {
  CustomVerifier,
  VerifierSelection,
} from "../verifiers/registry.js";

export const COMMAND_NAMES = [
  "build",
  "typecheck",
  "lint",
  "test",
  "test_selected",
  "coverage",
  "mutation",
  "list",
] as const;
export type CommandName = (typeof COMMAND_NAMES)[number];

export type ReportFormat = "go-test-json" | "vitest-json";
export type CoverageFormat = "go-coverprofile" | "lcov";
export type MutationFormat = "mutation-testing-json";
export type MutationMode = "off" | "advisory" | "gate";

/** EN: An argument array; commands never go through a shell. RU: Массив аргументов; команды не проходят через оболочку. */
export type Command = readonly string[];

export interface ProfileConfig {
  readonly detect: readonly string[];
  readonly production_globs: readonly string[];
  readonly test_globs: readonly string[];
  /**
   * EN: Profile commands; `list` (test names without running tests) is optional and absent means `null`.
   * RU: Команды профиля; `list` (имена тестов без запуска) необязательна, отсутствие означает `null`.
   */
  readonly commands: Readonly<
    Record<Exclude<CommandName, "list">, Command | null>
  > &
    Readonly<Partial<Record<"list", Command | null>>>;
  readonly report_format: ReportFormat;
  readonly coverage_format: CoverageFormat;
  readonly mutation_format: MutationFormat;
  readonly sentinel: string;
  /** EN: Literal substrings counted as assertions. RU: Литеральные подстроки, считаемые утверждениями. */
  readonly assertion_patterns: readonly string[];
  /** EN: Literal substrings counted as skip markers. RU: Литеральные подстроки, считаемые маркерами пропуска. */
  readonly skip_patterns: readonly string[];
}

export interface Thresholds {
  readonly changed_line_coverage: number;
  readonly changed_branch_coverage: number;
  readonly stability_runs: number;
}

/** EN: Attempt and refuter limits shared by both loop rules. RU: Лимиты попыток и рефьютеров, общие для обоих правил цикла. */
export interface LoopAttemptLimits {
  readonly max_red_attempts: number;
  readonly max_green_attempts: number;
  readonly max_fix_attempts: number;
  readonly max_parallel_refuters: number;
  readonly refuter_votes: {
    readonly default: number;
    readonly security_high: number;
  };
}

/**
 * EN: Version marker of the single review round in the loop of a snapshot; set by the gate, never a user key.
 * RU: Маркер версии единственного раунда проверки в цикле снимка; задается воротами, не является ключом пользователя.
 */
export const SINGLE_ROUND_RULE_VERSION = 2;

/**
 * EN: `loop` of `memory-bank/verification.yaml` and of the `verification:` override: one review round per bolt, at
 * EN: most `max_fix_passes` fix passes after a CP-C `fix` decision.
 * RU: `loop` из `memory-bank/verification.yaml` и из переопределения `verification:`: один раунд проверки на болт, не
 * RU: более `max_fix_passes` проходов исправлений после решения `fix` на CP-C.
 */
export interface ProjectLoopLimits extends LoopAttemptLimits {
  readonly max_fix_passes: number;
}

/**
 * EN: Loop of a snapshot written with the single review round (`rule_version: 2`).
 * RU: Цикл снимка, записанного с единственным раундом проверки (`rule_version: 2`).
 */
export interface SingleRoundLoop extends ProjectLoopLimits {
  readonly rule_version: typeof SINGLE_ROUND_RULE_VERSION;
  readonly max_rounds?: never;
  readonly max_extra_rounds?: never;
}

/**
 * EN: Loop of a snapshot written before the single review round: no `rule_version`, the round limits of the old loop.
 * RU: Цикл снимка, записанного до единственного раунда проверки: без `rule_version`, с лимитами раундов прежнего цикла.
 */
export interface LegacyLoop extends LoopAttemptLimits {
  readonly rule_version?: never;
  readonly max_fix_passes?: never;
  readonly max_rounds: number;
  readonly max_extra_rounds: number;
}

/** EN: Loop of an effective config; `rule_version` selects the rule. RU: Цикл эффективной конфигурации; `rule_version` выбирает правило. */
export type EffectiveLoop = SingleRoundLoop | LegacyLoop;

export interface BlockingConfig {
  readonly severities: readonly string[];
  readonly min_confidence: number;
}

export interface ExclusionRule {
  readonly id: string;
  readonly role?: string;
  readonly category?: string;
  readonly claim?: string;
}

/** EN: `memory-bank/verification.yaml` after validation and defaults. RU: `memory-bank/verification.yaml` после проверки и подстановки значений по умолчанию. */
export interface VerificationConfig {
  readonly schema: "aidlc-verification/v1";
  readonly default_profile?: string;
  readonly profiles: Readonly<Record<string, ProfileConfig>>;
  readonly thresholds: Thresholds;
  readonly mutation: { readonly mode: MutationMode };
  readonly loop: ProjectLoopLimits;
  readonly blocking: BlockingConfig;
  readonly checkpoints: { readonly implement: "auto" | "human" };
  readonly exclusions: readonly ExclusionRule[];
  // EN: Custom verifier roles of the registry; the built-in roles are implicit.
  // RU: Пользовательские роли верификаторов реестра; встроенные роли подразумеваются.
  readonly verifiers: readonly CustomVerifier[];
  // EN: Suggested selection at bolt planning, never applied to a bolt (default: the three built-in roles).
  // RU: Предлагаемый выбор при планировании болта, не применяется к болту (по умолчанию три встроенные роли).
  readonly default_roles: readonly string[];
  // EN: Roles every selection must contain (default: `security`).
  // RU: Роли, которые должен содержать каждый выбор (по умолчанию `security`).
  readonly required_roles: readonly string[];
}

/** EN: Project config merged with bolt overrides, one resolved profile; the value snapshotted in `state.json`. RU: Конфигурация проекта, объединенная с переопределениями болта, один выбранный профиль; значение, сохраняемое в `state.json`. */
export interface EffectiveConfig {
  readonly schema: "aidlc-verification/v1";
  readonly profile: string;
  readonly profile_config: ProfileConfig;
  readonly thresholds: Thresholds;
  readonly mutation: { readonly mode: MutationMode };
  readonly loop: EffectiveLoop;
  readonly blocking: BlockingConfig;
  readonly checkpoints: { readonly implement: "auto" | "human" };
  readonly exclusions: readonly ExclusionRule[];
  readonly stub_files: readonly string[];
  // EN: Verifier roles of the bolt snapshotted at `init`; absent in a snapshot written before the registry (then the
  // EN: three built-in roles).
  // RU: Роли верификаторов болта, зафиксированные при `init`; отсутствуют в снимке, записанном до реестра (тогда три
  // RU: встроенные роли).
  readonly verifiers?: VerifierSelection;
}

export const FAILURE_CLASSES = [
  "assertion",
  "not-implemented",
  "passed",
  "build",
  "import",
  "panic",
  "timeout",
  "missing",
] as const;
export type FailureClass = (typeof FAILURE_CLASSES)[number];

/** EN: Classes that prove a test fails for the right reason. RU: Классы, подтверждающие, что тест падает по правильной причине. */
export const ACCEPTED_RED_CLASSES: readonly FailureClass[] = [
  "assertion",
  "not-implemented",
];

/** EN: Where the locked test names come from. RU: Откуда взяты имена тестов в блокировке. */
export type NamesSource = "runner" | "scan";

export interface LockedFile {
  readonly sha256: string;
  readonly tests: readonly string[];
  readonly assertions: number;
  readonly skip_markers: number;
  /** EN: Absent in locks written before the runner-listed names. RU: Отсутствует в блокировках, записанных до имен из списка средства запуска. */
  readonly names_source?: NamesSource;
  readonly unresolved_titles?: number;
}

export interface LockAmendment {
  readonly epoch: number;
  readonly kind: "extension" | "amendment" | "upstream";
  readonly findings?: readonly string[];
  readonly conflict?: string;
  readonly ref?: string;
  readonly commit?: string;
  readonly approved_by?: string;
  readonly files: readonly string[];
  readonly source_transitions?: readonly {
    readonly file: string;
    readonly from: NamesSource;
    readonly to: NamesSource;
  }[];
  readonly unchanged_name_changes?: readonly string[];
}

/** EN: `verification/test-lock.json` (`aidlc-test-lock/v1`). RU: `verification/test-lock.json` (`aidlc-test-lock/v1`). */
export interface TestLock {
  readonly schema: "aidlc-test-lock/v1";
  readonly bolt: string;
  readonly epoch: number;
  readonly created: string;
  readonly test_globs: readonly string[];
  readonly files: Readonly<Record<string, LockedFile>>;
  readonly amendments: readonly LockAmendment[];
}

export type StepStatus = "pass" | "fail" | "skipped" | "n/a" | "advisory";

export interface GateStep {
  readonly name: string;
  readonly status: StepStatus;
  readonly command?: readonly string[];
  readonly exit_status?: number | null;
  readonly duration_ms?: number;
  readonly detail?: Readonly<Record<string, unknown>>;
}

export interface Classification {
  readonly test: string;
  readonly class: FailureClass;
  readonly accepted: boolean;
  readonly message: string;
  readonly criteria: readonly string[];
  readonly finding: string | null;
}

export interface CoverageRatio {
  readonly covered: number;
  readonly total: number;
  readonly ratio: number | null;
  readonly threshold: number;
  readonly status: "pass" | "fail" | "n/a";
}

export interface CoverageSummary {
  readonly changed_line: CoverageRatio;
  readonly changed_branch: CoverageRatio | null;
  readonly files: readonly {
    readonly file: string;
    readonly covered: number;
    readonly total: number;
  }[];
  readonly uncovered_files: readonly string[];
  readonly notes: readonly string[];
}

export interface SpecialCasingSignal {
  readonly kind: "special-casing";
  readonly literal: string;
  readonly test_file: string;
  readonly production_file: string;
}

export interface CatchAllSignal {
  readonly kind: "catch-all-handler";
  readonly test_file: string;
  readonly before: number;
  readonly after: number;
}

export interface WidenedToleranceSignal {
  readonly kind: "widened-tolerance";
  readonly test_file: string;
  readonly before: number;
  readonly after: number;
}

/** EN: Heuristic signals for the functional verifier; never a failure. RU: Эвристические сигналы для функционального верификатора; никогда не отказ. */
export type GateSignal =
  SpecialCasingSignal | CatchAllSignal | WidenedToleranceSignal;

export interface SurvivingMutant {
  readonly file: string;
  readonly line: number;
  readonly mutator: string;
  readonly status: string;
}

export interface TamperResult {
  readonly ok: boolean;
  readonly modified: readonly string[];
  readonly added: readonly string[];
  readonly removed: readonly string[];
}

/** EN: A locked test that no stability rerun reports. RU: Зафиксированный тест, который не попал ни в один отчет повторных запусков. */
export interface UnreportedTest {
  readonly test: string;
  readonly reason: "not-in-report";
  readonly names_source: NamesSource;
}

/** EN: `gates/<gate>-<round>-<attempt>.json` (`aidlc-gate-report/v1`). RU: `gates/<gate>-<round>-<attempt>.json` (`aidlc-gate-report/v1`). */
export interface GateReport {
  readonly schema: "aidlc-gate-report/v1";
  readonly gate: "red" | "green";
  readonly bolt: string;
  readonly round: number;
  readonly attempt: number;
  readonly created: string;
  readonly ok: boolean;
  readonly exit_code: number;
  readonly profile: string;
  readonly mode?: "planned" | "findings";
  readonly steps: readonly GateStep[];
  readonly classifications?: readonly Classification[];
  readonly problems?: readonly string[];
  readonly not_reproduced?: readonly string[];
  readonly failing_tests?: readonly string[];
  readonly flaky_tests?: readonly string[];
  readonly unreported_tests?: readonly UnreportedTest[];
  readonly tamper?: TamperResult;
  readonly coverage?: CoverageSummary;
  readonly mutation?: {
    readonly mode: MutationMode;
    readonly surviving: readonly SurvivingMutant[];
  };
  readonly advisory_findings?: readonly {
    readonly role: "gate";
    readonly category: "surviving-mutant";
    readonly file: string;
    readonly line: number;
    readonly mutator: string;
  }[];
  readonly signals?: readonly GateSignal[];
  readonly lock_epoch?: number;
  // EN: Files that match the production and test globs; the reviewed tree itself covers the whole work tree.
  // RU: Файлы, подходящие под production- и test-шаблоны; само проверенное дерево охватывает весь рабочий каталог.
  readonly scope?: {
    readonly production_globs: readonly string[];
    readonly test_globs: readonly string[];
    readonly files: readonly string[];
  };
  readonly reviewed_tree: string | null;
}

export interface GateOutcome {
  readonly exitCode: number;
  readonly report: GateReport;
  readonly reportPath: string;
}
