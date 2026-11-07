import { createHash } from "node:crypto";
import { mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import * as questionLog from "./log.js";
import { readQuestionLog } from "./log.js";
import {
  answeredLine,
  askArgs,
  at,
  baseEnv,
  coordinatorOrcaEnv,
  coordinatorRules,
  deliveryLine,
  eventsOfType,
  HUMAN,
  INTENT,
  isCall,
  makeFakeOrca,
  makeQuestionsRoot,
  parseJson,
  questionLine,
  rawLog,
  replyRule,
  idleWaitRule,
  sendRule,
  run,
  runningEntry,
  valueAfter,
  WORKER_HANDLE,
  writeLog,
  writeRunState,
  type Json,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);
const ID = "q-0000000a";
const original = Buffer.from([0, 255, 13, 10, 65]);
const digest = (path: string, bytes = original) => ({
  algorithm: "sha256",
  value: createHash("sha256").update(bytes).digest("hex"),
  subject: { kind: "artifact", path },
});
const answer = [
  "answer",
  ID,
  "--intent",
  INTENT,
  "--option",
  "approve",
  "--approved-by",
  HUMAN,
];
const source = {
  backend: "orca",
  message_id: "msg_q1",
  terminal: WORKER_HANDLE,
  run: "run_0f1e2d3c4b5a",
};
function setup(bytes = original) {
  const root = makeQuestionsRoot();
  const path = join(root, "review.bin");
  writeFileSync(path, bytes);
  return { root, path };
}

describe("question artifact digest", () => {
  it("ask stores exact bytes and an absolute subject through log folding", async () => {
    const { root, path } = setup();
    const result = parseJson(
      await run(root, askArgs(["--details", "review.bin", "--json"])),
    );
    expect(eventsOfType(root, "question")[0]).toMatchObject({
      details: path,
      digest: digest(path),
    });
    const log = await readQuestionLog(root, INTENT);
    expect(log.questions.find((q) => q.id === result["id"])).toMatchObject({
      details: path,
      digest: digest(path),
    });
  });

  it("ask refuses missing and nonregular details before logging or transport", async () => {
    for (const directory of [false, true]) {
      const { root, path } = setup();
      rmSync(path);
      if (directory) mkdirSync(path);
      const orca = makeFakeOrca([]);
      const result = await run(root, askArgs(["--details", path]), {
        env: baseEnv({
          AIDLC_ROLE: "worker",
          AIDLC_BACKEND: "orca",
          ORCA_CLI_COMMAND: orca.command,
          ORCA_TERMINAL_HANDLE: WORKER_HANDLE,
        }),
      });
      expect(result.exitCode).not.toBe(0);
      expect(result.stderr).toContain("review.bin");
      expect(rawLog(root)).toBe("");
      expect(orca.calls()).toEqual([]);
    }
  });

  it("both worker bridges retain the binding", async () => {
    for (const backend of ["orca", "subagent"]) {
      const { root, path } = setup();
      const orca = makeFakeOrca([
        {
          match: ["orchestration", "ask"],
          stdout: {
            ok: true,
            result: {
              answer: JSON.stringify({
                id: "@@QID@@",
                option: "approve",
                text: null,
                decided_by: "human",
              }),
              messageId: "msg_q1",
              timedOut: false,
            },
          },
        },
      ]);
      const result = await run(root, askArgs(["--details", path]), {
        env: baseEnv({
          AIDLC_ROLE: "worker",
          AIDLC_BACKEND: backend,
          ORCA_CLI_COMMAND: orca.command,
          ORCA_TERMINAL_HANDLE: WORKER_HANDLE,
        }),
      });
      expect(result.exitCode, result.stderr).toBe(0);
      const transported =
        backend === "orca"
          ? (valueAfter(
              orca
                .calls()
                .find((call) => isCall(call, "orchestration", "ask")) ?? [],
              "--question",
            ) ?? "{}")
          : (result.stdout.match(
              /```aidlc-needs-decision\n([^\n]+)\n```/,
            )?.[1] ?? "{}");
      const body = JSON.parse(transported) as Json;
      const fields = (backend === "orca" ? body : body["question"]) as Json;
      expect(fields["id"]).toMatch(/^q-[0-9a-f]{8}$/);
      expect(fields).toMatchObject({
        details: path,
      });
      expect(fields["digest"]).toEqual(digest(path));
    }
  });

  it("refuses changed missing and nonregular details before answer append", async () => {
    for (const change of ["changed", "missing", "directory", "device"]) {
      const { root, path } = setup();
      writeLog(root, [
        questionLine({ id: ID, details: path, digest: digest(path) }),
      ]);
      if (change === "changed") writeFileSync(path, "PRIVATE_REPLACEMENT");
      else {
        rmSync(path);
        if (change === "directory") mkdirSync(path);
        if (change === "device") symlinkSync("/dev/null", path);
      }
      const before = rawLog(root);
      const result = await run(root, answer);
      expect(result.exitCode).not.toBe(0);
      expect(result.stderr).toContain("review.bin");
      expect(result.stderr).not.toContain("PRIVATE_REPLACEMENT");
      expect(rawLog(root)).toBe(before);
    }
  });

  it("malformed explicit bindings cannot downgrade to legacy answers", async () => {
    for (const binding of [
      null,
      {},
      { ...digest("/other"), algorithm: "md5" },
      { ...digest("/other"), value: "xyz" },
      digest("/other"),
    ]) {
      const { root, path } = setup();
      writeLog(root, [
        questionLine({ id: ID, details: path, digest: binding }),
      ]);
      const result = await run(root, answer);
      expect(result.exitCode).not.toBe(0);
      expect(eventsOfType(root, "answered")).toEqual([]);
      expect(eventsOfType(root, "delivery")).toEqual([]);
    }
  });

  it("redelivery and wake-only refuse stale bytes and recover when restored", async () => {
    for (const replied of [false, true]) {
      const { root, path } = setup();
      writeLog(root, [
        questionLine({ id: ID, details: path, digest: digest(path), source }),
        answeredLine(ID, at(-10)),
        deliveryLine(ID, at(-10), {
          replied,
          asker: WORKER_HANDLE,
          status: "pending",
        }),
      ]);
      writeRunState(root, [runningEntry()]);
      const orca = makeFakeOrca([
        replyRule(),
        idleWaitRule(),
        sendRule(),
        ...coordinatorRules(),
      ]);
      writeFileSync(path, "PRIVATE_REPLACEMENT");
      const result = await run(
        root,
        ["answer", ID, "--intent", INTENT, "--redeliver"],
        { env: coordinatorOrcaEnv(orca) },
      );
      expect(result.exitCode).not.toBe(0);
      expect(result.stderr).toContain("review.bin");
      expect(
        orca
          .calls()
          .filter(
            (call) =>
              isCall(call, "orchestration", "reply") ||
              isCall(call, "terminal", "send"),
          ),
      ).toEqual([]);
      expect(eventsOfType(root, "answered")).toHaveLength(1);
      writeFileSync(path, original);
      const restored = await run(
        root,
        ["answer", ID, "--intent", INTENT, "--redeliver"],
        { env: coordinatorOrcaEnv(orca) },
      );
      expect(restored.exitCode, restored.stderr).toBe(0);
      expect(
        orca.calls().filter((call) => isCall(call, "terminal", "send")),
      ).toHaveLength(1);
      expect(eventsOfType(root, "answered")).toHaveLength(1);
    }
  });

  it("delivery rechecks after an answer was recorded", async () => {
    const { root, path } = setup();
    writeLog(root, [
      questionLine({ id: ID, details: path, digest: digest(path), source }),
    ]);
    writeRunState(root, [runningEntry()]);
    const orca = makeFakeOrca([
      replyRule(),
      idleWaitRule(),
      sendRule(),
      ...coordinatorRules(),
    ]);
    const withLog = questionLog.withLog;
    const hook = vi
      .spyOn(questionLog, "withLog")
      .mockImplementation((logRoot, intent, fn) =>
        withLog(logRoot, intent, (snapshot, append) =>
          fn(snapshot, async (record) => {
            await append(record);
            if ("type" in record && record.type === "answered")
              writeFileSync(path, "PRIVATE_REPLACEMENT");
          }),
        ),
      );
    try {
      const result = await run(root, answer, { env: coordinatorOrcaEnv(orca) });
      expect(eventsOfType(root, "answered")).toHaveLength(1);
      expect(result.exitCode).not.toBe(0);
      expect(result.stderr).toContain("review.bin");
      expect(result.stderr).not.toContain("PRIVATE_REPLACEMENT");
      expect(
        orca
          .calls()
          .filter(
            (call) =>
              isCall(call, "orchestration", "reply") ||
              isCall(call, "terminal", "send"),
          ),
      ).toEqual([]);
    } finally {
      hook.mockRestore();
    }
  });

  it("property: distinct replacements refuse answers and redelivery", async () => {
    const details = await fc.check(
      fc.asyncProperty(fc.uint8Array({ maxLength: 64 }), async (bytes) => {
        const { root, path } = setup(Buffer.from(bytes));
        const question = questionLine({
          id: ID,
          details: path,
          digest: digest(path, Buffer.from(bytes)),
        });
        writeLog(root, [question]);
        writeFileSync(path, Buffer.concat([bytes, Buffer.from([0])]));
        const before = rawLog(root);
        expect((await run(root, answer)).exitCode).not.toBe(0);
        expect(rawLog(root)).toBe(before);
        writeLog(root, [
          question,
          answeredLine(ID, at(-10)),
          deliveryLine(ID, at(-10)),
        ]);
        expect(
          (await run(root, ["answer", ID, "--intent", INTENT, "--redeliver"]))
            .exitCode,
        ).not.toBe(0);
        expect(eventsOfType(root, "delivery")).toHaveLength(1);
      }),
      { seed: 672092, numRuns: 12 },
    );
    if (
      details.failed &&
      details.errorInstance instanceof Error &&
      details.errorInstance.name !== "AssertionError"
    )
      throw details.errorInstance;
    expect(
      details.failed,
      JSON.stringify({
        seed: details.seed,
        path: details.counterexamplePath,
        counterexample: details.counterexample,
        originalError: String(details.errorInstance),
      }),
    ).toBe(false);
  });

  it("legacy no-details and digest-free details questions keep answering", async () => {
    for (const details of [undefined, "/missing-legacy-details"]) {
      const root = makeQuestionsRoot();
      writeLog(root, [
        questionLine({ id: ID, ...(details === undefined ? {} : { details }) }),
      ]);
      const result = await run(root, answer);
      expect(result.exitCode, result.stderr).toBe(0);
      expect(eventsOfType(root, "answered")[0]).toMatchObject({
        id: ID,
        option: "approve",
        approver: HUMAN,
      });
      expect(eventsOfType(root, "delivery")[0]).toMatchObject({
        status: "delivered",
        method: "session",
      });
    }
  });
});
