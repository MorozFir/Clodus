// EN: `aidlc-run ask`: validates a question; the coordinator session appends it to the intent log, a worker hands it to
// EN: the bridge named by its run environment (`AIDLC_BACKEND=orca|subagent`, or a runner Orca worker) and never
// EN: writes the log.
// RU: `aidlc-run ask`: проверяет вопрос; сессия координатора дописывает его в журнал намерения, рабочий передает его
// RU: мосту, названному окружением запуска (`AIDLC_BACKEND=orca|subagent` или Orca-рабочий исполнителя), и никогда не
// RU: пишет журнал.
import { stat } from "node:fs/promises";
import { resolve } from "node:path";
import { UsageError } from "../../shared/errors.js";
import { envValue, isWorkerRole, type RunContext } from "./context.js";
import {
  askThroughOrca,
  resumeThroughOrca,
  type AskOutcome,
} from "./bridge-orca.js";
import { askThroughSubagent } from "./bridge-subagent.js";
import { draftProblem, type QuestionDraft } from "./fields.js";
import { newQuestionId, withLog } from "./log.js";
import { resolveCoordinatorRoot } from "./worktrees.js";
import type { QuestionEvent, QuestionFields } from "./types.js";

// EN: Parsed request of `ask`.
// RU: Разобранный запрос `ask`.
export interface AskRequest {
  readonly draft: QuestionDraft;
  readonly isJson: boolean;
  readonly timeoutMs: number;
}

type Bridge = "orca" | "subagent";

/**
 * EN: Bridge named by the run environment of a worker: `AIDLC_BACKEND`, else Orca for a runner worker
 * EN: (`AIDLC_BOLT` and `AIDLC_COORDINATOR_ROOT`); exit 2 when none is named.
 * RU: Мост, названный окружением запуска рабочего: `AIDLC_BACKEND`, иначе Orca для рабочего исполнителя
 * RU: (`AIDLC_BOLT` и `AIDLC_COORDINATOR_ROOT`); код 2, если мост не назван.
 */
export function workerBridge(run: RunContext): Bridge {
  const backend = envValue(run.env, "AIDLC_BACKEND");
  if (backend === "orca" || backend === "subagent") {
    return backend;
  }
  if (backend !== null) {
    throw new UsageError(
      `unknown AIDLC_BACKEND ${JSON.stringify(backend)}: expected orca or subagent`,
    );
  }
  if (
    envValue(run.env, "AIDLC_BOLT") !== null &&
    envValue(run.env, "AIDLC_COORDINATOR_ROOT") !== null
  ) {
    return "orca";
  }
  throw new UsageError(
    "this worker has no question bridge: AIDLC_BACKEND (orca|subagent) is not set; workers cannot write the coordinator log",
  );
}

async function checkDetails(
  run: RunContext,
  draft: QuestionDraft,
): Promise<QuestionDraft> {
  if (draft.details === undefined) {
    return draft;
  }
  const path = resolve(run.cwd, draft.details);
  const info = await stat(path).catch(() => null);
  if (info === null || !info.isFile()) {
    throw new UsageError(`--details file ${draft.details} does not exist`);
  }
  return isWorkerRole(run.env) ? { ...draft, details: path } : draft;
}

async function askInSession(
  run: RunContext,
  request: AskRequest,
): Promise<AskOutcome> {
  const intent = request.draft.intent;
  const root = await resolveCoordinatorRoot(run.root, intent);
  const id = await withLog(root, intent, async (snapshot, append) => {
    const event: QuestionEvent = {
      v: 1,
      type: "question",
      id: newQuestionId(snapshot.ids),
      ...request.draft,
      asked_at: run.stamp(),
      source: { backend: "session", ref: null },
    };
    await append(event);
    return event.id;
  });
  return {
    exitCode: 0,
    stdout: request.isJson ? `${JSON.stringify({ id })}\n` : `${id}\n`,
  };
}

/**
 * EN: Runs `ask` for a new question.
 * RU: Выполняет `ask` для нового вопроса.
 */
export async function runAsk(
  run: RunContext,
  request: AskRequest,
): Promise<AskOutcome> {
  const problem = draftProblem(request.draft);
  if (problem !== null) {
    throw new UsageError(problem);
  }
  if (request.draft.kind === null) {
    throw new UsageError("--kind is required");
  }
  const draft = await checkDetails(run, request.draft);
  if (!isWorkerRole(run.env)) {
    return askInSession(run, { ...request, draft });
  }
  const bridge = workerBridge(run);
  const fields: QuestionFields = {
    id: newQuestionId(new Set()),
    ...draft,
    asked_at: run.stamp(),
  };
  return bridge === "orca"
    ? askThroughOrca(run, fields, request.timeoutMs)
    : askThroughSubagent(run, fields);
}

/**
 * EN: `ask --resume <q-id>`: waits again for the answer of a worker Orca question that timed out.
 * RU: `ask --resume <q-id>`: снова ждет ответа на вопрос Orca рабочего, у которого истек тайм-аут.
 */
export async function runResume(
  run: RunContext,
  id: string,
  timeoutMs: number,
): Promise<AskOutcome> {
  if (!isWorkerRole(run.env) || workerBridge(run) !== "orca") {
    throw new UsageError(
      "--resume continues the Orca question of a worker; the coordinator session has nothing to resume",
    );
  }
  return resumeThroughOrca(run, id, timeoutMs);
}
