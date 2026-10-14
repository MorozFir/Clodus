// EN: Tests of the guard for `aidlc-gate lock --upstream` (story upstream-lock-epoch, AC-5): a role run is denied
// EN: with the human-only message, plain `lock` keeps its treatment, the main session is allowed.
// RU: Тесты защиты для `aidlc-gate lock --upstream` (история upstream-lock-epoch, AC-5): запуск роли отклоняется
// RU: сообщением «только человек», обычный `lock` обрабатывается как раньше, основная сессия допускается.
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

const UPSTREAM = [
  `aidlc-gate lock --bolt ${BOLT} --upstream origin/dev --approved-by me`,
  `aidlc-gate lock --bolt ${BOLT} --upstream=origin/dev --approved-by me`,
  `integrations/specsmd/bin/aidlc-gate lock --upstream origin/dev --bolt ${BOLT} --approved-by me`,
  `aidlc-gate --json lock --bolt ${BOLT} --upstream=origin/dev --approved-by me`,
  `echo ok && aidlc-gate lock --bolt ${BOLT} --upstream origin/dev --approved-by me`,
];

describe("lock --upstream inside a role run (AC-5)", () => {
  it("denies the upstream form for every role run with the human-only message and allows it in the main session", async () => {
    for (const command of UPSTREAM) {
      expect(await verdict(command, MAIN), command).toBe("allow");
      for (const type of ["implementer", "author", "security"] as const) {
        expect(await verdict(command, sub(type)), command).toMatch(
          /^deny.*aidlc-gate lock --upstream records a human decision/,
        );
      }
    }
  });

  it("keeps the treatment of plain lock for a role run and does not call it human-only", async () => {
    const plain = `aidlc-gate lock --bolt ${BOLT}`;
    const upstream = await verdict(UPSTREAM[0] ?? "", sub("implementer"));
    expect(upstream).toMatch(/^deny/);
    expect(await verdict(plain, sub("implementer"))).toBe("allow");
    expect(await verdict(plain, MAIN)).toBe("allow");
  });
});
