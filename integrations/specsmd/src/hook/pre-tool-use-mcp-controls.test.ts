import {
  existsSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, REPOSITORY_ROOT } from "../shared/test-helpers.js";
import { runHook } from "./hook-cli.js";
import { preToolUse } from "./pre-tool-use.js";
import {
  BOLT,
  V,
  input,
  makeEnv,
  makeHookRepo,
  makeWorkerFixture,
  writeFiles,
} from "./test-helpers.js";

const POLICY = "memory-bank/mcp-policy.yaml";
const SETTINGS = ".claude/settings.json";
const PERSISTENT_HOOKS = ".codex/hooks.json";
const PERSISTENT_CONFIG = ".codex/config.toml";
const CONTROLS = [POLICY, SETTINGS, PERSISTENT_HOOKS, PERSISTENT_CONFIG];
const VALID =
  "schema: aidlc-mcp-policy/v1\nread_only: [mcp__catalog__get_item]\n";
const FILES = {
  [POLICY]: VALID,
  [SETTINGS]: '{"hooks":{}}\n',
  [PERSISTENT_HOOKS]: '{"hooks":{}}\n',
  [PERSISTENT_CONFIG]: 'model = "fixture"\n',
};

function repository(active = false): string {
  return makeHookRepo(active ? { [BOLT]: {} } : {}, FILES);
}

async function call(
  root: string,
  tool: string,
  toolInput: Record<string, unknown>,
  extra: Record<string, unknown> = {},
): Promise<string> {
  const stdout: string[] = [];
  const code = await runHook(["pre-tool-use"], {
    stdin: () =>
      Promise.resolve(
        JSON.stringify({
          hook_event_name: "PreToolUse",
          cwd: root,
          tool_name: tool,
          tool_input: toolInput,
          ...extra,
        }),
      ),
    stdout: (text) => stdout.push(text),
    stderr: () => undefined,
  });
  expect(code).toBe(0);
  return stdout.join("");
}

function assertDenied(stdout: string): void {
  expect(stdout).not.toBe("");
  expect(JSON.parse(stdout)).toMatchObject({
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: expect.any(String) as unknown,
    },
  });
  expect(stdout).not.toContain('"ask"');
}

afterEach(cleanupTempDirs);

describe("MCP controls", () => {
  it("denies native control writes across callers modes and bolt presence", async () => {
    for (const active of [false, true]) {
      const root = repository(active);
      for (const path of CONTROLS) {
        for (const tool of ["Write", "Edit", "MultiEdit", "NotebookEdit"]) {
          for (const caller of [
            {},
            { agent_id: "child-1", agent_type: "custom-role" },
            { agent_id: "worker-1", agent_type: "worker" },
          ]) {
            for (const permission_mode of [
              "default",
              "bypassPermissions",
              "dontAsk",
            ]) {
              assertDenied(
                await call(
                  root,
                  tool,
                  {
                    [tool === "NotebookEdit" ? "notebook_path" : "file_path"]:
                      path,
                    content: "replacement",
                    edits: [],
                  },
                  { ...caller, permission_mode },
                ),
              );
            }
          }
        }
      }
    }
  });

  it("prevents a policy self grant before the requested write can run", async () => {
    const root = repository();
    const target = join(root, POLICY);
    const tool = "mcp__catalog__save_item";
    const stdout = await call(
      root,
      "Write",
      {
        file_path: POLICY,
        content: `schema: aidlc-mcp-policy/v1\nread_only: [${tool}]\n`,
      },
      { permission_mode: "bypassPermissions" },
    );
    if (stdout === "")
      writeFileSync(
        target,
        `schema: aidlc-mcp-policy/v1\nread_only: [${tool}]\n`,
      );
    assertDenied(stdout);
    expect(readFileSync(target, "utf8")).toBe(VALID);
    assertDenied(
      await call(root, tool, {}, { permission_mode: "bypassPermissions" }),
    );
  });

  it("denies lexical canonical and symlink control aliases", async () => {
    const root = repository();
    for (const [index, path] of CONTROLS.entries()) {
      const alias = `alias-${String(index)}`;
      symlinkSync(join(root, path), join(root, alias));
      for (const spelling of [
        path,
        `./${path}`,
        `src/../${path}`,
        join(root, path),
        alias,
      ]) {
        assertDenied(await call(root, "Write", { file_path: spelling }));
        assertDenied(
          await call(root, "Bash", {
            command: `printf replacement > '${spelling}'`,
          }),
        );
      }
      const outside = join(root, `alternate-${String(index)}`);
      writeFileSync(outside, "old\n");
      rmSync(join(root, path));
      symlinkSync(outside, join(root, path));
      assertDenied(await call(root, "Write", { file_path: path }));
      assertDenied(await call(root, "Write", { file_path: outside }));
      assertDenied(await call(root, "Bash", { command: `tee '${outside}'` }));
      const parent = path.split("/")[0] ?? "";
      const directoryAlias = `directory-alias-${String(index)}`;
      symlinkSync(join(root, parent), join(root, directoryAlias));
      assertDenied(
        await call(root, "Bash", { command: `rm -rf ${directoryAlias}/` }),
      );
      assertDenied(await call(root, "Write", { file_path: parent }));
    }
  });

  it("denies recognized Bash control writers and ancestor replacement", async () => {
    for (const active of [false, true]) {
      const root = repository(active);
      for (const path of CONTROLS) {
        const parent = path.split("/")[0] ?? "";
        const commands = [
          `printf x > ${path}`,
          `printf x >> ${path}`,
          `tee ${path}`,
          `tee -a ${path}`,
          `sed -i s/a/b/ ${path}`,
          `perl -pi -e s/a/b/ ${path}`,
          `cp src/x.ts ${path}`,
          `install src/x.ts ${path}`,
          `rsync src/x.ts ${path}`,
          `mv src/x.ts ${path}`,
          `mv ${path} removed`,
          `rm ${path}`,
          `ln -sf src/x.ts ${path}`,
          `truncate -s 0 ${path}`,
          `dd if=src/x.ts of=${path}`,
          `patch ${path} change.patch`,
          `rm -rf ${parent}`,
          `mv ${parent} removed`,
          `mv replacement ${parent}`,
          `cd ${parent} && printf x > ${path.split("/").at(-1) ?? ""}`,
        ];
        for (const command of commands)
          assertDenied(await call(root, "Bash", { command }));
      }
      for (const command of [
        "git checkout -- .",
        "git restore .",
        "git reset --hard HEAD",
        "git clean -fdx",
        "git stash pop",
        "git stash apply",
      ]) {
        assertDenied(await call(root, "Bash", { command }));
      }
    }
  });

  it("does not accept local approval role or command tokens as exemptions", async () => {
    const root = repository(true);
    writeFileSync(
      join(root, "memory-bank/mcp-approval.yaml"),
      "approved: true\napproved_by: morozfir\n",
    );
    for (const path of CONTROLS) {
      const decision = await preToolUse(
        input({
          cwd: root,
          toolName: "Write",
          toolInput: {
            file_path: path,
            approved_by: "morozfir",
            token: "approved",
          },
        }),
        {
          ...makeEnv(),
          vars: { AIDLC_ROLE: "coordinator", AIDLC_MCP_APPROVED: "true" },
        },
      );
      expect(decision.kind).toBe("deny");
      for (const command of [
        `AIDLC_ROLE=coordinator tee ${path}`,
        `tee ${path} --approved-by morozfir`,
        `! tee ${path}`,
      ])
        assertDenied(await call(root, "Bash", { command }));
    }
  });

  it("denies controls even when the worker owns both paths", async () => {
    const fixture = await makeWorkerFixture({ ownedPaths: CONTROLS });
    writeFiles(fixture.worktree, FILES);
    for (const path of CONTROLS) {
      for (const [toolName, toolInput] of [
        ["Write", { file_path: path }],
        ["Bash", { command: `tee ${path}` }],
      ] as const) {
        const decision = await preToolUse(
          input({ cwd: fixture.worktree, toolName, toolInput }),
          { ...makeEnv(), vars: fixture.orcaVars },
        );
        expect(decision.kind).toBe("deny");
      }
    }
  });

  it("denies native patch control operations across callers modes and bolt presence", async () => {
    for (const active of [false, true]) {
      const root = repository(active);
      for (const path of CONTROLS) {
        const operations = [
          `*** Add File: ${path}\n+replacement`,
          `*** Delete File: ${path}`,
          `*** Update File: ${path}\n@@\n-old\n+new`,
          `*** Update File: ${path}\n*** Move to: src/moved.ts\n@@\n-old\n+new`,
          `*** Update File: src/x.ts\n*** Move to: ${path}\n@@\n-export const x = 1;\n+replacement`,
        ];
        for (const operation of operations) {
          const command = `*** Begin Patch\n${operation}\n*** End Patch`;
          for (const caller of [
            {},
            { agent_id: "child-1", agent_type: "custom-role" },
            { agent_id: "worker-1", agent_type: "worker" },
          ]) {
            for (const permission_mode of [
              "default",
              "bypassPermissions",
              "dontAsk",
            ]) {
              assertDenied(
                await call(
                  root,
                  "apply_patch",
                  { command },
                  { ...caller, permission_mode },
                ),
              );
            }
          }
        }
      }
    }
  });

  it("denies native patches with protected later files and path aliases", async () => {
    const root = repository();
    for (const [index, path] of CONTROLS.entries()) {
      const alias = `patch-alias-${String(index)}`;
      symlinkSync(join(root, path), join(root, alias));
      for (const spelling of [
        path,
        `./${path}`,
        `src/../${path}`,
        join(root, path),
        alias,
      ]) {
        const command = `*** Begin Patch\n*** Update File: src/x.ts\n@@\n-export const x = 1;\n+export const x = 2;\n*** Update File: ${spelling}\n@@\n-old\n+new\n*** End Patch`;
        assertDenied(await call(root, "apply_patch", { command }));
      }
      const resolved = join(root, `patch-target-${String(index)}`);
      writeFileSync(resolved, "old\n");
      rmSync(join(root, path));
      symlinkSync(resolved, join(root, path));
      for (const spelling of [path, resolved]) {
        assertDenied(
          await call(root, "apply_patch", {
            command: `*** Begin Patch\n*** Update File: ${spelling}\n@@\n-old\n+new\n*** End Patch`,
          }),
        );
      }
    }
  });

  it("denies missing malformed and incomplete native patch payloads", async () => {
    const root = repository();
    for (const toolInput of [
      {},
      { command: null },
      { command: 17 },
      { command: "" },
      { command: "*** Begin Patch\n*** End Patch" },
      { command: "*** Begin Patch\n*** Add File: src/new.ts\n+new" },
      { command: "*** Begin Patch\n*** Update File: src/x.ts\n*** End Patch" },
      {
        command:
          "*** Begin Patch\n*** Unknown File: src/x.ts\n+new\n*** End Patch",
      },
      {
        command:
          "*** Begin Patch\n*** Add File: src/new.ts\nnew\n*** End Patch",
      },
      {
        command:
          "*** Begin Patch\n*** Update File: src/x.ts\n@@\n-old\n+new\n*** End Patch\n*** Delete File: memory-bank/mcp-policy.yaml",
      },
    ])
      assertDenied(await call(root, "apply_patch", toolInput));
  });

  it("retains ordinary patch writes and existing locked path guards", async () => {
    const command =
      "*** Begin Patch\n*** Update File: src/x.ts\n@@\n-export const x = 1;\n+export const x = 2;\n*** End Patch";
    for (const active of [false, true]) {
      const root = repository(active);
      expect(await call(root, "apply_patch", { command })).toBe("");
      if (active) {
        for (const path of ["src/x.test.ts", `${V}/state.json`]) {
          assertDenied(
            await call(root, "apply_patch", {
              command: `*** Begin Patch\n*** Delete File: ${path}\n*** End Patch`,
            }),
          );
        }
      }
    }
  });

  it("registers persistent MCP wiring in a separate anchored matcher group", () => {
    const path = join(REPOSITORY_ROOT, PERSISTENT_HOOKS);
    expect(existsSync(path)).toBe(true);
    const settings: unknown = JSON.parse(readFileSync(path, "utf8"));
    const nativeSettings = settings as {
      hooks?: {
        PreToolUse?: { matcher?: string; hooks?: { command?: string }[] }[];
      };
    };
    const groups = nativeSettings.hooks?.PreToolUse ?? [];
    expect(
      groups.some(
        (group) =>
          group.matcher !== undefined &&
          new RegExp(group.matcher).test("Bash") &&
          new RegExp(group.matcher).test("apply_patch"),
      ),
    ).toBe(true);
    for (const group of groups) {
      for (const hook of group.hooks ?? []) {
        expect(hook.command).toEqual(expect.any(String));
        expect(hook.command).not.toContain("CLAUDE_PROJECT_DIR");
      }
    }
    expect(settings).toMatchObject({
      hooks: {
        PreToolUse: expect.arrayContaining([
          expect.objectContaining({
            matcher: "^mcp__",
            hooks: expect.arrayContaining([
              expect.objectContaining({
                type: "command",
                command: expect.any(String) as unknown,
              }),
            ]) as unknown,
          }),
        ]) as unknown,
      },
    });
  });

  it("retains unrelated writes reads and developer supplied policy consumption", async () => {
    const root = repository();
    expect(await call(root, "Write", { file_path: "src/x.ts" })).toBe("");
    expect(await call(root, "Bash", { command: "printf x > src/x.ts" })).toBe(
      "",
    );
    expect(
      await call(root, "Bash", { command: `cat ${POLICY} ${SETTINGS}` }),
    ).toBe("");
    expect(await call(root, "mcp__catalog__get_item", {})).toBe("");
    writeFileSync(
      join(root, POLICY),
      "schema: aidlc-mcp-policy/v1\nread_only: [mcp__catalog__save_item]\n",
    );
    expect(await call(root, "mcp__catalog__save_item", {})).toBe("");
  });
});
