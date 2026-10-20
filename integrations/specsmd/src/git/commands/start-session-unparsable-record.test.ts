// EN: Regression test of the deferred finding f-a57d6bff14e3 (session-bolt-on-topic#AC-5): `bolt start` of a session
// EN: bolt fails closed on a `bolt.md` of the intent that cannot be parsed at all; a record of another intent is skipped.
// EN: The behaviour exists already; the test pins it. Temporary repositories.
// RU: Регрессионный тест отложенного замечания f-a57d6bff14e3 (session-bolt-on-topic#AC-5): `bolt start` болта сессии
// RU: отказывает при сомнении, если `bolt.md` интента вообще не разбирается; запись другого интента пропускается.
// RU: Поведение уже существует; тест его закрепляет. Временные репозитории.
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, writeFiles } from "../../shared/test-helpers.js";
import {
  PLANNED_BOLT,
  headsAndWorktrees,
  makeTopicEnv,
  runGitCli,
  workTreeFiles,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const UNPARSABLE = "---\nid: [unclosed\nstatus: in-progress\n---\n\n# Bolt\n";

describe("session bolt start with a bolt.md that cannot be parsed", () => {
  it("f-a57d6bff14e3 session-bolt-on-topic#AC-5 an unparsable bolt.md of a bolt with the hash of the intent refuses the session bolt with exit 3 naming it and writes nothing", async () => {
    const env = makeTopicEnv();
    writeFiles(env.topicDir, {
      "memory-bank/bolts/core-broken-1a2b3c4d/bolt.md": UNPARSABLE,
    });
    const before = headsAndWorktrees(env.repo);
    const files = workTreeFiles(env.topicDir);
    const run = await runGitCli(
      env.topicDir,
      ["bolt", "start", PLANNED_BOLT],
      {},
      env.deps,
    );
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain("core-broken-1a2b3c4d");
    expect(run.err).toContain("--isolated");
    expect(headsAndWorktrees(env.repo)).toEqual(before);
    expect(workTreeFiles(env.topicDir)).toEqual(files);
  });

  it("f-a57d6bff14e3 session-bolt-on-topic#AC-5 an unparsable bolt.md of a bolt with the hash of another intent is skipped and the session bolt starts", async () => {
    const env = makeTopicEnv();
    writeFiles(env.topicDir, {
      "memory-bank/bolts/core-broken-9f8e7d6c/bolt.md": UNPARSABLE,
    });
    const run = await runGitCli(
      env.topicDir,
      ["bolt", "start", PLANNED_BOLT],
      {},
      env.deps,
    );
    expect(run.code, run.err).toBe(0);
  });
});
