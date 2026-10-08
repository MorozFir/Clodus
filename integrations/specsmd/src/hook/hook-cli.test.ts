// EN: Contract tests of `aidlc-hook` (design 9.3 "Hook contract"): stdin JSON in, stdout/exit code out, one fixture per rule
// EN: of design 6.3-6.5 under testdata/verification-gates-hooks/contract/.
// RU: Контрактные тесты `aidlc-hook` (дизайн 9.3 «Hook contract»): JSON на stdin, stdout и код завершения на выходе,
// RU: по одной фикстуре на правило дизайна 6.3-6.5 в testdata/verification-gates-hooks/contract/.
import { readdirSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { PACKAGE_ROOT, cleanupTempDirs } from "../shared/test-helpers.js";
import { runHook, type HookIo } from "./hook-cli.js";
import {
  BOLT,
  NOW,
  V,
  makeHookRepo,
  type StateOptions,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const CONTRACT_DIR = join(
  PACKAGE_ROOT,
  "testdata",
  "verification-gates-hooks",
  "contract",
);

interface Fixture {
  story: string;
  description: string;
  bolts: Record<
    string,
    {
      phase: string;
      round?: number;
      stub_files?: string[];
      pending?: StateOptions["pending"];
    }
  >;
  files: Record<string, string>;
  event: string;
  input: Record<string, unknown>;
  expect: {
    exit: number;
    stdout?: "empty";
    deny?: string[];
    block?: string[];
    context?: string[];
  };
}

const fixtures = readdirSync(CONTRACT_DIR)
  .filter((name) => name.endsWith(".json"))
  .sort()
  .map((name) => ({
    name,
    fixture: JSON.parse(
      readFileSync(join(CONTRACT_DIR, name), "utf8"),
    ) as Fixture,
  }));

function substitute(value: unknown, root: string): unknown {
  if (typeof value === "string") return value.replaceAll("${ROOT}", root);
  if (Array.isArray(value)) return value.map((item) => substitute(item, root));
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, substitute(item, root)]),
    );
  }
  return value;
}

interface Run {
  code: number;
  stdout: string;
  stderr: string;
}

async function run(
  argv: string[],
  stdin: string,
  extra: Partial<HookIo> = {},
): Promise<Run> {
  let stdout = "";
  let stderr = "";
  const code = await runHook(argv, {
    stdin: () => Promise.resolve(stdin),
    stdout: (text) => {
      stdout += text;
    },
    stderr: (text) => {
      stderr += text;
    },
    now: () => NOW,
    ...extra,
  });
  return { code, stdout, stderr };
}

describe("contract fixtures", () => {
  it("covers every rule family of design 6.3-6.5", () => {
    const stories = new Set(
      fixtures.map(({ fixture }) => fixture.story.split("#")[0]),
    );
    expect([...stories].sort()).toEqual([
      "bash-command-guard-hook",
      "phase-write-guard-hook",
      "session-resume-context-hook",
      "verifier-output-stop-hook",
    ]);
    for (let n = 1; n <= 6; n += 1) {
      expect(
        fixtures.some(
          ({ fixture }) =>
            fixture.story === `phase-write-guard-hook#AC-${String(n)}`,
        ),
        `write AC-${String(n)}`,
      ).toBe(true);
    }
    for (let n = 1; n <= 5; n += 1) {
      expect(
        fixtures.some(
          ({ fixture }) =>
            fixture.story === `bash-command-guard-hook#AC-${String(n)}`,
        ),
        `bash AC-${String(n)}`,
      ).toBe(true);
    }
    for (const story of [
      "verifier-output-stop-hook#AC-1",
      "verifier-output-stop-hook#AC-5",
      "session-resume-context-hook#AC-1",
      "session-resume-context-hook#AC-2",
      "session-resume-context-hook#AC-3",
      "session-resume-context-hook#AC-4",
    ]) {
      expect(
        fixtures.some(({ fixture }) => fixture.story === story),
        story,
      ).toBe(true);
    }
  });

  it.each(fixtures.map(({ name, fixture }) => [name, fixture] as const))(
    "%s",
    async (_name, fixture) => {
      const bolts = Object.fromEntries(
        Object.entries(fixture.bolts).map(([id, bolt]) => [
          id,
          {
            phase: bolt.phase as NonNullable<StateOptions["phase"]>,
            round: bolt.round ?? 0,
            stubFiles: bolt.stub_files ?? [],
            pending: bolt.pending ?? {},
          } satisfies StateOptions,
        ]),
      );
      const root = realpathSync(makeHookRepo(bolts, fixture.files));
      const stdin = JSON.stringify(substitute(fixture.input, root));
      const result = await run([fixture.event], stdin);
      expect(result.code, result.stderr).toBe(fixture.expect.exit);
      if (fixture.expect.stdout === "empty") {
        expect(result.stdout).toBe("");
        return;
      }
      expect(result.stdout.endsWith("\n")).toBe(true);
      const document = JSON.parse(result.stdout) as Record<string, unknown>;
      if (fixture.expect.deny !== undefined) {
        expect(document).toMatchObject({
          hookSpecificOutput: {
            hookEventName: "PreToolUse",
            permissionDecision: "deny",
          },
        });
        const reason = (
          document["hookSpecificOutput"] as { permissionDecisionReason: string }
        ).permissionDecisionReason;
        for (const part of fixture.expect.deny) expect(reason).toContain(part);
      }
      if (fixture.expect.block !== undefined) {
        expect(document["decision"]).toBe("block");
        for (const part of fixture.expect.block)
          expect(String(document["reason"])).toContain(part);
      }
      if (fixture.expect.context !== undefined) {
        expect(document).toMatchObject({
          hookSpecificOutput: { hookEventName: "SessionStart" },
        });
        const context = (
          document["hookSpecificOutput"] as { additionalContext: string }
        ).additionalContext;
        for (const part of fixture.expect.context)
          expect(context.toLowerCase()).toContain(part.toLowerCase());
      }
    },
  );
});

describe("command line behavior", () => {
  it("prints usage and exits 0 for --help", async () => {
    const result = await run(["--help"], "");
    expect(result.code).toBe(0);
    expect(result.stdout).toMatch(/pre-tool-use/);
    expect(result.stdout).toMatch(/subagent-stop/);
    expect(result.stdout).toMatch(/session-start/);
  });

  it("exits 1, not 2, for an unknown entry so a mistyped command line never blocks a tool call", async () => {
    const result = await run(["bogus"], "{}");
    expect(result.code).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toMatch(/bogus/);
    expect((await run([], "{}")).code).toBe(1);
  });

  it("exits 1 with a message for stdin that is not a JSON object", async () => {
    for (const stdin of ["", "not json", "[]"]) {
      const result = await run(["pre-tool-use"], stdin);
      expect(result.code).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toMatch(/aidlc-hook/);
    }
  });

  it("never exits 2", async () => {
    for (const event of [
      "pre-tool-use",
      "subagent-stop",
      "stop",
      "session-start",
    ]) {
      expect((await run([event], "{}")).code).not.toBe(2);
    }
  });

  it("denies write tools and exits 0 when an internal error happens with an active bolt", async () => {
    const root = makeHookRepo({
      [BOLT]: { phase: "implementing", profile: { test_globs: ["src/{a,b"] } },
    });
    const result = await run(
      ["pre-tool-use"],
      JSON.stringify({
        tool_name: "Write",
        tool_input: { file_path: "docs/readme.md" },
        cwd: root,
      }),
    );
    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      hookSpecificOutput: { permissionDecision: "deny" },
    });
    expect(result.stderr).toMatch(/aidlc-hook/);
  });

  it("allows a Bash call without output when an internal error happens (design 6.5)", async () => {
    const root = makeHookRepo({
      [BOLT]: { phase: "implementing", profile: { test_globs: ["src/{a,b"] } },
    });
    const bash = await run(
      ["pre-tool-use"],
      JSON.stringify({
        tool_name: "Bash",
        tool_input: { command: "rm src/x.test.ts" },
        cwd: root,
      }),
    );
    expect(bash.stdout).toBe("");
    expect(bash.code).toBe(0);
  });

  it("reads stdin only once and only for entries that need it", async () => {
    let reads = 0;
    await run(["pre-tool-use"], "{}", {
      stdin: () => {
        reads += 1;
        return Promise.resolve("{}");
      },
    });
    expect(reads).toBe(1);
    reads = 0;
    await run(["--help"], "", {
      stdin: () => {
        reads += 1;
        return Promise.resolve("");
      },
    });
    expect(reads).toBe(0);
  });

  it("uses the real clock when none is injected", async () => {
    const root = makeHookRepo({ [BOLT]: { phase: "verifying", round: 1 } });
    const result = await runHook(["stop"], {
      stdin: () => Promise.resolve(JSON.stringify({ cwd: root })),
      stdout: () => undefined,
      stderr: () => undefined,
    });
    expect(result).toBe(0);
    const state = JSON.parse(
      readFileSync(join(root, V, "state.json"), "utf8"),
    ) as { history: { at: string; event: string }[] };
    const entry = state.history.find((item) => item.event === "stop-blocked");
    expect(entry?.at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  });
});
