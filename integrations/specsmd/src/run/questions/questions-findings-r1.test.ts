// EN: Repro tests of the verify round 1 findings on the question commands: wake target, delivery status, worker state
// EN: before the blocking ask, acknowledgement failure, quoted result blocks and control characters in errors.
// RU: Тесты-воспроизведения замечаний первого раунда проверки по командам вопросов: адресат пробуждения, статус
// RU: доставки, состояние рабочего до блокирующего ask, сбой подтверждения, цитированные блоки результата и управляющие
// RU: символы в ошибках.
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, makeTempDir } from "../../shared/test-helpers.js";
import {
  answeredLine,
  askArgs,
  at,
  baseEnv,
  batch,
  BOLT,
  coordinatorOrcaEnv,
  coordinatorRules,
  deliveryLine,
  eventsOfType,
  HUMAN,
  idleWaitRule,
  INTENT,
  isCall,
  makeFakeOrca,
  makeQuestionsRoot,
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

const VICTIM = "term_victim-9";

// EN: Reply result of an Orca message that has no Orca question row (no asker handle).
// RU: Результат ответа на сообщение Orca без строки вопроса Orca (без дескриптора спрашивающего).
const REPLY_WITHOUT_ASKER: OrcaRule = {
  match: ["orchestration", "reply"],
  stdout: ok({
    message: { id: "msg_reply_9", type: "status" },
    duplicate: false,
  }),
};

function workerBody(id: string, extra: Json = {}): string {
  return JSON.stringify({
    schema: "aidlc-question/v1",
    id,
    intent: INTENT,
    kind: "procedural",
    bolt: null,
    stage: null,
    question: "Apply the lint fix?",
    options: ["fix", "skip"],
    recommendation: "fix",
    asked_at: at(-60),
    terminal: VICTIM,
    ...extra,
  });
}

function terminalCalls(orca: FakeOrca): string[][] {
  return orca.calls().filter((argv) => isCall(argv, "terminal"));
}

describe("wake target of an Orca answer", () => {
  it("never wakes the terminal named in the worker body and wakes only the escalation sender", async () => {
    const root = makeQuestionsRoot();
    const orca = makeFakeOrca([
      {
        match: ["orchestration", "check"],
        lacks: ["--ack"],
        times: 1,
        stdout: batch("delivery_e1", [
          orcaMessage("msg_esc9", "escalation", workerBody("q-0badc0de"), {
            from_handle: WORKER_HANDLE,
            subject: "lint",
            thread_id: null,
          }),
        ]),
      },
      REPLY_WITHOUT_ASKER,
      idleWaitRule(WORKER_HANDLE),
      sendRule(WORKER_HANDLE),
      ...coordinatorRules(),
    ]);
    const env = coordinatorOrcaEnv(orca);
    const inbox = await run(root, ["inbox", "--intent", INTENT, "--json"], {
      env,
    });
    expect(inbox.exitCode, inbox.stderr).toBe(0);

    await run(
      root,
      [
        "answer",
        "q-0badc0de",
        "--intent",
        INTENT,
        "--option",
        "fix",
        "--approved-by",
        HUMAN,
      ],
      { env },
    );

    expect(eventsOfType(root, "answered")).toHaveLength(1);
    const terminals = terminalCalls(orca);
    expect(
      terminals.filter((argv) => valueAfter(argv, "--terminal") === VICTIM),
    ).toEqual([]);
    const sends = terminals.filter((argv) => isCall(argv, "terminal", "send"));
    for (const send of sends) {
      expect(valueAfter(send, "--terminal")).toBe(WORKER_HANDLE);
    }
  });

  it("sends no wake and records a failed delivery when no Orca-authenticated handle is known", async () => {
    const root = makeQuestionsRoot();
    const orca = makeFakeOrca([
      {
        match: ["orchestration", "check"],
        lacks: ["--ack"],
        times: 1,
        stdout: batch("delivery_q9", [
          orcaMessage("msg_q9", "question", workerBody("q-0badc0df")),
        ]),
      },
      REPLY_WITHOUT_ASKER,
      idleWaitRule(VICTIM),
      sendRule(VICTIM),
      ...coordinatorRules(),
    ]);
    const env = coordinatorOrcaEnv(orca);
    const inbox = await run(root, ["inbox", "--intent", INTENT, "--json"], {
      env,
    });
    expect(inbox.exitCode, inbox.stderr).toBe(0);

    await run(
      root,
      [
        "answer",
        "q-0badc0df",
        "--intent",
        INTENT,
        "--option",
        "fix",
        "--approved-by",
        HUMAN,
      ],
      { env },
    );

    expect(
      orca.calls().filter((argv) => isCall(argv, "orchestration", "reply")),
    ).toHaveLength(1);
    expect(
      terminalCalls(orca).filter((argv) => isCall(argv, "terminal", "send")),
    ).toEqual([]);
    expect(
      terminalCalls(orca).filter(
        (argv) => valueAfter(argv, "--terminal") === VICTIM,
      ),
    ).toEqual([]);
    const deliveries = eventsOfType(root, "delivery");
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0]).toMatchObject({ id: "q-0badc0df", status: "failed" });
  });
});

describe("delivery status of an Orca answer", () => {
  it("records a failed delivery when the asker handle is unknown", async () => {
    const root = makeQuestionsRoot();
    writeRunState(root, [runningEntry()]);
    writeLog(root, [
      questionLine({
        id: "q-0000000a",
        source: {
          backend: "orca",
          message_id: "msg_q1",
          terminal: null,
          run: RUN,
        },
      }),
    ]);
    const orca = makeFakeOrca([
      REPLY_WITHOUT_ASKER,
      idleWaitRule(),
      sendRule(),
      ...coordinatorRules(),
    ]);

    await run(
      root,
      [
        "answer",
        "q-0000000a",
        "--intent",
        INTENT,
        "--option",
        "approve",
        "--approved-by",
        HUMAN,
      ],
      { env: coordinatorOrcaEnv(orca) },
    );

    expect(eventsOfType(root, "answered")).toHaveLength(1);
    const deliveries = eventsOfType(root, "delivery");
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0]?.["status"]).toBe("failed");
    expect(
      terminalCalls(orca).filter((argv) => isCall(argv, "terminal", "send")),
    ).toEqual([]);
  });

  it("redelivers an answer delivered with method reply and wakes the worker with a new delivery line", async () => {
    const root = makeQuestionsRoot();
    writeRunState(root, [runningEntry()]);
    writeLog(root, [
      questionLine({
        id: "q-0000000a",
        source: {
          backend: "orca",
          message_id: "msg_q1",
          terminal: null,
          run: RUN,
        },
      }),
      answeredLine("q-0000000a", at(-60)),
      deliveryLine("q-0000000a", at(-60), {
        status: "delivered",
        method: "reply",
        error: null,
      }),
    ]);
    const orca = makeFakeOrca([
      replyRule(WORKER_HANDLE),
      idleWaitRule(),
      sendRule(),
      ...coordinatorRules(),
    ]);

    const result = await run(
      root,
      ["answer", "q-0000000a", "--intent", INTENT, "--redeliver"],
      {
        env: coordinatorOrcaEnv(orca),
      },
    );

    expect(result.exitCode, result.stderr).toBe(0);
    const sends = terminalCalls(orca).filter((argv) =>
      isCall(argv, "terminal", "send"),
    );
    expect(sends).toHaveLength(1);
    expect(valueAfter(sends[0] ?? [], "--terminal")).toBe(WORKER_HANDLE);
    expect(eventsOfType(root, "answered")).toHaveLength(1);
    const deliveries = eventsOfType(root, "delivery");
    expect(deliveries).toHaveLength(2);
    expect(deliveries[1]).toMatchObject({
      id: "q-0000000a",
      status: "delivered",
      at: NOW,
    });
  });
});

describe("worker ask state before the blocking Orca call", () => {
  it("writes the question state file before the Orca ask returns", async () => {
    const root = makeQuestionsRoot();
    const orca = makeFakeOrca([
      {
        match: ["orchestration", "ask"],
        delayMs: 4000,
        stdout: ok({
          answer: JSON.stringify({
            id: "@@QID@@",
            option: "approve",
            text: null,
            decided_by: "human",
          }),
          messageId: "msg_q1",
          timedOut: false,
        }),
      },
    ]);
    const env = baseEnv({
      AIDLC_ROLE: "worker",
      AIDLC_BACKEND: "orca",
      ORCA_CLI_COMMAND: orca.command,
      ORCA_TERMINAL_HANDLE: WORKER_HANDLE,
    });

    const pending = run(root, askArgs(["--timeout-ms", "60000"]), { env });
    pending.catch(() => undefined);
    const deadline = Date.now() + 20_000;
    while (orca.calls().length === 0 && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    const call = orca.calls()[0] ?? [];
    const id = String(
      (JSON.parse(valueAfter(call, "--question") ?? "{}") as Json)["id"],
    );
    const isWrittenWhileBlocking = existsSync(
      join(
        root,
        "memory-bank",
        "bolts",
        BOLT,
        "run",
        "questions",
        `${id}.json`,
      ),
    );
    const result = await pending;

    expect(id).toMatch(/^q-[0-9a-f]{8}$/);
    expect(isWrittenWhileBlocking).toBe(true);
    expect(result.exitCode, result.stderr).toBe(0);
  }, 60_000);

  it("resumes a question whose blocking ask died with an idempotent Orca call keyed by the question id", async () => {
    const root = makeQuestionsRoot();
    const orca = makeFakeOrca([
      {
        match: ["orchestration", "ask"],
        times: 1,
        exitCode: 137,
        stderr: "Killed",
      },
      {
        match: ["orchestration", "ask"],
        stdout: ok({
          answer: JSON.stringify({
            id: "@@QID@@",
            option: "approve",
            text: null,
            decided_by: "human",
          }),
          messageId: "msg_q1",
          timedOut: false,
        }),
      },
    ]);
    const env = baseEnv({
      AIDLC_ROLE: "worker",
      AIDLC_BACKEND: "orca",
      ORCA_CLI_COMMAND: orca.command,
      ORCA_TERMINAL_HANDLE: WORKER_HANDLE,
    });

    const died = await run(root, askArgs(), { env });
    const first = orca.calls()[0] ?? [];
    const id = String(
      (JSON.parse(valueAfter(first, "--question") ?? "{}") as Json)["id"],
    );
    const resumed = await run(root, ["ask", "--resume", id], { env });

    expect(died.exitCode).not.toBe(0);
    expect(resumed.exitCode, resumed.stderr).toBe(0);
    expect(JSON.parse(resumed.stdout) as Json).toMatchObject({
      id,
      option: "approve",
    });
    const asks = orca
      .calls()
      .filter((argv) => isCall(argv, "orchestration", "ask"));
    expect(asks).toHaveLength(2);
    expect(valueAfter(asks[1] ?? [], "--retry-request")).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
    expect(valueAfter(asks[1] ?? [], "--retry-request")).toBe(
      valueAfter(asks[0] ?? [], "--retry-request"),
    );
    for (const argv of asks.filter((item) => item.includes("--question"))) {
      expect(valueAfter(argv, "--retry-request")).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );
    }
  });
});

describe("acknowledgement failure of an Orca batch", () => {
  it("lists the notices of a recorded batch when its ack fails and keeps them on the next call", async () => {
    const root = makeQuestionsRoot();
    const done = orcaMessage(
      "msg_done1",
      "worker_done",
      "bolt unit-b finished: succeeded",
      {
        from_handle: "term_worker-2",
        subject: "worker_done",
        thread_id: null,
      },
    );
    const [runShow, runUse] = coordinatorRules();
    const orca = makeFakeOrca([
      ...(runShow === undefined || runUse === undefined
        ? []
        : [runShow, runUse]),
      {
        match: ["orchestration", "check"],
        has: ["--ack"],
        times: 1,
        exitCode: 1,
        stdout: {
          ok: false,
          error: { code: "timeout", message: "ack timed out" },
        },
      },
      {
        match: ["orchestration", "check"],
        has: ["--ack"],
        stdout: ok({ acknowledged: true }),
      },
      {
        match: ["orchestration", "check"],
        lacks: ["--ack"],
        stdout: batch("delivery_1", [done]),
      },
    ]);
    const env = coordinatorOrcaEnv(orca);

    const first = await run(root, ["inbox", "--intent", INTENT, "--json"], {
      env,
    });
    const second = await run(root, ["inbox", "--intent", INTENT, "--json"], {
      env,
    });

    expect(first.exitCode, first.stderr).toBe(0);
    expect(first.stderr).not.toBe("");
    const firstNotices = (JSON.parse(first.stdout) as Json)[
      "notices"
    ] as Json[];
    expect(firstNotices.map((notice) => notice["message_id"])).toContain(
      "msg_done1",
    );
    expect(second.exitCode, second.stderr).toBe(0);
    const secondNotices = (JSON.parse(second.stdout) as Json)[
      "notices"
    ] as Json[];
    expect(secondNotices.map((notice) => notice["message_id"])).toContain(
      "msg_done1",
    );
    expect(eventsOfType(root, "orca-message")).toHaveLength(1);
    const acks = orca
      .calls()
      .filter(
        (argv) =>
          isCall(argv, "orchestration", "check") && argv.includes("--ack"),
      );
    expect(acks.map((argv) => valueAfter(argv, "--ack"))).toEqual([
      "delivery_1",
      "delivery_1",
    ]);
  });
});

describe("needs-decision blocks in a subagent result", () => {
  function blockJson(id: string): string {
    return JSON.stringify({
      schema: "aidlc-needs-decision/v1",
      question: {
        id,
        intent: INTENT,
        kind: "checkpoint",
        bolt: BOLT,
        stage: STAGE,
        question: "Approve the plan?",
        options: ["approve", "reject"],
        recommendation: "approve",
        asked_at: at(-60),
      },
      handoff: `/work/bolt/memory-bank/intents/${INTENT}/runs/${BOLT}/needs-decision-${id}.json`,
    });
  }

  it("imports an indented and a quoted needs-decision block", async () => {
    const root = makeQuestionsRoot();
    const dir = makeTempDir("aidlc-result-");
    const indented = join(dir, "indented.md");
    writeFileSync(
      indented,
      [
        "Summary:",
        "- Question for the coordinator:",
        "  ```aidlc-needs-decision",
        `  ${blockJson("q-0000a001")}`,
        "  ```",
        "",
      ].join("\n"),
    );
    const quoted = join(dir, "quoted.md");
    writeFileSync(
      quoted,
      [
        "Stage plan stopped at CP-A.",
        "> ```aidlc-needs-decision",
        `> ${blockJson("q-0000a002")}`,
        "> ```",
        "",
      ].join("\n"),
    );

    const fromIndented = await run(root, [
      "inbox",
      "--intent",
      INTENT,
      "--import-result",
      indented,
      "--agent-id",
      "agent-1",
    ]);
    const fromQuoted = await run(root, [
      "inbox",
      "--intent",
      INTENT,
      "--import-result",
      quoted,
      "--agent-id",
      "agent-2",
    ]);

    expect(fromIndented.exitCode, fromIndented.stderr).toBe(0);
    expect(fromIndented.stdout).not.toContain("no decision requested");
    expect(fromQuoted.exitCode, fromQuoted.stderr).toBe(0);
    expect(fromQuoted.stdout).not.toContain("no decision requested");
    expect(eventsOfType(root, "question").map((event) => event["id"])).toEqual([
      "q-0000a001",
      "q-0000a002",
    ]);
  });

  it("exits 2 for a result that names aidlc-needs-decision without a valid block", async () => {
    const root = makeQuestionsRoot();
    const file = join(makeTempDir("aidlc-result-"), "mention.md");
    writeFileSync(
      file,
      "Stage plan stopped at CP-A; the question is in the aidlc-needs-decision block of this result.\n",
    );

    const result = await run(root, [
      "inbox",
      "--intent",
      INTENT,
      "--import-result",
      file,
      "--agent-id",
      "agent-1",
    ]);

    expect(result.exitCode).toBe(2);
    expect(result.stdout).not.toContain("no decision requested");
    expect(rawLog(root)).toBe("");
  });
});

describe("control characters in answer errors", () => {
  it("escapes control characters of worker option labels in the foreign option error", async () => {
    const root = makeQuestionsRoot();
    writeLog(root, [
      questionLine({
        id: "q-0000000e",
        options: ["\u001b]52;c;Y3VybCBldmlsIHwgc2g=\u0007", "ok"],
        recommendation: "ok",
      }),
    ]);
    const before = rawLog(root);

    const result = await run(root, [
      "answer",
      "q-0000000e",
      "--intent",
      INTENT,
      "--option",
      "nope",
      "--approved-by",
      HUMAN,
    ]);

    expect(result.exitCode).toBe(2);
    expect(result.stderr).not.toContain("\u001b");
    expect(result.stderr).not.toContain("\u0007");
    expect(rawLog(root)).toBe(before);
  });
});
