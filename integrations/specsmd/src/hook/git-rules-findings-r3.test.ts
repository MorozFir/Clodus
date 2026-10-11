// EN: Repro tests of the review findings of round 3 for the git rules of the Bash guard (FR-16). Every test runs
// EN: `checkGit` against a real temporary repository.
// RU: Тесты-воспроизведения замечаний ревью раунда 3 к правилам git защиты Bash (FR-16). Каждый тест запускает
// RU: `checkGit` на реальном временном репозитории.
import { realpathSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  makeRepo,
  makeTempDir,
} from "../shared/test-helpers.js";
import { checkGit } from "./git-rules.js";
import type { Caller } from "./path-rules.js";

afterEach(cleanupTempDirs);

const MAIN_SESSION: Caller = { agentId: undefined, role: null };
const WORKER: Caller = { agentId: "a-1", role: null };

interface Project {
  readonly root: string;
}

// EN: A repository on `branch` with local branches `main` and `dev` and a bare local remote `origin`.
// RU: Репозиторий на ветке `branch` с локальными ветками `main` и `dev` и локальным bare-remote `origin`.
function makeProject(
  branch = "feature/x",
  files: Record<string, string> = {},
): Project {
  const root = realpathSync(makeRepo(files));
  const remote = makeTempDir("aidlc-remote-");
  gitSync(remote, "init", "-q", "--bare", "-b", "main");
  gitSync(root, "remote", "add", "origin", remote);
  gitSync(root, "push", "-q", "origin", "main");
  gitSync(root, "branch", "dev");
  if (branch !== "main") {
    gitSync(
      root,
      "checkout",
      "-q",
      ...(branch === "dev" ? [] : ["-b"]),
      branch,
    );
  }
  return { root: realpathSync(root) };
}

async function decide(
  project: Project,
  command: string,
  caller: Caller = MAIN_SESSION,
): Promise<string> {
  const result = await checkGit(command, {
    root: project.root,
    cwd: project.root,
    caller,
  });
  return result.kind === "allow" ? "allow" : `deny: ${result.reason}`;
}

function summary(decision: string): string {
  if (decision === "allow") {
    return "allow";
  }
  const match = /^deny: git guard \[([a-z-]+)\]:/.exec(decision);
  return match === null ? "deny?" : (match[1] ?? "deny?");
}

const VALID_FILE = "docs(x): y\n\n- M a.md\n";

describe("findings r3: global options with a value (human-only-publish-guard AC-1)", () => {
  it("f-c299f2cac7b2 --shallow-file with a value does not hide a force push to a protected ref", async () => {
    const project = makeProject("feature/x");
    expect(
      summary(
        await decide(project, "git --shallow-file x push --force origin main"),
      ),
    ).toBe("protected-branch");
  });

  it("f-c299f2cac7b2 --exec-path with a separate value does not hide a publish command", async () => {
    const project = makeProject("feature/x");
    expect(
      summary(
        await decide(
          project,
          "git --exec-path x push origin feature/x",
          WORKER,
        ),
      ),
    ).toBe("unresolvable");
  });

  it("f-c299f2cac7b2 an unknown global option form with a value is denied for a guarded invocation", async () => {
    const project = makeProject("feature/x");
    const decision = await decide(
      project,
      "git --frobnicate x push origin feature/x",
      WORKER,
    );
    expect(decision).toMatch(/^deny: /);
  });

  it("f-c299f2cac7b2 an unknown global option form does not let a bad commit message through", async () => {
    const project = makeProject("feature/x");
    const decision = await decide(
      project,
      'git --frobnicate x commit -m "fix stuff"',
    );
    expect(decision).toMatch(/^deny: /);
  });
});

describe("findings r3: -F file after an unrelated earlier command (commit-message-guard AC-4)", () => {
  it("f-9788bbfaaa1d a valid -F file after echo in the same line is allowed", async () => {
    const project = makeProject("feature/x", { "msg.txt": VALID_FILE });
    expect(await decide(project, "echo hi && git commit -F msg.txt")).toBe(
      "allow",
    );
  });

  it("f-9788bbfaaa1d a valid -F file after ls; in the same line is allowed", async () => {
    const project = makeProject("feature/x", { "msg.txt": VALID_FILE });
    expect(await decide(project, "ls; git commit -F msg.txt")).toBe("allow");
  });

  it("f-9788bbfaaa1d a valid -F file after a pipeline with 2>&1 is allowed", async () => {
    const project = makeProject("feature/x", { "msg.txt": VALID_FILE });
    expect(
      await decide(project, "git status 2>&1 | head; git commit -F msg.txt"),
    ).toBe("allow");
  });

  it("f-9788bbfaaa1d descriptor duplication 2>&1 alone is not a file write", async () => {
    const project = makeProject("feature/x", { "msg.txt": VALID_FILE });
    expect(
      await decide(project, "git status 2>&1; git commit -F msg.txt"),
    ).toBe("allow");
  });

  it("f-9788bbfaaa1d an earlier write to the named file is still denied", async () => {
    const project = makeProject("feature/x", { "msg.txt": VALID_FILE });
    const commands = [
      "echo 'fix stuff' > msg.txt && git commit -F msg.txt",
      "cat other.txt > msg.txt; git commit -F msg.txt",
      "cp other.txt msg.txt && git commit -F msg.txt",
      "mv other.txt msg.txt && git commit -F msg.txt",
      "echo x | tee msg.txt && git commit -F msg.txt",
      "sed -i 's/docs/fix/' msg.txt && git commit -F msg.txt",
    ];
    for (const command of commands) {
      expect(await decide(project, command)).toMatch(/^deny: /);
    }
  });
});
