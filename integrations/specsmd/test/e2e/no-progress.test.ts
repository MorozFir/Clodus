// EN: Scenario no-progress: the same finding in round 2 escalates, one extra round can be granted.
// RU: Сценарий no-progress: то же замечание во втором раунде вызывает эскалацию, можно выдать один дополнительный раунд.
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../src/shared/test-helpers.js";
import {
  BOLT,
  Fixture,
  IMPL_V2,
  SCENARIO_TIMEOUT_MS,
  TESTS_BASE,
  TEST_EMPTY,
  T_EMPTY,
} from "./harness.js";

afterEach(cleanupTempDirs);

describe("scenario no-progress", () => {
  it(
    "the same finding in round 2 escalates with no-progress; one extra round can be granted",
    async () => {
      const fixture = Fixture.create({ lean: true });
      await fixture.toVerifying();
      fixture.writeAllRoles(1, { functional: [fixture.acFinding("empty")] });
      const [id] = await fixture.triage(1);
      if (id === undefined) throw new Error("no finding to fix");
      await fixture.gate("decide", "--bolt", BOLT);
      await fixture.fixCycle({
        tests: TESTS_BASE + TEST_EMPTY,
        extensions: { [id]: { tests: [T_EMPTY], epoch: 2 } },
        production: IMPL_V2,
      });

      // EN: The scripted verifier still reports the same fingerprint in round 2.
      // RU: Заданный верификатор снова сообщает тот же отпечаток во втором раунде.
      fixture.writeAllRoles(2, { functional: [fixture.acFinding("empty")] });
      await fixture.must("ingest", "--bolt", BOLT, "--round", "2");
      expect(fixture.entry(id).fix_attempts).toBe(1);
      await fixture.must("tally", "--bolt", BOLT, "--round", "2");
      const decided = await fixture.gate("decide", "--bolt", BOLT);
      expect(decided.code).toBe(6);
      expect(decided.json["reasons"]).toEqual(["no-progress"]);
      expect(fixture.state().phase).toBe("awaiting-human");
      // EN: A human decision is recorded by the main session; the hook does not stand in the way of it.
      // RU: Решение человека фиксируется основным сеансом; хук ему не мешает.
      expect(
        (
          await fixture.preBash(
            `integrations/specsmd/bin/aidlc-gate resume --bolt ${BOLT} --extra-round --approved-by hana`,
          )
        ).stdout,
      ).toBe("");
      const resumed = await fixture.gate(
        "resume",
        "--bolt",
        BOLT,
        "--extra-round",
        "--approved-by",
        "hana",
      );
      expect(resumed.code).toBe(0);
      expect(fixture.state()).toMatchObject({
        phase: "extending-tests",
        extra_rounds_used: 1,
      });
    },
    SCENARIO_TIMEOUT_MS,
  );
});
