// EN: `aidlc-run ask`: the question line of the coordinator session, argument validation and the worker path.
// RU: `aidlc-run ask`: строка вопроса сессии координатора, проверка аргументов и путь рабочего.
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { withEventLock } from "../../autonomy/events.js";
import { cleanupTempDirs, writeFiles } from "../../shared/test-helpers.js";
import { readQuestionLog } from "./log.js";
import {
  askArgs,
  baseEnv,
  BOLT,
  eventsFile,
  INTENT,
  isCall,
  makeFakeOrca,
  makeQuestionsRoot,
  NOW,
  ok,
  parseJson,
  rawLog,
  readEvents,
  run,
  STAGE,
  WORKER_HANDLE,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const QUESTION_ID = /^q-[0-9a-f]{8}$/;

function lastEvent(root: string): Record<string, unknown> {
  const events = readEvents(root);
  const last = events[events.length - 1];
  expect(last).toBeDefined();
  return last ?? {};
}

describe("ask in the coordinator session", () => {
  it("appends one question line and prints the id", async () => {
    const root = makeQuestionsRoot();
    writeFiles(root, {
      [`memory-bank/intents/${INTENT}/events.jsonl`]: `${JSON.stringify({ v: 1, type: "decision", id: "d-00000001" })}\n`,
    });
    const before = rawLog(root);

    const result = await run(root, askArgs(["--json"]));

    const printed = parseJson(result);
    expect(Object.keys(printed)).toEqual(["id"]);
    expect(printed["id"]).toMatch(QUESTION_ID);
    const after = rawLog(root);
    expect(after.startsWith(before)).toBe(true);
    const added = after.slice(before.length).split("\n").filter(Boolean);
    expect(added).toHaveLength(1);
    expect(JSON.parse(added[0] ?? "")).toEqual({
      v: 1,
      type: "question",
      id: printed["id"],
      intent: INTENT,
      kind: "checkpoint",
      bolt: BOLT,
      stage: STAGE,
      question: "Approve the plan?",
      options: ["approve", "reject"],
      recommendation: "approve",
      asked_at: NOW,
      source: { backend: "session", ref: null },
    });
  });

  it("treats AIDLC_ROLE coordinator as the coordinator session", async () => {
    const root = makeQuestionsRoot();

    const result = await run(root, askArgs(["--json"]), {
      env: baseEnv({ AIDLC_ROLE: "coordinator" }),
    });

    const printed = parseJson(result);
    expect(lastEvent(root)).toMatchObject({
      type: "question",
      id: printed["id"],
      source: { backend: "session", ref: null },
    });
  });

  it("creates events.jsonl on the first append", async () => {
    const root = makeQuestionsRoot();
    expect(existsSync(eventsFile(root))).toBe(false);

    const result = await run(root, askArgs(["--json"]));

    const printed = parseJson(result);
    const events = readEvents(root);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: "question", id: printed["id"] });
  });
});

describe("ask argument validation", () => {
  it("exits 2 with the log unchanged for an unknown kind, no option, a foreign recommendation or bolt without stage", async () => {
    const root = makeQuestionsRoot();
    writeFiles(root, {
      [`memory-bank/intents/${INTENT}/events.jsonl`]: `${JSON.stringify({ v: 1, type: "decision", id: "d-00000001" })}\n`,
    });
    const before = rawLog(root);
    const cases: { label: string; argv: string[] }[] = [
      {
        label: "kind outside the seven kinds",
        argv: [
          "ask",
          "--intent",
          INTENT,
          "--bolt",
          BOLT,
          "--stage",
          STAGE,
          "--kind",
          "budget",
          "--question",
          "Q?",
          "--option",
          "approve",
          "--option",
          "reject",
          "--recommendation",
          "approve",
        ],
      },
      {
        label: "kind in another case",
        argv: [
          "ask",
          "--intent",
          INTENT,
          "--bolt",
          BOLT,
          "--stage",
          STAGE,
          "--kind",
          "Checkpoint",
          "--question",
          "Q?",
          "--option",
          "approve",
          "--recommendation",
          "approve",
        ],
      },
      {
        label: "no option",
        argv: [
          "ask",
          "--intent",
          INTENT,
          "--bolt",
          BOLT,
          "--stage",
          STAGE,
          "--kind",
          "checkpoint",
          "--question",
          "Q?",
        ],
      },
      {
        label: "recommendation not among the options",
        argv: [
          "ask",
          "--intent",
          INTENT,
          "--bolt",
          BOLT,
          "--stage",
          STAGE,
          "--kind",
          "checkpoint",
          "--question",
          "Q?",
          "--option",
          "approve",
          "--option",
          "reject",
          "--recommendation",
          "defer",
        ],
      },
      {
        label: "bolt without stage",
        argv: [
          "ask",
          "--intent",
          INTENT,
          "--bolt",
          BOLT,
          "--kind",
          "checkpoint",
          "--question",
          "Q?",
          "--option",
          "approve",
          "--recommendation",
          "approve",
        ],
      },
    ];
    for (const item of cases) {
      const result = await run(root, item.argv);
      expect(result.exitCode, item.label).toBe(2);
      expect(result.stderr, item.label).not.toBe("");
      expect(rawLog(root), item.label).toBe(before);
    }
  });

  it("accepts an intent-level question without bolt and stage", async () => {
    const root = makeQuestionsRoot();

    const result = await run(root, [
      "ask",
      "--intent",
      INTENT,
      "--kind",
      "push-mr",
      "--question",
      "Push the topic branch and open the merge request?",
      "--option",
      "push",
      "--option",
      "wait",
      "--recommendation",
      "push",
      "--json",
    ]);

    const printed = parseJson(result);
    expect(lastEvent(root)).toMatchObject({
      type: "question",
      id: printed["id"],
      kind: "push-mr",
      bolt: null,
      stage: null,
      options: ["push", "wait"],
      recommendation: "push",
    });
  });

  it("exits 2 for duplicate option values", async () => {
    const root = makeQuestionsRoot();

    const result = await run(root, [
      "ask",
      "--intent",
      INTENT,
      "--bolt",
      BOLT,
      "--stage",
      STAGE,
      "--kind",
      "checkpoint",
      "--question",
      "Q?",
      "--option",
      "approve",
      "--option",
      "approve",
      "--recommendation",
      "approve",
    ]);

    expect(result.exitCode).toBe(2);
    expect(rawLog(root)).toBe("");
  });

  it("exits 2 for a question longer than 8 KiB and names the details option", async () => {
    const root = makeQuestionsRoot();
    const long = "a".repeat(8193);

    const result = await run(root, [
      "ask",
      "--intent",
      INTENT,
      "--bolt",
      BOLT,
      "--stage",
      STAGE,
      "--kind",
      "checkpoint",
      "--question",
      long,
      "--option",
      "approve",
      "--recommendation",
      "approve",
    ]);

    expect(result.exitCode).toBe(2);
    expect(result.stderr).toContain("--details");
    expect(rawLog(root)).toBe("");
  });

  it("accepts a question of exactly 8 KiB and a details file reference", async () => {
    const root = makeQuestionsRoot({
      files: { "notes/plan-details.md": "details\n" },
    });
    const limit = "b".repeat(8192);

    const atLimit = await run(root, [
      "ask",
      "--intent",
      INTENT,
      "--bolt",
      BOLT,
      "--stage",
      STAGE,
      "--kind",
      "checkpoint",
      "--question",
      limit,
      "--option",
      "approve",
      "--recommendation",
      "approve",
      "--json",
    ]);
    const withDetails = await run(root, [
      "ask",
      "--intent",
      INTENT,
      "--bolt",
      BOLT,
      "--stage",
      STAGE,
      "--kind",
      "checkpoint",
      "--question",
      "Approve the summarised plan?",
      "--details",
      "notes/plan-details.md",
      "--option",
      "approve",
      "--recommendation",
      "approve",
      "--json",
    ]);

    expect(atLimit.exitCode, atLimit.stderr).toBe(0);
    expect(withDetails.exitCode, withDetails.stderr).toBe(0);
    const events = readEvents(root);
    expect(events).toHaveLength(2);
    expect(events[0]?.["question"]).toBe(limit);
    expect(JSON.stringify(events[1])).toContain("notes/plan-details.md");
  });
});

describe("ask text encoding", () => {
  it("stores text with newlines, quotes and non-ASCII on one line and reads it back unchanged", async () => {
    const root = makeQuestionsRoot();
    const text =
      'Line one\nLine "two" with \\ backslash\r\n\tÜmlaut, кириллица, 日本語 \u2028 end';

    const result = await run(root, [
      "ask",
      "--intent",
      INTENT,
      "--bolt",
      BOLT,
      "--stage",
      STAGE,
      "--kind",
      "checkpoint",
      "--question",
      text,
      "--option",
      "approve",
      "--recommendation",
      "approve",
      "--json",
    ]);

    const printed = parseJson(result);
    const raw = rawLog(root);
    expect(raw.split("\n").filter(Boolean)).toHaveLength(1);
    expect(raw.endsWith("\n")).toBe(true);
    const log = await readQuestionLog(root, INTENT);
    expect(
      log.questions.find((item) => item.id === printed["id"])?.question,
    ).toBe(text);
  });

  it("property: any question text up to 8 KiB is stored on one line and read back unchanged", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ unit: "grapheme", minLength: 0, maxLength: 120 }),
        fc.constantFrom("", "\n", '"', "\\", "\r\n", "\u2028", "й", "\u0000"),
        async (body, extra) => {
          const root = makeQuestionsRoot();
          const text = `Q ${body}${extra}${body}`;
          const result = await run(root, [
            "ask",
            "--intent",
            INTENT,
            "--bolt",
            BOLT,
            "--stage",
            STAGE,
            "--kind",
            "checkpoint",
            "--question",
            text,
            "--option",
            "approve",
            "--recommendation",
            "approve",
            "--json",
          ]);
          const printed = parseJson(result);
          expect(rawLog(root).split("\n").filter(Boolean)).toHaveLength(1);
          const log = await readQuestionLog(root, INTENT);
          expect(
            log.questions.find((item) => item.id === printed["id"])?.question,
          ).toBe(text);
          rmSync(root, { recursive: true, force: true });
        },
      ),
      { numRuns: 25, includeErrorInReport: true },
    );
  });
});

describe("ask under the log lock", () => {
  it("exits 1 naming the lock file when the lock is not acquired within 5 s", async () => {
    const root = makeQuestionsRoot();
    writeFiles(root, {
      [`memory-bank/intents/${INTENT}/events.jsonl`]: `${JSON.stringify({ v: 1, type: "decision", id: "d-00000001" })}\n`,
    });
    const before = rawLog(root);
    const started = Date.now();

    const result = await withEventLock(root, INTENT, () =>
      run(root, askArgs(["--json"])),
    );

    const elapsed = Date.now() - started;
    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain("events.jsonl.lock");
    expect(rawLog(root)).toBe(before);
    expect(elapsed).toBeGreaterThanOrEqual(4500);
    expect(elapsed).toBeLessThan(15000);
  }, 30_000);
});

describe("ask in a worker", () => {
  it("never writes the log of the worker work tree and uses the bridge named by the environment", async () => {
    const orcaRoot = makeQuestionsRoot();
    const orca = makeFakeOrca([
      {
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
          timedOut: false,
        }),
      },
    ]);
    const viaOrca = await run(orcaRoot, askArgs(), {
      env: baseEnv({
        AIDLC_ROLE: "worker",
        AIDLC_BACKEND: "orca",
        ORCA_CLI_COMMAND: orca.command,
        ORCA_TERMINAL_HANDLE: WORKER_HANDLE,
      }),
    });
    expect(viaOrca.exitCode, viaOrca.stderr).toBe(0);
    expect(
      orca.calls().filter((argv) => isCall(argv, "orchestration", "ask")),
    ).toHaveLength(1);
    expect(existsSync(eventsFile(orcaRoot))).toBe(false);

    const subagentRoot = makeQuestionsRoot();
    const viaSubagent = await run(subagentRoot, askArgs(), {
      env: baseEnv({ AIDLC_ROLE: "worker", AIDLC_BACKEND: "subagent" }),
    });
    expect(viaSubagent.exitCode, viaSubagent.stderr).toBe(0);
    expect(viaSubagent.stdout).toContain("aidlc-needs-decision");
    expect(existsSync(eventsFile(subagentRoot))).toBe(false);
    expect(
      existsSync(
        join(subagentRoot, "memory-bank", "intents", INTENT, "runs", BOLT),
      ),
    ).toBe(true);
  });

  it("uses the Orca bridge for a runner worker identified by AIDLC_BOLT and AIDLC_COORDINATOR_ROOT", async () => {
    const root = makeQuestionsRoot();
    const coordinator = makeQuestionsRoot();
    const orca = makeFakeOrca([
      {
        match: ["orchestration", "ask"],
        stdout: ok({
          answer: JSON.stringify({
            id: "@@QID@@",
            option: "reject",
            text: "redo",
            decided_by: "human",
          }),
          messageId: "msg_q1",
          timedOut: false,
        }),
      },
    ]);

    const result = await run(root, askArgs(), {
      env: baseEnv({
        AIDLC_ROLE: "worker",
        AIDLC_BOLT: BOLT,
        AIDLC_COORDINATOR_ROOT: coordinator,
        ORCA_CLI_COMMAND: orca.command,
        ORCA_TERMINAL_HANDLE: WORKER_HANDLE,
      }),
    });

    expect(result.exitCode, result.stderr).toBe(0);
    expect(
      orca.calls().filter((argv) => isCall(argv, "orchestration", "ask")),
    ).toHaveLength(1);
    expect(existsSync(eventsFile(root))).toBe(false);
    expect(existsSync(eventsFile(coordinator))).toBe(false);
  });

  it("exits 2 without writing when no bridge is named", async () => {
    const root = makeQuestionsRoot();
    writeFiles(root, {
      [`memory-bank/intents/${INTENT}/events.jsonl`]: `${JSON.stringify({ v: 1, type: "decision", id: "d-00000001" })}\n`,
    });
    const before = readFileSync(eventsFile(root), "utf8");

    const result = await run(root, askArgs(["--json"]), {
      env: baseEnv({ AIDLC_ROLE: "worker" }),
    });

    expect(result.exitCode).toBe(2);
    expect(result.stderr).not.toBe("");
    expect(readFileSync(eventsFile(root), "utf8")).toBe(before);
    expect(
      existsSync(join(root, "memory-bank", "intents", INTENT, "runs")),
    ).toBe(false);
  });
});
