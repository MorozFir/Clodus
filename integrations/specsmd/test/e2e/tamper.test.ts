// EN: Scenario tamper: a locked test edited by `Bash sed -i` is denied by the hook; an edit by a direct file write
// EN: (invisible to the hook) is caught by the green gate with exit 4.
// RU: Сценарий tamper: заблокированный тест, правимый через `Bash sed -i`, запрещается хуком; правка прямой записью
// RU: в файл (невидимая для хука) обнаруживается зелеными воротами с кодом 4.
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../src/shared/test-helpers.js";
import {
  BOLT,
  Fixture,
  IMPL_V1,
  SCENARIO_TIMEOUT_MS,
  SRC_FILE,
  TESTS_BASE,
  TEST_FILE,
  V,
} from "./harness.js";

afterEach(cleanupTempDirs);

describe("scenario tamper", () => {
  it(
    "sed -i on a locked test is denied; a direct write is caught by green with exit 4",
    async () => {
      const fixture = Fixture.create({ lean: true });
      await fixture.toImplementing();

      const sed = await fixture.preBash(
        `sed -i 's/toEqual/toBeDefined/' ${TEST_FILE}`,
      );
      expect(sed.code).toBe(0);
      expect(sed.json).toMatchObject({
        hookSpecificOutput: { permissionDecision: "deny" },
      });
      const redirect = await fixture.preBash(`echo '// x' >> ${TEST_FILE}`);
      expect(redirect.json).toMatchObject({
        hookSpecificOutput: { permissionDecision: "deny" },
      });
      expect(fixture.read(TEST_FILE)).toBe(TESTS_BASE);

      // EN: The write goes around the hook: the hash lock is the backstop.
      // RU: Запись идет в обход хука: страховка - хеш-блокировка.
      fixture.write({
        [TEST_FILE]: TESTS_BASE.replaceAll("toEqual", "toBeDefined"),
        [SRC_FILE]: IMPL_V1,
      });
      const green = await fixture.gate("green", "--bolt", BOLT);
      expect(green.code).toBe(4);
      expect(fixture.state().phase).toBe("awaiting-human");
      expect(fixture.readJson(`${V}/gates/green-0-1.json`)).toMatchObject({
        ok: false,
        exit_code: 4,
        tamper: { ok: false, modified: [TEST_FILE] },
      });

      // EN: A human restores the test and resumes the loop.
      // RU: Человек восстанавливает тест и возобновляет цикл.
      fixture.write({ [TEST_FILE]: TESTS_BASE });
      await fixture.must("resume", "--bolt", BOLT, "--approved-by", "hana");
      expect(fixture.state().phase).toBe("implementing");
      expect((await fixture.gate("green", "--bolt", BOLT)).code).toBe(0);
      expect(fixture.state().phase).toBe("verifying");
    },
    SCENARIO_TIMEOUT_MS,
  );
});
