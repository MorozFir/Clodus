// EN: Resume and delivery of the Orca question path: a died ask is re-issued with the stored timeout and retry key
// EN: against a replay-checking fake Orca, answers to plain message rows end in a recorded not-deliverable state without
// EN: a second reply, and a reply to an asker that is not known to be idle is not recorded as delivered.
// RU: Возобновление и доставка на пути вопросов Orca: прерванный ask повторяется с сохраненными тайм-аутом и ключом
// RU: повтора на поддельной Orca с проверкой повторов, ответы на простые строки сообщений завершаются записанным
// RU: состоянием "не доставляемо" без второго ответа, а ответ спрашивающему, о простое которого неизвестно, не
// RU: записывается как доставленный.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, writeFiles } from "../../shared/test-helpers.js";
import {
  answeredLine,
  askArgs,
  at,
  baseEnv,
  batch,
  blockedWaitRule,
  BOLT,
  coordinatorOrcaEnv,
  coordinatorRules,
  deliveryLine,
  eventsOfType,
  HUMAN,
  idleWaitRule,
  INTENT,
  isCall,
  listed,
  makeFakeOrca,
  makeQuestionsRoot,
  makeReplayOrca,
  NOW,
  ok,
  orcaMessage,
  questionLine,
  rawLog,
  replyRule,
  run,
  RUN,
  runningEntry,
  sendRule,
  shownLine,
  STAGE,
  valueAfter,
  WORKER_HANDLE,
  writeLog,
  writeRunState,
  type FakeOrca,
  type Json,
  type OrcaRule,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

// EN: Reason recorded for an answer to a plain message row (escalation, free text).
// RU: Причина, записываемая для ответа на простую строку сообщения (эскалация, свободный текст).
const REASON =
  "not deliverable: Orca names no asking terminal for a plain message row";

const QID = "q-0a1b2c3d";

// EN: A blocking ask whose process is killed before Orca answers.
// RU: Блокирующий ask, процесс которого убит до ответа Orca.
const DIED_ASK: OrcaRule = {
  match: ["orchestration", "ask"],
  times: 1,
  exitCode: 137,
  stderr: "Killed",
};

const ANSWERED_ASK: OrcaRule = {
  match: ["orchestration", "ask"],
  stdout: ok({
    answer: JSON.stringify({
      schema: "aidlc-answer/v1",
      id: "@@QID@@",
      option: "approve",
      text: null,
      decided_by: "human",
    }),
    messageId: "msg_q1",
    answerMessageId: "msg_a1",
    threadId: "msg_q1",
    timedOut: false,
  }),
};

const TIMED_OUT_ASK: OrcaRule = {
  match: ["orchestration", "ask"],
  lacks: ["--resume"],
  exitCode: 1,
  stdout: ok({
    answer: null,
    messageId: "msg_q9",
    threadId: "msg_q9",
    timedOut: true,
    cancelled: false,
  }),
};

const RESUMED_ASK: OrcaRule = {
  match: ["orchestration", "ask"],
  has: ["--resume"],
  stdout: ok({
    answer: JSON.stringify({
      schema: "aidlc-answer/v1",
      id: "@@QID@@",
      option: "reject",
      text: null,
      decided_by: "human",
    }),
    messageId: "msg_q9",
    answerMessageId: "msg_a9",
    timedOut: false,
  }),
};

// EN: Reply result of a plain message row: Orca returns the reply message and no question row.
// RU: Результат ответа на простую строку сообщения: Orca возвращает сообщение ответа и не возвращает строку вопроса.
const REPLY_WITHOUT_QUESTION: OrcaRule = {
  match: ["orchestration", "reply"],
  stdout: ok({
    message: { id: "msg_reply_7", type: "status" },
    duplicate: false,
  }),
};

function workerEnv(orca: FakeOrca) {
  return baseEnv({
    AIDLC_ROLE: "worker",
    AIDLC_BACKEND: "orca",
    ORCA_CLI_COMMAND: orca.command,
    ORCA_TERMINAL_HANDLE: WORKER_HANDLE,
  });
}

function askCalls(orca: FakeOrca): string[][] {
  return orca.calls().filter((argv) => isCall(argv, "orchestration", "ask"));
}

function replyCalls(orca: FakeOrca): string[][] {
  return orca.calls().filter((argv) => isCall(argv, "orchestration", "reply"));
}

function terminalCalls(orca: FakeOrca): string[][] {
  return orca.calls().filter((argv) => isCall(argv, "terminal"));
}

function sendCalls(orca: FakeOrca): string[][] {
  return orca.calls().filter((argv) => isCall(argv, "terminal", "send"));
}

function questionIdOf(argv: readonly string[]): string {
  return String(
    (JSON.parse(valueAfter(argv, "--question") ?? "{}") as Json)["id"],
  );
}

function stateFile(root: string, id: string): string {
  return join(
    root,
    "memory-bank",
    "bolts",
    BOLT,
    "run",
    "questions",
    `${id}.json`,
  );
}

function workerBody(id: string): string {
  return JSON.stringify({
    schema: "aidlc-question/v1",
    id,
    intent: INTENT,
    kind: "checkpoint",
    bolt: BOLT,
    stage: STAGE,
    question: "Approve the plan?",
    options: ["approve", "reject"],
    recommendation: "approve",
    asked_at: at(-60),
    terminal: WORKER_HANDLE,
  });
}

// EN: Escalation row of a worker (the sender handle is a claim of the worker).
// RU: Строка эскалации рабочего (дескриптор отправителя - заявление рабочего).
const ESCALATION_ROW = orcaMessage(
  "msg_esc7",
  "escalation",
  "Bash denied: npm publish needs approval",
  { from_handle: WORKER_HANDLE, subject: "permission", thread_id: null },
);

// EN: Free-text question row of a worker, without an aidlc-question body.
// RU: Строка вопроса рабочего свободным текстом, без тела aidlc-question.
const FREE_TEXT_ROW = orcaMessage(
  "msg_free7",
  "question",
  "Which port should the server use?",
  { from_handle: WORKER_HANDLE },
);

// EN: Fake Orca that hands out one batch with `row`, answers replies without a question row and would accept a wake.
// RU: Поддельная Orca, выдающая одну пачку со строкой `row`, отвечающая на reply без строки вопроса и готовая принять
// RU: пробуждение.
function rowOrca(row: Json): FakeOrca {
  return makeFakeOrca([
    {
      match: ["orchestration", "check"],
      lacks: ["--ack"],
      times: 1,
      stdout: batch("delivery_row7", [row]),
    },
    REPLY_WITHOUT_QUESTION,
    idleWaitRule(WORKER_HANDLE),
    sendRule(WORKER_HANDLE),
    ...coordinatorRules(),
  ]);
}

// EN: Imports the row through `inbox` and returns the question id of the Orca message `messageId`.
// RU: Импортирует строку через `inbox` и возвращает идентификатор вопроса сообщения Orca `messageId`.
async function importRow(
  root: string,
  orca: FakeOrca,
  messageId: string,
): Promise<string> {
  const inbox = await run(root, ["inbox", "--intent", INTENT, "--json"], {
    env: coordinatorOrcaEnv(orca),
  });
  expect(inbox.exitCode, inbox.stderr).toBe(0);
  const question = eventsOfType(root, "question").find(
    (event) => (event["source"] as Json)["message_id"] === messageId,
  );
  expect(question, rawLog(root)).toBeDefined();
  return String(question?.["id"]);
}

function answerRowArgs(id: string): string[] {
  return [
    "answer",
    id,
    "--intent",
    INTENT,
    "--option",
    "port 8080",
    "--text",
    "Use port 8080",
    "--approved-by",
    HUMAN,
  ];
}

// EN: Orca question of bolt BOLT with a running run; the terminal named in the row is stale and never woken.
// RU: Вопрос Orca болта BOLT с активным запуском; терминал, названный в строке, устарел и никогда не пробуждается.
function seedOrcaQuestion(root: string): void {
  writeLog(root, [
    questionLine({
      id: QID,
      source: {
        backend: "orca",
        message_id: "msg_q1",
        terminal: "term_stale",
        run: RUN,
      },
    }),
    shownLine(QID, at(-30)),
  ]);
  writeRunState(root, [runningEntry()]);
}

function answerArgs(): string[] {
  return [
    "answer",
    QID,
    "--intent",
    INTENT,
    "--option",
    "approve",
    "--approved-by",
    HUMAN,
  ];
}

const REDELIVER = ["answer", QID, "--intent", INTENT, "--redeliver"];
const UNDELIVERED = ["inbox", "--intent", INTENT, "--undelivered", "--json"];

describe("resume of a died Orca ask", () => {
  it("ask-resume-and-delivery#AC-1 re-issues a died ask with the stored timeout and retry key and the replay-checking Orca accepts it", async () => {
    // EN: Arrange: the first ask with a 20 s timeout dies before Orca answers; Orca keeps the receipt of its key.
    // RU: Подготовка: первый ask с тайм-аутом 20 с прерывается до ответа Orca; Orca хранит квитанцию его ключа.
    const root = makeQuestionsRoot();
    const orca = makeReplayOrca([DIED_ASK, ANSWERED_ASK]);
    const env = workerEnv(orca);
    const died = await run(root, askArgs(["--timeout-ms", "20000"]), { env });
    expect(died.exitCode).not.toBe(0);
    const first = askCalls(orca)[0] ?? [];
    const id = questionIdOf(first);
    const stored = JSON.parse(
      readFileSync(stateFile(root, id), "utf8"),
    ) as Json;

    // EN: Act: resume with another timeout of the resume call.
    // RU: Действие: возобновление с другим тайм-аутом вызова возобновления.
    const resumed = await run(
      root,
      ["ask", "--resume", id, "--timeout-ms", "45000"],
      { env },
    );

    // EN: Assert: the re-issued ask carries the stored body, key and timeout and Orca answers it.
    // RU: Проверка: повторный ask несет сохраненные тело, ключ и тайм-аут, и Orca на него отвечает.
    expect(resumed.exitCode, resumed.stderr).toBe(0);
    expect(JSON.parse(resumed.stdout) as Json).toEqual({
      id,
      option: "approve",
      text: null,
      decided_by: "human",
    });
    const asks = askCalls(orca);
    expect(asks).toHaveLength(2);
    const second = asks[1] ?? [];
    expect(second).not.toContain("--resume");
    expect(valueAfter(second, "--timeout-ms")).toBe("20000");
    expect(valueAfter(second, "--retry-request")).toBe(
      valueAfter(first, "--retry-request"),
    );
    expect(valueAfter(second, "--question")).toBe(
      valueAfter(first, "--question"),
    );
    expect(stored["timeout_ms"]).toBe(20000);
  });

  it("ask-resume-and-delivery AC-1 regression: waits on a known message id with the timeout of the resume call", async () => {
    const root = makeQuestionsRoot();
    const orca = makeReplayOrca([RESUMED_ASK, TIMED_OUT_ASK]);
    const env = workerEnv(orca);
    const timedOut = await run(root, askArgs(["--timeout-ms", "20000"]), {
      env,
    });
    expect(timedOut.exitCode, timedOut.stderr).toBe(3);
    const id = questionIdOf(askCalls(orca)[0] ?? []);

    const resumed = await run(
      root,
      ["ask", "--resume", id, "--timeout-ms", "45000"],
      { env },
    );

    expect(resumed.exitCode, resumed.stderr).toBe(0);
    expect(JSON.parse(resumed.stdout) as Json).toMatchObject({
      id,
      option: "reject",
    });
    const asks = askCalls(orca);
    expect(asks).toHaveLength(2);
    const second = asks[1] ?? [];
    expect(valueAfter(second, "--resume")).toBe("msg_q9");
    expect(valueAfter(second, "--timeout-ms")).toBe("45000");
    expect(second).not.toContain("--question");
  });

  it("ask-resume-and-delivery AC-1 regression: re-issues a died ask of a state file without a stored timeout with the timeout of the resume call", async () => {
    // EN: Arrange: a state file written before the timeout was stored: question body and retry key, no timeout_ms.
    // RU: Подготовка: файл состояния, записанный до сохранения тайм-аута: тело вопроса и ключ повтора, без timeout_ms.
    const root = makeQuestionsRoot();
    const id = "q-0000abcd";
    const key = "3f2c8a9e-1b4d-4c6e-8a7f-0d1e2f3a4b5c";
    const body = workerBody(id);
    writeFiles(root, {
      [`memory-bank/bolts/${BOLT}/run/questions/${id}.json`]: `${JSON.stringify(
        {
          id,
          intent: INTENT,
          bolt: BOLT,
          message_id: null,
          status: "asking",
          question: body,
          retry_request: key,
        },
      )}\n`,
    });
    const orca = makeReplayOrca([ANSWERED_ASK]);

    const resumed = await run(
      root,
      ["ask", "--resume", id, "--timeout-ms", "45000"],
      { env: workerEnv(orca) },
    );

    expect(resumed.exitCode, resumed.stderr).toBe(0);
    const asks = askCalls(orca);
    expect(asks).toHaveLength(1);
    const call = asks[0] ?? [];
    expect(valueAfter(call, "--timeout-ms")).toBe("45000");
    expect(valueAfter(call, "--retry-request")).toBe(key);
    expect(valueAfter(call, "--question")).toBe(body);
  });

  it("fixture contract: the replay-checking Orca rejects a replay with another timeout as request_mismatch", () => {
    const orca = makeReplayOrca([ANSWERED_ASK]);
    const key = "0b1c2d3e-4f50-4617-8293-a4b5c6d7e8f9";
    const body = workerBody("q-0000abce");
    const ask = (timeoutMs: string) =>
      spawnSync(
        orca.command,
        [
          "orchestration",
          "ask",
          "--question",
          body,
          "--retry-request",
          key,
          "--timeout-ms",
          timeoutMs,
          "--json",
        ],
        { encoding: "utf8" },
      );

    const first = ask("20000");
    const changed = ask("45000");
    const same = ask("20000");

    expect(first.status, first.stderr).toBe(0);
    expect(changed.status).toBe(1);
    expect(JSON.parse(changed.stdout) as Json).toEqual({
      ok: false,
      error: {
        code: "request_mismatch",
        message: `Mutation request ${key} was already used with different input.`,
      },
    });
    expect(same.status, same.stderr).toBe(0);
    expect(JSON.parse(same.stdout) as Json).toMatchObject({
      ok: true,
      result: { messageId: "msg_q1" },
    });
    expect(orca.calls()).toHaveLength(3);
  });
});

describe("delivery of an answer to a plain Orca message row", () => {
  it("ask-resume-and-delivery#AC-2 reports an answer to an escalation row as not deliverable with the reason and exit 3", async () => {
    const root = makeQuestionsRoot();
    const orca = rowOrca(ESCALATION_ROW);
    const id = await importRow(root, orca, "msg_esc7");

    const result = await run(root, answerRowArgs(id), {
      env: coordinatorOrcaEnv(orca),
    });

    expect(result.exitCode, result.stderr).toBe(3);
    expect(JSON.parse(result.stdout) as Json).toMatchObject({
      id,
      delivered: false,
      backend: "orca",
      status: "failed",
      error: REASON,
    });
    expect(result.stderr).toContain("not deliverable");
    expect(eventsOfType(root, "answered")).toHaveLength(1);
    expect(eventsOfType(root, "delivery")).toEqual([
      expect.objectContaining({
        id,
        status: "failed",
        method: "reply",
        error: REASON,
        final: true,
        replied: true,
      }),
    ]);
    expect(replyCalls(orca)).toHaveLength(1);
    expect(terminalCalls(orca)).toEqual([]);
  });

  it("ask-resume-and-delivery#AC-2 reports an answer to a free-text message row as not deliverable and sends no terminal call", async () => {
    const root = makeQuestionsRoot();
    const orca = rowOrca(FREE_TEXT_ROW);
    const id = await importRow(root, orca, "msg_free7");

    const result = await run(root, answerRowArgs(id), {
      env: coordinatorOrcaEnv(orca),
    });

    // EN: Neither the sender of the row nor any other terminal is waited on or woken.
    // RU: Ни отправитель строки, ни другой терминал не ожидаются и не пробуждаются.
    expect(terminalCalls(orca)).toEqual([]);
    expect(replyCalls(orca)).toHaveLength(1);
    expect(result.exitCode, result.stderr).toBe(3);
    expect(eventsOfType(root, "delivery")).toEqual([
      expect.objectContaining({
        id,
        status: "failed",
        error: REASON,
        final: true,
        replied: true,
      }),
    ]);
  });

  it("ask-resume-and-delivery#AC-2 does not post a second reply on --redeliver of a not deliverable answer", async () => {
    // EN: Arrange: an answer to a free-text row, recorded as not deliverable after one reply.
    // RU: Подготовка: ответ на строку свободного текста, записанный как не доставляемый после одного reply.
    const root = makeQuestionsRoot();
    const orca = rowOrca(FREE_TEXT_ROW);
    const env = coordinatorOrcaEnv(orca);
    const id = await importRow(root, orca, "msg_free7");
    await run(root, answerRowArgs(id), { env });

    // EN: Act: redeliver twice (n = 2 of the property "any number of redeliveries keeps one reply").
    // RU: Действие: повторная доставка дважды (n = 2 свойства "любое число повторов сохраняет один reply").
    const attempts: Awaited<ReturnType<typeof run>>[] = [];
    for (const time of [at(30), at(60)]) {
      attempts.push(
        await run(root, ["answer", id, "--intent", INTENT, "--redeliver"], {
          env,
          now: time,
        }),
      );
    }

    // EN: Assert: each redelivery is refused with the recorded reason; one reply in total, no new delivery line.
    // RU: Проверка: каждая повторная доставка отклонена с записанной причиной; всего один reply, новых строк доставки
    // RU: нет.
    for (const attempt of attempts) {
      expect(attempt.exitCode, attempt.stderr).toBe(3);
      expect(attempt.stderr).toContain("not deliverable");
    }
    expect(replyCalls(orca)).toHaveLength(1);
    expect(terminalCalls(orca)).toEqual([]);
    expect(eventsOfType(root, "delivery")).toHaveLength(1);
  });

  it("ask-resume-and-delivery#AC-2 lists no final not deliverable answer in inbox --undelivered", async () => {
    // EN: Arrange: a control answer with an ordinary failed delivery, then an answer to a free-text row.
    // RU: Подготовка: контрольный ответ с обычной неудачной доставкой, затем ответ на строку свободного текста.
    const root = makeQuestionsRoot();
    writeLog(root, [
      questionLine({
        id: "q-0000000b",
        bolt: null,
        stage: null,
        source: {
          backend: "orca",
          message_id: "msg_q2",
          terminal: null,
          run: RUN,
        },
      }),
      answeredLine("q-0000000b", at(-60)),
      deliveryLine("q-0000000b", at(-60)),
    ]);
    const orca = rowOrca(FREE_TEXT_ROW);
    const id = await importRow(root, orca, "msg_free7");
    await run(root, answerRowArgs(id), { env: coordinatorOrcaEnv(orca) });

    const undelivered = listed(await run(root, UNDELIVERED, { now: at(30) }));

    expect(undelivered.map((item) => item["id"])).toEqual(["q-0000000b"]);
  });
});

describe("delivery to the asker named by Orca", () => {
  it("ask-resume-and-delivery#AC-2 --redeliver of a pending reply with a recorded asker sends the wake only", async () => {
    // EN: Arrange: the first idle wait times out (pending reply), later waits find the asker idle.
    // RU: Подготовка: первое ожидание простоя истекает (ответ в ожидании), последующие находят спрашивающего в простое.
    const root = makeQuestionsRoot();
    seedOrcaQuestion(root);
    const orca = makeFakeOrca([
      replyRule(WORKER_HANDLE),
      { ...blockedWaitRule, times: 1 },
      idleWaitRule(WORKER_HANDLE),
      sendRule(WORKER_HANDLE),
      ...coordinatorRules(),
    ]);
    const env = coordinatorOrcaEnv(orca);
    const answered = await run(root, answerArgs(), { env });
    expect(answered.exitCode, answered.stderr).toBe(0);
    expect(eventsOfType(root, "delivery")).toEqual([
      expect.objectContaining({
        status: "pending",
        method: "reply",
        replied: true,
        asker: WORKER_HANDLE,
      }),
    ]);

    // EN: Act: redeliver twice.
    // RU: Действие: повторная доставка дважды.
    const first = await run(root, REDELIVER, { env, now: at(30) });
    const second = await run(root, REDELIVER, { env, now: at(60) });

    // EN: Assert: the first redelivery wakes the stored asker without a reply, the second is refused; one reply total.
    // RU: Проверка: первая повторная доставка будит сохраненного спрашивающего без reply, вторая отклонена; всего один
    // RU: reply.
    expect(first.exitCode, first.stderr).toBe(0);
    expect(JSON.parse(first.stdout) as Json).toMatchObject({
      id: QID,
      delivered: true,
      method: "reply+wake",
      status: "delivered",
    });
    expect(second.exitCode).toBe(3);
    expect(replyCalls(orca)).toHaveLength(1);
    const sends = sendCalls(orca);
    expect(sends).toHaveLength(1);
    expect(valueAfter(sends[0] ?? [], "--terminal")).toBe(WORKER_HANDLE);
    expect(valueAfter(sends[0] ?? [], "--text")).toBe(
      `aidlc-answer ${QID}: option approve. Run: aidlc-run ask --resume ${QID}`,
    );
    expect(eventsOfType(root, "delivery")).toEqual([
      expect.objectContaining({ status: "pending", method: "reply" }),
      expect.objectContaining({
        status: "delivered",
        method: "reply+wake",
        at: at(30),
      }),
    ]);
  });

  it("ask-resume-and-delivery AC-2 regression: wakes an idle asker named by Orca and records reply+wake as delivered", async () => {
    const root = makeQuestionsRoot();
    seedOrcaQuestion(root);
    const orca = makeFakeOrca([
      replyRule(WORKER_HANDLE),
      idleWaitRule(WORKER_HANDLE),
      sendRule(WORKER_HANDLE),
      ...coordinatorRules(),
    ]);

    const result = await run(root, answerArgs(), {
      env: coordinatorOrcaEnv(orca),
    });

    expect(result.exitCode, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout) as Json).toMatchObject({
      id: QID,
      delivered: true,
      method: "reply+wake",
      status: "delivered",
    });
    expect(replyCalls(orca)).toHaveLength(1);
    const sends = sendCalls(orca);
    expect(sends).toHaveLength(1);
    expect(valueAfter(sends[0] ?? [], "--terminal")).toBe(WORKER_HANDLE);
    expect(eventsOfType(root, "delivery")).toEqual([
      expect.objectContaining({
        id: QID,
        status: "delivered",
        method: "reply+wake",
      }),
    ]);
  });

  it("ask-resume-and-delivery#AC-3 records pending and not delivered when the idle wait of the asker times out", async () => {
    const root = makeQuestionsRoot();
    seedOrcaQuestion(root);
    const orca = makeFakeOrca([
      replyRule(WORKER_HANDLE),
      blockedWaitRule,
      sendRule(WORKER_HANDLE),
      ...coordinatorRules(),
    ]);

    const result = await run(root, answerArgs(), {
      env: coordinatorOrcaEnv(orca),
    });

    // EN: Assert: the reply was sent, the worker is not known to be blocked in ask, so the delivery stays pending.
    // RU: Проверка: reply отправлен, о блокировке рабочего в ask неизвестно, поэтому доставка остается в ожидании.
    expect(result.exitCode, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout) as Json).toMatchObject({
      id: QID,
      delivered: false,
      backend: "orca",
      method: "reply",
      status: "pending",
    });
    expect(eventsOfType(root, "delivery")).toEqual([
      expect.objectContaining({
        id: QID,
        status: "pending",
        method: "reply",
        at: NOW,
        replied: true,
        asker: WORKER_HANDLE,
      }),
    ]);
    expect(replyCalls(orca)).toHaveLength(1);
    expect(sendCalls(orca)).toEqual([]);

    // EN: The pending delivery is listed after 600 s with the confirm command and finished by --confirm-delivery.
    // RU: Ожидающая доставка выводится через 600 с с командой подтверждения и завершается --confirm-delivery.
    const early = listed(await run(root, UNDELIVERED, { now: at(60) }));
    expect(early).toEqual([]);
    const late = listed(await run(root, UNDELIVERED, { now: at(601) }));
    expect(late).toEqual([
      expect.objectContaining({
        id: QID,
        status: "pending",
        method: "reply",
        command: `aidlc-run answer ${QID} --confirm-delivery --intent ${INTENT}`,
      }),
    ]);
    const confirmed = await run(
      root,
      ["answer", QID, "--intent", INTENT, "--confirm-delivery"],
      { now: at(620) },
    );
    expect(confirmed.exitCode, confirmed.stderr).toBe(0);
    expect(eventsOfType(root, "delivery")[1]).toMatchObject({
      id: QID,
      status: "delivered",
      method: "reply",
      at: at(620),
    });
  });

  it("ask-resume-and-delivery#AC-3 records failed and not delivered when the asker is idle and the wake is rejected", async () => {
    const root = makeQuestionsRoot();
    seedOrcaQuestion(root);
    const orca = makeFakeOrca([
      replyRule(WORKER_HANDLE),
      idleWaitRule(WORKER_HANDLE),
      {
        match: ["terminal", "send"],
        stdout: ok({
          send: { handle: WORKER_HANDLE, accepted: false, bytesWritten: 0 },
        }),
      },
      ...coordinatorRules(),
    ]);

    const result = await run(root, answerArgs(), {
      env: coordinatorOrcaEnv(orca),
    });

    expect(result.exitCode, result.stderr).toBe(1);
    expect(JSON.parse(result.stdout) as Json).toMatchObject({
      id: QID,
      delivered: false,
      method: "reply+wake",
      status: "failed",
    });
    expect(eventsOfType(root, "delivery")).toEqual([
      expect.objectContaining({
        id: QID,
        status: "failed",
        method: "reply+wake",
      }),
    ]);
    expect(replyCalls(orca)).toHaveLength(1);
  });
});
