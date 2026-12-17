// EN: Cost and quality report over run records (decisions D9, D11, D12).
// RU: Отчет о стоимости и качестве по записям запусков (решения D9, D11, D12).
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import type { Tier } from "../config/scales.js";
import type { ProjectRules } from "../config/types.js";
import type { Executor, RunRecord } from "../runs/types.js";
import {
  fallbackSource,
  cacheFigures,
  cacheWrites,
  modelsMatch,
  totalInputTokens,
} from "../runs/usage.js";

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
  readonly cache_hit_rate: number | null;
  readonly cache_creation_5m_input_tokens: number;
  readonly cache_creation_1h_input_tokens: number;
  readonly cache_creation_unknown_input_tokens: number | null;
  readonly cache_creation_input_tokens: number;
  readonly cache_read_input_tokens: number;
  readonly cost_usd: number | null;
  readonly input_tokens: number;
  readonly key: string;
  readonly output_tokens: number;
  readonly runs: number;
}

// EN: One row of the free usage table: runs of a client and model, how many completed, how many were fallback runs of
// EN: a failed free run, and (for `opencode`) how many runs of this model fell back to the main client.
// RU: Одна строка таблицы бесплатного использования: запуски клиента и модели, сколько завершено, сколько было
// RU: запусками-фолбэками неудавшегося бесплатного запуска и (для `opencode`) сколько запусков этой модели перешло на
// RU: основной клиент.
export interface FreeUsageRow {
  readonly client: string;
  readonly fallback_runs: number;
  readonly fell_back: number;
  readonly model: string;
  readonly runs: number;
  readonly successful: number;
}

// EN: `available` is false when the run records are not written (`audit_log: off`); the rows are then empty.
// RU: `available` равно false, когда записи запусков не пишутся (`audit_log: off`); строки тогда пусты.
export interface FreeUsage {
  readonly available: boolean;
  readonly rows: FreeUsageRow[];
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
  readonly free_usage: FreeUsage;
  readonly quality: QualitySignals[];
  readonly totals: ReportTotals;
  readonly usage_unknown: UsageUnknownRow[];
}

export interface ReportInput {
  readonly records: readonly RunRecord[];
  readonly prices: ProjectRules["prices"];
  readonly baseline?: { readonly tier: Tier; readonly model: string | null };
  readonly signals: readonly QualitySignals[];
  // EN: False when `audit_log` is off (default true).
  // RU: False, когда `audit_log` выключен (по умолчанию true).
  readonly auditLog?: boolean;
}

// EN: Cache write and cache read prices as multiples of the input price.
// RU: Цены записи и чтения кэша как кратные цены входных токенов.
const CACHE_WRITE_FACTOR = 1.25;
const CACHE_READ_FACTOR = 0.1;

/**
 * EN: Cost in USD of tokens at the price of `model`; null when a figure or the price is unknown.
 * RU: Стоимость токенов в USD по цене `model`; null, если неизвестна величина или цена.
 */
export function costAt(
  model: string | null,
  usage: RunRecord["usage"],
  prices: ProjectRules["prices"],
): number | null {
  if (
    model === null ||
    usage.input_tokens === null ||
    usage.output_tokens === null ||
    !Object.hasOwn(prices, model)
  ) {
    return null;
  }
  const price = prices[model];
  if (price === undefined) {
    return null;
  }
  const cache = cacheFigures(usage);
  return (
    (usage.input_tokens / 1e6) * price.input +
    ((cacheWrites(usage).five * CACHE_WRITE_FACTOR +
      cacheWrites(usage).hour * 2 +
      cacheWrites(usage).unknown * CACHE_WRITE_FACTOR) /
      1e6) *
      price.input +
    ((cache.read ?? 0) / 1e6) * price.input * CACHE_READ_FACTOR +
    (usage.output_tokens / 1e6) * price.output
  );
}

/**
 * EN: Cost of a record in USD from its tokens and the price of the observed model, else of the assigned model
 * EN: when it matches the observed one; null when unknown.
 * RU: Стоимость записи в USD по токенам и цене наблюдаемой модели, иначе назначенной, если она совпадает с
 * RU: наблюдаемой; null, если неизвестна.
 */
export function priceOf(
  record: RunRecord,
  prices: ProjectRules["prices"],
): number | null {
  const { observed_model: observed, model } = record;
  if (observed === null) {
    return costAt(model, record.usage, prices);
  }
  if (Object.hasOwn(prices, observed)) {
    return costAt(observed, record.usage, prices);
  }
  return model !== null && modelsMatch(model, observed)
    ? costAt(model, record.usage, prices)
    : null;
}

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

const hasUsage = (record: RunRecord): boolean =>
  record.usage.input_tokens !== null && record.usage.output_tokens !== null;

// EN: Sum of costs; null when any cost is unknown.
// RU: Сумма стоимостей; null, если любая стоимость неизвестна.
function sumCosts(costs: readonly (number | null)[]): number | null {
  let total = 0;
  for (const cost of costs) {
    if (cost === null) {
      return null;
    }
    total += cost;
  }
  return total;
}

// EN: Groups the records by a key into rows sorted by key.
// RU: Группирует записи по ключу в строки, отсортированные по ключу.
function hitRate(records: readonly RunRecord[]): number | null {
  const total = records.reduce(
    (sum, record) => sum + totalInputTokens(record.usage),
    0,
  );
  return total === 0 ||
    records.some(
      (record) =>
        cacheFigures(record.usage).read === null ||
        cacheFigures(record.usage).creation === null,
    )
    ? null
    : records.reduce(
        (sum, record) => sum + (cacheFigures(record.usage).read ?? 0),
        0,
      ) / total;
}

function costRows(
  records: readonly RunRecord[],
  prices: ProjectRules["prices"],
  keyOf: (record: RunRecord) => string,
): CostRow[] {
  const groups = new Map<string, RunRecord[]>();
  for (const record of records) {
    const key = keyOf(record);
    groups.set(key, [...(groups.get(key) ?? []), record]);
  }
  return [...groups]
    .sort(([a], [b]) => compare(a, b))
    .map(([key, group]) => ({
      cost_usd: sumCosts(group.map((record) => priceOf(record, prices))),
      cache_hit_rate: hitRate(group),
      cache_creation_5m_input_tokens: group.reduce(
        (sum, record) => sum + cacheWrites(record.usage).five,
        0,
      ),
      cache_creation_1h_input_tokens: group.reduce(
        (sum, record) => sum + cacheWrites(record.usage).hour,
        0,
      ),
      cache_creation_unknown_input_tokens: group.some(
        (record) => cacheFigures(record.usage).creation === null,
      )
        ? null
        : group.reduce(
            (sum, record) => sum + cacheWrites(record.usage).unknown,
            0,
          ),
      cache_creation_input_tokens: group.reduce(
        (sum, record) => sum + (cacheFigures(record.usage).creation ?? 0),
        0,
      ),
      cache_read_input_tokens: group.reduce(
        (sum, record) => sum + (cacheFigures(record.usage).read ?? 0),
        0,
      ),
      input_tokens: group.reduce(
        (sum, record) => sum + totalInputTokens(record.usage),
        0,
      ),
      key,
      output_tokens: group.reduce(
        (sum, record) => sum + (record.usage.output_tokens ?? 0),
        0,
      ),
      runs: group.length,
    }));
}

function baselineOf(
  records: readonly RunRecord[],
  prices: ProjectRules["prices"],
  baseline: NonNullable<ReportInput["baseline"]>,
): BaselineResult {
  const priced = records.filter((record) => priceOf(record, prices) !== null);
  const actual = sumCosts(priced.map((record) => priceOf(record, prices))) ?? 0;
  const repriced = sumCosts(
    priced.map((record) => costAt(baseline.model, record.usage, prices)),
  );
  const difference = repriced === null ? null : actual - repriced;
  return {
    actual_usd: actual,
    baseline_usd: repriced,
    difference_usd: difference,
    model: baseline.model,
    percent:
      difference === null || repriced === 0 || repriced === null
        ? null
        : (difference / repriced) * 100,
    tier: baseline.tier,
  };
}

/**
 * EN: Runs grouped by client and model; unknown client or model is `-`. Rows are sorted by client, then model.
 * RU: Запуски, сгруппированные по клиенту и модели; неизвестные клиент или модель - `-`. Строки по клиенту, затем модели.
 */
export function buildFreeUsage(
  records: readonly RunRecord[],
  auditLog: boolean,
): FreeUsage {
  if (!auditLog) {
    return { available: false, rows: [] };
  }
  const groups = new Map<string, RunRecord[]>();
  for (const record of records) {
    const key = JSON.stringify([record.client ?? "-", record.model ?? "-"]);
    groups.set(key, [...(groups.get(key) ?? []), record]);
  }
  const rows = [...groups].map(([key, members]): FreeUsageRow => {
    const [client, model] = JSON.parse(key) as [string, string];
    return {
      client,
      fallback_runs: members.filter(
        (record) => record.fallback_from !== undefined,
      ).length,
      fell_back:
        client === "opencode"
          ? records.filter(
              (record) => record.fallback_from === fallbackSource(model),
            ).length
          : 0,
      model,
      runs: members.length,
      successful: members.filter((record) => record.outcome === "completed")
        .length,
    };
  });
  return {
    available: true,
    rows: rows.sort(
      (a, b) => compare(a.client, b.client) || compare(a.model, b.model),
    ),
  };
}

/**
 * EN: Cost tables, totals, unknown usage, baseline repricing and the quality signals of the records.
 * RU: Таблицы стоимости, итоги, неизвестный расход, пересчет по базовой модели и сигналы качества записей.
 */
export function buildReport(input: ReportInput): Report {
  const { prices } = input;
  const known = input.records.filter(hasUsage);
  const costs = known.map((record) => priceOf(record, prices));
  return {
    baseline:
      input.baseline === undefined
        ? null
        : baselineOf(known, prices, input.baseline),
    by_model: costRows(
      known,
      prices,
      (record) => record.observed_model ?? record.model ?? "-",
    ),
    by_stage: costRows(known, prices, (record) => record.stage),
    by_tier: costRows(known, prices, (record) => record.tier ?? "-"),
    free_usage: buildFreeUsage(input.records, input.auditLog ?? true),
    quality: [...input.signals],
    totals: {
      cost_usd: costs.reduce<number>((sum, cost) => sum + (cost ?? 0), 0),
      input_tokens: known.reduce(
        (sum, record) => sum + totalInputTokens(record.usage),
        0,
      ),
      output_tokens: known.reduce(
        (sum, record) => sum + (record.usage.output_tokens ?? 0),
        0,
      ),
      price_unknown: costs.filter((cost) => cost === null).length,
      runs: known.length,
    },
    usage_unknown: input.records
      .filter((record) => !hasUsage(record))
      .map((record) => ({
        executor: record.executor,
        stage: record.stage,
        ts: record.ts,
      })),
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// EN: Parsed JSON file, or `undefined` when it is missing or invalid.
// RU: Разобранный JSON-файл либо `undefined`, если файла нет или он некорректен.
function readJson(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return undefined;
  }
}

const isDirectory = (path: string): boolean => {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
};

function countGates(dir: string): QualitySignals["gates"] {
  const gates = {
    green: { failed: 0, passed: 0 },
    red: { failed: 0, passed: 0 },
  };
  let names: string[] = [];
  try {
    names = readdirSync(join(dir, "gates"));
  } catch {
    // EN: A bolt without gate reports has no gates to count.
    // RU: У болта без отчетов ворот нечего считать.
  }
  for (const name of names) {
    const match = /^(green|red)-.*\.json$/.exec(name);
    const report =
      match === null ? undefined : readJson(join(dir, "gates", name));
    if (
      match !== null &&
      isRecord(report) &&
      typeof report["ok"] === "boolean"
    ) {
      const kind = match[1] === "green" ? gates.green : gates.red;
      kind[report["ok"] ? "passed" : "failed"] += 1;
    }
  }
  return gates;
}

/**
 * EN: Quality signals of a bolt from `<boltDir>/verification`: gate reports, state and ledger.
 * RU: Сигналы качества болта по `<boltDir>/verification`: отчеты ворот, состояние и журнал.
 */
export function readQualitySignals(
  boltDir: string,
  bolt: string,
): QualitySignals {
  const dir = join(boltDir, "verification");
  const state = readJson(join(dir, "state.json"));
  const ledger = readJson(join(dir, "findings.json"));
  const history =
    isRecord(state) && Array.isArray(state["history"]) ? state["history"] : [];
  const findings =
    isRecord(ledger) && Array.isArray(ledger["findings"])
      ? ledger["findings"].filter(isRecord)
      : [];
  const byStatus: Record<string, number> = {};
  for (const finding of findings) {
    const status = finding["status"];
    if (typeof status === "string") {
      byStatus[status] = (byStatus[status] ?? 0) + 1;
    }
  }
  const round = isRecord(state) ? state["round"] : undefined;
  return {
    available: isDirectory(dir),
    bolt,
    confirmed_findings: findings.filter((finding) => {
      const verification = finding["verification"];
      return isRecord(verification) && verification["status"] === "confirmed";
    }).length,
    escalations: history.filter(
      (event) => isRecord(event) && event["event"] === "escalate",
    ).length,
    findings_by_status: byStatus,
    gates: countGates(dir),
    rounds: typeof round === "number" ? round : null,
  };
}

const money = (value: number | null): string =>
  value === null ? "unknown" : value.toFixed(4);

function tableLines(title: string, rows: readonly CostRow[]): string[] {
  return [
    "",
    title,
    ...(rows.length === 0
      ? ["  (none)"]
      : rows.map(
          (row) =>
            `  ${row.key} | runs ${String(row.runs)} | input ${String(row.input_tokens)} | cache write ${String(row.cache_creation_input_tokens)} | 5m ${String(row.cache_creation_5m_input_tokens)} | 1h ${String(row.cache_creation_1h_input_tokens)} | unknown TTL ${row.cache_creation_unknown_input_tokens === null ? "unknown" : String(row.cache_creation_unknown_input_tokens)} | hit rate ${row.cache_hit_rate === null ? "unknown" : `${(row.cache_hit_rate * 100).toFixed(2)}%`} | cache read ${String(row.cache_read_input_tokens)} | output ${String(row.output_tokens)} | cost ${money(row.cost_usd)}`,
        )),
  ];
}

function freeUsageLines(usage: FreeUsage): string[] {
  if (!usage.available) {
    return [
      "",
      "free usage",
      "  unavailable: audit_log is off, run records are not written",
    ];
  }
  return [
    "",
    "free usage (by client and model)",
    ...(usage.rows.length === 0
      ? ["  (none)"]
      : usage.rows.map(
          (row) =>
            `  ${row.client} | ${row.model} | runs ${String(row.runs)} | successful ${String(row.successful)} | fallback runs ${String(row.fallback_runs)}${row.client === "opencode" ? ` | fell back ${String(row.fell_back)}` : ""}`,
        )),
  ];
}

function qualityLine(signals: QualitySignals): string {
  if (!signals.available) {
    return `  ${signals.bolt}: no verification data`;
  }
  const { green, red } = signals.gates;
  const statuses = Object.entries(signals.findings_by_status)
    .sort(([a], [b]) => compare(a, b))
    .map(([status, total]) => `${status} ${String(total)}`);
  return `  ${signals.bolt}: gates green ${String(green.passed)} passed ${String(green.failed)} failed, red ${String(red.passed)} passed ${String(red.failed)} failed; rounds ${signals.rounds === null ? "unknown" : String(signals.rounds)}; escalations ${String(signals.escalations)}; confirmed findings ${String(signals.confirmed_findings)}; findings ${statuses.length === 0 ? "none" : statuses.join(", ")}`;
}

function baselineLines(baseline: BaselineResult | null): string[] {
  if (baseline === null) {
    return [];
  }
  const head = `baseline: tier ${baseline.tier}, model ${baseline.model ?? "none"}`;
  if (baseline.baseline_usd === null) {
    return ["", head, "  baseline cost unknown"];
  }
  const percent =
    baseline.percent === null ? "" : ` (${baseline.percent.toFixed(2)}%)`;
  return [
    "",
    head,
    `  baseline cost ${money(baseline.baseline_usd)}`,
    `  actual cost ${money(baseline.actual_usd)}`,
    `  difference ${money(baseline.difference_usd)}${percent}`,
  ];
}

/**
 * EN: Text form of the report.
 * RU: Текстовая форма отчета.
 */
export function renderReport(report: Report): string {
  const { totals } = report;
  const lines = [
    "Subscription amounts are notional. Unknown TTL writes use the backwards-compatible 1.25 estimate; Anthropic 5m/1h cache write multipliers are 1.25/2.",
    `totals: runs ${String(totals.runs)} | input ${String(totals.input_tokens)} | output ${String(totals.output_tokens)} | known cost subtotal ${money(totals.cost_usd)} | price unknown ${String(totals.price_unknown)}`,
    ...tableLines("by stage", report.by_stage),
    ...tableLines("by tier", report.by_tier),
    ...tableLines("by model", report.by_model),
    ...freeUsageLines(report.free_usage),
    ...baselineLines(report.baseline),
    ...(report.usage_unknown.length === 0
      ? []
      : [
          "",
          `usage unknown (${String(report.usage_unknown.length)}), excluded from totals`,
          ...report.usage_unknown.map(
            (row) => `  ${row.ts} ${row.stage} ${row.executor}`,
          ),
        ]),
    "",
    "quality",
    ...(report.quality.length === 0
      ? ["  (no bolts)"]
      : report.quality.map(qualityLine)),
  ];
  return `${lines.join("\n")}\n`;
}
