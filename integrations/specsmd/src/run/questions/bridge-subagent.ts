import { verifyQuestionArtifact } from "./artifact.js";
// EN: Subagent `needs-decision` protocol: the handoff file and the result block written by a subagent `ask`, the import
// EN: of the final result by the coordinator, and the delivery by resume or by the handoff file.
// RU: Протокол `needs-decision` субагента: файл передачи и блок результата от `ask` субагента, импорт итогового
// RU: результата координатором и доставка возобновлением или через файл передачи.
import { mkdir, readFile, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { parseDocument } from "yaml";
import { UsageError } from "../../shared/errors.js";
import { writeAtomic } from "../../shared/fs-atomic.js";
import {
  asRecord,
  escapeControl,
  parseJsonText,
  stringField,
  type RunContext,
} from "./context.js";
import { questionFieldsOf } from "./fields.js";
import { withLog } from "./log.js";
import type { AskOutcome, DeliveryOutcome } from "./bridge-orca.js";
import { isInsideWorktree, listWorktrees } from "./worktrees.js";
import {
  NEEDS_DECISION_SCHEMA,
  type AnsweredEvent,
  type QuestionEvent,
  type QuestionFields,
  type QuestionState,
} from "./types.js";

// EN: Largest result file read by `--import-result`.
// RU: Наибольший файл результата, читаемый `--import-result`.
const MAX_RESULT_BYTES = 4 * 1024 * 1024;
// EN: Opening fence of a block, after an optional prefix of indentation and `>` quote markers.
// RU: Открывающая ограда блока после необязательного префикса из отступов и маркеров цитаты `>`.
const OPENING = /^([ \t>]*)```aidlc-needs-decision[ \t]*$/;
const CLOSING = /^```[ \t]*$/;
const BLOCK_NAME = "aidlc-needs-decision";
const AGENT_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

// EN: Delivery method of a subagent answer.
// RU: Способ доставки ответа субагенту.
export type SubagentMethod = "resume" | "handoff";

function handoffSuffix(intent: string, bolt: string, id: string): string {
  return `/memory-bank/intents/${intent}/runs/${bolt}/needs-decision-${id}.json`;
}

/**
 * EN: Subagent `ask`: writes the handoff file `memory-bank/intents/<intent>/runs/<bolt>/needs-decision-<q-id>.json` in
 * EN: the work tree and prints the `aidlc-needs-decision` block with the instruction to end the turn with it.
 * RU: `ask` субагента: пишет файл передачи `memory-bank/intents/<intent>/runs/<bolt>/needs-decision-<q-id>.json` в
 * RU: рабочем дереве и печатает блок `aidlc-needs-decision` с указанием завершить им ход.
 */
export async function askThroughSubagent(
  run: RunContext,
  fields: QuestionFields,
): Promise<AskOutcome> {
  if (fields.bolt === null) {
    throw new UsageError(
      "a subagent question needs --bolt and --stage: the handoff file lives under runs/<bolt>/",
    );
  }
  const handoff = join(
    run.root,
    "memory-bank",
    "intents",
    fields.intent,
    "runs",
    fields.bolt,
    `needs-decision-${fields.id}.json`,
  );
  const block = { schema: NEEDS_DECISION_SCHEMA, question: fields, handoff };
  await mkdir(dirname(handoff), { recursive: true });
  await writeAtomic(handoff, `${JSON.stringify(block, null, 2)}\n`);
  const stdout = [
    `Decision ${fields.id} needs the coordinator. End your turn now: put the block below at the end of your final result,`,
    "and do not continue the stage until a resume message or a new run brings the answer.",
    "```aidlc-needs-decision",
    JSON.stringify(block),
    "```",
    "",
  ].join("\n");
  return { exitCode: 0, stdout };
}

// EN: Line without the block prefix: the prefix itself, or the prefix without trailing blanks for an empty line.
// RU: Строка без префикса блока: сам префикс либо префикс без конечных пробелов для пустой строки.
function unprefixed(line: string, prefix: string): string | null {
  if (line.startsWith(prefix)) {
    return line.slice(prefix.length);
  }
  const bare = prefix.trimEnd();
  return line.trimEnd() === bare ? "" : null;
}

/**
 * EN: Contents of the complete `aidlc-needs-decision` fenced blocks of a result; a block may be indented or quoted
 * EN: with `> ` (the prefix of its opening fence is removed from every line). An unclosed block is not returned.
 * RU: Содержимое полных огражденных блоков `aidlc-needs-decision` результата; блок может иметь отступ или цитату `> `
 * RU: (префикс открывающей ограды снимается с каждой строки). Незакрытый блок не возвращается.
 */
export function needsDecisionBlocks(text: string): string[] {
  const lines = text.split(/\r?\n/);
  const blocks: string[] = [];
  let index = 0;
  while (index < lines.length) {
    const prefix = OPENING.exec(lines[index] ?? "")?.[1];
    index += 1;
    if (prefix === undefined) {
      continue;
    }
    const body: string[] = [];
    while (index < lines.length) {
      const line = unprefixed(lines[index] ?? "", prefix);
      if (line === null) {
        break;
      }
      index += 1;
      if (CLOSING.test(line)) {
        blocks.push(body.join("\n"));
        break;
      }
      body.push(line);
    }
  }
  return blocks;
}

// EN: Question and handoff path of the single `aidlc-needs-decision` block of a result; `null` without a block.
// RU: Вопрос и путь передачи из единственного блока `aidlc-needs-decision` результата; `null` без блока.
function resultBlock(
  text: string,
  intent: string,
): { fields: QuestionFields; handoff: string } | null {
  const blocks = needsDecisionBlocks(text);
  if (blocks.length === 0) {
    if (text.includes(BLOCK_NAME)) {
      throw new UsageError(
        `the result names ${BLOCK_NAME} but holds no complete fenced block of it`,
      );
    }
    return null;
  }
  if (blocks.length > 1) {
    throw new UsageError(
      `the result holds ${String(blocks.length)} aidlc-needs-decision blocks: one question per return`,
    );
  }
  const document = asRecord(parseJsonText(blocks[0] ?? ""));
  if (document?.["schema"] !== NEEDS_DECISION_SCHEMA) {
    throw new UsageError(
      `the aidlc-needs-decision block is not valid ${NEEDS_DECISION_SCHEMA} JSON`,
    );
  }
  const fields = questionFieldsOf(document["question"], intent);
  if (fields === null || fields.bolt === null) {
    throw new UsageError(
      `the aidlc-needs-decision block holds no valid question of intent ${intent} with a bolt and a stage`,
    );
  }
  const handoff = stringField(document, "handoff");
  if (
    handoff === null ||
    !handoff.startsWith("/") ||
    !handoff.endsWith(handoffSuffix(intent, fields.bolt, fields.id))
  ) {
    throw new UsageError(
      `the handoff path of the aidlc-needs-decision block must be an absolute path ending in ${handoffSuffix(intent, fields.bolt, fields.id)}`,
    );
  }
  return { fields, handoff };
}

async function readResult(file: string): Promise<string> {
  const info = await stat(file).catch(() => null);
  if (info === null || !info.isFile()) {
    throw new UsageError(`result file ${file} does not exist`);
  }
  if (info.size > MAX_RESULT_BYTES) {
    throw new UsageError(
      `result file ${file} is larger than ${String(MAX_RESULT_BYTES)} bytes`,
    );
  }
  return readFile(file, "utf8");
}

/**
 * EN: `inbox --import-result <file> --agent-id <id>`: appends the question of the result block once (deduplicated by
 * EN: id); `no decision requested` without a block; exit 2 for an invalid or a second block.
 * RU: `inbox --import-result <file> --agent-id <id>`: один раз дописывает вопрос из блока результата (без повторов по
 * RU: идентификатору); `no decision requested` без блока; код 2 для неверного или второго блока.
 */
export async function importSubagentResult(
  run: RunContext,
  root: string,
  intent: string,
  file: string,
  agentId: string,
): Promise<string> {
  if (!AGENT_ID.test(agentId)) {
    throw new UsageError(`invalid --agent-id ${JSON.stringify(agentId)}`);
  }
  const block = resultBlock(await readResult(file), intent);
  if (block === null) {
    return "no decision requested\n";
  }
  const { fields, handoff } = block;
  return withLog(root, intent, async (snapshot, append) => {
    const known = snapshot.questions.find((item) => item.id === fields.id);
    if (known !== undefined) {
      if (
        known.source.backend === "subagent" &&
        known.source["handoff"] === handoff
      ) {
        return `already imported ${fields.id}\n`;
      }
      throw new UsageError(
        `question id ${fields.id} is already in the log with another source`,
      );
    }
    const event: QuestionEvent = {
      v: 1,
      type: "question",
      ...fields,
      asked_at: fields.asked_at === "" ? run.stamp() : fields.asked_at,
      source: { backend: "subagent", agent_id: agentId, handoff },
    };
    await append(event);
    return `imported ${fields.id}\n`;
  });
}

/**
 * EN: Capability `subagent_resume` of `memory-bank/execution.yaml` (default `true`), read tolerantly.
 * RU: Возможность `subagent_resume` из `memory-bank/execution.yaml` (по умолчанию `true`), читается терпимо.
 */
export async function subagentResume(root: string): Promise<boolean> {
  const text = await readFile(
    join(root, "memory-bank", "execution.yaml"),
    "utf8",
  ).catch(() => null);
  if (text === null) {
    return true;
  }
  const value = asRecord(parseDocument(text).toJS() as unknown)?.[
    "subagent_resume"
  ];
  return typeof value === "boolean" ? value : true;
}

function answerNote(id: string, answer: AnsweredEvent): string {
  const note =
    answer.text === null || answer.text === ""
      ? ""
      : `; note: ${escapeControl(answer.text)}`;
  return `aidlc-answer ${id}: option ${escapeControl(answer.option)}${note}`;
}

const failed = (method: SubagentMethod, error: string): DeliveryOutcome => ({
  status: "failed",
  method,
  error,
  extra: {},
});

async function writeHandoffAnswer(
  root: string,
  question: QuestionState,
  answer: AnsweredEvent,
  handoff: string,
): Promise<string | null> {
  const suffix = handoffSuffix(
    question.intent,
    question.bolt ?? "",
    question.id,
  );
  if (
    !handoff.endsWith(suffix) ||
    !isInsideWorktree(handoff, await listWorktrees(root))
  ) {
    return `handoff file ${handoff} is not inside a work tree of the repository`;
  }
  const text = await readFile(handoff, "utf8").catch(() => null);
  if (text === null) {
    return `handoff file ${handoff} is missing`;
  }
  const document = asRecord(parseJsonText(text));
  const stored = asRecord(document?.["question"]);
  if (
    document?.["schema"] !== NEEDS_DECISION_SCHEMA ||
    stored?.["id"] !== question.id
  ) {
    return `handoff file ${handoff} is not the ${NEEDS_DECISION_SCHEMA} file of ${question.id}`;
  }
  const record = {
    id: question.id,
    option: answer.option,
    text: answer.text,
    decided_by: answer.decided_by,
    at: answer.at,
  };
  await verifyQuestionArtifact(question);
  await writeAtomic(
    handoff,
    `${JSON.stringify({ ...document, answer: record }, null, 2)}\n`,
  );
  return null;
}

/**
 * EN: Delivers an answer to a subagent question: `resume` prints the message for SendMessage (delivery `pending` until
 * EN: `--confirm-delivery`); `handoff` writes the answer into the handoff file and prints the brief preamble of a new run.
 * RU: Доставляет ответ на вопрос субагента: `resume` печатает сообщение для SendMessage (доставка `pending` до
 * RU: `--confirm-delivery`); `handoff` пишет ответ в файл передачи и печатает преамбулу задания нового запуска.
 */
export async function deliverToSubagent(
  root: string,
  question: QuestionState,
  answer: AnsweredEvent,
  method: SubagentMethod,
): Promise<DeliveryOutcome> {
  await verifyQuestionArtifact(question);
  const where = `bolt ${question.bolt ?? "-"} stage ${question.stage ?? "-"}`;
  if (method === "resume") {
    return {
      status: "pending",
      method,
      error: null,
      extra: {
        agent_id: stringField(question.source, "agent_id"),
        message: `${answerNote(question.id, answer)}. Continue ${where} with this answer.`,
      },
    };
  }
  const handoff = stringField(question.source, "handoff");
  if (handoff === null) {
    return failed(method, "the question has no handoff file");
  }
  const problem = await writeHandoffAnswer(root, question, answer, handoff);
  if (problem !== null) {
    return failed(method, problem);
  }
  return {
    status: "delivered",
    method,
    error: null,
    extra: {
      handoff,
      brief_preamble: `Resume ${where} from handoff ${handoff}`,
    },
  };
}
