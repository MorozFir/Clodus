// EN: Story check-config-protected (AC-1, AC-2): classification and coverage of check configuration paths and the
// EN: denial of their writes by worker-marked runs in the `PreToolUse` hook.
// RU: История check-config-protected (AC-1, AC-2): классификация и покрытие путей конфигурации проверок и запрет их
// RU: записи запусками с маркером рабочего в хуке `PreToolUse`.
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../shared/test-helpers.js";
import {
  isCheckConfigPath,
  uncoveredCheckConfigs,
} from "./path-rules-config.js";
import { preToolUse } from "./pre-tool-use.js";
import {
  AGENT_TYPES,
  BOLT,
  bashTool,
  makeEnv,
  makeHookRepo,
  writeTool,
} from "./test-helpers.js";
import type { HookDecision, HookInput } from "./types.js";

afterEach(cleanupTempDirs);

const WORKER = { AIDLC_ROLE: "worker" };

function repoOwning(owned: readonly string[]): string {
  const entries = owned.map((entry) => `  - "${entry}"`).join("\n");
  return makeHookRepo(
    { [BOLT]: {} },
    {
      [`memory-bank/bolts/${BOLT}/bolt.md`]: `---\nid: ${BOLT}\nowned_paths:\n${entries}\n---\n\n# Bolt\n`,
    },
  );
}

function decide(
  call: HookInput,
  vars: Readonly<Record<string, string>> = WORKER,
): Promise<HookDecision> {
  return preToolUse(call, { ...makeEnv(), vars });
}

const writeOf = (
  root: string,
  path: string,
  tool = "Write",
  overrides: Partial<HookInput> = {},
): HookInput => writeTool(root, join(root, path), overrides, tool);

describe("check configuration paths", () => {
  it("AC-1 recognises linter and type-check configuration at any depth", () => {
    const paths = [
      ".golangci.yml",
      "a/b/.golangci.yaml",
      ".golangci.toml",
      ".golangci.json",
      ...["js", "mjs", "cjs", "ts", "mts", "cts"].map(
        (ext) => `web/eslint.config.${ext}`,
      ),
      ".eslintrc",
      ...["js", "cjs", "json", "yml", "yaml"].map((ext) => `.eslintrc.${ext}`),
      "tsconfig.json",
      "integrations/specsmd/tsconfig.build.json",
    ];
    expect(paths.filter((path) => !isCheckConfigPath(path))).toEqual([]);
  });

  it("AC-1 leaves other files, including vitest configuration, unclassified", () => {
    const paths = [
      "golangci.yml",
      ".golangci.yml.bak",
      "eslint.config.json",
      "src/eslint.config.test.md",
      "my-tsconfig.json",
      "tsconfig.json/readme.md",
      "vitest.config.ts",
      "package.json",
    ];
    expect(paths.filter((path) => isCheckConfigPath(path))).toEqual([]);
  });

  it("AC-2 an owned entry covers a path by glob, by file name or by directory, and the rest keeps its order", () => {
    const paths = [
      "z/tsconfig.json",
      "glob/x/tsconfig.json",
      "named/.golangci.yml",
      "dir/sub/.eslintrc",
      "src/code.ts",
      "directory/tsconfig.json",
      "a/.eslintrc",
    ];
    expect(
      uncoveredCheckConfigs(paths, ["glob/**", "named/.golangci.yml", "dir"]),
    ).toEqual(["z/tsconfig.json", "directory/tsconfig.json", "a/.eslintrc"]);
  });
});

describe("hook: check configuration writes of marked runs", () => {
  it.each([
    ["Write", ".golangci.yml"],
    ["Edit", "web/eslint.config.mjs"],
    ["MultiEdit", "tsconfig.build.json"],
  ])("AC-1 denies %s of %s outside owned_paths", async (tool, path) => {
    const root = repoOwning(["src/**"]);
    const decision = await decide(writeOf(root, path, tool));
    expect(decision.kind).toBe("deny");
    expect(decision.kind === "deny" ? decision.reason : "").toContain(path);
  });

  it.each([
    "echo '{}' > tsconfig.json",
    "echo x >> .golangci.yml",
    "echo '{}' | tee web/.eslintrc.json",
  ])("AC-1 denies the Bash write `%s`", async (command) => {
    const root = repoOwning(["src/**"]);
    expect((await decide(bashTool(root, command))).kind).toBe("deny");
  });

  it("AC-1 denies the write of a role subagent", async () => {
    const root = repoOwning(["src/**"]);
    const call = writeOf(root, "tsconfig.json", "Write", {
      agentId: "a-1",
      agentType: AGENT_TYPES.implementer,
    });
    expect((await decide(call, {})).kind).toBe("deny");
  });

  it("AC-1 denies the write when no bolt can be determined", async () => {
    const root = makeHookRepo({});
    const decision = await decide(writeOf(root, "tsconfig.json"));
    expect(decision.kind).toBe("deny");
  });

  it("AC-2 passes native and Bash writes of an owned file and denies an unowned one", async () => {
    const root = repoOwning(["tsconfig.json", "web"]);
    for (const call of [
      writeOf(root, "tsconfig.json"),
      writeOf(root, "web/.eslintrc.json", "Edit"),
      bashTool(root, "echo '{}' > tsconfig.json"),
      bashTool(root, "echo '{}' | tee web/tsconfig.json"),
    ]) {
      expect((await decide(call)).kind).toBe("allow");
    }
    expect((await decide(writeOf(root, ".golangci.yml"))).kind).toBe("deny");
  });

  it("AC-2 leaves the session without a worker marker unaffected", async () => {
    const root = repoOwning(["src/**"]);
    const call = writeOf(root, "tsconfig.json");
    expect((await decide(call, {})).kind).toBe("allow");
    expect((await decide(call)).kind).toBe("deny");
  });

  it("AC-1 AC-2 property: a marked write is denied exactly when it is check configuration that no owned entry covers", async () => {
    const root = repoOwning(["pkg/**", "web/tsconfig.json", "tools"]);
    const config = [".golangci.yml", "eslint.config.js", "tsconfig.json"];
    const dirs = ["", "pkg/", "pkg/a/", "web/", "tools/", "toolsx/"];
    const names = [...config, "notes.md", "settings.yml"];
    const mismatches: string[] = [];
    for (const dir of dirs) {
      for (const name of names) {
        const path = `${dir}${name}`;
        const covered =
          dir.startsWith("pkg/") ||
          dir === "tools/" ||
          path === "web/tsconfig.json";
        const expected = config.includes(name) && !covered ? "deny" : "allow";
        const { kind } = await decide(writeOf(root, path));
        if (kind !== expected) {
          mismatches.push(`${path}: ${kind}, expected ${expected}`);
        }
      }
    }
    expect(mismatches).toEqual([]);
  });
});
