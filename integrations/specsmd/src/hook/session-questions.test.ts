// EN: `aidlc-hook session-start` injects pending questions into a new coordinator session, never into a worker.
// RU: `aidlc-hook session-start` внедряет ожидающие вопросы в новую сессию координатора, но не в сессию рабочего.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, REPOSITORY_ROOT } from "../shared/test-helpers.js";
import {
  answeredLine,
  at,
  BOLT,
  BOLT_B,
  INTENT,
  listed,
  makeQuestionsRepo,
  questionLine,
  rawLog,
  run,
  shownLine,
  writeLog,
} from "../run/questions/test-helpers.js";
import { sessionStart } from "./session.js";
import { input, makeEnv } from "./test-helpers.js";

afterEach(cleanupTempDirs);

const SOURCES = ["startup", "resume", "clear", "compact"];

function seededRepo(): string {
  const root = makeQuestionsRepo();
  writeLog(root, [
    questionLine({
      id: "q-0000000a",
      asked_at: at(-600),
      question: "Approve the plan of unit A?",
    }),
    shownLine("q-0000000a", at(-500)),
    questionLine({
      id: "q-0000000b",
      kind: "disposition",
      bolt: BOLT_B,
      stage: "verify",
      asked_at: at(-400),
      question: "Accept finding f-1 as deferred?",
      options: ["accept", "fix"],
      recommendation: "fix",
    }),
    shownLine("q-0000000b", at(-300)),
    questionLine({
      id: "q-0000000c",
      kind: "push-mr",
      bolt: null,
      stage: null,
      asked_at: at(-200),
      question: "Push the topic branch?",
      options: ["push", "wait"],
      recommendation: "push",
    }),
    questionLine({
      id: "q-0000000d",
      asked_at: at(-700),
      question: "Answered already?",
    }),
    answeredLine("q-0000000d", at(-650)),
  ]);
  return root;
}

function envWith(vars: Record<string, string>) {
  return { ...makeEnv(), vars };
}

describe("pending questions at session start", () => {
  it("injects all pending questions for startup, resume, clear and compact and the next inbox keeps the first shown_at", async () => {
    const root = seededRepo();
    const before = rawLog(root);

    for (const source of SOURCES) {
      const context = await sessionStart(
        input({ event: "SessionStart", source, cwd: root }),
        envWith({}),
      );
      const text = context ?? "";
      for (const expected of [
        "q-0000000a",
        "checkpoint",
        BOLT,
        "Approve the plan of unit A?",
        "approve",
        "q-0000000b",
        "disposition",
        BOLT_B,
        "Accept finding f-1 as deferred?",
        "fix",
        "q-0000000c",
        "push-mr",
        "Push the topic branch?",
        "push",
      ]) {
        expect(text, `${source}: ${expected}`).toContain(expected);
      }
      expect(text, source).not.toContain("q-0000000d");
    }
    expect(rawLog(root)).toBe(before);

    const items = listed(
      await run(root, ["inbox", "--intent", INTENT, "--json"], { now: at(0) }),
    );
    expect(items.map((item) => item["id"])).toEqual([
      "q-0000000a",
      "q-0000000b",
      "q-0000000c",
    ]);
    expect(items.map((item) => item["shown_at"])).toEqual([
      at(-500),
      at(-300),
      at(0),
    ]);
  });

  it("injects the inbox for the coordinator but not for AIDLC_ROLE worker or input with agent_id", async () => {
    const root = seededRepo();

    const coordinator = await sessionStart(
      input({ event: "SessionStart", source: "startup", cwd: root }),
      envWith({}),
    );
    const worker = await sessionStart(
      input({ event: "SessionStart", source: "startup", cwd: root }),
      envWith({ AIDLC_ROLE: "worker" }),
    );
    const subagent = await sessionStart(
      input({
        event: "SessionStart",
        source: "startup",
        cwd: root,
        agentId: "agent-7c1d",
      }),
      envWith({}),
    );

    expect(coordinator ?? "").toContain("q-0000000a");
    expect(worker ?? "").not.toContain("q-0000000");
    expect(subagent ?? "").not.toContain("q-0000000");
  });

  it("includes startup in the SessionStart matcher of the project settings", () => {
    const settings = JSON.parse(
      readFileSync(join(REPOSITORY_ROOT, ".claude", "settings.json"), "utf8"),
    ) as {
      hooks: { SessionStart: { matcher: string }[] };
    };

    const matchers = settings.hooks.SessionStart.flatMap((entry) =>
      entry.matcher.split("|"),
    );

    expect(matchers).toEqual(
      expect.arrayContaining(["startup", "resume", "clear", "compact"]),
    );
  });
});
