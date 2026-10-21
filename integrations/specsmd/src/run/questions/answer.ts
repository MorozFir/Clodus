// EN: `aidlc-run answer`: records the answer of a question (a human answer, or a coordinator answer the rule table
// EN: allows with the recommended option), delivers it through the bridge of the question source and records the
// EN: delivery; `--redeliver` and `--confirm-delivery` finish a delivery without a new `answered` line.
// RU: `aidlc-run answer`: записывает ответ на вопрос (ответ человека или ответ координатора, который разрешает
// RU: таблица правил, с рекомендованным вариантом), доставляет его через мост источника вопроса и записывает доставку;
// RU: `--redeliver` и `--confirm-delivery` завершают доставку без новой строки `answered`.
import { RefusedError } from "../../autonomy/errors.js";
import {
  decisionFields,
  humanDecisionMessage,
} from "../../autonomy/decisions.js";
import { resolveLevel } from "../../autonomy/level.js";
import { decide, type AutonomyLevel } from "../../autonomy/rules.js";
import { UsageError } from "../../shared/errors.js";
import { oneLine, type RunContext } from "./context.js";
import { deliverThroughOrca, type DeliveryOutcome } from "./bridge-orca.js";
import {
  deliverToSubagent,
  subagentResume,
  type SubagentMethod,
} from "./bridge-subagent.js";
import { lastDelivery, readLogSnapshot, withLog } from "./log.js";
import { BoltStates } from "./run-state.js";
import {
  UNCLASSIFIED_RULE,
  type AnsweredEvent,
  type DeliveryEvent,
  type QuestionState,
} from "./types.js";

// EN: Parsed request of `answer`.
// RU: Разобранный запрос `answer`.
export interface AnswerRequest {
  readonly id: string;
  readonly intent: string;
  readonly option: string | null;
  readonly text: string | null;
  readonly approvedBy: string | null;
  readonly decidedBy: "human" | "coordinator";
  readonly mode: "answer" | "redeliver" | "confirm";
  readonly method: SubagentMethod | null;
}

// EN: Result of `answer`: exit code and stdout (stderr goes through the run context).
// RU: Результат `answer`: код завершения и stdout (stderr идет через контекст выполнения).
export interface AnswerResult {
  readonly exitCode: number;
  readonly stdout: string;
}

function find(
  snapshot: { questions: readonly QuestionState[] },
  id: string,
): QuestionState {
  const question = snapshot.questions.find((item) => item.id === id);
  if (question === undefined) {
    throw new UsageError(`unknown question ${id}`);
  }
  return question;
}

function checkOption(question: QuestionState, request: AnswerRequest): string {
  const option = request.option;
  if (option === null || option.trim() === "") {
    throw new UsageError("--option <option> is required");
  }
  const hasText = request.text !== null && request.text.trim() !== "";
  if (!question.options.includes(option) && !hasText) {
    throw new UsageError(
      `option ${oneLine(JSON.stringify(option))} is not one of ${oneLine(question.options.map((item) => JSON.stringify(item)).join(", ")) || "the options (none)"}; give --text to answer outside the options`,
    );
  }
  return option;
}

// EN: Fields `decided_by`, `level`, `rule`, `approver`; a coordinator answer needs the rule and the recommendation.
// RU: Поля `decided_by`, `level`, `rule`, `approver`; ответу координатора нужны правило и рекомендация.
function authorize(
  question: QuestionState,
  request: AnswerRequest,
  option: string,
  level: AutonomyLevel,
): Pick<AnsweredEvent, "decided_by" | "level" | "rule" | "approver"> {
  if (request.decidedBy === "human") {
    if (request.approvedBy === null || request.approvedBy.trim() === "") {
      throw new UsageError(
        "--approved-by <name> is required for a human answer (or --decided-by coordinator)",
      );
    }
    return { ...decisionFields("human", level), approver: request.approvedBy };
  }
  if (question.kind === null) {
    throw new RefusedError(
      `a question without a kind is a human decision (rule ${UNCLASSIFIED_RULE})`,
    );
  }
  const decision = decide(level, question.kind);
  if (decision.decision !== "coordinator") {
    throw new RefusedError(humanDecisionMessage(decision));
  }
  if (option !== question.recommendation) {
    throw new RefusedError(
      `the coordinator may only take the recommendation ${JSON.stringify(question.recommendation)} (rule ${decision.rule}); option ${JSON.stringify(option)} needs a human answer`,
    );
  }
  return {
    ...decisionFields("coordinator", level, decision),
    approver: request.approvedBy,
  };
}

async function recordAnswer(
  run: RunContext,
  root: string,
  request: AnswerRequest,
): Promise<{ question: QuestionState; answer: AnsweredEvent }> {
  const { level } = await resolveLevel(root, request.intent);
  return withLog(root, request.intent, async (snapshot, append) => {
    const question = find(snapshot, request.id);
    if (question.status === "answered") {
      throw new RefusedError(`question ${request.id} is already answered`);
    }
    const option = checkOption(question, request);
    const answer: AnsweredEvent = {
      v: 1,
      type: "answered",
      id: request.id,
      at: run.stamp(),
      option,
      text: request.text,
      ...authorize(question, request, option, level),
    };
    await append(answer);
    return { question, answer };
  });
}

const failed = (method: string, error: string): DeliveryOutcome => ({
  status: "failed",
  method,
  error,
  extra: {},
});

async function deliver(
  root: string,
  run: RunContext,
  question: QuestionState,
  answer: AnsweredEvent,
  method: SubagentMethod | null,
): Promise<DeliveryOutcome> {
  const backend = question.source.backend;
  if (backend === "session") {
    return { status: "delivered", method: "session", error: null, extra: {} };
  }
  if (backend === "hook") {
    return { status: "delivered", method: "none", error: null, extra: {} };
  }
  const bolt =
    question.bolt === null
      ? null
      : await new BoltStates(root, question.intent).of(question.bolt);
  if (bolt?.status === "aborted") {
    return failed("none", "bolt aborted");
  }
  if (backend === "orca") {
    return bolt !== null && !bolt.hasLiveRun
      ? failed("none", "no run record")
      : deliverThroughOrca(run.env, question, answer);
  }
  const chosen =
    method ?? ((await subagentResume(root)) ? "resume" : "handoff");
  return deliverToSubagent(root, question, answer, chosen);
}

async function recordDelivery(
  run: RunContext,
  root: string,
  question: QuestionState,
  outcome: Pick<DeliveryOutcome, "status" | "method" | "error">,
): Promise<void> {
  const line: DeliveryEvent = {
    v: 1,
    type: "delivery",
    id: question.id,
    status: outcome.status,
    method: outcome.method,
    at: run.stamp(),
    error: outcome.error,
  };
  await withLog(root, question.intent, (_snapshot, append) => append(line));
}

async function deliverAndRecord(
  run: RunContext,
  root: string,
  question: QuestionState,
  answer: AnsweredEvent,
  method: SubagentMethod | null,
): Promise<AnswerResult> {
  const outcome = await deliver(root, run, question, answer, method);
  await recordDelivery(run, root, question, outcome);
  const printed = {
    id: question.id,
    delivered: outcome.status === "delivered",
    backend: question.source.backend,
    method: outcome.method,
    status: outcome.status,
    ...(outcome.error === null ? {} : { error: outcome.error }),
    ...outcome.extra,
  };
  const stdout = `${JSON.stringify(printed)}\n`;
  if (outcome.status === "failed") {
    run.warn(
      `answer of ${question.id} recorded, delivery failed: ${outcome.error ?? "unknown"}; retry with: aidlc-run answer ${question.id} --redeliver --intent ${question.intent}`,
    );
    return { exitCode: 1, stdout };
  }
  return { exitCode: 0, stdout };
}

async function answeredQuestion(
  root: string,
  request: AnswerRequest,
): Promise<{ question: QuestionState; answer: AnsweredEvent }> {
  const question = find(
    await readLogSnapshot(root, request.intent),
    request.id,
  );
  if (question.answer === null) {
    throw new RefusedError(`question ${request.id} is not answered yet`);
  }
  return { question, answer: question.answer };
}

async function redeliver(
  run: RunContext,
  root: string,
  request: AnswerRequest,
): Promise<AnswerResult> {
  const { question, answer } = await answeredQuestion(root, request);
  // EN: A `reply` delivery may have reached a worker that went idle afterwards and was never woken, so it can be
  // EN: redelivered (the reply is repeated and the worker woken when idle); other delivered answers are final.
  // RU: Доставка `reply` могла дойти до рабочего, который затем простаивал и не был разбужен, поэтому ее можно
  // RU: повторить (ответ повторяется, простаивающий рабочий пробуждается); прочие доставленные ответы окончательны.
  const last = lastDelivery(question);
  if (last?.status === "delivered" && last.method !== "reply") {
    throw new RefusedError(`the answer of ${request.id} is already delivered`);
  }
  if (request.method !== null && question.source.backend !== "subagent") {
    throw new UsageError("--method applies to subagent questions only");
  }
  return deliverAndRecord(run, root, question, answer, request.method);
}

async function confirm(
  run: RunContext,
  root: string,
  request: AnswerRequest,
): Promise<AnswerResult> {
  const { question } = await answeredQuestion(root, request);
  const last = lastDelivery(question);
  if (last?.status !== "pending") {
    throw new RefusedError(
      `question ${request.id} has no pending delivery to confirm`,
    );
  }
  await recordDelivery(run, root, question, {
    status: "delivered",
    method: last.method,
    error: null,
  });
  const printed = {
    id: question.id,
    delivered: true,
    backend: question.source.backend,
    method: last.method,
    status: "delivered",
  };
  return { exitCode: 0, stdout: `${JSON.stringify(printed)}\n` };
}

/**
 * EN: Runs `answer` in one of its modes against the coordinator work tree `root`.
 * RU: Выполняет `answer` в одном из режимов для рабочего дерева координатора `root`.
 */
export async function runAnswer(
  run: RunContext,
  root: string,
  request: AnswerRequest,
): Promise<AnswerResult> {
  if (request.mode === "confirm") {
    return confirm(run, root, request);
  }
  if (request.mode === "redeliver") {
    return redeliver(run, root, request);
  }
  const { question, answer } = await recordAnswer(run, root, request);
  return deliverAndRecord(run, root, question, answer, request.method);
}
