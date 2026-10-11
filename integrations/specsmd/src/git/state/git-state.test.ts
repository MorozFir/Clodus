// EN: Tests of story record-git-state (AC-1, AC-2): the `git:` block of the frontmatter of `requirements.md` and
// EN: `bolt.md` is read and written atomically; other keys and comments keep their bytes.
// RU: Тесты истории record-git-state (AC-1, AC-2): блок `git:` во frontmatter `requirements.md` и `bolt.md`
// RU: читается и пишется атомарно; остальные ключи и комментарии сохраняют свои байты.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  listDir,
  makeTempDir,
} from "../../shared/test-helpers.js";
import { readGitBlock, writeGitBlock } from "./git-state.js";

afterEach(cleanupTempDirs);

const REQUIREMENTS = `---
intent: alpha-1a2b3c4d
phase: inception
# EN: keep this comment
status: draft # inline comment

updated: 2026-10-09T12:12:04Z
---

# Requirements: alpha-1a2b3c4d

Body text.
`;

const BOLT_WITH_GIT = `---
id: core-naming-1a2b3c4d
unit: core
# between keys
git:
  provider: git
  branch: feature/demo--construction--core-naming--alpha-1a2b3c4d
  worktree: /w/one
  base_commit: abc123
  integrated_commit: null
status: in-progress
---

# Bolt
`;

function fileWith(text: string, name = "requirements.md"): string {
  const dir = makeTempDir("aidlc-state-");
  const file = join(dir, name);
  writeFileSync(file, text);
  return file;
}

// EN: The text without the `git:` block: the line `git:` and the indented lines that follow it.
// RU: Текст без блока `git:`: строка `git:` и следующие за ней строки с отступом.
function withoutGitBlock(text: string): string {
  const lines = text.split("\n");
  const kept: string[] = [];
  let inside = false;
  for (const line of lines) {
    if (line === "git:") {
      inside = true;
    } else if (inside && /^[ \t]/.test(line)) {
      // EN: still inside the block. RU: все еще внутри блока.
    } else {
      inside = false;
      kept.push(line);
    }
  }
  return kept.join("\n");
}

const REQUIREMENTS_PATCH = {
  topic_branch: "feature/demo",
  base_branch: "dev",
  topic_worktree: "/w/demo",
  inception_branch: "feature/demo--inception--alpha-1a2b3c4d",
  operations_branch: null,
};

describe("readGitBlock", () => {
  it("record-git-state AC-1 a file without a git block reads as undefined (legacy artifact)", async () => {
    const file = fileWith(REQUIREMENTS);
    await expect(readGitBlock(file)).resolves.toBeUndefined();
  });

  it("record-git-state AC-1 the keys of a bolt block are read with null for an empty value", async () => {
    const file = fileWith(BOLT_WITH_GIT, "bolt.md");
    await expect(readGitBlock(file)).resolves.toEqual({
      provider: "git",
      branch: "feature/demo--construction--core-naming--alpha-1a2b3c4d",
      worktree: "/w/one",
      base_commit: "abc123",
      integrated_commit: null,
    });
  });

  it("record-git-state AC-1 a missing file is an error", async () => {
    const file = join(makeTempDir("aidlc-state-"), "absent.md");
    await expect(readGitBlock(file)).rejects.toThrow(/absent\.md/);
  });
});

describe("writeGitBlock", () => {
  it("record-git-state AC-1 the requirements keys are set and read back", async () => {
    const file = fileWith(REQUIREMENTS);
    await writeGitBlock(file, REQUIREMENTS_PATCH);
    await expect(readGitBlock(file)).resolves.toEqual(REQUIREMENTS_PATCH);
  });

  it("record-git-state AC-1 the bolt keys are set and read back", async () => {
    const file = fileWith(
      "---\nid: core-naming-1a2b3c4d\nunit: core\n---\n\n# Bolt\n",
      "bolt.md",
    );
    const patch = {
      provider: "orca",
      branch: "feature/demo--construction--core-naming--alpha-1a2b3c4d",
      worktree: "/w/two",
      base_commit: "def456",
      integrated_commit: null,
    };
    await writeGitBlock(file, patch);
    await expect(readGitBlock(file)).resolves.toEqual(patch);
  });

  it("record-git-state AC-1 a block added to a file keeps the original header and body bytes before it", async () => {
    const file = fileWith(REQUIREMENTS);
    await writeGitBlock(file, REQUIREMENTS_PATCH);
    const after = readFileSync(file, "utf8");
    expect(after).toContain("\ngit:\n");
    expect(withoutGitBlock(after)).toBe(REQUIREMENTS);
  });

  it("record-git-state AC-2 other keys, comments and blank lines keep their bytes when the block is added", async () => {
    const file = fileWith(REQUIREMENTS);
    await writeGitBlock(file, REQUIREMENTS_PATCH);
    const after = readFileSync(file, "utf8");
    for (const line of [
      "intent: alpha-1a2b3c4d",
      "phase: inception",
      "# EN: keep this comment",
      "status: draft # inline comment",
      "updated: 2026-10-09T12:12:04Z",
    ]) {
      expect(after.split("\n")).toContain(line);
    }
    expect(
      after.endsWith("---\n\n# Requirements: alpha-1a2b3c4d\n\nBody text.\n"),
    ).toBe(true);
  });

  it("record-git-state AC-2 an existing block is updated key by key and the other keys of the file keep their bytes", async () => {
    const file = fileWith(BOLT_WITH_GIT, "bolt.md");
    await writeGitBlock(file, {
      integrated_commit: "9f8e7d6c5b4a",
      worktree: "/w/two",
    });
    await expect(readGitBlock(file)).resolves.toEqual({
      provider: "git",
      branch: "feature/demo--construction--core-naming--alpha-1a2b3c4d",
      worktree: "/w/two",
      base_commit: "abc123",
      integrated_commit: "9f8e7d6c5b4a",
    });
    expect(withoutGitBlock(readFileSync(file, "utf8"))).toBe(
      withoutGitBlock(BOLT_WITH_GIT),
    );
  });

  it("record-git-state AC-2 a write keeps an existing block in place between the other keys", async () => {
    const file = fileWith(BOLT_WITH_GIT, "bolt.md");
    await writeGitBlock(file, { integrated_commit: "9f8e7d6c5b4a" });
    const lines = readFileSync(file, "utf8").split("\n");
    expect(lines.indexOf("# between keys")).toBeLessThan(lines.indexOf("git:"));
    expect(lines.indexOf("git:")).toBeLessThan(
      lines.indexOf("status: in-progress"),
    );
  });

  it("record-git-state AC-2 the write is atomic: no temporary file is left next to the target", async () => {
    const file = fileWith(REQUIREMENTS);
    const dir = dirname(file);
    await writeGitBlock(file, REQUIREMENTS_PATCH);
    expect(listDir(dir)).toEqual(["requirements.md"]);
  });

  it("record-git-state AC-2 a file with a broken frontmatter is left unchanged and the write fails", async () => {
    const broken = "---\nintent: [unclosed\n---\n\nBody\n";
    const file = fileWith(broken);
    await expect(writeGitBlock(file, REQUIREMENTS_PATCH)).rejects.toThrow(
      /requirements\.md/,
    );
    expect(readFileSync(file, "utf8")).toBe(broken);
    expect(listDir(dirname(file))).toEqual(["requirements.md"]);
  });

  it("record-git-state AC-1 a missing file is created with a frontmatter that holds only the block", async () => {
    const file = join(makeTempDir("aidlc-state-"), "requirements.md");
    await writeGitBlock(file, REQUIREMENTS_PATCH);
    await expect(readGitBlock(file)).resolves.toEqual(REQUIREMENTS_PATCH);
    expect(readFileSync(file, "utf8").startsWith("---\n")).toBe(true);
  });

  it("record-git-state AC-2 property: any other keys and comments keep their bytes when the git block is written", async () => {
    const word = fc
      .stringMatching(/^[a-z]{1,8}$/)
      .filter((value) => !["null", "true", "false"].includes(value));
    const item = fc.oneof(
      fc.record({
        kind: fc.constant("key" as const),
        value: word,
        inline: fc.option(word, { nil: undefined }),
      }),
      fc.record({ kind: fc.constant("comment" as const), value: word }),
    );
    await fc.assert(
      fc.asyncProperty(
        fc.array(item, { minLength: 1, maxLength: 8 }),
        fc.boolean(),
        word,
        async (items, withBlock, bodyWord) => {
          const lines = items.map((entry, index) => {
            if (entry.kind === "key") {
              return `key${String(index)}: ${entry.value}${entry.inline === undefined ? "" : ` # ${entry.inline}`}`;
            }
            return `# note ${entry.value}`;
          });
          lines.unshift("first: one");
          lines.push("tail: end");
          if (withBlock) {
            lines.push(
              "git:",
              "  topic_branch: feature/old",
              "  base_branch: dev",
            );
          }
          const before = `---\n${lines.join("\n")}\n---\n\n# Title ${bodyWord}\n`;
          const file = fileWith(before);
          await writeGitBlock(file, {
            topic_branch: "feature/new",
            inception_branch: "feature/new--inception--alpha-1a2b3c4d",
            operations_branch: null,
          });
          const after = readFileSync(file, "utf8");
          expect(withoutGitBlock(after)).toBe(withoutGitBlock(before));
          expect(await readGitBlock(file)).toEqual({
            topic_branch: "feature/new",
            ...(withBlock ? { base_branch: "dev" } : {}),
            inception_branch: "feature/new--inception--alpha-1a2b3c4d",
            operations_branch: null,
          });
        },
      ),
      { numRuns: 40, includeErrorInReport: true },
    );
  });
});
