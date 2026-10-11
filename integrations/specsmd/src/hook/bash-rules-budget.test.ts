// EN: The human-only Bash rule covers `aidlc-gate budget` (raise-loop-budget AC-5).
// RU: Правило Bash только для человека охватывает `aidlc-gate budget` (raise-loop-budget AC-5).
import { realpathSync } from "node:fs";
import { afterEach, expect, test } from "vitest";
import { cleanupTempDirs } from "../shared/test-helpers.js";
import { checkBash } from "./bash-rules.js";
import type { Caller } from "./path-rules.js";
import { roleOfAgentType } from "./types.js";
import { AGENT_TYPES, BOLT, makeHookRepo, view } from "./test-helpers.js";

afterEach(cleanupTempDirs);

const MAIN: Caller = { agentId: undefined, role: null };
const sub = (type: keyof typeof AGENT_TYPES): Caller => ({
  agentId: "a-1",
  role: roleOfAgentType(AGENT_TYPES[type]),
});

async function verdict(command: string, caller: Caller): Promise<string> {
  const root = realpathSync(makeHookRepo({}, { "src/old.ts": "o\n" }));
  const result = await checkBash(command, {
    root,
    cwd: root,
    views: [view(root, { phase: "implementing" })],
    caller,
    warn: () => undefined,
  });
  return result.kind === "allow" ? "allow" : `deny: ${result.reason}`;
}

const ARGS = `--bolt ${BOLT} --add-rounds 1 --reason r --approved-by me`;
const COMMANDS = [
  `aidlc-gate budget ${ARGS}`,
  `integrations/specsmd/bin/aidlc-gate budget ${ARGS}`,
  `"$CLAUDE_PROJECT_DIR"/integrations/specsmd/bin/aidlc-gate budget ${ARGS}`,
  `node integrations/specsmd/dist/bin/aidlc-gate.js budget ${ARGS}`,
  `aidlc-gate --json --log-level debug budget ${ARGS}`,
  `echo ok && aidlc-gate budget ${ARGS}`,
  `bash -c 'aidlc-gate budget ${ARGS}'`,
  `aidlc-gate budget --bolt ${BOLT} --add-extra-rounds 2 --reason r --approved-by me`,
];

test("raise-loop-budget AC-5", async () => {
  for (const command of COMMANDS) {
    for (const type of ["implementer", "author", "security"] as const) {
      expect(await verdict(command, sub(type)), `${type}: ${command}`).toMatch(
        /^deny.*human/,
      );
    }
    expect(await verdict(command, MAIN), `main: ${command}`).toBe("allow");
  }
  // EN: The other gate commands stay allowed for a role run.
  // RU: Остальные команды ворот остаются разрешенными для запуска роли.
  for (const command of [
    `aidlc-gate status --bolt ${BOLT} --json`,
    `aidlc-gate green --bolt ${BOLT}`,
  ]) {
    expect(await verdict(command, sub("implementer")), command).toBe("allow");
  }
});
