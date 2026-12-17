// EN: Orca question bridge against a fake Orca binary: worker ask, import with acknowledgement, reply, wake and rebind.
// RU: Мост вопросов Orca с поддельным бинарным файлом Orca: ask рабочего, импорт с подтверждением, ответ, пробуждение и
// RU: перепривязка.
import { existsSync, rmSync } from "node:fs";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, makeTempDir } from "../../shared/test-helpers.js";
import {
  askArgs,
  at,
  baseEnv,
  batch,
  blockedWaitRule,
  BOLT,
  COORDINATOR_HANDLE,
  coordinatorOrcaEnv,
  coordinatorRules,
  eventsFile,
  eventsOfType,
  HUMAN,
  idleWaitRule,
  INTENT,
  isCall,
  listed,
  makeFakeOrca,
  makeQuestionsRoot,
  ok,
  orcaMessage,
  parseJson,
  questionBody,
  questionLine,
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

const ANSWERED_ASK: OrcaRule = {
  match: ["orchestration", "ask"],
  stdout: ok({
    answer: JSON.stringify({
      schema: "aidlc-answer/v1",
      id: "@@QID@@",
      option: "approve",
      text: "Go ahead",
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

function workerEnv(orca: FakeOrca, extra: Record<string, string> = {}) {
  return baseEnv({
    AIDLC_ROLE: "worker",
    AIDLC_BACKEND: "orca",
    ORCA_CLI_COMMAND: orca.command,
    ORCA_TERMINAL_HANDLE: WORKER_HANDLE,
    ...extra,
  });
}

function askCalls(orca: FakeOrca): string[][] {
  return orca.calls().filter((argv) => isCall(argv, "orchestration", "ask"));
}

function questionArgument(argv: readonly string[]): Json {
  return JSON.parse(valueAfter(argv, "--question") ?? "{}") as Json;
}

function orcaQuestionLog(root: string, extra: Json = {}): void {
  writeLog(root, [
    questionLine({
      id: "q-0a1b2c3d",
      source: {
        backend: "orca",
        message_id: "msg_q1",
        terminal: "term_stale",
        run: RUN,
      },
      ...extra,
    }),
    shownLine("q-0a1b2c3d", at(-30)),
  ]);
  writeRunState(root, [runningEntry()]);
}

function answerArgs(extra: readonly string[] = []): string[] {
  return [
    "answer",
    "q-0a1b2c3d",
    "--intent",
    INTENT,
    "--option",
    "approve",
    "--approved-by",
    HUMAN,
    ...extra,
  ];
}

describe("worker ask through Orca", () => {
  it("calls orchestration ask with an aidlc-question body, prints the answer and leaves no events.jsonl", async () => {
    const root = makeQuestionsRoot();
    const orca = makeFakeOrca([ANSWERED_ASK]);

    const result = await run(root, askArgs(), { env: workerEnv(orca) });

    const printed = parseJson(result);
    const calls = askCalls(orca);
    expect(calls).toHaveLength(1);
    const body = questionArgument(calls[0] ?? []);
    expect(body).toMatchObject({
      schema: "aidlc-question/v1",
      intent: INTENT,
      kind: "checkpoint",
      bolt: BOLT,
      stage: STAGE,
      question: "Approve the plan?",
      options: ["approve", "reject"],
      recommendation: "approve",
    });
    expect(body["id"]).toMatch(/^q-[0-9a-f]{8}$/);
    expect(printed).toEqual({
      id: body["id"],
      option: "approve",
      text: "Go ahead",
      decided_by: "human",
    });
    expect(existsSync(eventsFile(root))).toBe(false);
  });

  it("resolves orca-ide outside an Orca terminal and orca inside one, never another binary", async () => {
    const outsideRoot = makeQuestionsRoot();
    const outsideBin = makeTempDir("aidlc-orca-bin-");
    const ide = makeFakeOrca([ANSWERED_ASK], {
      dir: outsideBin,
      name: "orca-ide",
    });
    const bareOutside = makeFakeOrca([ANSWERED_ASK], {
      dir: outsideBin,
      name: "orca",
    });
    const outside = await run(outsideRoot, askArgs(), {
      env: baseEnv({
        AIDLC_ROLE: "worker",
        AIDLC_BACKEND: "orca",
        PATH: `${outsideBin}:${process.env["PATH"] ?? ""}`,
      }),
    });
    expect(outside.exitCode, outside.stderr).toBe(0);
    expect(askCalls(ide)).toHaveLength(1);
    expect(bareOutside.calls()).toEqual([]);

    const insideRoot = makeQuestionsRoot();
    const insideBin = makeTempDir("aidlc-orca-bin-");
    const ideInside = makeFakeOrca([ANSWERED_ASK], {
      dir: insideBin,
      name: "orca-ide",
    });
    const bare = makeFakeOrca([ANSWERED_ASK], { dir: insideBin, name: "orca" });
    const inside = await run(insideRoot, askArgs(), {
      env: baseEnv({
        AIDLC_ROLE: "worker",
        AIDLC_BACKEND: "orca",
        ORCA_TERMINAL_HANDLE: WORKER_HANDLE,
        PATH: `${insideBin}:${process.env["PATH"] ?? ""}`,
      }),
    });
    expect(inside.exitCode, inside.stderr).toBe(0);
    expect(askCalls(bare)).toHaveLength(1);
    expect(ideInside.calls()).toEqual([]);
  });

  it("exits 3 with the pending message id on timeout and resumes the same Orca message without a second question", async () => {
    const root = makeQuestionsRoot();
    const orca = makeFakeOrca([RESUMED_ASK, TIMED_OUT_ASK]);

    const timedOut = await run(root, askArgs(["--timeout-ms", "20000"]), {
      env: workerEnv(orca),
    });

    expect(timedOut.exitCode, timedOut.stderr).toBe(3);
    const pending = JSON.parse(timedOut.stdout) as Json;
    const first = askCalls(orca)[0] ?? [];
    const id = questionArgument(first)["id"];
    expect(pending).toEqual({ id, status: "pending", message_id: "msg_q9" });

    const resumed = await run(root, ["ask", "--resume", String(id)], {
      env: workerEnv(orca),
    });

    expect(parseJson(resumed)).toMatchObject({
      id,
      option: "reject",
      decided_by: "human",
    });
    const calls = askCalls(orca);
    expect(calls).toHaveLength(2);
    expect(calls.filter((argv) => argv.includes("--question"))).toHaveLength(1);
    expect(valueAfter(calls[1] ?? [], "--resume")).toBe("msg_q9");
    expect(existsSync(eventsFile(root))).toBe(false);
  });

  it("exits 1 with the Orca error when Orca is not running and tries no other binary", async () => {
    const root = makeQuestionsRoot();
    const bin = makeTempDir("aidlc-orca-bin-");
    const other = makeFakeOrca([ANSWERED_ASK], { dir: bin, name: "orca-ide" });
    const otherBare = makeFakeOrca([ANSWERED_ASK], { dir: bin, name: "orca" });
    const orca = makeFakeOrca([
      {
        match: ["orchestration", "ask"],
        exitCode: 1,
        stdout: {
          ok: false,
          error: {
            code: "runtime_unavailable",
            message: "Orca is not running",
          },
        },
        stderr: "Error: Orca is not running",
      },
    ]);

    const result = await run(root, askArgs(), {
      env: workerEnv(orca, { PATH: `${bin}:${process.env["PATH"] ?? ""}` }),
    });

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain("Orca is not running");
    expect(askCalls(orca)).toHaveLength(1);
    expect(other.calls()).toEqual([]);
    expect(otherBare.calls()).toEqual([]);
    expect(existsSync(eventsFile(root))).toBe(false);
  });
});

describe("coordinator import from Orca", () => {
  it("imports an aidlc-question message once with its Orca source and acknowledges the batch", async () => {
    const root = makeQuestionsRoot();
    const body = questionBody({ id: "q-0a1b2c3d" });
    const message = orcaMessage("msg_q1", "question", JSON.stringify(body));
    const orca = makeFakeOrca([
      {
        match: ["orchestration", "check"],
        lacks: ["--ack"],
        stdout: batch("delivery_1", [message]),
      },
      ...coordinatorRules(),
    ]);

    const first = listed(
      await run(root, ["inbox", "--intent", INTENT, "--json"], {
        env: coordinatorOrcaEnv(orca),
      }),
    );
    const second = listed(
      await run(root, ["inbox", "--intent", INTENT, "--json"], {
        env: coordinatorOrcaEnv(orca),
      }),
    );

    const questions = eventsOfType(root, "question");
    expect(questions).toHaveLength(1);
    expect(questions[0]).toMatchObject({
      v: 1,
      type: "question",
      id: "q-0a1b2c3d",
      intent: INTENT,
      kind: "checkpoint",
      bolt: BOLT,
      stage: STAGE,
      question: "Approve the plan?",
      options: ["approve", "reject"],
      recommendation: "approve",
      asked_at: body["asked_at"],
      source: {
        backend: "orca",
        message_id: "msg_q1",
        terminal: WORKER_HANDLE,
        run: RUN,
      },
    });
    expect(first.map((item) => item["id"])).toEqual(["q-0a1b2c3d"]);
    expect(second.map((item) => item["id"])).toEqual(["q-0a1b2c3d"]);
    const calls = orca.calls();
    const firstCheck = calls.findIndex(
      (argv) =>
        isCall(argv, "orchestration", "check") && !argv.includes("--ack"),
    );
    const firstAck = calls.findIndex(
      (argv) =>
        isCall(argv, "orchestration", "check") &&
        valueAfter(argv, "--ack") === "delivery_1",
    );
    expect(firstCheck).toBeGreaterThanOrEqual(0);
    expect(firstAck).toBeGreaterThan(firstCheck);
  });

  it("imports free text questions and escalations without a kind, needing the human, with the raw text", async () => {
    const root = makeQuestionsRoot({ level: "autonomous" });
    const orca = makeFakeOrca([
      {
        match: ["orchestration", "check"],
        lacks: ["--ack"],
        stdout: batch("delivery_2", [
          orcaMessage(
            "msg_free",
            "question",
            "Which port should the server use?",
            {
              payload: JSON.stringify({
                taskId: "t",
                dispatchId: "ctx_1",
                question: "Which port should the server use?",
                options: [],
              }),
            },
          ),
          orcaMessage(
            "msg_esc",
            "escalation",
            "Bash denied: npm publish needs approval",
            {
              from_handle: WORKER_HANDLE,
              subject: "permission",
              thread_id: null,
            },
          ),
        ]),
      },
      ...coordinatorRules(),
    ]);

    const items = listed(
      await run(root, ["inbox", "--intent", INTENT, "--json"], {
        env: coordinatorOrcaEnv(orca),
      }),
    );

    const free = items.find(
      (item) => item["question"] === "Which port should the server use?",
    );
    const escalation = items.find(
      (item) => item["question"] === "Bash denied: npm publish needs approval",
    );
    expect(free).toMatchObject({
      kind: null,
      needs: "human",
      rule: "always-human.unclassified",
    });
    expect(escalation).toMatchObject({
      kind: null,
      needs: "human",
      rule: "always-human.unclassified",
    });
    const questions = eventsOfType(root, "question");
    expect(questions).toHaveLength(2);
    expect(
      questions.map((event) => (event["source"] as Json)["message_id"]).sort(),
    ).toEqual(["msg_esc", "msg_free"]);
  });

  it("lists two questions asked by two workers in the same second with two ids", async () => {
    const root = makeQuestionsRoot();
    const sameSecond = at(-5);
    const orca = makeFakeOrca([
      {
        match: ["orchestration", "check"],
        lacks: ["--ack"],
        stdout: batch("delivery_3", [
          orcaMessage(
            "msg_w1",
            "question",
            JSON.stringify(
              questionBody({ id: "q-00000aa1", asked_at: sameSecond }),
            ),
            {
              created_at: sameSecond,
            },
          ),
          orcaMessage(
            "msg_w2",
            "question",
            JSON.stringify(
              questionBody({
                id: "q-00000bb2",
                bolt: "unit-b-api-1a2b3c4d",
                asked_at: sameSecond,
                terminal: "term_worker-2",
              }),
            ),
            { created_at: sameSecond, from_handle: "dispatch:ctx_2" },
          ),
        ]),
      },
      ...coordinatorRules(),
    ]);

    const items = listed(
      await run(root, ["inbox", "--intent", INTENT, "--json"], {
        env: coordinatorOrcaEnv(orca),
      }),
    );

    const questions = eventsOfType(root, "question");
    expect(questions).toHaveLength(2);
    expect(new Set(questions.map((event) => event["id"])).size).toBe(2);
    expect(items.map((item) => item["id"]).sort()).toEqual([
      "q-00000aa1",
      "q-00000bb2",
    ]);
  });

  it("rebinds the run with run-use before reading messages when the coordinator handle changed", async () => {
    const root = makeQuestionsRoot();
    writeLog(root, [
      { v: 1, type: "orca-bind", run: RUN, handle: "term_old", at: at(-3600) },
    ]);
    const orca = makeFakeOrca(coordinatorRules("term_old"));

    const result = await run(root, ["inbox", "--intent", INTENT, "--json"], {
      env: coordinatorOrcaEnv(orca),
    });

    expect(result.exitCode, result.stderr).toBe(0);
    const calls = orca.calls();
    const use = calls.findIndex((argv) =>
      isCall(argv, "orchestration", "run-use"),
    );
    const check = calls.findIndex((argv) =>
      isCall(argv, "orchestration", "check"),
    );
    expect(use).toBeGreaterThanOrEqual(0);
    expect(valueAfter(calls[use] ?? [], "--id")).toBe(RUN);
    expect(check).toBeGreaterThan(use);
    expect(calls.some((argv) => argv.includes("run-create"))).toBe(false);
    expect(result.stderr).toContain(RUN);
    expect(result.stderr.trim().split("\n")).toHaveLength(1);
  });

  it("does not rebind when the run coordinator handle is the session handle", async () => {
    const root = makeQuestionsRoot();
    writeLog(root, [
      {
        v: 1,
        type: "orca-bind",
        run: RUN,
        handle: COORDINATOR_HANDLE,
        at: at(-3600),
      },
    ]);
    const orca = makeFakeOrca(coordinatorRules(COORDINATOR_HANDLE));

    const result = await run(root, ["inbox", "--intent", INTENT, "--json"], {
      env: coordinatorOrcaEnv(orca),
    });

    expect(result.exitCode, result.stderr).toBe(0);
    const calls = orca.calls();
    expect(calls.some((argv) => isCall(argv, "orchestration", "check"))).toBe(
      true,
    );
    expect(calls.some((argv) => isCall(argv, "orchestration", "run-use"))).toBe(
      false,
    );
  });
});

describe("coordinator delivery through Orca", () => {
  it("only replies to a worker still blocked in ask and records method reply", async () => {
    const root = makeQuestionsRoot();
    orcaQuestionLog(root);
    const orca = makeFakeOrca([
      replyRule(),
      blockedWaitRule,
      sendRule(),
      ...coordinatorRules(),
    ]);

    const result = await run(root, answerArgs(["--text", "Ship it"]), {
      env: coordinatorOrcaEnv(orca),
    });

    // EN: A reply to a worker that is not known to be idle stays pending until it is confirmed (f-f689a887a0ae).
    // RU: Ответ рабочему, о простое которого неизвестно, остается в ожидании до подтверждения (f-f689a887a0ae).
    expect(parseJson(result)).toMatchObject({
      id: "q-0a1b2c3d",
      delivered: false,
      backend: "orca",
      method: "reply",
      status: "pending",
    });
    const calls = orca.calls();
    const replies = calls.filter((argv) =>
      isCall(argv, "orchestration", "reply"),
    );
    expect(replies).toHaveLength(1);
    const reply = replies[0] ?? [];
    expect(valueAfter(reply, "--id")).toBe("msg_q1");
    expect(
      JSON.parse(valueAfter(reply, "--body") ?? "{}") as Json,
    ).toMatchObject({
      id: "q-0a1b2c3d",
      option: "approve",
      text: "Ship it",
      decided_by: "human",
    });
    const wait = calls.find((argv) => isCall(argv, "terminal", "wait")) ?? [];
    expect(valueAfter(wait, "--terminal")).toBe(WORKER_HANDLE);
    expect(valueAfter(wait, "--for")).toBe("tui-idle");
    expect(
      calls.findIndex((argv) => isCall(argv, "terminal", "wait")),
    ).toBeGreaterThan(
      calls.findIndex((argv) => isCall(argv, "orchestration", "reply")),
    );
    expect(calls.some((argv) => isCall(argv, "terminal", "send"))).toBe(false);
    expect(eventsOfType(root, "delivery")).toEqual([
      expect.objectContaining({
        v: 1,
        type: "delivery",
        id: "q-0a1b2c3d",
        status: "pending",
        method: "reply",
        at: "2026-10-20T15:00:00Z",
        error: null,
        replied: true,
        asker: WORKER_HANDLE,
      }),
    ]);
  });

  it("replies and then wakes an idle worker with terminal send and records the wake method", async () => {
    const root = makeQuestionsRoot();
    orcaQuestionLog(root);
    const orca = makeFakeOrca([
      replyRule(),
      idleWaitRule(),
      sendRule(),
      ...coordinatorRules(),
    ]);

    const result = await run(root, answerArgs(), {
      env: coordinatorOrcaEnv(orca),
    });

    expect(parseJson(result)).toMatchObject({
      id: "q-0a1b2c3d",
      delivered: true,
      backend: "orca",
      method: "reply+wake",
    });
    const calls = orca.calls();
    const replyAt = calls.findIndex((argv) =>
      isCall(argv, "orchestration", "reply"),
    );
    const sendAt = calls.findIndex((argv) => isCall(argv, "terminal", "send"));
    expect(replyAt).toBeGreaterThanOrEqual(0);
    expect(sendAt).toBeGreaterThan(replyAt);
    expect(
      calls.filter((argv) => isCall(argv, "terminal", "send")),
    ).toHaveLength(1);
    const send = calls[sendAt] ?? [];
    expect(valueAfter(send, "--terminal")).toBe(WORKER_HANDLE);
    expect(send).toContain("--enter");
    expect(valueAfter(send, "--wait-submit")).toBe("30");
    expect(valueAfter(send, "--text")).toBe(
      "aidlc-answer q-0a1b2c3d: option approve. Run: aidlc-run ask --resume q-0a1b2c3d",
    );
    expect(eventsOfType(root, "delivery")[0]).toMatchObject({
      id: "q-0a1b2c3d",
      status: "delivered",
      method: "reply+wake",
    });
  });

  it("escapes newlines of the answer text in the wake line and keeps the full text in the reply body", async () => {
    const root = makeQuestionsRoot();
    orcaQuestionLog(root);
    const orca = makeFakeOrca([
      replyRule(),
      idleWaitRule(),
      sendRule(),
      ...coordinatorRules(),
    ]);
    const note = "First line\nSecond line\r\nThird";

    const result = await run(root, answerArgs(["--text", note]), {
      env: coordinatorOrcaEnv(orca),
    });

    expect(result.exitCode, result.stderr).toBe(0);
    const calls = orca.calls();
    const reply =
      calls.find((argv) => isCall(argv, "orchestration", "reply")) ?? [];
    expect(
      (JSON.parse(valueAfter(reply, "--body") ?? "{}") as Json)["text"],
    ).toBe(note);
    const text =
      valueAfter(
        calls.find((argv) => isCall(argv, "terminal", "send")) ?? [],
        "--text",
      ) ?? "";
    expect(text).not.toMatch(/[\r\n]/);
    expect(text).toContain("q-0a1b2c3d");
    expect(text).toContain("First line\\nSecond line");
  });

  it("property: the wake line is one line that contains the question id for any answer text", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ unit: "grapheme", minLength: 1, maxLength: 60 }),
        async (note) => {
          const root = makeQuestionsRoot();
          orcaQuestionLog(root);
          const orca = makeFakeOrca([
            replyRule(),
            idleWaitRule(),
            sendRule(),
            ...coordinatorRules(),
          ]);
          const text = `note ${note}\n${note}`;
          const result = await run(root, answerArgs(["--text", text]), {
            env: coordinatorOrcaEnv(orca),
          });
          expect(result.exitCode, result.stderr).toBe(0);
          const send =
            orca.calls().find((argv) => isCall(argv, "terminal", "send")) ?? [];
          const line = valueAfter(send, "--text") ?? "";
          expect(line).not.toMatch(/[\r\n\u2028\u2029]/);
          expect(line).toContain("q-0a1b2c3d");
          rmSync(root, { recursive: true, force: true });
        },
      ),
      { numRuns: 6, includeErrorInReport: true },
    );
  }, 120_000);

  it("records the answer and a failed delivery when Orca is not running, and redelivers later", async () => {
    const root = makeQuestionsRoot();
    orcaQuestionLog(root);
    const down = makeFakeOrca([
      {
        match: ["orchestration"],
        exitCode: 1,
        stdout: {
          ok: false,
          error: {
            code: "runtime_unavailable",
            message: "Orca is not running",
          },
        },
      },
      {
        match: ["terminal"],
        exitCode: 1,
        stdout: {
          ok: false,
          error: {
            code: "runtime_unavailable",
            message: "Orca is not running",
          },
        },
      },
    ]);

    await run(root, answerArgs(), { env: coordinatorOrcaEnv(down) });

    expect(eventsOfType(root, "answered")).toHaveLength(1);
    expect(eventsOfType(root, "delivery")).toHaveLength(1);
    expect(eventsOfType(root, "delivery")[0]).toMatchObject({
      id: "q-0a1b2c3d",
      status: "failed",
    });
    expect(eventsOfType(root, "delivery")[0]?.["error"]).toMatch(/\S/);

    const up = makeFakeOrca([
      replyRule(),
      blockedWaitRule,
      ...coordinatorRules(),
    ]);
    const again = await run(
      root,
      ["answer", "q-0a1b2c3d", "--intent", INTENT, "--redeliver"],
      {
        env: coordinatorOrcaEnv(up),
      },
    );
    expect(again.exitCode, again.stderr).toBe(0);
    expect(eventsOfType(root, "answered")).toHaveLength(1);
    // EN: The worker still blocked in ask is not known to be idle: the reply is pending, not delivered (f-f689a887a0ae).
    // RU: О простое рабочего, все еще блокированного в ask, неизвестно: ответ в ожидании, а не доставлен
    // RU: (f-f689a887a0ae).
    expect(eventsOfType(root, "delivery")[1]).toMatchObject({
      status: "pending",
      method: "reply",
      replied: true,
      asker: WORKER_HANDLE,
    });
  });

  it("records a failed delivery with terminal gone when the reply succeeds and the wake fails", async () => {
    const root = makeQuestionsRoot();
    orcaQuestionLog(root);
    const gone = {
      ok: false,
      error: {
        code: "terminal_not_found",
        message: `Terminal ${WORKER_HANDLE} not found`,
      },
    };
    const orca = makeFakeOrca([
      replyRule(),
      { match: ["terminal", "wait"], exitCode: 1, stdout: gone },
      { match: ["terminal", "send"], exitCode: 1, stdout: gone },
      ...coordinatorRules(),
    ]);

    await run(root, answerArgs(), { env: coordinatorOrcaEnv(orca) });

    expect(
      orca.calls().filter((argv) => isCall(argv, "orchestration", "reply")),
    ).toHaveLength(1);
    expect(eventsOfType(root, "answered")).toHaveLength(1);
    const delivery = eventsOfType(root, "delivery")[0];
    expect(delivery).toMatchObject({ id: "q-0a1b2c3d", status: "failed" });
    expect(String(delivery?.["error"])).toContain("terminal gone");
  });
});
