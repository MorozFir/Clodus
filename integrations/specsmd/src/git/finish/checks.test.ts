// EN: Tests of the pure checks of `intent finish` (finish-intent-gate AC-3, AC-4, EC-1, EC-6): the docs mirror and the
// EN: scan of added lines for forbidden patterns; the checks that read the repository are tested through the command.
// RU: Тесты чистых проверок `intent finish` (finish-intent-gate AC-3, AC-4, EC-1, EC-6): зеркало документации и поиск
// RU: запрещенных шаблонов в добавленных строках; проверки, читающие репозиторий, проверяются через команду.
import fc from "fast-check";
import { assertProperty } from "../test-helpers.js";
import { describe, expect, it } from "vitest";
import type { Change, ChangeKind } from "../messages/changes.js";
import {
  ALLOWED_PATHS,
  checkDocsMirror,
  scanForbiddenPatterns,
} from "./checks.js";

const change = (path: string, kind: ChangeKind = "A"): Change => ({
  kind,
  path,
});

const paths = (failures: readonly { path?: string }[]): string[] =>
  failures.map((failure) => failure.path ?? "").sort();

describe("checkDocsMirror", () => {
  it("finish-intent-gate AC-3 a file in docs/en without the same name in docs/ru is reported by name", () => {
    const failures = checkDocsMirror([change("docs/en/guide.md")]);
    expect(failures).toHaveLength(1);
    expect(failures[0]).toMatchObject({
      check: "docs",
      path: "docs/en/guide.md",
    });
    expect(failures[0]?.message).toContain("docs/en/guide.md");
    expect(failures[0]?.message).toContain("docs/ru/guide.md");
  });

  it("finish-intent-gate AC-3 a file in docs/ru without the same name in docs/en is reported by name", () => {
    const failures = checkDocsMirror([change("docs/ru/guide.md")]);
    expect(failures).toHaveLength(1);
    expect(failures[0]).toMatchObject({
      check: "docs",
      path: "docs/ru/guide.md",
    });
    expect(failures[0]?.message).toContain("docs/en/guide.md");
  });

  it("finish-intent-gate AC-3 a pair changed in both languages is not reported", () => {
    expect(
      checkDocsMirror([
        change("docs/en/a/b.md", "M"),
        change("docs/ru/a/b.md", "A"),
      ]),
    ).toEqual([]);
  });

  it("finish-intent-gate EC-6 README.md without README.ru.md and the reverse are reported like docs files", () => {
    expect(paths(checkDocsMirror([change("README.md", "M")]))).toEqual([
      "README.md",
    ]);
    expect(paths(checkDocsMirror([change("README.ru.md", "M")]))).toEqual([
      "README.ru.md",
    ]);
    expect(
      checkDocsMirror([change("README.md", "M"), change("README.ru.md", "M")]),
    ).toEqual([]);
  });

  it("finish-intent-gate EC-6 a docs file deleted in one language and kept in the other is reported", () => {
    expect(paths(checkDocsMirror([change("docs/ru/old.md", "D")]))).toEqual([
      "docs/ru/old.md",
    ]);
  });

  it("finish-intent-gate EC-6 other paths are not part of the mirror", () => {
    expect(
      checkDocsMirror([
        change("docs/other/x.md"),
        change("src/docs/en/x.md"),
        change("integrations/x/README.md"),
        change("README.md.bak"),
      ]),
    ).toEqual([]);
  });

  it("finish-intent-gate AC-3 property: exactly the changed docs and README paths whose counterpart is not changed are reported", async () => {
    const names = ["a.md", "b/c.md", "d.md", "README.md"];
    const pool = [
      ...names.map((name) => `docs/en/${name}`),
      ...names.map((name) => `docs/ru/${name}`),
      "README.md",
      "README.ru.md",
      "docs/other/x.md",
      "src/a.ts",
      "README.md.bak",
    ];
    const counterpart = (path: string): string | undefined => {
      if (path.startsWith("docs/en/")) {
        return `docs/ru/${path.slice("docs/en/".length)}`;
      }
      if (path.startsWith("docs/ru/")) {
        return `docs/en/${path.slice("docs/ru/".length)}`;
      }
      if (path === "README.md") {
        return "README.ru.md";
      }
      return path === "README.ru.md" ? "README.md" : undefined;
    };
    await assertProperty(
      fc.property(
        fc.subarray(pool),
        fc.array(fc.constantFrom<ChangeKind>("A", "M", "D"), {
          minLength: pool.length,
          maxLength: pool.length,
        }),
        (selected, kinds) => {
          const changes = selected.map((path, index) =>
            change(path, kinds[index] ?? "M"),
          );
          const expected = selected
            .filter((path) => {
              const other = counterpart(path);
              return other !== undefined && !selected.includes(other);
            })
            .sort();
          const failures = checkDocsMirror(changes);
          expect(paths(failures)).toEqual(expected);
          expect(failures.every((failure) => failure.check === "docs")).toBe(
            true,
          );
        },
      ),
      { numRuns: 150 },
    );
  });
});

// EN: `git diff -U0` text of a new file with `lines`.
// RU: Текст `git diff -U0` нового файла со строками `lines`.
function addedFile(path: string, lines: readonly string[]): string {
  return [
    `diff --git a/${path} b/${path}`,
    "new file mode 100644",
    "index 0000000..1111111",
    "--- /dev/null",
    `+++ b/${path}`,
    `@@ -0,0 +1,${String(lines.length)} @@`,
    ...lines.map((line) => `+${line}`),
    "",
  ].join("\n");
}

const PATTERNS = ["Co-[Aa]uthored-[Bb]y:", "[Gg]enerated (with|by)"];

describe("ALLOWED_PATHS", () => {
  it("finish-intent-gate EC-1 the fixed list is the agent directories, memory-bank and the two instruction files", () => {
    expect([...ALLOWED_PATHS].sort()).toEqual(
      [
        ".claude/",
        ".specsmd/",
        "memory-bank/",
        "CLAUDE.md",
        "CLAUDE.local.md",
      ].sort(),
    );
  });
});

describe("scanForbiddenPatterns", () => {
  it("finish-intent-gate AC-4 a matching added line is reported with file, line and pattern", () => {
    const failures = scanForbiddenPatterns(
      addedFile("src/a.ts", ["ok", "ok", "// Generated by a tool", "ok"]),
      PATTERNS,
    );
    expect(failures).toHaveLength(1);
    expect(failures[0]).toMatchObject({
      check: "pattern",
      path: "src/a.ts",
      line: 3,
      pattern: "[Gg]enerated (with|by)",
    });
  });

  it("finish-intent-gate EC-1 the reported line is the line number in the new file of a modified file", () => {
    const diff = [
      "diff --git a/src/b.ts b/src/b.ts",
      "index 1111111..2222222 100644",
      "--- a/src/b.ts",
      "+++ b/src/b.ts",
      "@@ -6,2 +6,1 @@",
      "-old line six",
      "-old line seven",
      "+Co-Authored-By: someone",
      "@@ -20,0 +20,2 @@",
      "+fine",
      "+also Generated with a tool",
      "",
    ].join("\n");
    const failures = scanForbiddenPatterns(diff, PATTERNS);
    expect(
      failures.map((failure) => [failure.path, failure.line, failure.pattern]),
    ).toEqual([
      ["src/b.ts", 6, "Co-[Aa]uthored-[Bb]y:"],
      ["src/b.ts", 21, "[Gg]enerated (with|by)"],
    ]);
  });

  it("finish-intent-gate EC-1 removed lines and the file headers are not scanned", () => {
    const diff = [
      "diff --git a/src/c.ts b/src/c.ts",
      "index 1111111..2222222 100644",
      "--- a/src/c.ts",
      "+++ b/src/c.ts",
      "@@ -3,1 +3,1 @@",
      "-// Generated by a tool",
      "+// clean",
      "",
    ].join("\n");
    expect(scanForbiddenPatterns(diff, PATTERNS)).toEqual([]);
  });

  it("finish-intent-gate EC-1 a binary file produces no failure", () => {
    const diff = [
      "diff --git a/img.bin b/img.bin",
      "new file mode 100644",
      "index 0000000..1111111",
      "Binary files /dev/null and b/img.bin differ",
      "",
    ].join("\n");
    expect(scanForbiddenPatterns(diff, PATTERNS)).toEqual([]);
  });

  it.each([
    { label: "a file below .claude/", path: ".claude/agents/a.md" },
    { label: "a file below .specsmd/", path: ".specsmd/aidlc/x.md" },
    { label: "a file below memory-bank/", path: "memory-bank/bolts/b/bolt.md" },
    { label: "CLAUDE.md", path: "CLAUDE.md" },
    { label: "CLAUDE.local.md", path: "CLAUDE.local.md" },
  ])(
    "finish-intent-gate AC-4 $label is allowed and is not scanned",
    ({ path }) => {
      expect(
        scanForbiddenPatterns(
          addedFile(path, ["Generated by an agent"]),
          PATTERNS,
        ),
      ).toEqual([]);
    },
  );

  it.each([
    { label: "a nested .claude directory", path: "src/.claude/a.md" },
    { label: "a nested memory-bank directory", path: "docs/memory-bank/x.md" },
    { label: "a nested CLAUDE.md", path: "docs/CLAUDE.md" },
    {
      label: "a directory that only starts with .claude",
      path: ".claudex/a.md",
    },
    { label: "a file that only starts with CLAUDE.md", path: "CLAUDE.md.bak" },
  ])(
    "finish-intent-gate AC-4 $label is not allowed and is scanned",
    ({ path }) => {
      const failures = scanForbiddenPatterns(
        addedFile(path, ["Generated by an agent"]),
        PATTERNS,
      );
      expect(failures).toHaveLength(1);
      expect(failures[0]).toMatchObject({ check: "pattern", path, line: 1 });
    },
  );

  it("finish-intent-gate AC-4 every file and every pattern of the diff is reported", () => {
    const diff = [
      addedFile("src/a.ts", ["Co-Authored-By: x"]),
      addedFile("src/b.ts", ["fine", "Generated with y"]),
    ].join("");
    const failures = scanForbiddenPatterns(diff, PATTERNS);
    expect(
      failures.map(
        (failure) => `${failure.path ?? ""}:${String(failure.line)}`,
      ),
    ).toEqual(["src/a.ts:1", "src/b.ts:2"]);
  });

  it("finish-intent-gate AC-4 property: an added line that matches a pattern outside the allowed paths is reported with its path, line and pattern", async () => {
    const allowed = [
      ".claude/a.md",
      ".specsmd/b.md",
      "memory-bank/c/d.md",
      "CLAUDE.md",
      "CLAUDE.local.md",
    ];
    const open = ["src/a.ts", "docs/en/x.md", "lib/deep/y.ts", "z.txt"];
    const plain = fc.constantFrom("alpha", "beta gamma", "x = 1;", "");
    const hit = fc.constantFrom("TODO fix", "see FIXME-12 here", "TODO");
    const lineKind = fc.record({ hit: fc.boolean(), plain, matching: hit });
    await assertProperty(
      fc.property(
        fc.uniqueArray(fc.constantFrom(...open, ...allowed), {
          minLength: 1,
          maxLength: 5,
        }),
        fc.array(lineKind, { minLength: 1, maxLength: 8 }),
        (files, shape) => {
          const patterns = ["TODO", "FIXME-\\d+"];
          const texts = shape.map((item) =>
            item.hit ? item.matching : item.plain,
          );
          const diff = files.map((path) => addedFile(path, texts)).join("");
          const expected: string[] = [];
          for (const path of files) {
            if (allowed.includes(path)) {
              continue;
            }
            texts.forEach((text, index) => {
              for (const pattern of patterns) {
                if (new RegExp(pattern).test(text)) {
                  expected.push(`${path}:${String(index + 1)}:${pattern}`);
                }
              }
            });
          }
          const actual = scanForbiddenPatterns(diff, patterns).map(
            (failure) =>
              `${failure.path ?? ""}:${String(failure.line)}:${failure.pattern ?? ""}`,
          );
          expect(actual.sort()).toEqual(expected.sort());
        },
      ),
      { numRuns: 120 },
    );
  });
});
