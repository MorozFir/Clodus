// EN: Complexity rubric of design section 4: scores and risk flags to a level.
// RU: Рубрика сложности из раздела 4 дизайна: оценки и флаги риска превращаются в уровень.
import type { Complexity } from "../config/scales.js";
import { notImplemented } from "../resolve/errors.js";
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

/**
 * EN: Level of a score (4..12) raised by the number of distinct risk flags.
 * RU: Уровень по сумме оценок (4..12), повышенный числом различных флагов риска.
 */
export function rubricLevel(score: number, riskCount: number): Complexity {
  return notImplemented("rubricLevel", score, riskCount);
}

/**
 * EN: Validates the block and flags and returns the assessment; a missing block is `medium` / `defaulted`.
 * RU: Проверяет блок и флаги и возвращает оценку; отсутствующий блок дает `medium` / `defaulted`.
 */
export function assessComplexity(
  block: unknown,
  risk?: unknown,
): ComplexityAssessment {
  return notImplemented("assessComplexity", block, risk);
}
