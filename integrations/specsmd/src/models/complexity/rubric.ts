// EN: Complexity rubric of design section 4: scores and risk flags to a level.
// RU: Рубрика сложности из раздела 4 дизайна: оценки и флаги риска превращаются в уровень.
import {
  allowedMessage,
  at,
  atIndex,
  isRecord,
  type Issues,
} from "../config/check.js";
import { ModelConfigError } from "../config/errors.js";
import type { Complexity } from "../config/scales.js";
import type { ComplexitySource } from "../resolve/types.js";

export const RISK_FLAGS = [
  "security",
  "data-migration",
  "public-interface",
] as const;
export type RiskFlag = (typeof RISK_FLAGS)[number];

// EN: Upstream complexity block of `bolt.md`, each field an integer in 1..3.
// RU: Блок complexity из `bolt.md`, каждое поле - целое число от 1 до 3.
export interface ComplexityBlock {
  readonly avg_complexity: number;
  readonly avg_uncertainty: number;
  readonly max_dependencies: number;
  readonly testing_scope: number;
}

export type { ComplexitySource };

export interface ComplexityAssessment {
  readonly level: Complexity;
  readonly source: ComplexitySource;
  readonly score: number | null;
  readonly risk: RiskFlag[];
  readonly rationale: string;
  readonly override_reason: string | null;
}

const LEVELS: readonly Complexity[] = ["low", "medium", "high"];
const FIELDS = [
  "avg_complexity",
  "avg_uncertainty",
  "max_dependencies",
  "testing_scope",
] as const;
const FILE = "bolt.md";
const RISK_PATH = "models.complexity.risk";

// EN: Base level index: score up to 6 is low, up to 9 is medium, above is high.
// RU: Индекс базового уровня: сумма до 6 - low, до 9 - medium, выше - high.
function baseIndex(score: number): number {
  return score <= 6 ? 0 : score <= 9 ? 1 : 2;
}

/**
 * EN: Level of a score (4..12) raised by the number of distinct risk flags: one flag raises by one step, two or more give high.
 * RU: Уровень по сумме оценок (4..12), повышенный числом различных флагов риска: один флаг повышает на ступень, два и более дают high.
 */
export function rubricLevel(score: number, riskCount: number): Complexity {
  const base = baseIndex(score);
  const raised = riskCount === 0 ? base : riskCount === 1 ? base + 1 : 2;
  return LEVELS[Math.min(raised, 2)] ?? "high";
}

function isRiskFlag(value: unknown): value is RiskFlag {
  return RISK_FLAGS.some((flag) => flag === value);
}

// EN: Distinct sorted flags; unknown flags are reported into `issues`.
// RU: Различные флаги по возрастанию; неизвестные флаги попадают в `issues`.
function readRisk(risk: unknown, issues: Issues): RiskFlag[] {
  if (risk === undefined || risk === null) {
    return [];
  }
  if (!Array.isArray(risk)) {
    issues.push({ path: RISK_PATH, message: "must be a list of risk flags" });
    return [];
  }
  const flags = new Set<RiskFlag>();
  for (const [index, item] of risk.entries()) {
    if (isRiskFlag(item)) {
      flags.add(item);
    } else {
      issues.push({
        path: atIndex(RISK_PATH, index),
        message: `unknown risk flag ${JSON.stringify(item)}; ${allowedMessage(RISK_FLAGS)}`,
      });
    }
  }
  return [...flags].sort();
}

// EN: The four scores in field order; invalid fields are reported into `issues`.
// RU: Четыре оценки в порядке полей; некорректные поля попадают в `issues`.
function readScores(block: unknown, issues: Issues): number[] {
  if (!isRecord(block)) {
    issues.push({ path: "complexity", message: "must be a mapping" });
    return [];
  }
  const scores: number[] = [];
  for (const field of FIELDS) {
    const value = block[field];
    if (
      typeof value === "number" &&
      Number.isInteger(value) &&
      value >= 1 &&
      value <= 3
    ) {
      scores.push(value);
    } else {
      issues.push({
        path: at("complexity", field),
        message: "must be an integer in 1..3",
      });
    }
  }
  return scores;
}

/**
 * EN: Validates the block and flags and returns the assessment; a missing block is `medium` / `defaulted`.
 * RU: Проверяет блок и флаги и возвращает оценку; отсутствующий блок дает `medium` / `defaulted`.
 */
export function assessComplexity(
  block: unknown,
  risk?: unknown,
): ComplexityAssessment {
  const issues: Issues = [];
  const flags = readRisk(risk, issues);
  const missing = block === undefined || block === null;
  const scores = missing ? [] : readScores(block, issues);
  if (issues.length > 0) {
    throw new ModelConfigError(FILE, issues);
  }
  if (missing) {
    return {
      level: "medium",
      source: "defaulted",
      score: null,
      risk: [],
      rationale: "no complexity block -> medium (defaulted)",
      override_reason: null,
    };
  }
  const score = scores.reduce((sum, value) => sum + value, 0);
  const base = LEVELS[baseIndex(score)] ?? "high";
  const parts = `score ${String(score)} (${scores.join("+")})`;
  const rationale =
    flags.length === 0
      ? `${parts} -> ${base}`
      : flags.length === 1
        ? `${parts}, risk ${flags.join(", ")} -> ${base}+1`
        : `${parts}, risk ${flags.join(", ")} -> high`;
  return {
    level: rubricLevel(score, flags.length),
    source: "rubric",
    score,
    risk: flags,
    rationale,
    override_reason: null,
  };
}
