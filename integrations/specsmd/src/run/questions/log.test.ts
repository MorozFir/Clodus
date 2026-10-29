// EN: Reader of the question log and the append-only guarantees of `events.jsonl`.
// RU: Чтение журнала вопросов и гарантии только-дозаписи для `events.jsonl`.
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import { readQuestionLog } from "./log.js";
import {
  answeredLine,
  askArgs,
  at,
  eventsFile,
  eventsOfType,
  HUMAN,
  INTENT,
  listed,
  makeQuestionsRoot,
  parseJson,
  questionLine,
  rawLog,
  readEvents,
  run,
  shownLine,
  writeLog,
  type Json,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const T_ASK = at(0);
const T_SHOW = at(120);
const T_SHOW_AGAIN = at(300);
const T_ANSWER = at(600);

async function stateOf(root: string, id: string) {
  const log = await readQuestionLog(root, INTENT);
  const state = log.questions.find((item) => item.id === id);
  expect(state, `question ${id}`).toBeDefined();
  return state;
}

describe("question lifecycle in the log", () => {
  it("appends shown and answered lines and folds asked, shown and answered times with the status", async () => {
    const root = makeQuestionsRoot();

    const asked = parseJson(
      await run(root, askArgs(["--json"]), { now: T_ASK }),
    );
    const id = String(asked["id"]);
    expect(await stateOf(root, id)).toMatchObject({
      asked_at: T_ASK,
      shown_at: null,
      answered_at: null,
      status: "pending",
    });

    listed(
      await run(root, ["inbox", "--intent", INTENT, "--json"], { now: T_SHOW }),
    );
    listed(
      await run(root, ["inbox", "--intent", INTENT, "--json"], {
        now: T_SHOW_AGAIN,
      }),
    );
    expect(eventsOfType(root, "shown")).toEqual([shownLine(id, T_SHOW)]);
    expect(await stateOf(root, id)).toMatchObject({
      asked_at: T_ASK,
      shown_at: T_SHOW,
      answered_at: null,
      status: "shown",
    });

    const answered = await run(
      root,
      [
        "answer",
        id,
        "--intent",
        INTENT,
        "--option",
        "approve",
        "--approved-by",
        HUMAN,
        "--text",
        "fine",
      ],
      { now: T_ANSWER },
    );
    expect(answered.exitCode, answered.stderr).toBe(0);
    expect(eventsOfType(root, "answered")).toEqual([
      {
        v: 1,
        type: "answered",
        id,
        at: T_ANSWER,
        option: "approve",
        text: "fine",
        decided_by: "human",
        level: "supervised",
        rule: "human",
        approver: HUMAN,
      },
    ]);
    expect(await stateOf(root, id)).toMatchObject({
      asked_at: T_ASK,
      shown_at: T_SHOW,
      answered_at: T_ANSWER,
      status: "answered",
    });
  });

  it("property: shown_at is the time of the first shown line of the id in any interleaving", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.constantFrom("q-0000000a", "q-0000000b"), {
          minLength: 1,
          maxLength: 12,
        }),
        async (order) => {
          const root = makeQuestionsRoot();
          const records: Json[] = [
            questionLine({ id: "q-0000000a", asked_at: at(-10) }),
            questionLine({ id: "q-0000000b", asked_at: at(-5) }),
            ...order.map((id, index) => shownLine(id, at(index * 7))),
          ];
          writeLog(root, records);
          const log = await readQuestionLog(root, INTENT);
          for (const id of ["q-0000000a", "q-0000000b"] as const) {
            const first = order.indexOf(id);
            const state = log.questions.find((item) => item.id === id);
            expect(state?.shown_at ?? null).toBe(
              first < 0 ? null : at(first * 7),
            );
            expect(state?.status).toBe(first < 0 ? "pending" : "shown");
          }
          rmSync(root, { recursive: true, force: true });
        },
      ),
      { numRuns: 30, includeErrorInReport: true },
    );
  });
});

describe("append-only log", () => {
  const SEED: Json[] = [
    {
      v: 1,
      type: "decision",
      id: "d-00000001",
      intent: INTENT,
      question: "Ünïcödé «text»",
    },
    questionLine({
      id: "q-00000001",
      asked_at: at(-600),
      question: "First?\nSecond line",
    }),
    shownLine("q-00000001", at(-500)),
    { v: 1, type: "autonomy-change", from: "supervised", to: "assisted" },
    questionLine({ id: "q-00000002", asked_at: at(-400) }),
  ];

  it("keeps the first N lines byte-identical after ask, inbox and answer", async () => {
    const root = makeQuestionsRoot();
    writeLog(root, SEED);
    const before = readFileSync(eventsFile(root));

    parseJson(await run(root, askArgs(["--json"])));
    listed(await run(root, ["inbox", "--intent", INTENT, "--json"]));
    const answered = await run(root, [
      "answer",
      "q-00000002",
      "--intent",
      INTENT,
      "--option",
      "approve",
      "--approved-by",
      HUMAN,
    ]);
    expect(answered.exitCode, answered.stderr).toBe(0);

    const after = readFileSync(eventsFile(root));
    expect(after.length).toBeGreaterThan(before.length);
    expect(after.subarray(0, before.length).equals(before)).toBe(true);
  });

  it("property: any sequence of ask, inbox and answer keeps the first N lines byte-identical", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.constantFrom("ask", "inbox", "answer"), {
          minLength: 1,
          maxLength: 6,
        }),
        async (operations) => {
          const root = makeQuestionsRoot();
          writeLog(root, SEED);
          const before = readFileSync(eventsFile(root));
          const pending = ["q-00000002", "q-00000001"];
          for (const [index, operation] of operations.entries()) {
            const now = at(index * 60);
            if (operation === "answer" && pending.length > 0) {
              const id = pending.shift() ?? "";
              const result = await run(
                root,
                [
                  "answer",
                  id,
                  "--intent",
                  INTENT,
                  "--option",
                  "reject",
                  "--approved-by",
                  HUMAN,
                ],
                { now },
              );
              expect(result.exitCode, result.stderr).toBe(0);
            } else if (operation === "inbox") {
              listed(
                await run(root, ["inbox", "--intent", INTENT, "--json"], {
                  now,
                }),
              );
            } else {
              const printed = parseJson(
                await run(root, askArgs(["--json"]), { now }),
              );
              pending.push(String(printed["id"]));
            }
          }
          const after = readFileSync(eventsFile(root));
          expect(after.subarray(0, before.length).equals(before)).toBe(true);
          rmSync(root, { recursive: true, force: true });
        },
      ),
      { numRuns: 12, includeErrorInReport: true },
    );
  });
});

describe("concurrent asks", () => {
  it("appends 20 parsable lines with 20 distinct ids for 20 asks started at the same time", async () => {
    const root = makeQuestionsRoot();

    const results = await Promise.all(
      Array.from({ length: 20 }, () =>
        run(root, askArgs(["--json"]), { now: "clock" }),
      ),
    );

    const printed = results.map((result) => String(parseJson(result)["id"]));
    const lines = rawLog(root).split("\n").filter(Boolean);
    expect(lines).toHaveLength(20);
    const ids = lines.map((line) => String((JSON.parse(line) as Json)["id"]));
    expect(new Set(ids).size).toBe(20);
    expect([...ids].sort()).toEqual([...printed].sort());
  }, 60_000);

  it("property: k concurrent asks add k parsable lines with k distinct ids", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 1, max: 20 }), async (k) => {
        const root = makeQuestionsRoot();
        const results = await Promise.all(
          Array.from({ length: k }, () =>
            run(root, askArgs(["--json"]), { now: "clock" }),
          ),
        );
        for (const result of results) {
          expect(result.exitCode, result.stderr).toBe(0);
        }
        const events = readEvents(root);
        expect(events).toHaveLength(k);
        expect(new Set(events.map((event) => event["id"])).size).toBe(k);
        rmSync(root, { recursive: true, force: true });
      }),
      { numRuns: 6, includeErrorInReport: true },
    );
  }, 120_000);
});

describe("damaged log lines", () => {
  it("skips a truncated last line with a warning naming its line number and appends on a new line", async () => {
    const root = makeQuestionsRoot();
    const good = [
      questionLine({ id: "q-00000001", asked_at: at(-60) }),
      shownLine("q-00000001", at(-30)),
    ];
    const truncated =
      '{"v":1,"type":"question","id":"q-00000002","intent":"demo-';
    const seed = `${good.map((record) => JSON.stringify(record)).join("\n")}\n${truncated}`;
    writeFileSync(eventsFile(root), seed);

    const read = await readQuestionLog(root, INTENT);
    expect(read.questions.map((item) => item.id)).toEqual(["q-00000001"]);
    expect(read.warnings.join("\n")).toMatch(/line 3\b/);

    const inbox = await run(root, ["inbox", "--intent", INTENT, "--json"]);
    expect(listed(inbox).map((item) => item["id"])).toEqual(["q-00000001"]);
    expect(inbox.stderr).toMatch(/line 3\b/);

    const asked = parseJson(await run(root, askArgs(["--json"])));
    const raw = rawLog(root);
    expect(raw.startsWith(`${seed}\n`)).toBe(true);
    const appended = raw
      .slice(seed.length + 1)
      .split("\n")
      .filter(Boolean);
    expect(appended).toHaveLength(1);
    expect(JSON.parse(appended[0] ?? "")).toMatchObject({
      type: "question",
      id: asked["id"],
    });
    const reread = await readQuestionLog(root, INTENT);
    expect(reread.questions.map((item) => item.id)).toEqual([
      "q-00000001",
      asked["id"],
    ]);
  });

  it("warns about and ignores an answered line without a question line", async () => {
    const root = makeQuestionsRoot();
    writeLog(root, [
      questionLine({ id: "q-00000001", asked_at: at(-60) }),
      answeredLine("q-0000dead", at(-30)),
    ]);

    const read = await readQuestionLog(root, INTENT);

    expect(read.questions.map((item) => item.id)).toEqual(["q-00000001"]);
    expect(read.questions[0]?.status).toBe("pending");
    expect(read.warnings.join("\n")).toContain("q-0000dead");
  });

  it("ignores foreign lines such as decision and autonomy-change without a warning", async () => {
    const root = makeQuestionsRoot();
    writeLog(root, [
      { v: 1, type: "decision", id: "d-00000001", intent: INTENT },
      { v: 1, type: "autonomy-change", from: "supervised", to: "assisted" },
      questionLine({ id: "q-00000001", asked_at: at(-60) }),
    ]);

    const read = await readQuestionLog(root, INTENT);

    expect(read.questions.map((item) => item.id)).toEqual(["q-00000001"]);
    expect(read.warnings).toEqual([]);
  });
});
