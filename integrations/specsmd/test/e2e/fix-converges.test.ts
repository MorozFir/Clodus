// EN: Scenario fix-converges: the fix loop with real repro tests, lock epoch 2, green gate and scripted verifier and refuter outputs.
// RU: Сценарий fix-converges: цикл исправления с настоящими repro-тестами, блокировкой эпохи 2, зелеными воротами и заданными выходными файлами верификаторов и рефьютеров.
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../src/shared/test-helpers.js";
import {
  BOLT,
  Fixture,
  IMPL_V2,
  SCENARIO_TIMEOUT_MS,
  SRC_FILE,
  TESTS_BASE,
  TEST_EMPTY,
  TEST_FILE,
  T_EMPTY,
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

describe("scenario fix-converges", () => {
  it(
    "round 1 fix, extension lock epoch 2, green, round 2 done; the finding is FIXED",
    async () => {
      const fixture = Fixture.create({ lean: true });
      await fixture.toImplementing();
      makeLegacy(fixture);
      await fixture.toVerifyingFromImplementing();
      fixture.writeAllRoles(1, { functional: [fixture.acFinding("empty")] });
      const [id] = await fixture.triage(1);
      if (id === undefined) throw new Error("no finding to fix");

      const decided = await fixture.gate("decide", "--bolt", BOLT);
      expect(decided.code).toBe(3);
      expect(decided.json).toMatchObject({
        decision: "fix",
        phase: "extending-tests",
        epoch: 2,
        load_bearing: [id],
      });
      // EN: In `extending-tests` tests may be written and production files may not.
      // RU: В `extending-tests` тесты можно писать, production-файлы нельзя.
      expect((await fixture.preWrite(TEST_FILE)).stdout).toBe("");
      expect((await fixture.preWrite(SRC_FILE)).stdout).toContain("deny");

      await fixture.fixCycle({
        tests: TESTS_BASE + TEST_EMPTY,
        extensions: { [id]: { tests: [T_EMPTY], epoch: 2 } },
        production: IMPL_V2,
      });
      expect(fixture.entry(id)).toMatchObject({
        status: "OPEN",
        repro_tests: [T_EMPTY],
      });
      expect(fixture.readJson(`${V}/test-lock.json`)).toMatchObject({
        epoch: 2,
        amendments: [{ epoch: 2, kind: "extension", findings: [id] }],
      });
      expect(fixture.state()).toMatchObject({ phase: "verifying", round: 2 });
      expect(fixture.exists(`${V}/gates/red-1-1.json`)).toBe(true);
      expect(fixture.exists(`${V}/gates/green-1-1.json`)).toBe(true);

      fixture.writeAllRoles(2);
      await fixture.must("ingest", "--bolt", BOLT, "--round", "2");
      expect(fixture.entry(id)).toMatchObject({
        status: "FIXED",
        resolution: { kind: "fixed", by: "gate" },
      });
      await fixture.must("tally", "--bolt", BOLT, "--round", "2");
      const final = await fixture.gate("decide", "--bolt", BOLT);
      expect(final.code).toBe(0);
      expect(final.json["reasons"]).toEqual(["clean"]);
      await fixture.approveReport();
      expect((await fixture.gate("complete-check", "--bolt", BOLT)).code).toBe(
        0,
      );
    },
    SCENARIO_TIMEOUT_MS,
  );
});
