// EN: Decision records (story decision-record): the authorisation of a decision against the rule table, the fields
// EN: `decided_by`, `level`, `rule` of every record and the `decision` line of `events.jsonl`.
// RU: Записи решений (история decision-record): проверка решения по таблице правил, поля `decided_by`, `level`, `rule`
// RU: каждой записи и строка `decision` в `events.jsonl`.
import { randomBytes } from "node:crypto";
import { HumanDecisionError } from "./errors.js";
import {
  applyBudgetException,
  AUTONOMY_LEVELS,
  decide,
  HUMAN_RULE,
  RECOMMENDATION_RULE,
  type AutonomyLevel,
  type BudgetSnapshot,
  type Decider,
  type DecisionKind,
  type RuleDecision,
} from "./rules.js";

// EN: Level recorded when it cannot be resolved (bolt without intent, records written before the change).
// RU: Уровень, записываемый, когда его нельзя определить (болт без намерения, записи до изменения).
export const UNKNOWN_LEVEL = "unknown";
export type RecordedLevel = AutonomyLevel | typeof UNKNOWN_LEVEL;

// EN: Values of `level` in a decision record: the three levels and `unknown`.
// RU: Значения `level` в записи решения: три уровня и `unknown`.
export const RECORDED_LEVELS: readonly RecordedLevel[] = [
  ...AUTONOMY_LEVELS,
  UNKNOWN_LEVEL,
];

// EN: Fields added to every record of a human-decision command.
// RU: Поля, добавляемые в каждую запись команды, требующей решения человека.
export interface DecisionFields {
  readonly decided_by: Decider;
  readonly level: RecordedLevel;
  readonly rule: string;
}

/**
 * EN: Fields of a decision: a human decision records `rule: "human"` and the level (`unknown` when `null`); a
 * EN: coordinator decision records the rule of `decision` and its level.
 * RU: Поля решения: решение человека записывает `rule: "human"` и уровень (`unknown` при `null`); решение координатора
 * RU: записывает правило из `decision` и его уровень.
 */
export function decisionFields(
  decidedBy: Decider,
  level: AutonomyLevel | null,
  decision?: RuleDecision,
): DecisionFields {
  if (decidedBy === "human") {
    return {
      decided_by: "human",
      level: level ?? UNKNOWN_LEVEL,
      rule: HUMAN_RULE,
    };
  }
  if (decision === undefined || level === null) {
    throw new TypeError(
      "a coordinator decision needs the resolved level and the rule decision",
    );
  }
  return { decided_by: "coordinator", level, rule: decision.rule };
}

// EN: A decision to authorise before a human-decision command writes anything.
// RU: Решение, которое проверяется до того, как команда решения человека что-либо запишет.
export interface DecisionRequest {
  readonly decidedBy: Decider;
  // EN: Effective level; `null` when it cannot be resolved (bolt without intent).
  // RU: Действующий уровень; `null`, если его нельзя определить (болт без намерения).
  readonly level: AutonomyLevel | null;
  // EN: Kind of the command, or the declared `procedural` kind (validated by the caller).
  // RU: Вид команды либо объявленный вид `procedural` (проверяется вызывающим).
  readonly kind: DecisionKind;
  // EN: Round counters for a budget raise (`budget`, `resume --extra-round`); absent for other commands.
  // RU: Счетчики раундов для увеличения бюджета (`budget`, `resume --extra-round`); для других команд отсутствуют.
  readonly budget?: BudgetSnapshot;
}

/**
 * EN: Message of a coordinator decision that the rule assigns to the human.
 * RU: Сообщение для решения координатора, которое правило отдает человеку.
 */
export function humanDecisionMessage(decision: RuleDecision): string {
  return `${decision.kind} is a human decision at level ${decision.level} (rule ${decision.rule})`;
}

/**
 * EN: Authorises a decision and returns its record fields. A human decision is allowed at every level. A coordinator
 * EN: decision needs a resolved level and a rule that gives the kind to the coordinator (with the budget exception for
 * EN: budget raises); otherwise `HumanDecisionError` (exit 2) with `<kind> is a human decision at level <level> (rule
 * EN: <rule>)`.
 * RU: Проверяет решение и возвращает поля его записи. Решение человека допустимо на любом уровне. Решению координатора
 * RU: нужен определенный уровень и правило, отдающее вид координатору (с исключением бюджета для его увеличения);
 * RU: иначе `HumanDecisionError` (код 2) с `<kind> is a human decision at level <level> (rule <rule>)`.
 */
export function authorizeDecision(request: DecisionRequest): DecisionFields {
  if (request.decidedBy === "human") {
    return decisionFields("human", request.level);
  }
  if (request.level === null) {
    throw new HumanDecisionError(
      `a ${request.kind} decision by the coordinator needs the autonomy level of the intent, and it cannot be resolved: the bolt has no intent`,
      null,
    );
  }
  const base = decide(request.level, request.kind);
  const decision =
    request.budget === undefined
      ? base
      : applyBudgetException(base, request.budget);
  if (decision.decision !== "coordinator") {
    throw new HumanDecisionError(humanDecisionMessage(decision), decision.rule);
  }
  return decisionFields("coordinator", request.level, decision);
}

/**
 * EN: New decision id `d-<8 hex>`.
 * RU: Новый идентификатор решения `d-<8 hex>`.
 */
export function newDecisionId(): string {
  return `d-${randomBytes(4).toString("hex")}`;
}

// EN: Input of one `decision` line of `events.jsonl`.
// RU: Входные данные одной строки `decision` в `events.jsonl`.
export interface DecisionLineInput {
  readonly intent: string;
  readonly bolt: string;
  readonly kind: DecisionKind;
  // EN: Command as listed in interpretation 9 (`checkpoint plan`, `resume --extra-round`, `conflict resolve <as>`).
  // RU: Команда по списку интерпретации 9 (`checkpoint plan`, `resume --extra-round`, `conflict resolve <as>`).
  readonly command: string;
  readonly fields: DecisionFields;
  readonly approver: string;
  readonly question: string | null;
  readonly at: string;
  readonly id?: string;
  // EN: Reason of a recommendation record (`review after bolt end`); absent for other decisions.
  // RU: Причина записи по рекомендации (`review after bolt end`); у прочих решений отсутствует.
  readonly reason?: string;
}

// EN: One `decision` line of `events.jsonl`, keys in the order of the format.
// RU: Одна строка `decision` в `events.jsonl`, ключи в порядке формата.
export interface DecisionLine {
  readonly v: 1;
  readonly type: "decision";
  readonly id: string;
  readonly intent: string;
  readonly bolt: string;
  readonly kind: DecisionKind;
  readonly command: string;
  readonly decided_by: Decider;
  readonly level: RecordedLevel;
  readonly rule: string;
  readonly approver: string;
  readonly question: string | null;
  readonly at: string;
  readonly reason?: string;
}

/**
 * EN: Fields of a recommendation record: decided by the coordinator under the rule `single-review.recommendation`, at
 * EN: the resolved level (`unknown` when it cannot be resolved); allowed at every level.
 * RU: Поля записи по рекомендации: решение координатора по правилу `single-review.recommendation` на определенном
 * RU: уровне (`unknown`, если его нельзя определить); допустимо на любом уровне.
 */
export function recommendationFields(
  level: AutonomyLevel | null,
): DecisionFields {
  return {
    decided_by: "coordinator",
    level: level ?? UNKNOWN_LEVEL,
    rule: RECOMMENDATION_RULE,
  };
}

/**
 * EN: Builds the `decision` line with the keys `v, type, id, intent, bolt, kind, command, decided_by, level, rule,
 * EN: approver, question, at` and, for a recommendation record, `reason`; a new id is drawn when none is given.
 * RU: Строит строку `decision` с ключами `v, type, id, intent, bolt, kind, command, decided_by, level, rule,
 * RU: approver, question, at` и, для записи по рекомендации, `reason`; новый идентификатор выбирается, если он не задан.
 */
export function decisionLine(input: DecisionLineInput): DecisionLine {
  return {
    v: 1,
    type: "decision",
    id: input.id ?? newDecisionId(),
    intent: input.intent,
    bolt: input.bolt,
    kind: input.kind,
    command: input.command,
    decided_by: input.fields.decided_by,
    level: input.fields.level,
    rule: input.fields.rule,
    approver: input.approver,
    question: input.question,
    at: input.at,
    ...(input.reason === undefined ? {} : { reason: input.reason }),
  };
}
