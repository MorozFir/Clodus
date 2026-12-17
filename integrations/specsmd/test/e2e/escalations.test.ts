// EN: Scenarios conflict and verifier-failure: `decide` escalates; the hook keeps human decisions out of role runs and
// EN: records a verifier that stopped without a valid output as failed.
// RU: Сценарии conflict и verifier-failure: `decide` эскалирует; хук не пускает решения человека в запуски ролей и
// RU: помечает как failed верификатор, остановившийся без корректного выходного файла.
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../src/shared/test-helpers.js";
import { BOLT, Fixture, SCENARIO_TIMEOUT_MS, T_SPLIT, V } from "./harness.js";

afterEach(cleanupTempDirs);

describe("scenario conflict", () => {
  it(
    "an implementer-reported conflict escalates decide with `conflict`; resolving it is a human command",
    async () => {
      const fixture = Fixture.create({ lean: true });
      await fixture.toImplementing();
      await fixture.must(
        "conflict",
        "--bolt",
        BOLT,
        "--test",
        T_SPLIT,
        "--ref",
        "chunking#AC-1",
        "--reason",
        "the expectation contradicts the criterion",
      );
      expect(fixture.state().phase).toBe("awaiting-human");
      const decided = await fixture.gate("decide", "--bolt", BOLT);
      expect(decided.code).toBe(6);
      expect(decided.json["reasons"]).toEqual(["conflict"]);

      // EN: Inside a role run (agent_id present) the human decision is denied; the main session may run it.
      // RU: Внутри запуска роли (есть agent_id) решение человека запрещено; основной сеанс может его выполнить.
      const id =
        (
          fixture.readJson(`${V}/conflicts.json`)["conflicts"] as {
            id: string;
          }[]
        )[0]?.id ?? "";
      const resolve = `integrations/specsmd/bin/aidlc-gate conflict resolve --bolt ${BOLT} --conflict ${id} --as test-wrong --approved-by hana`;
      const inRole = await fixture.preBash(resolve, {
        agent_id: "impl-1",
        agent_type: "aidlc-implementer",
      });
      expect(inRole.json).toMatchObject({
        hookSpecificOutput: { permissionDecision: "deny" },
      });
      expect((await fixture.preBash(resolve)).stdout).toBe("");
    },
    SCENARIO_TIMEOUT_MS,
  );
});

describe("scenario verifier-failure", () => {
  it(
    "a verifier that stops twice without output is marked failed by the hook and decide escalates with `verifier-failure`",
    async () => {
      const fixture = Fixture.create({ lean: true });
      await fixture.toVerifying();
      await fixture.must(
        "expect",
        "--bolt",
        BOLT,
        "--round",
        "1",
        "--role",
        "edge-case",
        "--agent-id",
        "edge-1",
      );
      fixture.writeRoleReport("security", 1);
      fixture.writeRoleReport("functional", 1);

      const stop = (): ReturnType<Fixture["hook"]> =>
        fixture.hook("SubagentStop", "subagent-stop", {
          agent_id: "edge-1",
          agent_type: "aidlc-edge-case-auditor",
        });
      const first = await stop();
      expect(first.json).toMatchObject({ decision: "block" });
      expect(first.stdout).toContain(`${V}/round-1/edge-case.json`);
      const second = await stop();
      expect(second).toMatchObject({ code: 0, stdout: "" });
      expect(fixture.state().pending_outputs["edge-1"]).toMatchObject({
        status: "failed",
        hook_blocks: 2,
      });

      await fixture.must("ingest", "--bolt", BOLT, "--round", "1");
      await fixture.must("tally", "--bolt", BOLT, "--round", "1");
      const decided = await fixture.gate("decide", "--bolt", BOLT);
      expect(decided.code).toBe(6);
      expect(decided.json["reasons"]).toEqual(["verifier-failure"]);
      expect(fixture.ledger().rounds[0]).toMatchObject({
        roles: { "edge-case": "failed" },
        decision: "escalate",
      });
    },
    SCENARIO_TIMEOUT_MS,
  );
});
