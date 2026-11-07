// EN: `aidlc-run answer`: records the answer of a question (a human answer, or a coordinator answer the rule table
// EN: allows with the recommended option), delivers it through the bridge of the question source and records the
// EN: delivery; `--redeliver` and `--confirm-delivery` finish a delivery without a new `answered` line.
// RU: `aidlc-run answer`: записывает ответ на вопрос (ответ человека или ответ координатора, который разрешает
// RU: таблица правил, с рекомендованным вариантом), доставляет его через мост источника вопроса и записывает доставку;
// RU: `--redeliver` и `--confirm-delivery` завершают доставку без новой строки `answered`.
import { verifyQuestionArtifact } from "./artifact.js";
import { RefusedError } from "../../autonomy/errors.js";
import {
  decisionFields,
  humanDecisionMessage,
} from "../../autonomy/decisions.js";
import { resolveLevel } from "../../autonomy/level.js";
import { decide, type AutonomyLevel } from "../../autonomy/rules.js";
import { UsageError } from "../../shared/errors.js";
import { oneLine, type RunContext } from "./context.js";
import {
  deliverThroughOrca,
  isTerminalHandle,
  wakeAsker,
  type DeliveryOutcome,
} from "./bridge-orca.js";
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
    await verifyQuestionArtifact(question);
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

// EN: Failed outcome when the bolt of the question cannot receive an answer (aborted, or an Orca question without a live
// EN: run), otherwise `null`.
// RU: Неудачный результат, если болт вопроса не может получить ответ (прерван или вопрос Orca без активного запуска),
// RU: иначе `null`.
async function runRefusal(
  root: string,
  question: QuestionState,
): Promise<DeliveryOutcome | null> {
  if (question.bolt === null) {
    return null;
  }
  const bolt = await new BoltStates(root, question.intent).of(question.bolt);
  if (bolt.status === "aborted") {
    return failed("none", "bolt aborted");
  }
  return question.source.backend === "orca" && !bolt.hasLiveRun
    ? failed("none", "no run record")
    : null;
}

async function deliver(
  root: string,
  run: RunContext,
  question: QuestionState,
  answer: AnsweredEvent,
  method: SubagentMethod | null,
): Promise<DeliveryOutcome> {
  await verifyQuestionArtifact(question);
  const backend = question.source.backend;
  if (backend === "session") {
    return { status: "delivered", method: "session", error: null, extra: {} };
  }
  if (backend === "hook") {
    return { status: "delivered", method: "none", error: null, extra: {} };
  }
  const refusal = await runRefusal(root, question);
  if (refusal !== null) {
    return refusal;
  }
  if (backend === "orca") {
    return deliverThroughOrca(run.env, question, answer);
  }
  const chosen =
    method ?? ((await subagentResume(root)) ? "resume" : "handoff");
  return deliverToSubagent(root, question, answer, chosen);
}

async function recordDelivery(
  run: RunContext,
  root: string,
  question: QuestionState,
  outcome: Pick<
    DeliveryOutcome,
    "status" | "method" | "error" | "replied" | "asker" | "final"
  >,
): Promise<void> {
  const line: DeliveryEvent = {
    v: 1,
    type: "delivery",
    id: question.id,
    status: outcome.status,
    method: outcome.method,
    at: run.stamp(),
    error: outcome.error,
    ...(outcome.replied === undefined ? {} : { replied: outcome.replied }),
    ...(outcome.asker === undefined ? {} : { asker: outcome.asker }),
    ...(outcome.final === undefined ? {} : { final: outcome.final }),
  };
  await withLog(root, question.intent, (_snapshot, append) => append(line));
}

async function deliverAndRecord(
  run: RunContext,
  root: string,
  question: QuestionState,
  outcome: DeliveryOutcome,
): Promise<AnswerResult> {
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
  if (outcome.status === "failed" && outcome.final === true) {
    run.warn(
      `answer of ${question.id} recorded, the reply was posted, delivery to the worker terminal failed: ${outcome.error ?? "not deliverable"}; a redelivery cannot deliver it`,
    );
    return { exitCode: 3, stdout };
  }
  if (outcome.status === "failed") {
    run.warn(
      `answer of ${question.id} recorded, delivery failed: ${outcome.error ?? "unknown"}; retry with: aidlc-run answer ${question.id} --redeliver --intent ${question.intent}`,
    );
    return { exitCode: 1, stdout };
  }
  if (outcome.status === "pending" && outcome.asker !== undefined) {
    run.stderr(
      `note: reply of ${question.id} posted; terminal ${oneLine(outcome.asker)} is not known to be idle and was not woken; confirm with: aidlc-run answer ${question.id} --confirm-delivery --intent ${question.intent} once the worker has the answer, or wake it with --redeliver\n`,
    );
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
  // EN: redelivered; other delivered answers and final failures are not redelivered.
  // RU: Доставка `reply` могла дойти до рабочего, который затем простаивал и не был разбужен, поэтому ее можно
  // RU: повторить; прочие доставленные ответы и окончательные сбои повторно не доставляются.
  const last = lastDelivery(question);
  if (last?.final === true) {
    throw new RefusedError(
      `the answer of ${request.id} cannot be redelivered: ${last.error ?? "not deliverable"}`,
    );
  }
  if (last?.status === "delivered" && last.method !== "reply") {
    throw new RefusedError(`the answer of ${request.id} is already delivered`);
  }
  if (request.method !== null && question.source.backend !== "subagent") {
    throw new UsageError("--method applies to subagent questions only");
  }
  if (last?.replied === true && question.source.backend === "orca") {
    return deliverAndRecord(
      run,
      root,
      question,
      await wakeOnly(root, run, question, answer, last),
    );
  }
  // EN: A line without `replied` (a failed reply, or a `delivered` / `reply` line written before the field) keeps the
  // EN: earlier redelivery: the reply is posted (again) and the worker woken when idle.
  // RU: Строка без `replied` (неудачный ответ или строка `delivered` / `reply`, записанная до появления поля) сохраняет
  // RU: прежнюю повторную доставку: ответ отправляется (снова), простаивающий рабочий пробуждается.
  return deliverAndRecord(
    run,
    root,
    question,
    await deliver(root, run, question, answer, request.method),
  );
}

// EN: Redelivery after a posted reply: wakes the asker recorded from the Orca reply result and never posts the reply
// EN: again; without a recorded asker in the handle form the redelivery is refused.
// RU: Повторная доставка после отправленного ответа: будит спрашивающего, записанного из результата ответа Orca, и
// RU: никогда не отправляет ответ снова; без записанного спрашивающего в форме дескриптора повтор отклоняется.
async function wakeOnly(
  root: string,
  run: RunContext,
  question: QuestionState,
  answer: AnsweredEvent,
  last: DeliveryEvent,
): Promise<DeliveryOutcome> {
  await verifyQuestionArtifact(question);
  const asker = last.asker;
  if (asker === undefined || !isTerminalHandle(asker)) {
    throw new RefusedError(
      `the reply of ${question.id} was posted and no asking terminal named by Orca is recorded; a redelivery would repeat the reply`,
    );
  }
  const refusal = await runRefusal(root, question);
  return refusal === null
    ? wakeAsker(run.env, question, answer, asker)
    : { ...refusal, replied: true, asker };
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
  // EN: The confirmed line keeps `replied` and the asker, so a later redelivery wakes only and never repeats the reply.
  // RU: Подтвержденная строка сохраняет `replied` и спрашивающего, поэтому поздняя повторная доставка только будит и
  // RU: никогда не повторяет ответ.
  await recordDelivery(run, root, question, {
    status: "delivered",
    method: last.method,
    error: null,
    ...(last.replied === undefined ? {} : { replied: last.replied }),
    ...(last.asker === undefined ? {} : { asker: last.asker }),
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
  return deliverAndRecord(
    run,
    root,
    question,
    await deliver(root, run, question, answer, request.method),
  );
}
