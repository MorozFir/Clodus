import { evaluateCapturedCost } from "../../run/cost/warning.js";
// EN: Usage capture of a finished `aidlc-*` subagent for the stop hook (decision D7).
// RU: Захват расхода завершенного субагента `aidlc-*` для хука остановки (решение D7).
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { writeAtomic } from "../../shared/fs-atomic.js";
import { AidlcError } from "../../shared/errors.js";
import {
  customRoleOfAgent,
  readCustomVerifiers,
  type CustomVerifier,
} from "../../gate/verifiers/registry.js";
import { customVerifierStage } from "../catalog/catalogue.js";
import { loadLayers } from "../cli/context.js";
import type { ProjectRules } from "../config/types.js";
import {
  assignedFields,
  clipNote,
  composeRecord,
  unresolvedFields,
  type AssignedFields,
} from "./assemble.js";
import { appendRunRecord, runsFileFor } from "./log.js";
import { readTranscriptUsage, type CountedMessages } from "./transcript.js";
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

/**
 * EN: Stage key of an agent type: the fixed table or the stage `verify.<id>` of a custom verifier of the project registry;
 * EN: `undefined` for an unknown type.
 * RU: Ключ стадии типа агента: фиксированная таблица или стадия `verify.<id>` пользовательского верификатора реестра
 * RU: проекта; `undefined` для неизвестного типа.
 */
export function stageOfAgentType(
  agentType: string,
  custom: readonly CustomVerifier[] = [],
): string | undefined {
  if (Object.hasOwn(STAGE_OF_AGENT_TYPE, agentType)) {
    return STAGE_OF_AGENT_TYPE[agentType];
  }
  const role = customRoleOfAgent(agentType, custom);
  return role === null ? undefined : customVerifierStage(role);
}

export interface CaptureOptions {
  readonly root: string;
  readonly bolt: string;
  readonly agentType: string;
  readonly agentId?: string;
  readonly transcriptPath?: string;
  readonly outcome: Outcome;
  readonly now: () => string;
  readonly env?: NodeJS.ProcessEnv;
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

const STATE_FILE = "model-runs.state.json";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// EN: Counted messages of every transcript and agent (key: path, newline, agent id) from the state file; anything unreadable is an empty state.
// RU: Учтенные сообщения каждого транскрипта из файла состояния; все нечитаемое дает пустое состояние.
async function readCounted(
  file: string,
): Promise<Record<string, CountedMessages>> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readFile(file, "utf8"));
  } catch {
    return {};
  }
  const transcripts = isRecord(parsed) ? parsed["transcripts"] : undefined;
  if (!isRecord(transcripts)) {
    return {};
  }
  const result: Record<string, CountedMessages> = {};
  for (const [path, entry] of Object.entries(transcripts)) {
    if (!isRecord(entry)) {
      continue;
    }
    const ids = entry["ids"];
    const positions = entry["positions"];
    result[path] = {
      ids: Array.isArray(ids)
        ? ids.filter((id): id is string => typeof id === "string")
        : [],
      positions: Array.isArray(positions)
        ? positions.filter((at): at is number => typeof at === "number")
        : [],
    };
  }
  return result;
}

/**
 * EN: Appends the run record of a finished subagent to the log of the bolt; `null` for an unknown agent type.
 * RU: Добавляет запись запуска завершенного субагента в журнал болта; `null` для неизвестного типа агента.
 */
export async function captureSubagentUsage(
  options: CaptureOptions,
): Promise<RunRecord | null> {
  const stage = stageOfAgentType(
    options.agentType,
    readCustomVerifiers(options.root),
  );
  if (stage === undefined) {
    return null;
  }
  const runsFile = runsFileFor(options.root, { bolt: options.bolt });
  const stateFile = join(dirname(runsFile), STATE_FILE);
  const key = `${options.transcriptPath ?? ""}\n${options.agentId ?? ""}`;
  const counted =
    options.transcriptPath === undefined ? {} : await readCounted(stateFile);
  const before = options.transcriptPath
    ? Object.hasOwn(counted, key)
      ? counted[key]
      : undefined
    : undefined;
  const transcript = await readTranscriptUsage(options.transcriptPath, before);
  if (
    transcript.skipped > 0 &&
    transcript.counted.ids.length === 0 &&
    transcript.counted.positions.length === 0
  ) {
    return null;
  }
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
    observedModel: transcript.lastModel,
    usage: transcript.usage,
    notes:
      transcript.models.length > 1
        ? [clipNote(`observed models: ${transcript.models.join(", ")}`)]
        : [],
    prices,
  });
  const record = await appendRunRecord(runsFile, candidate);
  if (options.transcriptPath !== undefined) {
    const next = {
      ids: [...(before?.ids ?? []), ...transcript.counted.ids],
      positions: [
        ...(before?.positions ?? []),
        ...transcript.counted.positions,
      ],
    };
    await writeAtomic(
      stateFile,
      Buffer.from(
        `${JSON.stringify({ transcripts: { ...counted, [key]: next } })}\n`,
        "utf8",
      ),
    );
  }
  await evaluateCapturedCost({
    root: options.root,
    bolt: options.bolt,
    env: options.env ?? process.env,
  });
  return record;
}
