// EN: Cost and quality report over run records (decisions D9, D11, D12).
// RU: Отчет о стоимости и качестве по записям запусков (решения D9, D11, D12).
import type { Tier } from "../config/scales.js";
import type { ProjectRules } from "../config/types.js";
import type { Executor, RunRecord } from "../runs/types.js";

// EN: Sentinel of a stub body; the implementation replaces the stub.
// RU: Сигнальная ошибка тела-заглушки; реализация заменяет заглушку.
class NotImplementedError extends Error {
  constructor(what: string) {
    super(`${what} is not implemented`);
    this.name = "NotImplementedError";
  }
}

// EN: Quality signals of one bolt from its `verification/` files; `available` is false without that directory.
// EN: `findings_by_status` counts ledger findings by `status` (OPEN, FIXED, REFUTED, ACCEPTED).
// RU: Сигналы качества одного болта по файлам `verification/`; `available` равно false без этого каталога.
// RU: `findings_by_status` считает замечания журнала по `status` (OPEN, FIXED, REFUTED, ACCEPTED).
export interface QualitySignals {
  readonly available: boolean;
  readonly bolt: string;
  readonly confirmed_findings: number;
  readonly escalations: number;
  readonly findings_by_status: Readonly<Record<string, number>>;
  readonly gates: {
    readonly green: { readonly failed: number; readonly passed: number };
    readonly red: { readonly failed: number; readonly passed: number };
  };
  readonly rounds: number | null;
}

// EN: One row of a cost table; `cost_usd` is null when any run of the row has an unknown price.
// RU: Одна строка таблицы стоимости; `cost_usd` равно null, если цена любого запуска строки неизвестна.
export interface CostRow {
  readonly cost_usd: number | null;
  readonly input_tokens: number;
  readonly key: string;
  readonly output_tokens: number;
  readonly runs: number;
}

export interface UsageUnknownRow {
  readonly executor: Executor;
  readonly stage: string;
  readonly ts: string;
}

// EN: Repricing at the baseline model; `percent` is the difference as a percentage of the baseline cost.
// RU: Пересчет по базовой модели; `percent` - разность в процентах от базовой стоимости.
export interface BaselineResult {
  readonly actual_usd: number | null;
  readonly baseline_usd: number | null;
  readonly difference_usd: number | null;
  readonly model: string | null;
  readonly percent: number | null;
  readonly tier: Tier;
}

export interface ReportTotals {
  readonly cost_usd: number;
  readonly input_tokens: number;
  readonly output_tokens: number;
  readonly price_unknown: number;
  readonly runs: number;
}

// EN: Keys are sorted at every level (the `--json` form).
// RU: Ключи отсортированы на каждом уровне (форма `--json`).
export interface Report {
  readonly baseline: BaselineResult | null;
  readonly by_model: CostRow[];
  readonly by_stage: CostRow[];
  readonly by_tier: CostRow[];
  readonly quality: QualitySignals[];
  readonly totals: ReportTotals;
  readonly usage_unknown: UsageUnknownRow[];
}

export interface ReportInput {
  readonly records: readonly RunRecord[];
  readonly prices: ProjectRules["prices"];
  readonly baseline?: { readonly tier: Tier; readonly model: string | null };
  readonly signals: readonly QualitySignals[];
}

/**
 * EN: Cost of a record in USD from its tokens and the price of the observed (else assigned) model; null when unknown.
 * RU: Стоимость записи в USD по токенам и цене наблюдаемой (иначе назначенной) модели; null, если неизвестна.
 */
export function priceOf(
  record: RunRecord,
  prices: ProjectRules["prices"],
): number | null {
  throw new NotImplementedError(
    `priceOf/${record.stage}/${String(Object.keys(prices).length)}`,
  );
}

/**
 * EN: Cost tables, totals, unknown usage, baseline repricing and the quality signals of the records.
 * RU: Таблицы стоимости, итоги, неизвестный расход, пересчет по базовой модели и сигналы качества записей.
 */
export function buildReport(input: ReportInput): Report {
  throw new NotImplementedError(
    `buildReport/${String(input.records.length)}/${String(input.signals.length)}`,
  );
}

/**
 * EN: Quality signals of a bolt from `<boltDir>/verification`: gate reports, state and ledger.
 * RU: Сигналы качества болта по `<boltDir>/verification`: отчеты ворот, состояние и журнал.
 */
export function readQualitySignals(
  boltDir: string,
  bolt: string,
): QualitySignals {
  throw new NotImplementedError(`readQualitySignals/${boltDir}/${bolt}`);
}

/**
 * EN: Text form of the report.
 * RU: Текстовая форма отчета.
 */
export function renderReport(report: Report): string {
  throw new NotImplementedError(`renderReport/${String(report.totals.runs)}`);
}
