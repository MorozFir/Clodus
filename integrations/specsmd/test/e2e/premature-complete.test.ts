// EN: Scenario premature-complete: the hook denies the completion script while complete-check fails.
// RU: Сценарий premature-complete: хук запрещает скрипт завершения, пока complete-check не проходит.
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../src/shared/test-helpers.js";
import { BOLT, Fixture, SCENARIO_TIMEOUT_MS } from "./harness.js";

afterEach(cleanupTempDirs);

const COMPLETE = `node .specsmd/aidlc/scripts/bolt-complete.cjs ${BOLT}`;

const reason = (json: Record<string, unknown>): string =>
  (json["hookSpecificOutput"] as { permissionDecisionReason?: string })
    .permissionDecisionReason ?? "";

describe("scenario premature-complete", () => {
  it(
    "denies bolt-complete while the report is not approved or the tree changed after green",
    async () => {
      const fixture = Fixture.create({ lean: true });
      await fixture.toVerifying();
      fixture.writeAllRoles(1);
      await fixture.must("ingest", "--bolt", BOLT, "--round", "1");
      await fixture.must("tally", "--bolt", BOLT, "--round", "1");
      await fixture.must("decide", "--bolt", BOLT);
      await fixture.must("render", "--bolt", BOLT);

      // EN: The report checkpoint is missing.
      // RU: Нет контрольной точки отчета.
      const early = await fixture.preBash(COMPLETE);
      expect(early.code).toBe(0);
      expect(early.json).toMatchObject({
        hookSpecificOutput: { permissionDecision: "deny" },
      });
      expect(reason(early.json)).toContain("complete-check fails");
      expect(reason(early.json)).toContain("checkpoint-report");
      expect((await fixture.gate("complete-check", "--bolt", BOLT)).code).toBe(
        3,
      );

      // EN: A file outside production and test globs changed after green: the tree no longer matches.
      // RU: Файл вне production- и test-шаблонов изменился после green: дерево больше не совпадает.
      await fixture.approveReport();
      fixture.write({ "docs/guide.md": "changed after green\n" });
      const stale = await fixture.preBash(COMPLETE);
      expect(reason(stale.json)).toContain("tree mismatch");
      fixture.write({ "docs/guide.md": "guide\n" });

      // EN: Other commands are not affected, and the script of another bolt is not either.
      // RU: Другие команды не затрагиваются, как и скрипт другого болта.
      expect((await fixture.preBash("git status")).stdout).toBe("");
      expect(
        (
          await fixture.preBash(
            "node .specsmd/aidlc/scripts/bolt-complete.cjs other-bolt",
          )
        ).stdout,
      ).toBe("");

      expect((await fixture.preBash(COMPLETE)).stdout).toBe("");
      expect((await fixture.gate("complete-check", "--bolt", BOLT)).code).toBe(
        0,
      );
    },
    SCENARIO_TIMEOUT_MS,
  );
});
