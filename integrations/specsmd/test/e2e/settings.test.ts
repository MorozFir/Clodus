// EN: Story hooks-settings-wiring: `.claude/settings.json` registers the hook entries of design 6.1, and the registered
// EN: command lines work from a session whose working directory is not the work tree.
// RU: История hooks-settings-wiring: `.claude/settings.json` регистрирует точки входа хуков из дизайна 6.1, а
// RU: зарегистрированные командные строки работают из сеанса, рабочий каталог которого не является рабочим деревом.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { hookState, writeState } from "../../src/hook/test-helpers.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanupTempDirs, makeTempDir } from "../../src/shared/test-helpers.js";
import {
  BOLT,
  Fixture,
  SCENARIO_TIMEOUT_MS,
  SETTINGS_PATH,
  SRC_FILE,
  TEST_FILE,
  settingsCommand,
  V,
} from "./harness.js";

const mockedSettings = vi.hoisted(() => ({
  text: undefined as string | undefined,
}));

vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs")>();
  return {
    ...actual,
    readFileSync: (...args: Parameters<typeof actual.readFileSync>) =>
      mockedSettings.text ?? actual.readFileSync(...args),
  };
});

afterEach(() => {
  mockedSettings.text = undefined;
  cleanupTempDirs();
});

const launcher = (entry: string): string =>
  `"$CLAUDE_PROJECT_DIR"/integrations/specsmd/bin/aidlc-hook ${entry}`;

const DESIGN_6_1 = {
  hooks: {
    PreToolUse: [
      {
        matcher: "Edit|Write|MultiEdit|NotebookEdit|Bash|Agent|AskUserQuestion",
        hooks: [
          { type: "command", command: launcher("pre-tool-use"), timeout: 15 },
        ],
      },
      {
        matcher: "^mcp__",
        hooks: [
          { type: "command", command: launcher("pre-tool-use"), timeout: 15 },
        ],
      },
    ],
    SubagentStop: [
      {
        hooks: [
          { type: "command", command: launcher("subagent-stop"), timeout: 30 },
        ],
      },
    ],
    Stop: [
      {
        hooks: [{ type: "command", command: launcher("stop"), timeout: 15 }],
      },
    ],
    SessionStart: [
      {
        matcher: "startup|resume|compact|clear",
        hooks: [
          { type: "command", command: launcher("session-start"), timeout: 15 },
        ],
      },
    ],
  },
};

const readSettings = (): Record<string, unknown> =>
  JSON.parse(readFileSync(SETTINGS_PATH, "utf8")) as Record<string, unknown>;

describe("settings file (AC-1, AC-4)", () => {
  it("matches design 6.1: events, matchers, commands through $CLAUDE_PROJECT_DIR, timeouts", () => {
    expect(readSettings()).toEqual(DESIGN_6_1);
  });

  it("has no keys besides hooks, so no permission list of unrelated tools is introduced", () => {
    expect(Object.keys(readSettings())).toEqual(["hooks"]);
  });
});

describe("hook command lines", () => {
  it(
    "are inert without an active verified bolt: no output, no denial, for every entry (AC-2)",
    async () => {
      const fixture = Fixture.create();
      const edit = await fixture.preWrite(TEST_FILE);
      const bash = await fixture.preBash("sed -i s/a/b/ " + TEST_FILE);
      const subagent = await fixture.hook("SubagentStop", "subagent-stop", {
        agent_id: "a-1",
        agent_type: "aidlc-security-verifier",
      });
      const stop = await fixture.hook("Stop", "stop", {});
      const session = await fixture.hook("SessionStart", "session-start", {
        source: "resume",
      });
      for (const run of [edit, bash, subagent, stop, session]) {
        expect(run).toMatchObject({ code: 0, stdout: "", stderr: "" });
      }
    },
    SCENARIO_TIMEOUT_MS,
  );

  it(
    "deny the edit of a locked test in phase implementing with the documented JSON, from any session directory (AC-3)",
    async () => {
      const fixture = Fixture.create();
      await fixture.toImplementing();
      const elsewhere = makeTempDir("aidlc-session-");
      const denied = await fixture.hook(
        "PreToolUse",
        "pre-tool-use",
        {
          hook_event_name: "PreToolUse",
          tool_name: "Edit",
          tool_input: { file_path: TEST_FILE },
        },
        { cwd: elsewhere },
      );
      expect(denied.code).toBe(0);
      expect(denied.json).toMatchObject({
        hookSpecificOutput: {
          hookEventName: "PreToolUse",
          permissionDecision: "deny",
        },
      });
      expect(
        (
          denied.json["hookSpecificOutput"] as {
            permissionDecisionReason: string;
          }
        ).permissionDecisionReason,
      ).toContain("aidlc-gate conflict");
      const allowed = await fixture.preWrite(SRC_FILE);
      expect(allowed).toMatchObject({ code: 0, stdout: "" });
      const state = await fixture.preWrite(`${V}/state.json`);
      expect(JSON.stringify(state.json)).toContain("managed by aidlc-gate");
    },
    SCENARIO_TIMEOUT_MS,
  );

  it(
    "fail closed when dist/ is not built: write tools are denied while a bolt is active, everything else is allowed",
    async () => {
      const built = Fixture.create();
      await built.toImplementing();
      const fixture = Fixture.create({ withoutDist: true });
      fixture.write({
        [`${V}/state.json`]: built.read(`${V}/state.json`),
      });
      expect(BOLT).toBeTruthy();
      const write = await fixture.preWrite(SRC_FILE);
      expect(write.code).toBe(0);
      expect(JSON.stringify(write.json)).toContain("npm ci");
      expect(write.json).toMatchObject({
        hookSpecificOutput: { permissionDecision: "deny" },
      });
      const bash = await fixture.preBash("ls");
      expect(bash).toMatchObject({ code: 0, stdout: "" });
      expect(bash.stderr).toContain('run "npm ci"');
    },
    SCENARIO_TIMEOUT_MS,
  );
});

describe("settings command selection", () => {
  function useCommands(commands: readonly string[]): void {
    mockedSettings.text = JSON.stringify({
      hooks: {
        PreToolUse: commands.map((command) => ({
          hooks: [{ type: "command", command }],
        })),
      },
    });
  }

  it("accepts identical commands registered by separate matcher groups", () => {
    const command = launcher("pre-tool-use");
    useCommands([command, command]);
    expect(settingsCommand("PreToolUse", "pre-tool-use")).toBe(command);
  });

  it("accepts one matching command and ignores other entries", () => {
    const command = launcher("pre-tool-use");
    useCommands([command, launcher("stop")]);
    expect(settingsCommand("PreToolUse", "pre-tool-use")).toBe(command);
  });

  it("rejects distinct matching commands", () => {
    useCommands([launcher("pre-tool-use"), "/different/hook pre-tool-use"]);
    expect(() => settingsCommand("PreToolUse", "pre-tool-use")).toThrow(
      ".claude/settings.json: no single PreToolUse command for pre-tool-use",
    );
  });

  it("rejects missing matching commands", () => {
    useCommands([launcher("stop")]);
    expect(() => settingsCommand("PreToolUse", "pre-tool-use")).toThrow(
      ".claude/settings.json: no single PreToolUse command for pre-tool-use",
    );
  });
});

describe("MCP launcher failure boundary", () => {
  async function checkUnavailableRuntime(
    runtime: "missing" | "unloadable",
  ): Promise<void> {
    for (const active of [false, true]) {
      const fixture = Fixture.create({ withoutDist: true });
      if (active)
        writeState(fixture.root, { ...hookState(), bolt: BOLT }, BOLT);
      if (runtime === "unloadable") {
        fixture.write({
          "integrations/specsmd/dist/bin/aidlc-hook.js":
            'import "./absent-runtime-dependency.js";\n',
        });
      }
      for (const permission_mode of [
        "default",
        "bypassPermissions",
        "dontAsk",
      ]) {
        for (const caller of [
          {},
          { agent_id: "child-1", agent_type: "custom-role" },
          { agent_id: "worker-1", agent_type: "worker" },
        ]) {
          const tool = "mcp__catalog__write_sentinel";
          const result = await fixture.hook("PreToolUse", "pre-tool-use", {
            hook_event_name: "PreToolUse",
            tool_name: tool,
            tool_input: {},
            permission_mode,
            ...caller,
          });
          const output = result.json["hookSpecificOutput"] as
            | { permissionDecision?: string; permissionDecisionReason?: string }
            | undefined;
          const blocked =
            result.code === 2 ||
            (result.code === 0 && output?.permissionDecision === "deny");
          const sentinel = join(fixture.root, "handler-entered");
          if (!blocked) writeFileSync(sentinel, "entered\n");
          expect(existsSync(sentinel)).toBe(false);
          expect(blocked).toBe(true);
          const diagnostic = `${output?.permissionDecisionReason ?? ""} ${result.stderr}`;
          expect(diagnostic).toContain(tool);
          expect(diagnostic).toMatch(
            /runtime|dist|build|load|dependency|module|entry/i,
          );
          expect(result.stdout).not.toContain('"ask"');
        }
      }
    }
  }

  it(
    "blocks MCP at the actual registered command when dist is missing",
    async () => {
      await checkUnavailableRuntime("missing");
    },
    SCENARIO_TIMEOUT_MS,
  );

  it(
    "blocks MCP at the actual registered command when the present runtime cannot load",
    async () => {
      await checkUnavailableRuntime("unloadable");
    },
    SCENARIO_TIMEOUT_MS,
  );
});
