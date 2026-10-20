// EN: Subagent `needs-decision` protocol: handoff file, result import, resume or handoff delivery and redelivery.
// RU: Протокол `needs-decision` субагента: файл передачи, импорт результата, доставка возобновлением или передачей и
// RU: повторная доставка.
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  makeTempDir,
  writeFiles,
} from "../../shared/test-helpers.js";
import { sessionStart } from "../../hook/session.js";
import { input, makeEnv } from "../../hook/test-helpers.js";
import {
  addWorktree,
  askArgs,
  at,
  baseEnv,
  BOLT,
  eventsFile,
  eventsOfType,
  HUMAN,
  INTENT,
  listed,
  makeQuestionsRepo,
  makeQuestionsRoot,
  NOW,
  parseJson,
  questionLine,
  rawLog,
  run,
  runningEntry,
  shownLine,
  STAGE,
  writeLog,
  writeRunState,
  type Json,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const QID = "q-5e6f7a8b";
const AGENT = "agent-7c1d";

function blockOf(stdout: string): Json {
  const match = /```aidlc-needs-decision\n([\s\S]*?)\n```/.exec(stdout);
  expect(match, stdout).not.toBeNull();
  return JSON.parse(match?.[1] ?? "{}") as Json;
}

function handoffPath(worktree: string, id = QID): string {
  return join(
    worktree,
    "memory-bank",
    "intents",
    INTENT,
    "runs",
    BOLT,
    `needs-decision-${id}.json`,
  );
}

function questionFields(id = QID): Json {
  return {
    id,
    intent: INTENT,
    kind: "checkpoint",
    bolt: BOLT,
    stage: STAGE,
    question: "Approve the plan?",
    options: ["approve", "reject"],
    recommendation: "approve",
    asked_at: at(-120),
  };
}

function resultText(blocks: readonly Json[]): string {
  return [
    "Stage plan reached checkpoint CP-A.",
    "",
    ...blocks.flatMap((block) => [
      "```aidlc-needs-decision",
      JSON.stringify(block),
      "```",
      "",
    ]),
  ].join("\n");
}

interface SubagentFixture {
  readonly root: string;
  readonly worktree: string;
  readonly handoff: string;
}

/**
 * EN: Coordinator repository with a linked bolt work tree that holds the handoff file, an imported subagent question
 * EN: and a running subagent run record; `resume` sets `subagent_resume` of `memory-bank/execution.yaml`.
 * RU: Репозиторий координатора со связанным рабочим деревом болта, где лежит файл передачи, импортированный вопрос
 * RU: субагента и запись о запущенном субагенте; `resume` задает `subagent_resume` в `memory-bank/execution.yaml`.
 */
function subagentFixture(
  resume: boolean,
  extra: readonly Json[] = [],
): SubagentFixture {
  const root = makeQuestionsRepo();
  const worktree = addWorktree(root, "bolt/unit-a-plan");
  const handoff = handoffPath(worktree);
  writeFiles(worktree, {
    [`memory-bank/intents/${INTENT}/runs/${BOLT}/needs-decision-${QID}.json`]: `${JSON.stringify(
      {
        schema: "aidlc-needs-decision/v1",
        question: questionFields(),
        handoff,
      },
    )}\n`,
  });
  writeFiles(root, {
    "memory-bank/execution.yaml": `schema: aidlc-execution/v1\nbackend: auto\nsubagent_resume: ${String(resume)}\n`,
  });
  writeLog(root, [
    questionLine({
      ...questionFields(),
      id: QID,
      source: { backend: "subagent", agent_id: AGENT, handoff },
    }),
    shownLine(QID, at(-60)),
    ...extra,
  ]);
  writeRunState(root, [
    runningEntry({ backend: "subagent", handle: AGENT, worktree }),
  ]);
  return { root, worktree, handoff };
}

function answerArgs(extra: readonly string[] = []): string[] {
  return [
    "answer",
    QID,
    "--intent",
    INTENT,
    "--option",
    "approve",
    "--approved-by",
    HUMAN,
    ...extra,
  ];
}

describe("subagent ask", () => {
  it("writes the handoff file, prints the needs-decision block with the end-of-turn instruction and exits 0", async () => {
    const root = makeQuestionsRoot();

    const result = await run(root, askArgs(), {
      env: baseEnv({ AIDLC_ROLE: "worker", AIDLC_BACKEND: "subagent" }),
    });

    expect(result.exitCode, result.stderr).toBe(0);
    const block = blockOf(result.stdout);
    expect(block["schema"]).toBe("aidlc-needs-decision/v1");
    const question = block["question"] as Json;
    expect(question).toMatchObject({
      intent: INTENT,
      kind: "checkpoint",
      bolt: BOLT,
      stage: STAGE,
      question: "Approve the plan?",
      options: ["approve", "reject"],
      recommendation: "approve",
    });
    const id = String(question["id"]);
    expect(id).toMatch(/^q-[0-9a-f]{8}$/);
    const expected = handoffPath(root, id);
    expect(resolve(root, String(block["handoff"]))).toBe(expected);
    expect(existsSync(expected)).toBe(true);
    const stored = JSON.parse(readFileSync(expected, "utf8")) as Json;
    expect(stored).toMatchObject({
      schema: "aidlc-needs-decision/v1",
      question: { id },
    });
    expect(result.stdout).toMatch(/end (your|the) turn/i);
    expect(existsSync(eventsFile(root))).toBe(false);
  });
});

describe("subagent result import", () => {
  it("appends one question line with the subagent source and appends nothing on a second import", async () => {
    const root = makeQuestionsRoot();
    const handoff =
      "/work/bolt/memory-bank/intents/demo-1a2b3c4d/runs/unit-a-plan-1a2b3c4d/needs-decision-q-5e6f7a8b.json";
    const file = join(makeTempDir("aidlc-result-"), "result.md");
    writeFileSync(
      file,
      resultText([
        {
          schema: "aidlc-needs-decision/v1",
          question: questionFields(),
          handoff,
        },
      ]),
    );

    const first = await run(root, [
      "inbox",
      "--intent",
      INTENT,
      "--import-result",
      file,
      "--agent-id",
      AGENT,
    ]);
    expect(first.exitCode, first.stderr).toBe(0);
    const afterFirst = rawLog(root);
    const second = await run(root, [
      "inbox",
      "--intent",
      INTENT,
      "--import-result",
      file,
      "--agent-id",
      AGENT,
    ]);

    expect(second.exitCode, second.stderr).toBe(0);
    expect(rawLog(root)).toBe(afterFirst);
    const questions = eventsOfType(root, "question");
    expect(questions).toHaveLength(1);
    expect(questions[0]).toMatchObject({
      type: "question",
      id: QID,
      intent: INTENT,
      kind: "checkpoint",
      bolt: BOLT,
      stage: STAGE,
      question: "Approve the plan?",
      options: ["approve", "reject"],
      recommendation: "approve",
      source: { backend: "subagent", agent_id: AGENT, handoff },
    });
  });

  it("prints no decision requested for a result without a block and exits 2 for an invalid block", async () => {
    const root = makeQuestionsRoot();
    const dir = makeTempDir("aidlc-result-");
    const plain = join(dir, "plain.md");
    writeFileSync(plain, "Stage plan finished; tests are next.\n");
    const wrongSchema = join(dir, "wrong-schema.md");
    writeFileSync(
      wrongSchema,
      resultText([
        {
          schema: "aidlc-needs-decision/v2",
          question: questionFields(),
          handoff: "x.json",
        },
      ]),
    );
    const notJson = join(dir, "not-json.md");
    writeFileSync(notJson, "```aidlc-needs-decision\n{not json\n```\n");
    const noQuestion = join(dir, "no-question.md");
    writeFileSync(
      noQuestion,
      resultText([{ schema: "aidlc-needs-decision/v1", handoff: "x.json" }]),
    );

    const none = await run(root, [
      "inbox",
      "--intent",
      INTENT,
      "--import-result",
      plain,
      "--agent-id",
      AGENT,
    ]);
    expect(none.exitCode, none.stderr).toBe(0);
    expect(none.stdout).toContain("no decision requested");
    for (const file of [wrongSchema, notJson, noQuestion]) {
      const result = await run(root, [
        "inbox",
        "--intent",
        INTENT,
        "--import-result",
        file,
        "--agent-id",
        AGENT,
      ]);
      expect(result.exitCode, file).toBe(2);
    }
    expect(eventsOfType(root, "question")).toEqual([]);
  });

  it("exits 2 and appends nothing for a result with two needs-decision blocks", async () => {
    const root = makeQuestionsRoot();
    const file = join(makeTempDir("aidlc-result-"), "two.md");
    writeFileSync(
      file,
      resultText([
        {
          schema: "aidlc-needs-decision/v1",
          question: questionFields(),
          handoff: "a.json",
        },
        {
          schema: "aidlc-needs-decision/v1",
          question: questionFields("q-5e6f7a8c"),
          handoff: "b.json",
        },
      ]),
    );

    const result = await run(root, [
      "inbox",
      "--intent",
      INTENT,
      "--import-result",
      file,
      "--agent-id",
      AGENT,
    ]);

    expect(result.exitCode).toBe(2);
    expect(rawLog(root)).toBe("");
  });
});

describe("subagent delivery", () => {
  it("prints the resume message with a pending delivery and confirms it as delivered", async () => {
    const { root } = subagentFixture(true);

    const result = await run(root, answerArgs(["--text", "Keep the scope"]));

    const printed = parseJson(result);
    expect(printed).toMatchObject({
      id: QID,
      backend: "subagent",
      method: "resume",
      agent_id: AGENT,
    });
    const message = String(printed["message"]);
    expect(message).toContain(QID);
    expect(message).toContain("approve");
    expect(message).toContain("Keep the scope");
    expect(eventsOfType(root, "delivery")).toEqual([
      expect.objectContaining({
        id: QID,
        status: "pending",
        method: "resume",
        at: NOW,
      }),
    ]);

    const confirmed = await run(
      root,
      ["answer", QID, "--intent", INTENT, "--confirm-delivery"],
      { now: at(30) },
    );

    expect(confirmed.exitCode, confirmed.stderr).toBe(0);
    expect(eventsOfType(root, "answered")).toHaveLength(1);
    const deliveries = eventsOfType(root, "delivery");
    expect(deliveries).toHaveLength(2);
    expect(deliveries[1]).toMatchObject({
      id: QID,
      status: "delivered",
      method: "resume",
      at: at(30),
    });
  });

  it("writes the answer into the handoff file and prints the brief preamble for a new run without resume", async () => {
    const { root, handoff } = subagentFixture(false);

    const result = await run(root, answerArgs(["--text", "Keep the scope"]));

    const printed = parseJson(result);
    expect(printed).toMatchObject({
      id: QID,
      backend: "subagent",
      method: "handoff",
      handoff,
      brief_preamble: `Resume bolt ${BOLT} stage ${STAGE} from handoff ${handoff}`,
    });
    const stored = JSON.parse(readFileSync(handoff, "utf8")) as Json;
    expect(stored).toMatchObject({
      schema: "aidlc-needs-decision/v1",
      question: { id: QID },
      answer: {
        option: "approve",
        text: "Keep the scope",
        decided_by: "human",
      },
    });
    expect(eventsOfType(root, "delivery")[0]).toMatchObject({
      id: QID,
      method: "handoff",
    });
  });

  it("lists a resume delivery pending for more than 10 minutes with its method and the confirm command", async () => {
    const { root } = subagentFixture(true);
    parseJson(await run(root, answerArgs()));

    const early = listed(
      await run(
        root,
        ["inbox", "--intent", INTENT, "--undelivered", "--json"],
        { now: at(5 * 60) },
      ),
    );
    const late = listed(
      await run(
        root,
        ["inbox", "--intent", INTENT, "--undelivered", "--json"],
        { now: at(11 * 60) },
      ),
    );

    expect(early.map((item) => item["id"])).not.toContain(QID);
    const item = late.find((entry) => entry["id"] === QID);
    expect(item).toMatchObject({ method: "resume" });
    expect(JSON.stringify(item)).toContain(
      `aidlc-run answer ${QID} --confirm-delivery`,
    );
  });

  it("shows a pending subagent question again after a coordinator restart and delivers it through the handoff file", async () => {
    const { root, handoff } = subagentFixture(true);

    const context = await sessionStart(
      input({ event: "SessionStart", source: "startup", cwd: root }),
      makeEnv(),
    );
    expect(context ?? "").toContain(QID);
    const items = listed(
      await run(root, ["inbox", "--intent", INTENT, "--json"], {
        now: at(3600),
      }),
    );
    expect(items.find((item) => item["id"] === QID)).toMatchObject({
      shown_at: at(-60),
    });

    parseJson(await run(root, answerArgs(), { now: at(3700) }));
    const switched = await run(
      root,
      ["answer", QID, "--intent", INTENT, "--redeliver", "--method", "handoff"],
      {
        now: at(3800),
      },
    );

    expect(parseJson(switched)).toMatchObject({ method: "handoff", handoff });
    expect(
      (JSON.parse(readFileSync(handoff, "utf8")) as Json)["answer"],
    ).toMatchObject({ option: "approve" });
  });

  it("switches a failed resume to the handoff method with redeliver and method handoff without a new answered line", async () => {
    const { root, handoff } = subagentFixture(true);
    parseJson(await run(root, answerArgs(["--text", "Proceed"])));

    const switched = await run(
      root,
      ["answer", QID, "--intent", INTENT, "--redeliver", "--method", "handoff"],
      {
        now: at(60),
      },
    );

    const printed = parseJson(switched);
    expect(printed).toMatchObject({
      method: "handoff",
      handoff,
      brief_preamble: `Resume bolt ${BOLT} stage ${STAGE} from handoff ${handoff}`,
    });
    expect(eventsOfType(root, "answered")).toHaveLength(1);
    const deliveries = eventsOfType(root, "delivery");
    expect(deliveries.map((event) => event["method"])).toEqual([
      "resume",
      "handoff",
    ]);
    expect(
      (JSON.parse(readFileSync(handoff, "utf8")) as Json)["answer"],
    ).toMatchObject({
      option: "approve",
      text: "Proceed",
    });
  });

  it("exits 1 naming the path when the handoff file is missing at redelivery and keeps the question undelivered", async () => {
    const { root, handoff } = subagentFixture(true);
    parseJson(await run(root, answerArgs()));
    rmSync(handoff);
    const before = eventsOfType(root, "delivery").length;

    const result = await run(
      root,
      ["answer", QID, "--intent", INTENT, "--redeliver", "--method", "handoff"],
      {
        now: at(20 * 60),
      },
    );

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain(handoff);
    expect(eventsOfType(root, "answered")).toHaveLength(1);
    expect(
      eventsOfType(root, "delivery").filter(
        (event) => event["status"] === "delivered",
      ),
    ).toEqual([]);
    expect(eventsOfType(root, "delivery").length).toBeGreaterThanOrEqual(
      before,
    );
    const undelivered = listed(
      await run(
        root,
        ["inbox", "--intent", INTENT, "--undelivered", "--json"],
        { now: at(20 * 60) },
      ),
    );
    expect(undelivered.map((item) => item["id"])).toContain(QID);
  });
});
