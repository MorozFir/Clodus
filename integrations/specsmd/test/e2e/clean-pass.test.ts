// EN: Scenario clean-pass: init -> red -> lock -> green -> ingest -> tally -> decide `done` -> complete-check -> the
// EN: completion script is allowed by the hook. Real processes, real vitest in the fixture, scripted role outputs.
// RU: Сценарий clean-pass: init -> red -> lock -> green -> ingest -> tally -> decide `done` -> complete-check -> скрипт
// RU: завершения разрешен хуком. Настоящие процессы, настоящий vitest в фикстуре, заданные выходные файлы ролей.
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../src/shared/test-helpers.js";
import {
  BOLT,
  Fixture,
  SCENARIO_TIMEOUT_MS,
  SRC_FILE,
  TEST_FILE,
  V,
} from "./harness.js";

afterEach(cleanupTempDirs);

const COMPLETE = `node .specsmd/aidlc/scripts/bolt-complete.cjs ${BOLT}`;
const AGENT_TYPES = {
  security: "aidlc-security-verifier",
  functional: "aidlc-functional-verifier",
  "edge-case": "aidlc-edge-case-auditor",
} as const;

describe("scenario clean-pass", () => {
  it(
    "runs the whole loop to `complete` and the hooks stay out of the way",
    async () => {
      const fixture = Fixture.create();
      await fixture.toLocked();

      // EN: Red gate on real vitest output: both planned tests fail with the sentinel.
      // RU: Красные ворота на настоящем выводе vitest: оба запланированных теста падают с маркером.
      const red = fixture.readJson(`${V}/gates/red-0-1.json`);
      expect(red).toMatchObject({ gate: "red", ok: true, exit_code: 0 });
      expect(
        (red["classifications"] as { class: string; accepted: boolean }[]).map(
          (item) => [item.class, item.accepted],
        ),
      ).toEqual([
        ["not-implemented", true],
        ["not-implemented", true],
      ]);
      expect(fixture.readJson(`${V}/test-lock.json`)).toMatchObject({
        epoch: 1,
      });

      await fixture.must(
        "checkpoint",
        "--bolt",
        BOLT,
        "--name",
        "tests",
        "--approved-by",
        "hana",
      );
      expect((await fixture.preWrite(SRC_FILE)).stdout).toBe("");
      expect((await fixture.preWrite(TEST_FILE)).stdout).toContain("deny");

      await fixture.toVerifyingFromImplementing();
      const green = fixture.readJson(`${V}/gates/green-0-1.json`);
      expect(green).toMatchObject({ gate: "green", ok: true, exit_code: 0 });
      const steps = Object.fromEntries(
        (green["steps"] as { name: string; status: string }[]).map((step) => [
          step.name,
          step.status,
        ]),
      );
      expect(steps).toMatchObject({
        tamper: "pass",
        build: "pass",
        typecheck: "pass",
        lint: "pass",
        test: "pass",
        stability: "pass",
        coverage: "pass",
      });

      // EN: The reviewed tree is the whole work tree: the diff shows the two real changes and nothing else.
      // RU: Проверенное дерево - весь рабочий каталог: diff показывает два реальных изменения и ничего больше.
      const state = fixture.state();
      const diff = fixture.git(
        "diff",
        "--name-status",
        "--no-renames",
        state.base_commit,
        state.last_green?.reviewed_tree ?? "",
      );
      expect(diff.split("\n").sort()).toEqual(
        [`A\t${TEST_FILE}`, `M\t${SRC_FILE}`].sort(),
      );

      // EN: Verifiers write their outputs; the stop hook accepts valid files.
      // RU: Верификаторы пишут свои файлы; хук остановки принимает корректные файлы.
      fixture.writeAllRoles(1);
      for (const [role, agentType] of Object.entries(AGENT_TYPES)) {
        const stop = await fixture.hook("SubagentStop", "subagent-stop", {
          agent_id: `${role}-1`,
          agent_type: agentType,
        });
        expect(stop).toMatchObject({ code: 0, stdout: "" });
      }

      await fixture.must("ingest", "--bolt", BOLT, "--round", "1");
      await fixture.must("tally", "--bolt", BOLT, "--round", "1");
      const decided = await fixture.gate("decide", "--bolt", BOLT);
      expect(decided.code).toBe(0);
      expect(decided.json).toMatchObject({ decision: "done" });
      await fixture.must("render", "--bolt", BOLT);
      expect(
        fixture.exists(`memory-bank/bolts/${BOLT}/review-findings.md`),
      ).toBe(true);

      await fixture.approveReport();
      // EN: Before the explicit complete-check the hook already evaluates it for the completion script.
      // RU: До явного complete-check хук уже вычисляет его для скрипта завершения.
      expect(await fixture.preBash(COMPLETE)).toMatchObject({
        code: 0,
        stdout: "",
      });
      const check = await fixture.gate("complete-check", "--bolt", BOLT);
      expect(check.code).toBe(0);
      expect(fixture.state().phase).toBe("complete");
      expect(await fixture.preBash(COMPLETE)).toMatchObject({
        code: 0,
        stdout: "",
      });
      expect(
        fixture
          .state()
          .history.map((entry) => entry.to)
          .filter((to) => to !== undefined),
      ).toEqual([
        "planning",
        "test-authoring",
        "locking",
        "implementing",
        "verifying",
        "triaging",
        "deciding",
        "reporting",
        "complete",
      ]);
      // EN: A finished bolt guards nothing.
      // RU: Завершенный болт ничего не охраняет.
      expect((await fixture.preWrite(TEST_FILE)).stdout).toBe("");
    },
    SCENARIO_TIMEOUT_MS,
  );
});
