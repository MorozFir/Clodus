// EN: Repro of finding f-a15a3b20bf81: a role run (a subagent identified by `agentId`) never records a recommendation
// EN: record; only the worker session or the coordinator session does.
// RU: Повтор замечания f-a15a3b20bf81: запуск роли (субагент с `agentId`) никогда не записывает рекомендацию; ее
// RU: записывает только сессия рабочего или координатора.
import { realpathSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { checkBash } from "../../hook/bash-rules.js";
import type { Caller } from "../../hook/path-rules.js";
import { makeHookRepo, view } from "../../hook/test-helpers.js";
import { AGENT_TYPES } from "../../hook/test-helpers.js";
import { roleOfAgentType } from "../../hook/types.js";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import { BOLT } from "./test-helpers.js";

afterEach(cleanupTempDirs);

const REC = "--recommendation";
const WORKER = { AIDLC_ROLE: "worker" };

const RECORDS = [
  `aidlc-gate checkpoint --bolt ${BOLT} --name plan ${REC}`,
  `aidlc-gate checkpoint --bolt ${BOLT} --name tests ${REC}`,
  `aidlc-gate resume --bolt ${BOLT} ${REC}`,
  `aidlc-gate conflict resolve --bolt ${BOLT} --conflict c-0001 --as test-wrong ${REC}`,
  `aidlc-gate conflict resolve --bolt ${BOLT} --conflict c-0001 --as implementation-wrong ${REC}`,
];

describe("checkpoint-recommendation-record AC-2 role runs do not record", () => {
  const verdict = async (
    command: string,
    caller: Caller,
    vars: Readonly<Record<string, string>>,
  ): Promise<string> => {
    const root = realpathSync(makeHookRepo({}, { "src/old.ts": "o\n" }));
    const result = await checkBash(command, {
      root,
      cwd: root,
      views: [view(root, { phase: "implementing" })],
      caller,
      warn: () => undefined,
      vars,
    });
    return result.kind === "allow" ? "allow" : `deny: ${result.reason}`;
  };

  it.each([
    ["implementer", AGENT_TYPES.implementer],
    ["test author", AGENT_TYPES.author],
  ])(
    "a %s role run is denied every recommendation record, with and without the worker environment",
    async (_name, agentType) => {
      const caller: Caller = {
        agentId: "a-1",
        role: roleOfAgentType(agentType),
      };
      for (const command of RECORDS) {
        expect(await verdict(command, caller, WORKER), command).toMatch(
          /^deny/,
        );
        expect(await verdict(command, caller, {}), command).toMatch(/^deny/);
      }
    },
  );

  it("a role run launched through a shell wrapper is denied the record as well", async () => {
    const caller: Caller = {
      agentId: "a-2",
      role: roleOfAgentType(AGENT_TYPES.implementer),
    };
    const command = `bash -c 'aidlc-gate resume --bolt ${BOLT} ${REC}'`;
    expect(await verdict(command, caller, WORKER), command).toMatch(/^deny/);
  });

  it("the worker session itself still records the same records", async () => {
    const main: Caller = { agentId: undefined, role: null };
    for (const command of RECORDS) {
      expect(await verdict(command, main, WORKER), command).toBe("allow");
    }
  });
});
