// EN: Tests of the hardening bolt for `aidlc-git intent finish` (deferred-findings-git-cli EC-8): an unreadable `bolt.md`
// EN: is a bolt failure only when its directory belongs to the intent being finished, otherwise a warning.
// RU: Тесты bolt hardening для `aidlc-git intent finish` (deferred-findings-git-cli EC-8): нечитаемый `bolt.md` -
// RU: нарушение болта, только если его каталог принадлежит завершаемому интенту, иначе предупреждение.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import {
  INTENT_ID,
  MERGE_REQUEST_PATH,
  completeTopic,
  makeDeliveryEnv,
  parseSingleJson,
  runGitCli,
  writeAndCommit,
  type CliRun,
  type DeliveryEnv,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const BROKEN = "---\nid: [unclosed\n---\n";

function runFinish(env: DeliveryEnv): Promise<CliRun> {
  return runGitCli(
    env.topicDir,
    ["intent", "finish", INTENT_ID, "--json"],
    {},
    env.deps,
  );
}

describe("an unreadable bolt.md of intent finish", () => {
  it("deferred-findings-git-cli#EC-8 a malformed bolt.md of a foreign directory is a warning naming the path and the finish succeeds", async () => {
    const env = makeDeliveryEnv();
    completeTopic(env);
    writeAndCommit(env.topicDir, {
      "memory-bank/bolts/other-bolt-9f8e7d6c/bolt.md": BROKEN,
    });
    const run = await runFinish(env);
    expect(run.code, run.err).toBe(0);
    const warnings = (
      parseSingleJson(run.out)["result"] as { warnings: string[] }
    ).warnings;
    expect(
      warnings.some((text) => text.includes("other-bolt-9f8e7d6c/bolt.md")),
    ).toBe(true);
    expect(existsSync(join(env.topicDir, MERGE_REQUEST_PATH))).toBe(true);
  });

  it("deferred-findings-git-cli#EC-8 the checks of the readable bolts are unaffected by the foreign warning", async () => {
    const env = makeDeliveryEnv();
    completeTopic(env);
    writeAndCommit(env.topicDir, {
      "memory-bank/bolts/other-bolt-9f8e7d6c/bolt.md": BROKEN,
      [`memory-bank/bolts/core-late-1a2b3c4d/bolt.md`]:
        "---\nid: core-late-1a2b3c4d\nunit: core\nintent: alpha-1a2b3c4d\ntype: tdd-verified-construction-bolt\nstatus: in-progress\n---\n\n# Bolt\n",
    });
    const run = await runFinish(env);
    expect(run.code, run.err).toBe(3);
    const failures = parseSingleJson(run.out)["failures"] as {
      check: string;
      bolt?: string;
    }[];
    expect(failures.map((failure) => failure.bolt)).toEqual([
      "core-late-1a2b3c4d",
    ]);
  });

  it("deferred-findings-git-cli#EC-8 a malformed bolt.md whose directory ends with the hash of the intent is a bolt failure", async () => {
    const env = makeDeliveryEnv();
    completeTopic(env);
    writeAndCommit(env.topicDir, {
      "memory-bank/bolts/core-broken-1a2b3c4d/bolt.md": BROKEN,
    });
    const run = await runFinish(env);
    expect(run.code, run.err).toBe(3);
    const failures = parseSingleJson(run.out)["failures"] as {
      check: string;
      bolt?: string;
    }[];
    expect(failures).toEqual([
      expect.objectContaining({ check: "bolt", bolt: "core-broken-1a2b3c4d" }),
    ]);
  });
});
