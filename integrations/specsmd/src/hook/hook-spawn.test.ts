// EN: Spawns the built hook through its launcher: the command line that `.claude/settings.json` registers (design 6.1, 2.2).
// RU: Запускает собранный хук через launcher: путь, который используют настройки (дизайн 6.1, 2.2).
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  realpathSync,
  symlinkSync,
} from "node:fs";
import { join } from "node:path";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  PACKAGE_ROOT,
  REPOSITORY_ROOT,
  cleanupTempDirs,
  makeExecutable,
  makeTempDir,
} from "../shared/test-helpers.js";
import { BOLT, V, makeHookRepo, type StateOptions } from "./test-helpers.js";

afterEach(cleanupTempDirs);

const TSC = join(REPOSITORY_ROOT, "node_modules", "typescript", "bin", "tsc");
const DIST = join(PACKAGE_ROOT, "dist");

beforeAll(() => {
  // EN: The contract is checked against the compiled entry point, so the build is refreshed first.
  // RU: Контракт проверяется на скомпилированной точке входа, поэтому сначала обновляется сборка.
  const build = spawnSync(
    process.execPath,
    [TSC, "-p", "tsconfig.build.json"],
    {
      cwd: PACKAGE_ROOT,
      encoding: "utf8",
    },
  );
  if (build.status !== 0) {
    throw new Error(`build failed: ${build.stdout}${build.stderr}`);
  }
}, 120_000);

function project(
  bolts: Record<string, StateOptions>,
  build = true,
): {
  root: string;
  launcher: string;
} {
  const root = realpathSync(makeHookRepo(bolts));
  const bin = join(root, "integrations", "specsmd", "bin");
  mkdirSync(bin, { recursive: true });
  copyFileSync(
    join(PACKAGE_ROOT, "bin", "aidlc-hook"),
    join(bin, "aidlc-hook"),
  );
  makeExecutable(join(bin, "aidlc-hook"));
  if (build) {
    symlinkSync(DIST, join(root, "integrations", "specsmd", "dist"));
  }
  return { root, launcher: join(bin, "aidlc-hook") };
}

function launch(
  launcher: string,
  args: string[],
  input: unknown,
  cwd: string,
  env: NodeJS.ProcessEnv = process.env,
) {
  const result = spawnSync(launcher, args, {
    cwd,
    env,
    encoding: "utf8",
    input: typeof input === "string" ? input : JSON.stringify(input),
  });
  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}

// EN: The launcher takes the outermost work tree of the process directory, so a repository created inside the work tree
// EN: does not hide the build or the bolt state (hook-root-anchoring).
// RU: Launcher берет самое внешнее рабочее дерево каталога процесса, поэтому репозиторий внутри рабочего дерева
// RU: не скрывает ни сборку, ни состояние болта (hook-root-anchoring).
describe("launcher inside a nested repository (hook-root-anchoring)", () => {
  const WRITE = {
    hook_event_name: "PreToolUse",
    tool_name: "Write",
    tool_input: { file_path: "../src/a.test.ts" },
  };

  function nestedRepository(root: string): string {
    const scratch = join(root, "scratch");
    mkdirSync(scratch);
    const init = spawnSync("git", ["init", "-q", scratch], {
      encoding: "utf8",
    });
    expect(init.status).toBe(0);
    return scratch;
  }

  const env = (extra: Record<string, string> = {}): NodeJS.ProcessEnv => {
    const copy = { ...process.env };
    delete copy["CLAUDE_PROJECT_DIR"];
    return { ...copy, ...extra };
  };

  it("runs the build of the outer work tree and denies the locked test", () => {
    const { root, launcher } = project({ [BOLT]: { phase: "implementing" } });
    const scratch = nestedRepository(root);
    const result = launch(
      launcher,
      ["pre-tool-use"],
      { ...WRITE, cwd: scratch },
      scratch,
      env(),
    );
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      hookSpecificOutput: { permissionDecision: "deny" },
    });
  });

  it("applies the fail-closed rule of the outer work tree when the build is missing", () => {
    const { root, launcher } = project(
      { [BOLT]: { phase: "implementing" } },
      false,
    );
    const scratch = nestedRepository(root);
    const result = launch(
      launcher,
      ["pre-tool-use"],
      { ...WRITE, cwd: scratch },
      scratch,
      env(),
    );
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('"permissionDecision":"deny"');
    expect(result.stderr).toContain("npm ci");
  });

  it("uses CLAUDE_PROJECT_DIR when the process directory is inside it", () => {
    const { root, launcher } = project(
      { [BOLT]: { phase: "implementing" } },
      false,
    );
    const scratch = nestedRepository(root);
    const result = launch(
      launcher,
      ["pre-tool-use"],
      { ...WRITE, cwd: scratch },
      scratch,
      env({ CLAUDE_PROJECT_DIR: root }),
    );
    expect(result.stdout).toContain('"permissionDecision":"deny"');
  });

  it("stays inert without an active bolt", () => {
    const { root, launcher } = project({}, false);
    const scratch = nestedRepository(root);
    const result = launch(
      launcher,
      ["pre-tool-use"],
      { ...WRITE, cwd: scratch },
      scratch,
      env(),
    );
    expect(result.status).toBe(0);
    expect(result.stdout).toBe("");
  });
});

describe("built hook through the launcher", () => {
  it("denies a test edit; cwd of the process is not the work tree, cwd of the input is", () => {
    const { root, launcher } = project({ [BOLT]: { phase: "implementing" } });
    const elsewhere = makeTempDir("aidlc-session-");
    const result = launch(
      launcher,
      ["pre-tool-use"],
      {
        hook_event_name: "PreToolUse",
        tool_name: "Edit",
        tool_input: { file_path: "src/x.test.ts" },
        cwd: root,
      },
      elsewhere,
    );
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
      },
    });
    expect(result.stderr).toBe("");
  });

  it("allows with empty stdout when the bolt does not guard the file", () => {
    const { root, launcher } = project({ [BOLT]: { phase: "implementing" } });
    const result = launch(
      launcher,
      ["pre-tool-use"],
      { tool_name: "Write", tool_input: { file_path: "src/x.ts" }, cwd: root },
      root,
    );
    expect(result).toEqual({ status: 0, stdout: "", stderr: "" });
  });

  it("blocks a stop mid-loop and then allows it", () => {
    const { root, launcher } = project({
      [BOLT]: { phase: "verifying", round: 1 },
    });
    const first = launch(launcher, ["stop"], { cwd: root }, root);
    expect(first.status).toBe(0);
    expect(JSON.parse(first.stdout)).toMatchObject({ decision: "block" });
    const second = launch(launcher, ["stop"], { cwd: root }, root);
    expect(second).toEqual({ status: 0, stdout: "", stderr: "" });
  });

  it("blocks a verifier that stops without output", () => {
    const { root, launcher } = project({
      [BOLT]: { phase: "verifying", round: 1 },
    });
    const result = launch(
      launcher,
      ["subagent-stop"],
      { cwd: root, agent_id: "a-1", agent_type: "aidlc-security-verifier" },
      root,
    );
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({ decision: "block" });
    expect(result.stdout).toContain(`${V}/round-1/security.json`);
  });

  it("injects the loop state at session start", () => {
    const { root, launcher } = project({
      [BOLT]: { phase: "verifying", round: 1 },
    });
    const result = launch(
      launcher,
      ["session-start"],
      { source: "compact", cwd: root },
      root,
    );
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      hookSpecificOutput: { hookEventName: "SessionStart" },
    });
  });

  it("exits 1 for stdin that is not JSON", () => {
    const { root, launcher } = project({});
    expect(launch(launcher, ["pre-tool-use"], "nope", root).status).toBe(1);
  });

  it("answers within the latency budget of design 6.5 (p95 < 300 ms is checked in the walkthrough; here a generous bound)", () => {
    const { root, launcher } = project({ [BOLT]: { phase: "implementing" } });
    const durations: number[] = [];
    for (let n = 0; n < 5; n += 1) {
      const started = process.hrtime.bigint();
      launch(
        launcher,
        ["pre-tool-use"],
        {
          tool_name: "Write",
          tool_input: { file_path: "src/x.test.ts" },
          cwd: root,
        },
        root,
      );
      durations.push(Number(process.hrtime.bigint() - started) / 1e6);
    }
    durations.sort((a, b) => a - b);
    expect(durations[2]).toBeLessThan(1500);
    expect(existsSync(DIST)).toBe(true);
  });
});
