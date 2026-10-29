// EN: `aidlc-git intent finish` commits the uncommitted lines of the coordinator event log `events.jsonl` on the topic
// EN: branch before the finish checks; on another branch the command refuses as before and commits nothing (story
// EN: aidlc-run-wiring AC-5, EC-6). Real git repositories with a bare local remote.
// RU: `aidlc-git intent finish` коммитит незакоммиченные строки журнала событий координатора `events.jsonl` в ветку
// RU: topic до проверок завершения; в другой ветке команда отказывает, как прежде, и ничего не коммитит (история
// RU: aidlc-run-wiring AC-5, EC-6). Настоящие git-репозитории с локальным bare-remote.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  PACKAGE_ROOT,
  cleanupTempDirs,
  gitSync,
} from "../../shared/test-helpers.js";
import {
  BOLT_PATH,
  BOLT_ID,
  INTENT_ID,
  MERGE_REQUEST_PATH,
  TOPIC,
  completeTopic,
  deliveryBoltMd,
  headOf,
  makeDeliveryEnv,
  runGitCli,
  writeAndCommit,
  type DeliveryEnv,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const EVENTS = `memory-bank/intents/${INTENT_ID}/events.jsonl`;
const SUBJECT = `chore(${INTENT_ID}): record coordinator events`;
const LINES = readFileSync(
  join(
    PACKAGE_ROOT,
    "testdata",
    "bolt-execution-wiring-44ef99e2",
    "events.jsonl",
  ),
  "utf8",
);

function writeEvents(dir: string): void {
  mkdirSync(dirname(join(dir, EVENTS)), { recursive: true });
  writeFileSync(join(dir, EVENTS), LINES);
}

function finish(env: DeliveryEnv, cwd: string) {
  return runGitCli(
    cwd,
    ["intent", "finish", INTENT_ID, "--json"],
    {},
    env.deps,
  );
}

describe("intent finish commits the coordinator events", () => {
  it("aidlc-run-wiring#AC-5 uncommitted events.jsonl lines are committed on the topic branch before the finish checks", async () => {
    const env = makeDeliveryEnv();
    completeTopic(env);
    writeEvents(env.topicDir);
    const tip = headOf(env.topicDir);

    const run = await finish(env, env.topicDir);

    expect(run.code, run.err).toBe(0);
    expect(gitSync(env.topicDir, "rev-parse", "--abbrev-ref", "HEAD")).toBe(
      TOPIC,
    );
    expect(gitSync(env.topicDir, "log", "-1", "--format=%s")).toBe(SUBJECT);
    expect(gitSync(env.topicDir, "rev-parse", "HEAD^")).toBe(tip);
    expect(
      gitSync(
        env.topicDir,
        "diff-tree",
        "--no-commit-id",
        "--name-only",
        "-r",
        "HEAD",
      ),
    ).toBe(EVENTS);
    expect(gitSync(env.topicDir, "status", "--porcelain", "--", EVENTS)).toBe(
      "",
    );
    expect(gitSync(env.topicDir, "show", `HEAD:${EVENTS}`)).toBe(LINES.trim());
    expect(
      readFileSync(join(env.topicDir, MERGE_REQUEST_PATH), "utf8"),
    ).toContain(EVENTS);
  });

  it("aidlc-run-wiring#AC-5 the events are committed even when the finish checks then refuse the intent", async () => {
    const env = makeDeliveryEnv();
    completeTopic(env);
    writeAndCommit(env.topicDir, {
      [BOLT_PATH]: deliveryBoltMd(BOLT_ID, { status: "in-progress" }),
    });
    writeEvents(env.topicDir);
    const tip = headOf(env.topicDir);

    const run = await finish(env, env.topicDir);

    expect(run.code).toBe(3);
    expect(gitSync(env.topicDir, "log", "-1", "--format=%s")).toBe(SUBJECT);
    expect(gitSync(env.topicDir, "rev-parse", "HEAD^")).toBe(tip);
    expect(gitSync(env.topicDir, "status", "--porcelain", "--", EVENTS)).toBe(
      "",
    );
  });

  it("aidlc-run-wiring#EC-6 intent finish commits the events on the topic branch and on another branch refuses as before and commits no events", async () => {
    const env = makeDeliveryEnv();
    completeTopic(env);
    writeEvents(env.topicDir);
    const onTopic = await finish(env, env.topicDir);
    expect(onTopic.code, onTopic.err).toBe(0);
    expect(gitSync(env.topicDir, "log", "-1", "--format=%s")).toBe(SUBJECT);
    writeEvents(env.repo);
    const tip = headOf(env.repo);
    const topicTip = headOf(env.topicDir);

    const run = await finish(env, env.repo);

    expect(run.code).toBe(3);
    expect(run.out + run.err).toContain("is not the topic branch");
    expect(headOf(env.repo)).toBe(tip);
    expect(headOf(env.topicDir)).toBe(topicTip);
    expect(gitSync(env.repo, "status", "--porcelain", "--", EVENTS)).toBe(
      `?? ${EVENTS}`,
    );
  });
});
