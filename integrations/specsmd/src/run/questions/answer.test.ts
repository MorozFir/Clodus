// EN: `aidlc-run answer`: the answered line, the authorisation of coordinator answers, refusals and redelivery.
// RU: `aidlc-run answer`: строка answered, проверка полномочий ответов координатора, отказы и повторная доставка.
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import {
  answeredLine,
  at,
  blockedWaitRule,
  coordinatorOrcaEnv,
  coordinatorRules,
  deliveryLine,
  eventsOfType,
  HUMAN,
  INTENT,
  isCall,
  listed,
  makeFakeOrca,
  makeQuestionsRoot,
  NOW,
  parseJson,
  questionLine,
  rawLog,
  replyRule,
  run,
  runningEntry,
  shownLine,
  valueAfter,
  writeLog,
  writeRunState,
  type Json,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const ORCA_SOURCE = {
  backend: "orca",
  message_id: "msg_q1",
  terminal: "term_worker-1",
  run: "run_0f1e2d3c4b5a",
};

describe("answer by the human", () => {
  it("appends the answered line, delivers through the session backend and prints the delivery", async () => {
    const root = makeQuestionsRoot({ level: "assisted" });
    writeLog(root, [
      questionLine({ id: "q-0000000a" }),
      shownLine("q-0000000a", at(-10)),
    ]);

    const result = await run(root, [
      "answer",
      "q-0000000a",
      "--intent",
      INTENT,
      "--option",
      "approve",
      "--approved-by",
      HUMAN,
      "--text",
      "Plan is fine",
    ]);

    const printed = parseJson(result);
    expect(printed).toMatchObject({
      id: "q-0000000a",
      delivered: true,
      backend: "session",
      method: "session",
    });
    expect(eventsOfType(root, "answered")).toEqual([
      {
        v: 1,
        type: "answered",
        id: "q-0000000a",
        at: NOW,
        option: "approve",
        text: "Plan is fine",
        decided_by: "human",
        level: "assisted",
        rule: "human",
        approver: HUMAN,
      },
    ]);
    expect(eventsOfType(root, "delivery")).toEqual([
      {
        v: 1,
        type: "delivery",
        id: "q-0000000a",
        status: "delivered",
        method: "session",
        at: NOW,
        error: null,
      },
    ]);
  });

  it("records a null text without the text option", async () => {
    const root = makeQuestionsRoot();
    writeLog(root, [questionLine({ id: "q-0000000a" })]);

    const result = await run(root, [
      "answer",
      "q-0000000a",
      "--intent",
      INTENT,
      "--option",
      "reject",
      "--approved-by",
      HUMAN,
    ]);

    expect(result.exitCode, result.stderr).toBe(0);
    expect(eventsOfType(root, "answered")[0]).toMatchObject({
      option: "reject",
      text: null,
      decided_by: "human",
      level: "supervised",
      approver: HUMAN,
    });
  });
});

describe("answer by the coordinator", () => {
  it("exits 3 naming the rule when the kind is a human decision at the effective level", async () => {
    const root = makeQuestionsRoot({ level: "supervised" });
    writeLog(root, [questionLine({ id: "q-0000000a" })]);
    const before = rawLog(root);

    const result = await run(root, [
      "answer",
      "q-0000000a",
      "--intent",
      INTENT,
      "--option",
      "approve",
      "--decided-by",
      "coordinator",
    ]);

    expect(result.exitCode).toBe(3);
    expect(result.stderr).toContain("supervised.checkpoint");
    expect(rawLog(root)).toBe(before);
  });

  it("exits 3 when the coordinator chooses an option other than the recommendation", async () => {
    const root = makeQuestionsRoot({ level: "autonomous" });
    writeLog(root, [questionLine({ id: "q-0000000a" })]);
    const before = rawLog(root);

    const result = await run(root, [
      "answer",
      "q-0000000a",
      "--intent",
      INTENT,
      "--option",
      "reject",
      "--decided-by",
      "coordinator",
    ]);

    expect(result.exitCode).toBe(3);
    expect(result.stderr).toContain("recommendation");
    expect(rawLog(root)).toBe(before);
  });

  it("exits 3 for a coordinator answer to an always-human kind and to a question without a kind", async () => {
    const root = makeQuestionsRoot({ level: "autonomous" });
    writeLog(root, [
      questionLine({
        id: "q-0000000a",
        kind: "push-mr",
        bolt: null,
        stage: null,
        options: ["push", "wait"],
        recommendation: "push",
      }),
      questionLine({
        id: "q-0000000b",
        kind: null,
        options: [],
        recommendation: null,
        question: "Free text?",
      }),
    ]);
    const before = rawLog(root);

    const pushMr = await run(root, [
      "answer",
      "q-0000000a",
      "--intent",
      INTENT,
      "--option",
      "push",
      "--decided-by",
      "coordinator",
    ]);
    const unclassified = await run(root, [
      "answer",
      "q-0000000b",
      "--intent",
      INTENT,
      "--option",
      "yes",
      "--text",
      "go",
      "--decided-by",
      "coordinator",
    ]);

    expect(pushMr.exitCode).toBe(3);
    expect(pushMr.stderr).toContain("always-human.push-mr");
    expect(unclassified.exitCode).toBe(3);
    expect(rawLog(root)).toBe(before);
  });

  it("records a coordinator answer with the rule when the rule allows it and the option is the recommendation", async () => {
    const root = makeQuestionsRoot({ level: "autonomous" });
    writeLog(root, [questionLine({ id: "q-0000000a" })]);

    const result = await run(root, [
      "answer",
      "q-0000000a",
      "--intent",
      INTENT,
      "--option",
      "approve",
      "--decided-by",
      "coordinator",
    ]);

    expect(result.exitCode, result.stderr).toBe(0);
    expect(eventsOfType(root, "answered")[0]).toMatchObject({
      id: "q-0000000a",
      option: "approve",
      decided_by: "coordinator",
      level: "autonomous",
      rule: "autonomous.checkpoint",
    });
  });
});

describe("answer refusals", () => {
  it("exits 2 for an unknown id, 3 for an answered question, 2 for a foreign option without text, with the log unchanged", async () => {
    const root = makeQuestionsRoot();
    writeLog(root, [
      questionLine({ id: "q-0000000a" }),
      questionLine({ id: "q-0000000b" }),
      answeredLine("q-0000000b", at(-5)),
    ]);
    const before = rawLog(root);
    const cases: { label: string; argv: string[]; code: number }[] = [
      {
        label: "unknown id",
        argv: [
          "answer",
          "q-0000ffff",
          "--intent",
          INTENT,
          "--option",
          "approve",
          "--approved-by",
          HUMAN,
        ],
        code: 2,
      },
      {
        label: "already answered",
        argv: [
          "answer",
          "q-0000000b",
          "--intent",
          INTENT,
          "--option",
          "approve",
          "--approved-by",
          HUMAN,
        ],
        code: 3,
      },
      {
        label: "option not in options without text",
        argv: [
          "answer",
          "q-0000000a",
          "--intent",
          INTENT,
          "--option",
          "defer",
          "--approved-by",
          HUMAN,
        ],
        code: 2,
      },
    ];
    for (const item of cases) {
      const result = await run(root, item.argv);
      expect(result.exitCode, item.label).toBe(item.code);
      expect(result.stderr, item.label).not.toBe("");
      expect(rawLog(root), item.label).toBe(before);
    }

    const free = await run(root, [
      "answer",
      "q-0000000a",
      "--intent",
      INTENT,
      "--option",
      "defer",
      "--text",
      "Wait for the review",
      "--approved-by",
      HUMAN,
    ]);
    expect(free.exitCode, free.stderr).toBe(0);
    expect(eventsOfType(root, "answered").map((event) => event["id"])).toEqual([
      "q-0000000b",
      "q-0000000a",
    ]);
  });

  it("lets exactly one of two concurrent answers win and refuses the other with already answered", async () => {
    const root = makeQuestionsRoot();
    writeLog(root, [questionLine({ id: "q-0000000a" })]);

    const results = await Promise.all([
      run(root, [
        "answer",
        "q-0000000a",
        "--intent",
        INTENT,
        "--option",
        "approve",
        "--approved-by",
        HUMAN,
      ]),
      run(root, [
        "answer",
        "q-0000000a",
        "--intent",
        INTENT,
        "--option",
        "reject",
        "--approved-by",
        HUMAN,
      ]),
    ]);

    const codes = results.map((result) => result.exitCode).sort();
    expect(codes).toEqual([0, 3]);
    const loser = results.find((result) => result.exitCode === 3);
    expect(loser?.stderr).toContain("already answered");
    expect(eventsOfType(root, "answered")).toHaveLength(1);
  });
});

describe("redelivery", () => {
  it("lists an answered question with a failed delivery and redelivers the recorded answer without a new answered line", async () => {
    const root = makeQuestionsRoot();
    writeLog(root, [
      questionLine({ id: "q-0000000a", source: ORCA_SOURCE }),
      shownLine("q-0000000a", at(-100)),
      answeredLine("q-0000000a", at(-50), {
        option: "reject",
        text: "Split the unit",
      }),
      deliveryLine("q-0000000a", at(-50), {
        status: "failed",
        method: "reply",
        error: "orca unreachable",
      }),
      questionLine({ id: "q-0000000b", asked_at: at(-40) }),
    ]);
    writeRunState(root, [runningEntry()]);
    const orca = makeFakeOrca([
      replyRule(),
      blockedWaitRule,
      ...coordinatorRules(),
    ]);

    const undelivered = listed(
      await run(root, ["inbox", "--intent", INTENT, "--undelivered", "--json"]),
    );
    expect(undelivered.map((item) => item["id"])).toEqual(["q-0000000a"]);

    const result = await run(
      root,
      ["answer", "q-0000000a", "--intent", INTENT, "--redeliver"],
      {
        env: coordinatorOrcaEnv(orca),
      },
    );

    expect(result.exitCode, result.stderr).toBe(0);
    expect(eventsOfType(root, "answered")).toHaveLength(1);
    const deliveries = eventsOfType(root, "delivery");
    expect(deliveries).toHaveLength(2);
    // EN: The asker blocked in ask is not known to be idle, so the redelivered reply is pending (f-f689a887a0ae).
    // RU: О простое спрашивающего, блокированного в ask, неизвестно, поэтому повторный ответ в ожидании
    // RU: (f-f689a887a0ae).
    expect(deliveries[1]).toMatchObject({
      id: "q-0000000a",
      status: "pending",
      method: "reply",
      at: NOW,
      replied: true,
    });
    const replies = orca
      .calls()
      .filter((argv) => isCall(argv, "orchestration", "reply"));
    expect(replies).toHaveLength(1);
    const reply = replies[0] ?? [];
    expect(valueAfter(reply, "--id")).toBe("msg_q1");
    expect(
      JSON.parse(valueAfter(reply, "--body") ?? "{}") as Json,
    ).toMatchObject({
      id: "q-0000000a",
      option: "reject",
      text: "Split the unit",
      decided_by: "human",
    });
    const after = listed(
      await run(root, ["inbox", "--intent", INTENT, "--undelivered", "--json"]),
    );
    expect(after).toEqual([]);
  });
});
