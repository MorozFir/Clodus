// EN: Tests of the diff readers of the message templates (render-message-templates AC-1, AC-6): the staged diff below the
// EN: stage paths and the diff of a work branch against its topic branch on temporary repositories with real git.
// RU: Тесты чтения diff для шаблонов сообщений (render-message-templates AC-1, AC-6): индекс в путях стадии и diff
// RU: рабочей ветки относительно ветки topic во временных репозиториях с настоящим git.
import { symlinkSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  makeRepo,
  writeFiles,
} from "../../shared/test-helpers.js";
import { recordingGit } from "../worktree/test-helpers.js";
import { branchChanges, stagedChanges } from "./diff.js";
import { renderIntegrationMessage } from "./templates.js";

afterEach(cleanupTempDirs);

// EN: Pairs of kind and path of the `-z` output, parsed independently of the code under test.
// RU: Пары вида и пути вывода с `-z`, разобранные независимо от проверяемого кода.
function pairsOf(output: string): { kind: string; path: string }[] {
  const parts = output.split("\0").filter((part) => part !== "");
  const pairs: { kind: string; path: string }[] = [];
  for (let index = 0; index < parts.length; index += 2) {
    pairs.push({ kind: parts[index] ?? "", path: parts[index + 1] ?? "" });
  }
  return pairs;
}

describe("stagedChanges", () => {
  it("render-message-templates AC-1 the staged diff below the pathspecs lists added, modified, deleted and type-changed paths with --no-renames", async () => {
    const repo = makeRepo({
      "memory-bank/bolts/b/old.md": "old\n",
      "memory-bank/bolts/b/mod.md": "one\n",
      "memory-bank/bolts/b/link.md": "file\n",
      "memory-bank/bolts/b/moved.md": "same content of the moved file\n",
      "elsewhere/x.txt": "x\n",
    });
    gitSync(repo, "rm", "-q", "memory-bank/bolts/b/old.md");
    writeFiles(repo, {
      "memory-bank/bolts/b/new file.md": "new\n",
      "memory-bank/bolts/b/mod.md": "two\n",
      "memory-bank/bolts/b/moved-to.md": "same content of the moved file\n",
      "elsewhere/x.txt": "changed\n",
    });
    gitSync(repo, "rm", "-q", "memory-bank/bolts/b/moved.md");
    gitSync(repo, "rm", "-q", "-f", "memory-bank/bolts/b/link.md");
    symlinkSync("mod.md", join(repo, "memory-bank/bolts/b/link.md"));
    gitSync(repo, "add", "-A");
    const { run, calls } = recordingGit();
    const changes = await stagedChanges(run, repo, ["memory-bank/bolts/b"]);
    expect(calls[0]).toEqual([
      "diff",
      "--cached",
      "--name-status",
      "-z",
      "--no-renames",
      "--",
      "memory-bank/bolts/b",
    ]);
    expect(changes).toEqual([
      { kind: "T", path: "memory-bank/bolts/b/link.md" },
      { kind: "M", path: "memory-bank/bolts/b/mod.md" },
      { kind: "A", path: "memory-bank/bolts/b/moved-to.md" },
      { kind: "D", path: "memory-bank/bolts/b/moved.md" },
      { kind: "A", path: "memory-bank/bolts/b/new file.md" },
      { kind: "D", path: "memory-bank/bolts/b/old.md" },
    ]);
  });

  it("render-message-templates AC-1 a staged path outside the pathspecs is not listed", async () => {
    const repo = makeRepo({ "inside/a.txt": "a\n", "outside/b.txt": "b\n" });
    writeFiles(repo, { "inside/a.txt": "a2\n", "outside/b.txt": "b2\n" });
    gitSync(repo, "add", "-A");
    const { run } = recordingGit();
    expect(await stagedChanges(run, repo, ["inside"])).toEqual([
      { kind: "M", path: "inside/a.txt" },
    ]);
  });

  it("render-message-templates AC-1 a path with a newline is returned byte for byte", async () => {
    const repo = makeRepo();
    writeFiles(repo, { "dir/line\nbreak.txt": "x\n" });
    gitSync(repo, "add", "-A");
    const { run } = recordingGit();
    expect(await stagedChanges(run, repo, ["dir"])).toEqual([
      { kind: "A", path: "dir/line\nbreak.txt" },
    ]);
  });
});

describe("branchChanges", () => {
  function branchRepo(): string {
    const repo = makeRepo({
      "shared/base.txt": "base\n",
      "docs/en/keep.md": "keep\n",
    });
    gitSync(repo, "branch", "topic");
    gitSync(repo, "checkout", "-q", "-b", "work");
    writeFiles(repo, {
      "docs/en/new.md": "new\n",
      "src/with space.ts": "x\n",
      "shared/base.txt": "changed on work\n",
    });
    gitSync(repo, "add", "-A");
    gitSync(repo, "commit", "-q", "-m", "work change");
    gitSync(repo, "checkout", "-q", "topic");
    writeFiles(repo, { "topic-only.txt": "topic\n" });
    gitSync(repo, "add", "-A");
    gitSync(repo, "commit", "-q", "-m", "topic change");
    return repo;
  }

  it("render-message-templates AC-6 the changes are those of git diff --name-status topic...branch, without the changes made on the topic since the merge base", async () => {
    const repo = branchRepo();
    const { run, calls } = recordingGit();
    const changes = await branchChanges(run, repo, "topic", "work");
    expect(calls[0]?.slice(0, 4)).toEqual([
      "diff",
      "--name-status",
      "-z",
      "--no-renames",
    ]);
    expect(calls[0]?.at(-1)).toBe("topic...work");
    const raw = gitSync(
      repo,
      "diff",
      "--name-status",
      "-z",
      "--no-renames",
      "topic...work",
    );
    expect(changes).toEqual(pairsOf(raw));
    expect(changes.map((item) => item.path)).toEqual([
      "docs/en/new.md",
      "shared/base.txt",
      "src/with space.ts",
    ]);
  });

  it("render-message-templates AC-6 the body of the integration message lists exactly the paths of the diff", async () => {
    const repo = branchRepo();
    const { run } = recordingGit();
    const changes = await branchChanges(run, repo, "topic", "work");
    const text = renderIntegrationMessage({
      intent: "alpha-1a2b3c4d",
      target: { kind: "bolt", id: "core-work-1a2b3c4d" },
      topic: "topic",
      branch: "work",
      changes,
    });
    const expected = pairsOf(
      gitSync(
        repo,
        "diff",
        "--name-status",
        "-z",
        "--no-renames",
        "topic...work",
      ),
    ).map((item) => `  ${item.kind} ${item.path}`);
    const entries = text.split("\n").filter((line) => line.startsWith("  "));
    expect(entries.sort()).toEqual(expected.sort());
    expect(text).not.toContain("topic-only.txt");
  });

  it("render-message-templates AC-6 an unknown branch is reported with its name", async () => {
    const repo = branchRepo();
    const { run } = recordingGit();
    await expect(
      branchChanges(run, repo, "topic", "ghost-branch"),
    ).rejects.toThrow(/ghost-branch/);
  });

  it("render-message-templates AC-6 identical branches give an empty list", async () => {
    const repo = branchRepo();
    gitSync(repo, "branch", "same", "topic");
    const { run } = recordingGit();
    const changes = await branchChanges(run, repo, "topic", "same");
    expect(changes).toEqual([]);
    expect(Array.isArray(changes)).toBe(true);
  });
});
