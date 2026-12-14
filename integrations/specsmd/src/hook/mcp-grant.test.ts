// EN: Story mcp-one-shot-grant: one-shot grant of a denied MCP call.
// RU: История mcp-one-shot-grant: одноразовое разрешение отклоненного MCP-вызова.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runMcpCommand } from "../run/mcp/grant.js";
import { cleanupTempDirs, makeRepo } from "../shared/test-helpers.js";
import { checkMcpControl } from "./mcp-controls.js";
import { MCP_GRANT_LOG_PATH, MCP_GRANT_TTL_MS } from "./mcp-grant.js";
import { preToolUse } from "./pre-tool-use.js";
import { input, makeEnv, NOW } from "./test-helpers.js";

afterEach(cleanupTempDirs);

const TOOL = "mcp__catalog__put_item";
const POLICY =
  'schema: aidlc-mcp-policy/v1\nread_only:\n  - "mcp__catalog__get_item"\n';
const repo = (): string => makeRepo({ "memory-bank/mcp-policy.yaml": POLICY });
const call = (
  root: string,
  extra: Parameters<typeof input>[0] = {},
  now = NOW,
  vars: Record<string, string> = {},
) =>
  preToolUse(input({ toolName: TOOL, cwd: root, ...extra }), {
    ...makeEnv(),
    now: () => now,
    vars,
  });
const grant = (root: string, now = NOW, env: Record<string, string> = {}) =>
  runMcpCommand(["grant", "--tool", TOOL], { root, now: () => now, env });

describe("mcp one-shot grant", () => {
  it("denial prints the exact grant command", async () => {
    const decision = await call(repo());
    expect(decision.kind).toBe("deny");
    expect(JSON.stringify(decision)).toContain(
      `aidlc-run mcp grant --tool ${TOOL}`,
    );
  });

  it("a grant allows exactly one call, then it is consumed", async () => {
    const root = repo();
    expect(grant(root).exitCode).toBe(0);
    expect((await call(root)).kind).toBe("allow");
    expect((await call(root)).kind).toBe("deny");
  });

  it("a grant older than 15 minutes is denied", async () => {
    const root = repo();
    grant(root);
    const later = new Date(
      Date.parse(NOW) + MCP_GRANT_TTL_MS + 1000,
    ).toISOString();
    expect((await call(root, {}, later)).kind).toBe("deny");
  });

  it("a worker or a subagent never uses a grant", async () => {
    const root = repo();
    grant(root);
    expect((await call(root, { agentId: "sub" })).kind).toBe("deny");
    expect((await call(root, {}, NOW, { AIDLC_ROLE: "worker" })).kind).toBe(
      "deny",
    );
    expect((await call(root)).kind).toBe("allow");
  });

  it("the command is denied from an agent and refuses itself under a worker role", async () => {
    const root = repo();
    const denied = await preToolUse(
      input({
        toolName: "Bash",
        cwd: root,
        toolInput: { command: `aidlc-run mcp grant --tool ${TOOL}` },
      }),
      makeEnv(),
    );
    expect(denied.kind).toBe("deny");
    expect(JSON.stringify(denied)).toContain("! prefix");
    const refused = grant(root, NOW, { AIDLC_ROLE: "worker" });
    expect(refused.exitCode).toBe(3);
    expect(existsSync(join(root, ".clodus/mcp-grants.json"))).toBe(false);
  });

  it("the grant file cannot be written through the tool API", () => {
    const root = repo();
    expect(checkMcpControl(root, root, ".clodus/mcp-grants.json").kind).toBe(
      "deny",
    );
  });

  it("grant and use are logged with tool, developer and time", async () => {
    const root = repo();
    grant(root);
    await call(root);
    const lines = readFileSync(join(root, MCP_GRANT_LOG_PATH), "utf8")
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l) as Record<string, string>);
    expect(lines.map((l) => l["event"])).toEqual([
      "mcp-grant",
      "mcp-grant-use",
    ]);
    for (const line of lines) {
      expect(line["tool"]).toBe(TOOL);
      expect(line["developer"]).not.toBe("");
      expect(line["time"]).toBe(NOW);
    }
  });
});
