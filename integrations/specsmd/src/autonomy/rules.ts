// EN: Rule table of the autonomy policy: decision kind and effective level -> coordinator or human.
// RU: Таблица правил политики автономности: вид решения и действующий уровень -> координатор или человек.
import { NotImplementedError } from "./errors.js";

// EN: Autonomy levels, from the least to the most delegated.
// RU: Уровни автономности, от наименее к наиболее делегированному.
export const AUTONOMY_LEVELS = [
  "supervised",
  "assisted",
  "autonomous",
] as const;
export type AutonomyLevel = (typeof AUTONOMY_LEVELS)[number];

// EN: Kinds of decisions the coordinator session may be asked to take.
// RU: Виды решений, которые может потребоваться принять сессии координатора.
export const DECISION_KINDS = [
  "checkpoint",
  "disposition",
  "procedural",
  "push-mr",
  "spec-wrong",
  "abort",
  "scope",
] as const;
export type DecisionKind = (typeof DECISION_KINDS)[number];

// EN: Who takes a decision.
// RU: Кто принимает решение.
export const DECIDERS = ["coordinator", "human"] as const;
export type Decider = (typeof DECIDERS)[number];

// EN: Outcome of the rule table for one kind at one level.
// RU: Результат таблицы правил для одного вида на одном уровне.
export interface RuleDecision {
  readonly kind: DecisionKind;
  readonly level: AutonomyLevel;
  readonly decision: Decider;
  readonly rule: string;
}

/**
 * EN: Looks up who takes a decision of `kind` at `level` and the name of the rule.
 * RU: Определяет, кто принимает решение вида `kind` на уровне `level`, и имя правила.
 */
export function decide(level: AutonomyLevel, kind: DecisionKind): RuleDecision {
  throw new NotImplementedError(`decide ${level} ${kind}`);
}

/**
 * EN: Map of every decision kind to its decider at `level`.
 * RU: Отображение каждого вида решения на принимающего его на уровне `level`.
 */
export function rulesFor(level: AutonomyLevel): Record<DecisionKind, Decider> {
  throw new NotImplementedError(`rulesFor ${level}`);
}

/**
 * EN: Decision kind of a human-decision command line, or `null` when the line is not one.
 * RU: Вид решения командной строки решения человека либо `null`, если строка им не является.
 */
export function kindOfCommand(command: string): DecisionKind | null {
  throw new NotImplementedError(`kindOfCommand ${command}`);
}
