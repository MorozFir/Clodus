// EN: Regression tests for guard-checkpoint-reject AC-1 and AC-2: the Bash guard treats checkpoint --reject as human-only.
// RU: Регрессионные тесты для guard-checkpoint-reject AC-1 и AC-2: Bash-страж считает checkpoint --reject решением человека.
import { realpathSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../shared/test-helpers.js";
import { checkBash } from "./bash-rules.js";
import type { Caller } from "./path-rules.js";
import { roleOfAgentType } from "./types.js";
import { AGENT_TYPES, BOLT, makeHookRepo, view } from "./test-helpers.js";

afterEach(cleanupTempDirs);

const MAIN: Caller = { agentId: undefined, role: null };

const role = (type: keyof typeof AGENT_TYPES): Caller => ({
  agentId: "a-1",
  role: roleOfAgentType(AGENT_TYPES[type]),
});

const REJECTS = [
  "aidlc-gate checkpoint --bolt b --name tests --reject --reason r --approved-by h",
  `aidlc-gate checkpoint --bolt ${BOLT} --name tests --reject --reason r --approved-by h`,
  `aidlc-gate checkpoint --bolt ${BOLT} --name plan --reject --reason r --approved-by h`,
  `aidlc-gate checkpoint --bolt ${BOLT} --name report --reject --reason r --approved-by h`,
  `aidlc-gate --json checkpoint --reject --reason "wrong tests" --bolt ${BOLT} --name tests --approved-by h`,
  `integrations/specsmd/bin/aidlc-gate checkpoint --bolt ${BOLT} --name tests --reject --reason r --approved-by h`,
  `echo ok && aidlc-gate checkpoint --bolt ${BOLT} --name tests --reject --reason r --approved-by h`,
];

async function verdict(command: string, caller: Caller): Promise<string> {
  const root = realpathSync(makeHookRepo({ [BOLT]: { phase: "locking" } }));
  const result = await checkBash(command, {
    root,
    cwd: root,
    views: [view(root, { phase: "locking" })],
    caller,
    warn: () => undefined,
  });
  return result.kind === "allow" ? "allow" : `deny: ${result.reason}`;
}

describe("checkpoint --reject is human-only", () => {
  it("denies every --reject form inside a role run with the human-only message", async () => {
    for (const command of REJECTS) {
      for (const type of [
        "author",
        "implementer",
        "security",
        "functional",
        "edge-case",
        "refuter",
      ] as const) {
        expect(
          await verdict(command, role(type)),
          `${type}: ${command}`,
        ).toMatch(/^deny: aidlc-gate checkpoint records a human decision/);
      }
    }
  });

  it("allows every --reject form in the main session", async () => {
    for (const command of REJECTS) {
      expect(await verdict(command, MAIN), command).toBe("allow");
    }
  });
});
