import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanupTempDirs,
  makeRepo,
  makeTempDir,
  REPOSITORY_ROOT,
} from "../shared/test-helpers.js";
import { runHook } from "./hook-cli.js";
import { preToolUse } from "./pre-tool-use.js";
import { input, makeEnv } from "./test-helpers.js";
import * as worktree from "./worktree.js";

const POLICY = "memory-bank/mcp-policy.yaml";
const VALID =
  'schema: aidlc-mcp-policy/v1\nread_only:\n  - "mcp__catalog__get_item"\n';

function repository(policy = VALID): string {
  return makeRepo({ [POLICY]: policy });
}

async function invoke(
  root: string | undefined,
  tool: string,
  extra: Record<string, unknown> = {},
): Promise<{ code: number; stdout: string; stderr: string }> {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const code = await runHook(["pre-tool-use"], {
    stdin: () =>
      Promise.resolve(
        JSON.stringify({
          hook_event_name: "PreToolUse",
          cwd: root,
          tool_name: tool,
          tool_input: {},
          ...extra,
        }),
      ),
    stdout: (text) => stdout.push(text),
    stderr: (text) => stderr.push(text),
  });
  return { code, stdout: stdout.join(""), stderr: stderr.join("") };
}

async function denied(
  root: string | undefined,
  tool: string,
  extra: Record<string, unknown> = {},
): Promise<string> {
  const result = await invoke(root, tool, extra);
  expect(result.code).toBe(0);
  expect(result.stdout).not.toBe("");
  const document: unknown = JSON.parse(result.stdout);
  expect(document).toEqual({
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: expect.any(String) as unknown,
    },
  });
  expect(result.stdout).not.toContain('"ask"');
  const parsed = document as {
    hookSpecificOutput: { permissionDecisionReason: string };
  };
  return parsed.hookSpecificOutput.permissionDecisionReason;
}

afterEach(() => {
  vi.restoreAllMocks();
  cleanupTempDirs();
});

describe("MCP policy", () => {
  it("matches exact and wildcard patterns across tool name forms", async () => {
    const forms = [
      "mcp__catalog__",
      "mcp__plugin_tools_catalog__",
      "mcp__claude_ai_catalog__",
    ];
    for (const prefix of forms) {
      const root = repository(
        `schema: aidlc-mcp-policy/v1\nread_only:\n  - "${prefix}get_item"\n  - "${prefix}list_*"\n`,
      );
      for (const suffix of ["get_item", "list_items", "list_tags"]) {
        expect((await invoke(root, `${prefix}${suffix}`)).stdout).toBe("");
      }
      for (const suffix of ["get_items", "xlist_items", "save_item"]) {
        expect(await denied(root, `${prefix}${suffix}`)).toContain(
          `${prefix}${suffix}`,
        );
      }
    }
  });

  it("ships research reads while refusing report persistence", async () => {
    const path = join(REPOSITORY_ROOT, POLICY);
    expect(existsSync(path)).toBe(true);
    const root = repository(readFileSync(path, "utf8"));
    for (const suffix of [
      "web_search",
      "docs_search",
      "code_search",
      "paper_search",
      "fetch",
      "validate_report",
    ]) {
      expect(
        (await invoke(root, `mcp__clodus__research_${suffix}`)).stdout,
      ).toBe("");
    }
    expect(await denied(root, "mcp__clodus__research_save_report")).toContain(
      "mcp__clodus__research_save_report",
    );
  });

  it("rejects unknown policy keys with their names", async () => {
    const root = repository(`${VALID}unexpected_entry: true\n`);
    const reason = await denied(root, "mcp__catalog__get_item");
    expect(reason).toContain("unexpected_entry");
    expect(reason).toContain("mcp-policy.yaml");
  });

  it("denies generated unlisted names for every caller and permission mode", async () => {
    const root = repository();
    const callers: Record<string, unknown>[] = [
      {},
      { agent_id: "child-1", agent_type: "custom-role" },
      { agent_id: "worker-1", agent_type: "worker" },
    ];
    for (let index = 0; index < 12; index += 1) {
      for (const caller of callers) {
        for (const permission_mode of [
          "default",
          "bypassPermissions",
          "dontAsk",
        ]) {
          const tool = `mcp__service_${String(index)}__write_${String(index * 17 + 3)}`;
          expect(
            await denied(root, tool, { ...caller, permission_mode }),
          ).toContain(tool);
        }
      }
    }
    const tool = "mcp__catalog__save_item";
    const decision = await preToolUse(input({ cwd: root, toolName: tool }), {
      ...makeEnv(),
      vars: { AIDLC_ROLE: "worker", AIDLC_BACKEND: "orca" },
    });
    expect(decision.kind).toBe("deny");
    if (decision.kind === "deny") expect(decision.reason).toContain(tool);
  });

  it("listed tools leave the permission decision empty in every mode", async () => {
    const root = repository();
    for (const permission_mode of ["default", "bypassPermissions", "dontAsk"]) {
      const result = await invoke(root, "mcp__catalog__get_item", {
        permission_mode,
      });
      expect(result).toEqual({ code: 0, stdout: "", stderr: "" });
    }
  });

  it("never emits ask for listed or unlisted MCP tools", async () => {
    const root = repository();
    for (const tool of ["mcp__catalog__get_item", "mcp__catalog__save_item"]) {
      const result = await invoke(root, tool);
      expect(result.code).toBe(0);
      expect(result.stdout).not.toContain('"ask"');
    }
  });

  it("denies missing and unreadable policy files with file and error details", async () => {
    for (const state of ["missing", "unreadable"]) {
      const root = repository();
      rmSync(join(root, POLICY));
      if (state === "unreadable") mkdirSync(join(root, POLICY));
      const reason = await denied(root, "mcp__catalog__get_item");
      expect(reason).toContain("mcp-policy.yaml");
      expect(reason).toMatch(
        state === "missing"
          ? /ENOENT|not found|missing/i
          : /EISDIR|directory|read/i,
      );
    }
  });

  it("denies generated malformed policies for every MCP name", async () => {
    const malformed = [
      "read_only: [",
      "null\n",
      "[]\n",
      "schema: wrong/v1\nread_only: []\n",
      "schema: aidlc-mcp-policy/v1\nread_only: true\n",
      "schema: aidlc-mcp-policy/v1\nread_only: [17]\n",
      `${VALID}unknown_key: false\n`,
    ];
    for (const policy of malformed) {
      const root = repository(policy);
      for (let index = 0; index < 4; index += 1) {
        const reason = await denied(
          root,
          `mcp__server_${String(index)}__read_${String(index)}`,
        );
        expect(reason).toContain("mcp-policy.yaml");
        expect(reason.length).toBeGreaterThan("mcp-policy.yaml".length);
      }
    }
  });

  it("denies MCP calls when the project root is unavailable", async () => {
    for (const root of [undefined, makeTempDir("mcp-no-root-")]) {
      expect(await denied(root, "mcp__catalog__get_item")).toMatch(
        /root|project|worktree|repository/i,
      );
    }
  });

  it("converts an unexpected root lookup exception into a deny", async () => {
    const root = repository();
    const spy = vi
      .spyOn(worktree, "findWorktreeRoot")
      .mockImplementation(() => {
        throw new Error("unexpected lookup failure");
      });
    const result = await invoke(root, "mcp__catalog__get_item");
    expect(spy).toHaveBeenCalled();
    expect(result.code).toBe(0);
    expect(result.stdout).toContain('"permissionDecision":"deny"');
    expect(result.stdout).not.toContain('"ask"');
  });

  it("registers an anchored matcher for all MCP names", () => {
    const settings: unknown = JSON.parse(
      readFileSync(join(REPOSITORY_ROOT, ".claude/settings.json"), "utf8"),
    );
    expect(settings).toMatchObject({
      hooks: {
        PreToolUse: expect.arrayContaining([
          expect.objectContaining({ matcher: "^mcp__" }),
        ]) as unknown,
      },
    });
  });
});
