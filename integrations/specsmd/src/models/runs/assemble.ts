// EN: Assembly of a run record: assignment fields of the stage, notes, usage and cost (decisions D5, D6, D9).
// RU: Сборка записи запуска: поля назначения стадии, примечания, расход и стоимость (решения D5, D6, D9).
import type { ProjectRules } from "../config/types.js";
import { resolveForCommand } from "../cli/resolve.js";
import { priceOf } from "../report/report.js";
import { ResolutionError } from "../resolve/errors.js";
import { validateRunRecord } from "./log.js";
import { modelsMatch } from "./usage.js";
import type {
  Executor,
  FailureKind,
  GateResult,
  Outcome,
  RunRecord,
  RunUsage,
} from "./types.js";

const MAX_NOTE_LENGTH = 200;

// EN: Assignment part of a record; every field is `null` when the stage could not be resolved.
// RU: Часть записи с назначением; каждое поле равно `null`, если стадию не удалось разрешить.
export interface AssignedFields {
  readonly client: string | null;
  readonly tier: RunRecord["tier"];
  readonly model: string | null;
  readonly effort: RunRecord["effort"];
  readonly complexity: RunRecord["complexity"];
  readonly provenance: RunRecord["provenance"];
  readonly notes: readonly string[];
}

/**
 * EN: Note text of at most 200 characters on one line.
 * RU: Текст примечания в одну строку не длиннее 200 символов.
 */
export function clipNote(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return Array.from(flat).slice(0, MAX_NOTE_LENGTH).join("");
}

/**
 * EN: Assignment fields for a failure to resolve: `null` fields and the note `unresolved: <message>`.
 * RU: Поля назначения для случая, когда разрешить не удалось: поля `null` и примечание `unresolved: <message>`.
 */
export function unresolvedFields(message: string): AssignedFields {
  return {
    client: null,
    tier: null,
    model: null,
    effort: null,
    complexity: null,
    provenance: null,
    notes: [clipNote(`unresolved: ${message}`)],
  };
}

/**
 * EN: Assignment of a stage as `aidlc-models resolve` gives it; a `ResolutionError` becomes unresolved fields.
 * RU: Назначение стадии так, как его дает `aidlc-models resolve`; `ResolutionError` превращается в неразрешенные поля.
 */
export async function assignedFields(options: {
  readonly cwd: string;
  readonly stage: string;
  readonly bolt: string | undefined;
  readonly client: string | undefined;
}): Promise<AssignedFields> {
  try {
    const assignment = await resolveForCommand(options);
    return {
      client: assignment.client,
      tier: assignment.tier,
      model: assignment.model,
      effort: assignment.effort,
      complexity: assignment.complexity,
      provenance: assignment.provenance,
      notes: assignment.notes.map(clipNote),
    };
  } catch (error) {
    if (error instanceof ResolutionError) {
      return unresolvedFields(error.message);
    }
    throw error;
  }
}

export interface RecordParts {
  readonly ts: string;
  readonly stage: string;
  readonly target: { readonly bolt: string } | { readonly intent: string };
  readonly executor: Executor;
  readonly outcome: Outcome;
  readonly gate: GateResult | null;
  readonly failure: FailureKind | null;
  readonly assigned: AssignedFields;
  readonly observedModel: string | null;
  readonly usage: RunUsage;
  readonly notes: readonly string[];
  readonly prices: ProjectRules["prices"];
  // EN: Source of a fallback run: the failed free model and the class of its error.
  // RU: Источник запуска-фолбэка: неудавшаяся бесплатная модель и класс ее ошибки.
  readonly fallback?: { readonly from: string; readonly reason: string };
}

/**
 * EN: The candidate record: model-mismatch note added and the cost computed once the record is well-formed.
 * RU: Запись-кандидат: добавлено примечание о расхождении модели, стоимость считается, если запись корректна.
 */
export function composeRecord(parts: RecordParts): Record<string, unknown> {
  const { assigned } = parts;
  const mismatch =
    parts.observedModel !== null &&
    assigned.model !== null &&
    !modelsMatch(assigned.model, parts.observedModel)
      ? [
          clipNote(
            `model-mismatch: assigned ${assigned.model}, observed ${parts.observedModel}`,
          ),
        ]
      : [];
  const candidate = {
    ts: parts.ts,
    stage: parts.stage,
    bolt: "bolt" in parts.target ? parts.target.bolt : null,
    intent: "intent" in parts.target ? parts.target.intent : null,
    client: assigned.client,
    executor: parts.executor,
    tier: assigned.tier,
    model: assigned.model,
    observed_model: parts.observedModel,
    effort: assigned.effort,
    complexity: assigned.complexity,
    provenance: assigned.provenance,
    notes: [...assigned.notes, ...parts.notes, ...mismatch],
    outcome: parts.outcome,
    gate: parts.gate,
    failure: parts.failure,
    usage: parts.usage,
    cost_usd: null as number | null,
    ...(parts.fallback === undefined
      ? {}
      : {
          fallback_from: parts.fallback.from,
          fallback_reason: parts.fallback.reason,
        }),
  };
  const checked = validateRunRecord(candidate);
  return checked.ok
    ? { ...candidate, cost_usd: priceOf(checked.value, parts.prices) }
    : candidate;
}
