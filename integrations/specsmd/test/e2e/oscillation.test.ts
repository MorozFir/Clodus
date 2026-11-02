// EN: Scenario oscillation: a FIXED fingerprint reappears and the loop escalates.
// RU: Сценарий oscillation: ранее ИСПРАВЛЕННЫЙ отпечаток появляется снова, цикл эскалируется.
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../src/shared/test-helpers.js";
import {
  BOLT,
  Fixture,
  IMPL_V3,
  IMPL_V4,
  SCENARIO_TIMEOUT_MS,
  TESTS_BASE,
  TEST_EMPTY,
  TEST_HASHTAG,
  TEST_INDENT,
  T_EMPTY,
  T_HASHTAG,
  T_INDENT,
  V,
} from "./harness.js";

afterEach(cleanupTempDirs);

// EN: Turns the snapshot into the legacy shape (round limits, no rule version): this scenario drives several rounds.
// RU: Переводит снимок в прежний вид (лимиты раундов, без версии правила): сценарий проходит несколько раундов.
function makeLegacy(fixture: Fixture): void {
  const path = `${V}/state.json`;
  const state = fixture.readJson(path) as {
    config: Record<string, unknown>;
  } & Record<string, unknown>;
  state.config["loop"] = {
    max_rounds: 3,
    max_extra_rounds: 1,
    max_red_attempts: 3,
    max_green_attempts: 3,
    max_fix_attempts: 2,
    max_parallel_refuters: 4,
    refuter_votes: { default: 1, security_high: 3 },
  };
  delete state["fix_passes_used"];
  state["extra_rounds_used"] = 0;
  fixture.write({ [path]: `${JSON.stringify(state, null, 2)}\n` });
}

describe("scenario oscillation", () => {
  it(
    "a FIXED fingerprint reappears: ingest exits 6 and decide escalates with oscillation",
    async () => {
      const fixture = Fixture.create({ lean: true });
      await fixture.toImplementing();
      makeLegacy(fixture);
      await fixture.toVerifyingFromImplementing();
      const empty = fixture.acFinding("empty");
      fixture.writeAllRoles(1, {
        functional: [empty, fixture.acFinding("hashtag")],
      });
      const ids = await fixture.triage(1);
      expect(ids).toHaveLength(2);
      const idEmpty = fixture.idOf(empty.title);
      const idHashtag = fixture.idOf(fixture.acFinding("hashtag").title);
      await fixture.gate("decide", "--bolt", BOLT);
      const memory = {
        [idEmpty]: { tests: [T_EMPTY], epoch: 2 },
        [idHashtag]: { tests: [T_HASHTAG], epoch: 2 },
      };
      await fixture.fixCycle({
        tests: TESTS_BASE + TEST_EMPTY + TEST_HASHTAG,
        extensions: memory,
        production: IMPL_V3,
      });

      fixture.writeAllRoles(2, { functional: [fixture.acFinding("indent")] });
      const [idIndent] = await fixture.triage(2);
      if (idIndent === undefined) throw new Error("no second finding");
      expect(fixture.entry(idEmpty).status).toBe("FIXED");
      expect(fixture.entry(idHashtag).status).toBe("FIXED");
      expect((await fixture.gate("decide", "--bolt", BOLT)).code).toBe(3);
      await fixture.fixCycle({
        tests: TESTS_BASE + TEST_EMPTY + TEST_HASHTAG + TEST_INDENT,
        extensions: {
          ...memory,
          [idIndent]: { tests: [T_INDENT], epoch: 3 },
        },
        production: IMPL_V4,
      });

      // EN: Round 3 reports the first finding again although it was FIXED.
      // RU: Третий раунд снова сообщает первое замечание, хотя оно было FIXED.
      fixture.writeAllRoles(3, { functional: [fixture.acFinding("empty")] });
      const ingest = await fixture.gate(
        "ingest",
        "--bolt",
        BOLT,
        "--round",
        "3",
      );
      expect(ingest.code).toBe(6);
      expect(fixture.state().phase).toBe("triaging");
      const regression = fixture
        .ledger()
        .findings.find((item) => item.regression_of === idEmpty);
      expect(regression?.id).toBe(`${idEmpty}-r3`);
      const plan = await fixture.must("triage-plan", "--bolt", BOLT);
      for (const item of plan.json["plan"] as { finding: string }[]) {
        fixture.writeVerdict(3, item.finding);
      }
      await fixture.must("tally", "--bolt", BOLT, "--round", "3");
      const final = await fixture.gate("decide", "--bolt", BOLT);
      expect(final.code).toBe(6);
      expect(final.json["reasons"]).toEqual(["oscillation"]);
    },
    SCENARIO_TIMEOUT_MS,
  );
});
