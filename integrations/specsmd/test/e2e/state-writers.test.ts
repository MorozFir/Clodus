// EN: The hook is the second writer of `verification/state.json` (stop marker, failed mark). It takes the lock of
// EN: `aidlc-gate` and writes atomically, so concurrent gate commands and hook runs lose no update (design 4.3, accepted
// EN: deviation recorded in design.md).
// RU: Хук - второй писатель `verification/state.json` (метка остановки, отметка failed). Он берет блокировку
// RU: `aidlc-gate` и пишет атомарно, поэтому параллельные команды ворот и запуски хука не теряют обновления (дизайн 4.3,
// RU: принятое отклонение записано в design.md).
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../src/shared/test-helpers.js";
import { BOLT, Fixture, SCENARIO_TIMEOUT_MS } from "./harness.js";

afterEach(cleanupTempDirs);

const COUNT = 6;
const ids = (prefix: string): string[] =>
  Array.from({ length: COUNT }, (_, n) => `${prefix}-${String(n)}`);

describe("concurrent writers of state.json", () => {
  it(
    "hook runs and gate commands in parallel lose no update and leave a valid state",
    async () => {
      const fixture = Fixture.create({ lean: true });
      await fixture.toVerifying();
      const hooked = ids("hooked");
      const registered = ids("registered");
      for (const id of hooked) {
        await fixture.must(
          "expect",
          "--bolt",
          BOLT,
          "--round",
          "1",
          "--role",
          "edge-case",
          "--agent-id",
          id,
        );
      }

      // EN: Every hook run blocks once and writes `hook_blocks`; every gate command adds a new entry.
      // RU: Каждый запуск хука блокирует один раз и пишет `hook_blocks`; каждая команда ворот добавляет новую запись.
      const runs = await Promise.all([
        ...hooked.map((id) =>
          fixture.hook("SubagentStop", "subagent-stop", {
            agent_id: id,
            agent_type: "aidlc-edge-case-auditor",
          }),
        ),
        ...registered.map((id) =>
          fixture.gate(
            "expect",
            "--bolt",
            BOLT,
            "--round",
            "1",
            "--role",
            "security",
            "--agent-id",
            id,
          ),
        ),
      ]);
      expect(runs.slice(0, COUNT).map((run) => run.code)).toEqual(
        Array<number>(COUNT).fill(0),
      );
      for (const run of runs.slice(0, COUNT)) {
        expect(run.json).toMatchObject({ decision: "block" });
      }
      expect(runs.slice(COUNT).map((run) => run.code)).toEqual(
        Array<number>(COUNT).fill(0),
      );

      const pending = fixture.state().pending_outputs;
      for (const id of hooked) {
        expect(pending[id]).toMatchObject({
          hook_blocks: 1,
          status: "pending",
        });
      }
      for (const id of registered) {
        expect(pending[id]).toMatchObject({
          hook_blocks: 0,
          status: "pending",
        });
      }
      // EN: The state still passes the gate's own validation, and no temporary file is left behind.
      // RU: Состояние по-прежнему проходит собственную проверку ворот, временных файлов не осталось.
      expect((await fixture.gate("status", "--bolt", BOLT)).code).toBe(0);
      expect(
        fixture.git("status", "--porcelain", "--ignored", "memory-bank"),
      ).not.toMatch(/\.tmp/);
    },
    SCENARIO_TIMEOUT_MS,
  );
});
