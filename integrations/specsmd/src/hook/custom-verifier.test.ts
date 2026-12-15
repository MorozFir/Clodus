// EN: Tests of the hook rules for a custom verifier role (story custom-verifier-registry AC-3): the same read-only rule as a
// EN: built-in verifier with its single output path, taken from the registry snapshot of the active bolt.
// RU: Тесты правил хука для пользовательской роли верификатора (история custom-verifier-registry AC-3): то же правило
// RU: только чтения, что и у встроенного верификатора, с единственным выходным путем из снимка реестра активного болта.
import { afterEach, describe, expect, it } from "vitest";
import { Project } from "../gate/loop/test-helpers.js";
import { makeEffective } from "../gate/tests/test-helpers.js";
import { cleanupTempDirs } from "../shared/test-helpers.js";
import { roleOfAgentTypeAt } from "./active.js";
import { preToolUse } from "./pre-tool-use.js";
import { subagentStop } from "./subagent-stop.js";
import { roleOfAgentType } from "./types.js";
import {
  BOLT,
  V,
  input,
  makeEnv,
  makeHookRepo,
  writeTool,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const AGENT = "aidlc-performance-reviewer";
const CUSTOM = [
  { id: "performance", agent: AGENT, description: "Performance review" },
];

function repoWithRegistry(): string {
  return makeHookRepo({
    [BOLT]: {
      phase: "verifying",
      round: 1,
      state: {
        config: makeEffective({
          verifiers: { custom: CUSTOM, roles: ["security", "performance"] },
        }),
      },
    },
  });
}

async function decide(
  hookInput: Parameters<typeof preToolUse>[0],
): Promise<string> {
  const result = await preToolUse(hookInput, makeEnv());
  return result.kind === "deny" ? `deny: ${result.reason}` : "allow";
}

describe("roleOfAgentType with a registry", () => {
  it("maps a custom agent to its role only through the registry", () => {
    expect(roleOfAgentType(AGENT)).toBeNull();
    expect(roleOfAgentType(AGENT, CUSTOM)).toBe("performance");
    expect(roleOfAgentType("aidlc-security-verifier", CUSTOM)).toBe("security");
    expect(roleOfAgentType("aidlc-implementer", CUSTOM)).toBeNull();
  });

  it("reads the registry from the snapshot of the active bolt", () => {
    const root = repoWithRegistry();
    expect(roleOfAgentTypeAt(root, AGENT)).toBe("performance");
    expect(roleOfAgentTypeAt(root, "aidlc-edge-case-auditor")).toBe(
      "edge-case",
    );
    expect(roleOfAgentTypeAt(null, AGENT)).toBeNull();
    expect(roleOfAgentTypeAt(root, undefined)).toBeNull();
    expect(roleOfAgentTypeAt(makeHookRepo({}), AGENT)).toBeNull();
  });
});

describe("write rules of a custom verifier", () => {
  const caller = { agentId: "a-1", agentType: AGENT };

  it("lets it write its own report of the current round and nothing else", async () => {
    const root = repoWithRegistry();
    expect(
      await decide(writeTool(root, `${V}/round-1/performance.json`, caller)),
    ).toBe("allow");
    expect(
      await decide(writeTool(root, `${V}/round-1/security.json`, caller)),
    ).toMatch(/^deny/);
    expect(
      await decide(writeTool(root, `${V}/round-2/performance.json`, caller)),
    ).toMatch(/^deny/);
    expect(await decide(writeTool(root, "src/x.ts", caller))).toMatch(/^deny/);
    expect(await decide(writeTool(root, "docs/readme.md", caller))).toMatch(
      /^deny/,
    );
  });

  it("does not let a built-in verifier write the report of a custom role", async () => {
    const root = repoWithRegistry();
    expect(
      await decide(
        writeTool(root, `${V}/round-1/performance.json`, {
          agentId: "a-2",
          agentType: "aidlc-security-verifier",
        }),
      ),
    ).toMatch(/^deny/);
  });

  it("an agent type absent from the registry is not a read-only role", async () => {
    const root = makeHookRepo({ [BOLT]: { phase: "verifying", round: 1 } });
    expect(await decide(writeTool(root, "docs/readme.md", caller))).toBe(
      "allow",
    );
  });
});

describe("stop hook of a custom verifier", () => {
  it("blocks a stop without the report and names the output path", async () => {
    const project = new Project();
    await project.toVerifying();
    project.patchState((state) => {
      state.config = makeEffective({
        ...state.config,
        verifiers: { custom: CUSTOM, roles: ["security", "performance"] },
      });
    });
    await project.must(
      "expect",
      "--bolt",
      BOLT,
      "--round",
      "1",
      "--role",
      "performance",
      "--agent-id",
      "a-1",
    );
    const result = await subagentStop(
      input({
        event: "SubagentStop",
        cwd: project.root,
        agentId: "a-1",
        agentType: AGENT,
      }),
      makeEnv(),
    );
    expect(result.kind).toBe("block");
    if (result.kind === "block") {
      expect(result.reason).toContain(`${V}/round-1/performance.json`);
    }
  });
});
