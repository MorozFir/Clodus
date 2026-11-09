import { mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  makeRepo,
  makeTempDir,
} from "../shared/test-helpers.js";
import { preToolUse } from "./pre-tool-use.js";
import {
  AGENT_TYPES,
  BOLT,
  bashTool,
  hookState,
  input,
  link,
  makeEnv,
  makeHookRepo,
  V,
  writeState,
  writeTool,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

async function decide(
  hookInput: Parameters<typeof preToolUse>[0],
): Promise<string> {
  const result = await preToolUse(hookInput, makeEnv());
  return result.kind === "deny" ? `deny: ${result.reason}` : "allow";
}

describe("no active bolt (AC-1, design 9.1.7)", () => {
  it("allows writes and commands in a repository without bolts", async () => {
    const root = makeRepo({});
    expect(await decide(writeTool(root, "src/x.test.ts"))).toBe("allow");
    expect(await decide(bashTool(root, "rm -rf src"))).toBe("allow");
  });

  it("allows unrelated writes and denies control replacement when the bolt is complete or aborted", async () => {
    for (const phase of ["complete", "aborted"] as const) {
      const root = makeHookRepo({ [BOLT]: { phase } });
      expect(await decide(writeTool(root, "src/x.test.ts"))).toBe("allow");
      expect(await decide(writeTool(root, `${V}/state.json`))).toBe("allow");
      const stash = await preToolUse(bashTool(root, "git stash"), makeEnv());
      expect(stash.kind).toBe("deny");
      if (stash.kind === "deny") {
        expect(stash.reason).toMatch(/protected/i);
        expect(stash.reason).toMatch(/control|policy/i);
      }
    }
  });

  it("allows when cwd is missing or not inside a work tree", async () => {
    expect(await decide(writeTool("", "x"))).toBe("allow");
    expect(
      await decide(input({ toolName: "Write", toolInput: { file_path: "a" } })),
    ).toBe("allow");
    expect(
      await decide(writeTool(makeTempDir("aidlc-none-"), "x.test.ts")),
    ).toBe("allow");
  });

  it("allows tools that are not guarded and ignores missing arguments", async () => {
    const root = makeHookRepo({ [BOLT]: { phase: "implementing" } });
    expect(
      await decide(
        input({
          toolName: "Read",
          toolInput: { file_path: "src/x.test.ts" },
          cwd: root,
        }),
      ),
    ).toBe("allow");
    expect(await decide(input({ toolName: "Grep", cwd: root }))).toBe("allow");
    expect(
      await decide(
        input({
          toolName: "mcp__x__write",
          toolInput: { path: "src/x.test.ts" },
          cwd: root,
        }),
      ),
    ).toMatch(/^deny/);
    expect(
      await decide(input({ toolName: "Write", toolInput: {}, cwd: root })),
    ).toBe("allow");
    expect(
      await decide(input({ toolName: "Bash", toolInput: {}, cwd: root })),
    ).toBe("allow");
    expect(await decide(input({ toolName: undefined, cwd: root }))).toBe(
      "allow",
    );
  });
});

describe("write tools with an active bolt", () => {
  it("denies Edit of a test in implementing and names the conflict command (AC-2)", async () => {
    const root = makeHookRepo({ [BOLT]: { phase: "implementing" } });
    const result = await decide(writeTool(root, "src/x.test.ts", {}, "Edit"));
    expect(result).toMatch(/^deny/);
    expect(result).toContain(`aidlc-gate conflict --bolt ${BOLT}`);
  });

  it("denies Write of production code that is not a stub in test-authoring (AC-3)", async () => {
    const root = makeHookRepo({
      [BOLT]: { phase: "test-authoring", stubFiles: ["src/stub.ts"] },
    });
    expect(await decide(writeTool(root, "src/x.ts"))).toMatch(/^deny/);
    expect(await decide(writeTool(root, "src/stub.ts"))).toBe("allow");
    expect(await decide(writeTool(root, "src/x.test.ts"))).toBe("allow");
  });

  it("denies managed files with 'managed by aidlc-gate' (AC-4)", async () => {
    const root = makeHookRepo({ [BOLT]: { phase: "implementing" } });
    for (const file of [
      "state.json",
      "findings.json",
      "test-lock.json",
      "conflicts.json",
      "gates/red-1-1.json",
    ]) {
      expect(await decide(writeTool(root, `${V}/${file}`))).toContain(
        "managed by aidlc-gate",
      );
    }
  });

  it.each([["Edit"], ["Write"], ["MultiEdit"]])(
    "applies the same rules to %s",
    async (tool) => {
      const root = makeHookRepo({ [BOLT]: { phase: "implementing" } });
      expect(await decide(writeTool(root, "src/x.test.ts", {}, tool))).toMatch(
        /^deny/,
      );
      expect(await decide(writeTool(root, "src/x.ts", {}, tool))).toBe("allow");
    },
  );

  it("applies the rules to NotebookEdit through notebook_path", async () => {
    const root = makeHookRepo({
      [BOLT]: {
        phase: "implementing",
        profile: { test_globs: ["**/*.ipynb"] },
      },
    });
    const call = input({
      toolName: "NotebookEdit",
      toolInput: { notebook_path: join(root, "nb/a.ipynb") },
      cwd: root,
    });
    expect(await decide(call)).toMatch(/^deny/);
    expect(
      await decide({
        ...call,
        toolInput: { notebook_path: join(root, "nb/a.py") },
      }),
    ).toBe("allow");
  });

  it("lets a verifier write its own report and nothing else (AC-5)", async () => {
    const root = makeHookRepo({ [BOLT]: { phase: "verifying", round: 1 } });
    const security = { agentId: "a-1", agentType: AGENT_TYPES.security };
    expect(
      await decide(writeTool(root, `${V}/round-1/security.json`, security)),
    ).toBe("allow");
    expect(
      await decide(writeTool(root, `${V}/round-1/functional.json`, security)),
    ).toMatch(/^deny/);
    expect(await decide(writeTool(root, "src/x.ts", security))).toMatch(
      /^deny/,
    );
    expect(await decide(writeTool(root, "docs/readme.md", security))).toMatch(
      /^deny/,
    );
  });

  it("does not guard ordinary files while a bolt is active", async () => {
    const root = makeHookRepo({ [BOLT]: { phase: "verifying", round: 1 } });
    expect(await decide(writeTool(root, "docs/readme.md"))).toBe("allow");
    expect(await decide(writeTool(root, "README.md"))).toBe("allow");
  });
});

describe("worktree resolution (AC-6)", () => {
  it("uses the memory-bank of the work tree of cwd, not of the session directory", async () => {
    const session = makeRepo({});
    const worktree = makeHookRepo({ [BOLT]: { phase: "implementing" } });
    mkdirSync(join(worktree, "pkg"), { recursive: true });
    // EN: the session directory has no bolt: allowed. RU: в каталоге сессии болта нет: разрешено.
    expect(await decide(writeTool(session, "src/x.test.ts"))).toBe("allow");
    // EN: cwd inside the work tree: the rules of that work tree apply. RU: cwd внутри рабочего дерева: действуют его правила.
    expect(
      await decide(writeTool(join(worktree, "pkg"), "../src/x.test.ts")),
    ).toMatch(/^deny/);
    expect(
      await decide(writeTool(worktree, join(worktree, "src/x.test.ts"))),
    ).toMatch(/^deny/);
  });

  it("ignores CLAUDE_PROJECT_DIR", async () => {
    const worktree = makeHookRepo({ [BOLT]: { phase: "implementing" } });
    const session = makeRepo({});
    const previous = process.env["CLAUDE_PROJECT_DIR"];
    process.env["CLAUDE_PROJECT_DIR"] = session;
    try {
      expect(await decide(writeTool(worktree, "src/x.test.ts"))).toMatch(
        /^deny/,
      );
    } finally {
      if (previous === undefined) delete process.env["CLAUDE_PROJECT_DIR"];
      else process.env["CLAUDE_PROJECT_DIR"] = previous;
    }
  });
});

describe("a repository nested in the work tree does not move the root (hook-root-anchoring)", () => {
  function nested(): { root: string; scratch: string } {
    const root = realpathSync(
      makeHookRepo({ [BOLT]: { phase: "implementing" } }),
    );
    const scratch = join(root, "scratch");
    mkdirSync(join(scratch, ".git"), { recursive: true });
    return { root, scratch };
  }

  it("denies a locked test written from the nested repository", async () => {
    const { scratch } = nested();
    expect(await decide(writeTool(scratch, "../src/a.test.ts"))).toMatch(
      /^deny/,
    );
  });

  it("denies a managed state file written from the nested repository", async () => {
    const { scratch } = nested();
    expect(await decide(writeTool(scratch, `../${V}/state.json`))).toMatch(
      /managed by aidlc-gate/,
    );
  });

  it("denies a Bash redirect to a locked test from the nested repository", async () => {
    const { scratch } = nested();
    expect(
      await decide(bashTool(scratch, "echo 1 > ../src/a.test.ts")),
    ).toMatch(/^deny/);
  });

  it("still allows an unguarded file written from the nested repository", async () => {
    const { scratch } = nested();
    expect(await decide(writeTool(scratch, "notes.md"))).toBe("allow");
  });
});

describe("path canonicalization", () => {
  it("denies a '..' path that resolves into a test file", async () => {
    const root = makeHookRepo({ [BOLT]: { phase: "implementing" } });
    expect(await decide(writeTool(root, "docs/../src/x.test.ts"))).toMatch(
      /^deny/,
    );
    expect(await decide(writeTool(root, "./src/./x.test.ts"))).toMatch(/^deny/);
    expect(
      await decide(writeTool(root, `${root}/docs/../src/x.test.ts`)),
    ).toMatch(/^deny/);
  });

  it("denies a write through a symlinked directory and a symlinked file", async () => {
    const root = realpathSync(
      makeHookRepo({ [BOLT]: { phase: "implementing" } }),
    );
    link(root, "docs/innocent", join(root, "src"));
    link(root, "alias.ts", join(root, "src", "x.test.ts"));
    link(root, "state-alias.json", join(root, V, "state.json"));
    expect(await decide(writeTool(root, "docs/innocent/x.test.ts"))).toMatch(
      /^deny/,
    );
    expect(await decide(writeTool(root, "alias.ts"))).toMatch(/^deny/);
    expect(await decide(writeTool(root, "state-alias.json"))).toContain(
      "managed by aidlc-gate",
    );
  });

  it("allows a path outside the work tree even if it looks like a test", async () => {
    const root = makeHookRepo({ [BOLT]: { phase: "implementing" } });
    expect(await decide(writeTool(root, "/tmp/elsewhere/x.test.ts"))).toBe(
      "allow",
    );
  });
});

describe("several active bolts", () => {
  it("applies the most restrictive rule of all of them", async () => {
    const root = makeHookRepo({
      "alpha-bolt": { phase: "implementing" },
      "beta-bolt": { phase: "test-authoring" },
    });
    expect(await decide(writeTool(root, "src/x.test.ts"))).toContain(
      "alpha-bolt",
    );
    expect(await decide(writeTool(root, "src/x.ts"))).toContain("beta-bolt");
    expect(await decide(writeTool(root, "docs/readme.md"))).toBe("allow");
  });

  it("denies a managed file of either bolt", async () => {
    const root = makeHookRepo({
      "alpha-bolt": { phase: "implementing" },
      "beta-bolt": { phase: "implementing" },
    });
    expect(
      await decide(
        writeTool(root, "memory-bank/bolts/beta-bolt/verification/state.json"),
      ),
    ).toContain("managed by aidlc-gate");
  });

  it("ignores a finished bolt next to an active one", async () => {
    const root = makeHookRepo({
      "alpha-bolt": { phase: "complete" },
      "beta-bolt": { phase: "test-authoring" },
    });
    expect(await decide(writeTool(root, "src/x.test.ts"))).toBe("allow");
  });
});

describe("Bash with an active bolt", () => {
  it("denies a write-like command against a test and allows ordinary work (AC-3, AC-5)", async () => {
    const root = makeHookRepo({ [BOLT]: { phase: "implementing" } });
    expect(await decide(bashTool(root, "rm src/x.test.ts"))).toMatch(/^deny/);
    expect(await decide(bashTool(root, "npm run build"))).toBe("allow");
    expect(await decide(bashTool(root, "git diff"))).toBe("allow");
  });

  it("denies the human-only commands inside a role run only", async () => {
    const root = makeHookRepo({ [BOLT]: { phase: "locking" } });
    const command = `aidlc-gate checkpoint --bolt ${BOLT} --name tests --approved-by me`;
    expect(await decide(bashTool(root, command))).toBe("allow");
    expect(
      await decide(
        bashTool(root, command, {
          agentId: "a-1",
          agentType: AGENT_TYPES.implementer,
        }),
      ),
    ).toMatch(/^deny/);
  });

  it("restricts a verifier to the read-only allowlist (AC-4)", async () => {
    const root = makeHookRepo({ [BOLT]: { phase: "verifying", round: 1 } });
    const auditor = { agentId: "a-2", agentType: AGENT_TYPES["edge-case"] };
    expect(await decide(bashTool(root, "npm install", auditor))).toMatch(
      /^deny/,
    );
    expect(await decide(bashTool(root, "git diff", auditor))).toBe("allow");
    expect(
      await decide(bashTool(root, `aidlc-gate status --bolt ${BOLT}`, auditor)),
    ).toBe("allow");
  });

  it("uses the profile test commands of the state for the allowlist", async () => {
    const root = makeHookRepo({
      [BOLT]: {
        phase: "verifying",
        round: 1,
        profile: {
          commands: {
            build: null,
            typecheck: null,
            lint: null,
            test: ["pnpm", "test", "{out}"],
            test_selected: null,
            coverage: null,
            mutation: null,
          },
        },
      },
    });
    const auditor = { agentId: "a-2", agentType: AGENT_TYPES["edge-case"] };
    expect(await decide(bashTool(root, "pnpm test /tmp/o.json", auditor))).toBe(
      "allow",
    );
  });
});

describe("failure policy (design 6.5)", () => {
  it("guards the verification directory when the state is not valid JSON and nothing else", async () => {
    const root = makeHookRepo({});
    const dir = join(
      root,
      "memory-bank",
      "bolts",
      "broken-bolt",
      "verification",
    );
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "state.json"), "{ broken");
    expect(
      await decide(
        writeTool(
          root,
          "memory-bank/bolts/broken-bolt/verification/state.json",
        ),
      ),
    ).toContain("managed by aidlc-gate");
    expect(await decide(writeTool(root, "src/x.test.ts"))).toBe("allow");
    expect(await decide(bashTool(root, "git stash"))).toMatch(/^deny/);
  });

  it("denies write tools and allows commands when an internal error happens with an active bolt", async () => {
    // EN: an unclosed brace makes the glob compiler throw while the rules are evaluated.
    // RU: незакрытая скобка заставляет компилятор шаблонов бросить исключение при вычислении правил.
    const root = makeHookRepo({
      [BOLT]: { phase: "implementing", profile: { test_globs: ["src/{a,b"] } },
    });
    const env = makeEnv();
    const denied = await preToolUse(writeTool(root, "docs/readme.md"), env);
    expect(denied.kind).toBe("deny");
    expect(env.lines.join("")).toMatch(/aidlc-hook/);
    const allowed = await preToolUse(bashTool(root, "npm test"), makeEnv());
    expect(allowed.kind).toBe("allow");
    const read = await preToolUse(
      input({ toolName: "Read", toolInput: { file_path: "a" }, cwd: root }),
      makeEnv(),
    );
    expect(read.kind).toBe("allow");
  });

  it("allows after an internal error when no bolt is active", async () => {
    const root = makeHookRepo({
      [BOLT]: { phase: "complete", profile: { test_globs: ["src/{a,b"] } },
    });
    expect(
      (await preToolUse(writeTool(root, "docs/readme.md"), makeEnv())).kind,
    ).toBe("allow");
  });
});

describe("state is not modified", () => {
  it("leaves state.json byte for byte unchanged", async () => {
    const root = makeHookRepo({ [BOLT]: { phase: "implementing" } });
    const before = JSON.stringify(hookState({ phase: "implementing" }));
    writeState(root, hookState({ phase: "implementing" }));
    await decide(writeTool(root, "src/x.test.ts"));
    await decide(bashTool(root, "rm src/x.test.ts"));
    const after = readFileSync(join(root, V, "state.json"), "utf8");
    expect(JSON.parse(after)).toEqual(JSON.parse(before));
  });
});

describe("local settings guard without an active bolt", () => {
  it("local settings add is denied without an active bolt", async () => {
    const root = makeRepo({});
    for (const command of [
      "git add memory-bank/model-selection.local.yaml",
      "git add -f memory-bank/model-selection.local.yaml",
    ]) {
      const decision = await decide(bashTool(root, command));
      expect(decision).toContain("deny");
      expect(decision).toContain("memory-bank/model-selection.local.yaml");
    }
  });
});

describe("git rules without an active bolt (git-guards wiring)", () => {
  function repoOn(branch: string): string {
    const root = realpathSync(makeRepo({}));
    if (branch !== "main") {
      gitSync(root, "checkout", "-q", "-b", branch);
    }
    return root;
  }

  it("protected-branch-guard AC-1 a commit on dev is denied in a repository without bolts", async () => {
    const root = repoOn("dev");
    expect(await decide(bashTool(root, 'git commit -m "fix stuff"'))).toMatch(
      /^deny: git guard \[protected-branch\]/,
    );
  });

  it("commit-message-guard AC-1 a non-conventional message on a topic branch is denied without a bolt", async () => {
    const root = repoOn("feature/x");
    expect(await decide(bashTool(root, 'git commit -m "fix stuff"'))).toMatch(
      /^deny: git guard \[commit-message\]/,
    );
    expect(await decide(bashTool(root, 'git commit -m "docs(x): y"'))).toBe(
      "allow",
    );
  });

  it("human-only-publish-guard AC-2 git push is denied for the main session without a bolt", async () => {
    const root = repoOn("feature/x");
    expect(await decide(bashTool(root, "git push origin feature/x"))).toContain(
      "! git push origin feature/x",
    );
  });

  it("human-only-publish-guard AC-1 git push is denied for a role run without a bolt", async () => {
    const root = repoOn("feature/x");
    expect(
      await decide(
        bashTool(root, "git push origin feature/x", { agentId: "a-1" }),
      ),
    ).toMatch(/^deny: git guard \[human-only\]/);
  });

  it("protected-branch-guard AC-1 the git rules also apply after the bolt is complete", async () => {
    const root = repoOn("dev");
    writeState(root, hookState({ phase: "complete" }));
    expect(await decide(bashTool(root, 'git commit -m "docs(x): y"'))).toMatch(
      /^deny: git guard \[protected-branch\]/,
    );
  });

  it("protected-branch-guard AC-1 the git rules also apply with an active bolt", async () => {
    const root = repoOn("dev");
    writeState(root, hookState({ phase: "implementing" }));
    expect(await decide(bashTool(root, 'git commit -m "docs(x): y"'))).toMatch(
      /^deny: git guard \[protected-branch\]/,
    );
  });

  it("protected-branch-guard AC-4 regression: commands that are not git rules stay allowed without a bolt", async () => {
    const root = repoOn("dev");
    for (const command of [
      "ls -la",
      "rm -rf src",
      "git status",
      "aidlc-git integrate --bolt some-bolt-87d7fac1",
    ]) {
      expect(await decide(bashTool(root, command))).toBe("allow");
    }
    const stash = await preToolUse(bashTool(root, "git stash"), makeEnv());
    expect(stash.kind).toBe("deny");
    if (stash.kind === "deny") {
      expect(stash.reason).toMatch(/protected/i);
      expect(stash.reason).toMatch(/control|policy/i);
    }
  });

  it("protected-branch-guard AC-4 regression: write tools stay allowed without a bolt on a protected branch", async () => {
    const root = repoOn("dev");
    expect(await decide(writeTool(root, "src/x.test.ts"))).toBe("allow");
    expect(await decide(writeTool(root, `${V}/state.json`))).toBe("allow");
  });

  it("protected-branch-guard AC-1 regression: a Bash call without a command string stays allowed", async () => {
    const root = repoOn("dev");
    expect(
      await decide(input({ toolName: "Bash", toolInput: {}, cwd: root })),
    ).toBe("allow");
  });
});
