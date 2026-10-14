// EN: Usage capture of a finished `aidlc-*` subagent for the stop hook (decision D7).
// RU: Захват расхода завершенного субагента `aidlc-*` для хука остановки (решение D7).
import { AidlcError } from "../../shared/errors.js";
import { loadLayers } from "../cli/context.js";
import type { ProjectRules } from "../config/types.js";
import {
  assignedFields,
  composeRecord,
  unresolvedFields,
  type AssignedFields,
} from "./assemble.js";
import { appendRunRecord, runsFileFor } from "./log.js";
import { readTranscriptUsage } from "./transcript.js";
import type { Outcome, RunRecord } from "./types.js";

// EN: Agent type -> stage key `verify.<role>`.
// RU: Тип агента -> ключ стадии `verify.<роль>`.
export const STAGE_OF_AGENT_TYPE: Readonly<Record<string, string>> = {
  "aidlc-test-author": "verify.test-author",
  "aidlc-implementer": "verify.implementer",
  "aidlc-security-verifier": "verify.security-verifier",
  "aidlc-functional-verifier": "verify.functional-verifier",
  "aidlc-edge-case-auditor": "verify.edge-case-auditor",
  "aidlc-finding-refuter": "verify.finding-refuter",
};

export interface CaptureOptions {
  readonly root: string;
  readonly bolt: string;
  readonly agentType: string;
  readonly transcriptPath?: string;
  readonly outcome: Outcome;
  readonly now: () => string;
}

// EN: Assignment and prices of the stage; a configuration or resolution error leaves unresolved fields and no prices.
// RU: Назначение и цены стадии; ошибка конфигурации или разрешения оставляет неразрешенные поля и пустые цены.
async function assignmentOf(
  options: CaptureOptions,
  stage: string,
): Promise<{ assigned: AssignedFields; prices: ProjectRules["prices"] }> {
  try {
    const prices = loadLayers(options.root).project.prices;
    const assigned = await assignedFields({
      cwd: options.root,
      stage,
      bolt: options.bolt,
      client: undefined,
    });
    return { assigned, prices };
  } catch (error) {
    if (error instanceof AidlcError) {
      return { assigned: unresolvedFields(error.message), prices: {} };
    }
    throw error;
  }
}

/**
 * EN: Appends the run record of a finished subagent to the log of the bolt; `null` for an unknown agent type.
 * RU: Добавляет запись запуска завершенного субагента в журнал болта; `null` для неизвестного типа агента.
 */
export async function captureSubagentUsage(
  options: CaptureOptions,
): Promise<RunRecord | null> {
  const stage = Object.hasOwn(STAGE_OF_AGENT_TYPE, options.agentType)
    ? STAGE_OF_AGENT_TYPE[options.agentType]
    : undefined;
  if (stage === undefined) {
    return null;
  }
  const transcript = await readTranscriptUsage(options.transcriptPath);
  const { assigned, prices } = await assignmentOf(options, stage);
  const candidate = composeRecord({
    ts: options.now(),
    stage,
    target: { bolt: options.bolt },
    executor: "subagent",
    outcome: options.outcome,
    gate: null,
    failure: null,
    assigned,
    observedModel: transcript.models.at(-1) ?? null,
    usage: transcript.usage,
    notes:
      transcript.models.length > 1
        ? [`observed models: ${transcript.models.join(", ")}`]
        : [],
    prices,
  });
  return appendRunRecord(
    runsFileFor(options.root, { bolt: options.bolt }),
    candidate,
  );
}
