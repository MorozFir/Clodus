// EN: End-to-end Agent guard: the `pre-tool-use` hook entry against a fixture repository with project and personal
// EN: layers and an active bolt; the printed `updatedInput` carries the resolved model and the client effort.
// RU: Сквозная защита Agent: точка входа хука `pre-tool-use` на репозитории-фикстуре со слоями проекта и пользователя
// RU: и активным болтом; напечатанный `updatedInput` содержит разрешённую модель и усилие клиента.
import { afterEach, describe, expect, it } from "vitest";
import { runHook } from "../../src/hook/hook-cli.js";
import { NOW, raw } from "../../src/hook/test-helpers.js";
import { makeDelegateRepo } from "../../src/models/delegate/test-helpers.js";
import { cleanupTempDirs } from "../../src/shared/test-helpers.js";

afterEach(cleanupTempDirs);

const PERSONAL = `schema: aidlc-models-local/v1
executor: auto
tiers:
  standard: { effort: high }
`;

const ORIGINAL = {
  subagent_type: "aidlc-implementer",
  description: "implement the bolt",
  prompt: "Implement the planned units.",
};

describe("agent guard e2e", () => {
  it("prints updatedInput with the resolved model and the client effort and keeps the original fields", async () => {
    const root = makeDelegateRepo({ personal: PERSONAL });
    let stdout = "";
    const code = await runHook(["pre-tool-use"], {
      stdin: () =>
        Promise.resolve(
          raw({
            hook_event_name: "PreToolUse",
            tool_name: "Agent",
            tool_input: ORIGINAL,
            cwd: root,
          }),
        ),
      stdout: (text) => {
        stdout += text;
      },
      stderr: () => undefined,
      now: () => NOW,
    });
    expect(code).toBe(0);
    expect(JSON.parse(stdout)).toEqual({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "allow",
        updatedInput: { ...ORIGINAL, model: "mira", effort: "h" },
      },
    });
  });
});
