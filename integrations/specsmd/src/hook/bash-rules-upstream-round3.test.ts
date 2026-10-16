// EN: Repro test of round 3 for the guard of `aidlc-gate lock --upstream` (f-a59011846bc5): a role run that spells the
// EN: option through a shell expansion is denied with the human-only message, plain `lock` keeps its result.
// RU: Репро-тест раунда 3 для защиты `aidlc-gate lock --upstream` (f-a59011846bc5): запуск роли, записавший опцию через
// RU: подстановку оболочки, отклоняется сообщением «только человек», обычный `lock` сохраняет прежний результат.
import { realpathSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../shared/test-helpers.js";
import { checkBash } from "./bash-rules.js";
import type { Caller } from "./path-rules.js";
import { AGENT_TYPES, BOLT, makeHookRepo, view } from "./test-helpers.js";
import { roleOfAgentType } from "./types.js";

afterEach(cleanupTempDirs);

const MAIN: Caller = { agentId: undefined, role: null };
const sub = (type: keyof typeof AGENT_TYPES, agentId = "a-1"): Caller => ({
  agentId,
  role: roleOfAgentType(AGENT_TYPES[type]),
});

async function verdict(command: string, caller: Caller): Promise<string> {
  const root = realpathSync(makeHookRepo({}, {}));
  const result = await checkBash(command, {
    root,
    cwd: root,
    views: [view(root, { phase: "implementing" })],
    caller,
    warn: () => undefined,
  });
  return result.kind === "allow" ? "allow" : `deny: ${result.reason}`;
}

const EXPANDED = [
  `aidlc-gate lock --bolt ${BOLT} --upstream$U HEAD --approved-by x`,
  `aidlc-gate lock --bolt ${BOLT} --ups\${X}tream HEAD --approved-by x`,
  `aidlc-gate lock --bolt ${BOLT} --ups\`echo t\`ream HEAD --approved-by x`,
];

describe("lock --upstream spelled through an expansion inside a role run", () => {
  it("denies every expanded spelling with the human-only message and keeps the result of plain lock", async () => {
    for (const command of EXPANDED) {
      expect(await verdict(command, sub("implementer")), command).toMatch(
        /^deny.*records a human decision/,
      );
    }
    const plain = `aidlc-gate lock --bolt ${BOLT}`;
    expect(await verdict(plain, sub("implementer"))).toBe("allow");
    expect(await verdict(plain, MAIN)).toBe("allow");
  });
});
