// EN: Tests of story legacy-path-removal (AC-3): a `bolt.md` of the intent with `status: complete` and no `git:` block
// EN: makes `aidlc-git intent finish <intent-id> --no-fetch` exit 3 with a failure of check `bolt` that names the bolt
// EN: and asks to convert it to schema `aidlc-git-state/v2`; it is no longer a warning. Temporary repositories with a
// EN: bare remote.
// RU: Тесты истории legacy-path-removal (AC-3): `bolt.md` интента со `status: complete` без блока `git:` приводит к
// RU: завершению `aidlc-git intent finish <intent-id> --no-fetch` с кодом 3 и нарушением проверки `bolt`, называющим
// RU: болт и требующим преобразовать его к схеме `aidlc-git-state/v2`; это больше не предупреждение. Временные
// RU: репозитории с bare-remote.
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, gitSync } from "../../shared/test-helpers.js";
import { loadGitConfig } from "../config/config.js";
import {
  INTENT_ID,
  TOPIC,
  UNIT,
  UNIT_BRIEF_PATH,
  boltFileOf,
  boltTrailers,
  deliveryBoltMd,
  makeDeliveryEnv,
  parseSingleJson,
  runGitCli,
  unitBriefMd,
  writeAndCommit,
  type DeliveryEnv,
} from "../test-helpers.js";
import { checkBolts, type FinishFailure } from "./checks.js";

afterEach(cleanupTempDirs);

const SESSION = "core-session-1a2b3c4d";
const LEGACY = "core-legacy-1a2b3c4d";
const INSTRUCTION = `bolt ${LEGACY} has no git block; convert it to schema aidlc-git-state/v2`;

// EN: A complete intent with an integrated session bolt and a complete bolt without a git block.
// RU: Завершенный интент с интегрированным болтом сессии и завершенным болтом без блока git.
function intentWithBoltWithoutBlock(): DeliveryEnv {
  const env = makeDeliveryEnv();
  writeAndCommit(env.topicDir, {
    "src/session.ts": "export const session = 1;\n",
    [UNIT_BRIEF_PATH]: unitBriefMd(UNIT, "complete"),
    [boltFileOf(SESSION)]: deliveryBoltMd(SESSION, {
      status: "complete",
      git: {
        schema: "aidlc-git-state/v2",
        provider: null,
        branch: TOPIC,
        worktree: env.topicDir,
        base_commit: env.base,
      },
    }),
    [boltFileOf(LEGACY)]: deliveryBoltMd(LEGACY, { status: "complete" }),
  });
  gitSync(
    env.topicDir,
    "commit",
    "-q",
    "--allow-empty",
    "-m",
    `docs(${UNIT}): complete bolt ${SESSION}`,
    "-m",
    boltTrailers(SESSION),
  );
  return env;
}

describe("intent finish and a complete bolt without a git block", () => {
  it("legacy-path-removal#AC-3 intent finish --no-fetch exits 3 with a failure of check bolt naming the bolt and the instruction to convert it to schema aidlc-git-state/v2", async () => {
    const env = intentWithBoltWithoutBlock();
    const run = await runGitCli(
      env.topicDir,
      ["intent", "finish", INTENT_ID, "--no-fetch", "--json"],
      {},
      env.deps,
    );
    expect(run.code, run.err).toBe(3);
    const failures = (parseSingleJson(run.out)["failures"] ??
      []) as FinishFailure[];
    const legacy = failures.filter((failure) => failure.bolt === LEGACY);
    expect(legacy).toHaveLength(1);
    expect(legacy[0]?.check).toBe("bolt");
    expect(legacy[0]?.message).toContain(INSTRUCTION);
    expect(run.err).toContain(INSTRUCTION);
  });

  it("legacy-path-removal#AC-3 the bolt checks report the complete bolt without a block as a failure and not as a warning", async () => {
    const env = intentWithBoltWithoutBlock();
    const report = await checkBolts({
      root: env.topicDir,
      config: await loadGitConfig(env.topicDir),
      intent: INTENT_ID,
      base: "dev",
      topic: TOPIC,
    });
    expect(
      report.failures.filter((failure) => failure.bolt === LEGACY),
    ).toEqual([
      expect.objectContaining({
        check: "bolt",
        bolt: LEGACY,
        message: expect.stringContaining(INSTRUCTION) as unknown,
      }),
    ]);
    expect(report.warnings.filter((item) => item.includes(LEGACY))).toEqual([]);
  });

  it("regression legacy-path-removal#AC-3 an incomplete bolt without a block is still reported as not complete", async () => {
    const env = makeDeliveryEnv();
    writeAndCommit(env.topicDir, {
      [UNIT_BRIEF_PATH]: unitBriefMd(UNIT, "complete"),
      [boltFileOf(LEGACY)]: deliveryBoltMd(LEGACY, { status: "planned" }),
    });
    const report = await checkBolts({
      root: env.topicDir,
      config: await loadGitConfig(env.topicDir),
      intent: INTENT_ID,
      base: "dev",
      topic: TOPIC,
    });
    expect(report.failures).toEqual([
      expect.objectContaining({ check: "bolt", bolt: LEGACY }),
    ]);
    expect(report.failures[0]?.message).toContain("not complete");
  });
});
