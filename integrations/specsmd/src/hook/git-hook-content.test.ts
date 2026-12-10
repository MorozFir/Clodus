import { spawnSync } from "node:child_process";
import { symlinkSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  gitTestEnv,
  makeExecutable,
  makeRepo,
  makeTempDir,
  PACKAGE_ROOT,
  writeFiles,
} from "../shared/test-helpers.js";

import { runGitHook } from "./git-hook.js";
import {
  hasPersonalPath,
  isPersonalPathScoped,
} from "./scans/personal-paths.js";
import { findInvisible, isUnicodeScoped } from "./scans/unicode.js";

afterEach(cleanupTempDirs);

function isolatedPath(): string {
  const bin = makeTempDir("content-bin-");
  const git = spawnSync("which", ["git"], { encoding: "utf8" });
  expect(git.status).toBe(0);
  symlinkSync(git.stdout.trim(), join(bin, "git"));
  symlinkSync(process.execPath, join(bin, "node"));
  return bin;
}

function project(files: Record<string, string> = {}): string {
  const repo = makeRepo(files);
  gitSync(repo, "checkout", "-q", "-b", "feature/scans");
  const module = pathToFileURL(
    join(PACKAGE_ROOT, "dist/hook/git-hook.js"),
  ).href;
  writeFiles(repo, {
    ".git/hooks/pre-commit": `#!${process.execPath}\nimport(${JSON.stringify(module)}).then(async ({runGitHook}) => { process.exitCode = await runGitHook('pre-commit', [], {cwd:process.cwd(), env:process.env, stdin:async()=>'', stderr:text=>process.stderr.write(text)}); });\n`,
  });
  makeExecutable(join(repo, ".git/hooks/pre-commit"));
  return repo;
}

function stage(repo: string, files: Record<string, string>): void {
  writeFiles(repo, files);
  gitSync(repo, "add", "-A");
}

function commit(repo: string) {
  return spawnSync(
    "git",
    ["commit", "-q", "-m", "test(scans): update fixture"],
    {
      cwd: repo,
      env: { ...gitTestEnv(), PATH: isolatedPath() },
      encoding: "utf8",
      timeout: 15_000,
    },
  );
}

async function sourceHook(repo: string) {
  const chunks: string[] = [];
  const code = await runGitHook("pre-commit", [], {
    cwd: repo,
    env: { ...gitTestEnv(), PATH: isolatedPath() },
    stdin: () => Promise.resolve(""),
    stderr: (text) => {
      chunks.push(text);
    },
  });
  return { code, stderr: chunks.join("") };
}

const head = (repo: string): string => gitSync(repo, "rev-parse", "HEAD");

const range = (first: number, last: number): number[] =>
  Array.from({ length: last - first + 1 }, (_, at) => first + at);

// EN: Code points the rule refuses, written as numbers so that the source holds no hidden character.
// RU: Отклоняемые правилом кодовые точки, записанные числами, чтобы в исходнике не было скрытых символов.
const LISTED = [
  0x061c,
  ...range(0x200b, 0x200f),
  ...range(0x202a, 0x202e),
  0x2060,
  ...range(0x2066, 0x2069),
  0xfeff,
];
const NEIGHBOURS = [
  0x061b, 0x061d, 0x200a, 0x2010, 0x2029, 0x202f, 0x205f, 0x2061, 0x2065,
  0x206a, 0xfefe, 0xff00,
];
const label = (point: number): string =>
  `U+${point.toString(16).toUpperCase().padStart(4, "0")}`;
const ORDINARY =
  "Привет, мир; ёж \u2014 «текст» café naïve \u4E2D\u6587 \u05E2\u05D1 \u0627\u0644 \u{1F600} \u00A0\u00AD";

describe("invisible character refusal", () => {
  it("refuses a commit and names file, line and code point for each character class", () => {
    const repo = project();
    const before = head(repo);
    const points = [0x061c, 0x200b, 0x202e, 0x2060, 0x2066, 0xfeff];
    stage(repo, {
      ".claude/notes.md": `plain\n${points.map((point) => `a${String.fromCodePoint(point)}b`).join("\n")}\n`,
    });

    const result = commit(repo);

    expect(result.error).toBeUndefined();
    expect(result.status, result.stderr).toBe(1);
    points.forEach((point, at) => {
      expect(result.stderr).toContain(
        `git hook [unicode]: .claude/notes.md:${String(at + 2)}: ${label(point)}`,
      );
    });
    expect(head(repo)).toBe(before);
  });

  it("refuses through the source hook only the added line in every scoped location", async () => {
    const old = "keep \u200B\n";
    const repo = project({ "agents/old.md": old });
    const paths = [
      ".claude/a.md",
      ".codex/a.md",
      ".specsmd/a.md",
      "agents/a.md",
      "memory-bank/standards/a.md",
      "CLAUDE.md",
      "nested/deeper/CLAUDE.md",
    ];
    stage(repo, {
      "agents/old.md": `${old}new \u2067 text\n`,
      ...Object.fromEntries(paths.map((path) => [path, "x\u202Dy\n"])),
    });

    const result = await sourceHook(repo);

    expect(result.code, result.stderr).toBe(1);
    expect(result.stderr).toContain(
      "git hook [unicode]: agents/old.md:2: U+2067",
    );
    expect(result.stderr).not.toContain("agents/old.md:1:");
    for (const path of paths) {
      expect(result.stderr).toContain(`git hook [unicode]: ${path}:1: U+202D`);
    }
  });

  it("reports every listed code point and the first of two on one line", () => {
    expect(
      LISTED.map((point) =>
        findInvisible(`before ${String.fromCodePoint(point)} after`),
      ),
    ).toEqual(LISTED.map(label));
    expect(findInvisible("a\u2060b\u200Bc")).toBe("U+2060");
  });

  it("covers the scoped roots and every instruction file", () => {
    for (const path of [
      ".claude/a.md",
      ".codex/config.toml",
      ".specsmd/x/y.yaml",
      "agents/a.md",
      "memory-bank/standards/coding.md",
      "CLAUDE.md",
      "a/b/CLAUDE.md",
    ]) {
      expect(isUnicodeScoped(path), path).toBe(true);
    }
  });
});

describe("ordinary text acceptance", () => {
  it("accepts Cyrillic and other ordinary text and still refuses a hidden character", async () => {
    const repo = project();
    stage(repo, { ".claude/notes.md": `${ORDINARY}\n` });
    const accepted = await sourceHook(repo);
    expect(accepted.code, accepted.stderr).toBe(0);
    expect(accepted.stderr).not.toContain("[unicode]");

    stage(repo, { ".claude/notes.md": `${ORDINARY}\n${ORDINARY}\u200C\n` });
    const refused = await sourceHook(repo);

    expect(refused.code, refused.stderr).toBe(1);
    expect(refused.stderr).toContain(
      "git hook [unicode]: .claude/notes.md:2: U+200C",
    );
  });

  it("returns nothing for ordinary text and for the neighbours of the listed code points", () => {
    expect(findInvisible(ORDINARY)).toBeUndefined();
    for (const point of NEIGHBOURS) {
      expect(
        findInvisible(`a${String.fromCodePoint(point)}b`),
        label(point),
      ).toBeUndefined();
    }
  });

  it("property: text without a listed code point yields nothing", () => {
    const listed = new Set(LISTED);
    const unit = fc.oneof(
      fc.string({ unit: "binary", maxLength: 4 }),
      fc.constantFrom(...Array.from(ORDINARY)),
      fc.constantFrom(
        ...NEIGHBOURS.map((point) => String.fromCodePoint(point)),
      ),
    );
    const text = fc.array(unit, { maxLength: 40 }).map((parts) =>
      Array.from(parts.join(""))
        .filter((char) => !listed.has(char.codePointAt(0) ?? 0))
        .join(""),
    );
    fc.assert(
      fc.property(text, (line) => {
        expect(findInvisible(line)).toBeUndefined();
      }),
      { numRuns: 300, seed: 6251, includeErrorInReport: true },
    );
  });
});

describe("hidden character scope", () => {
  it("refuses the scoped file only when the same character is also outside the scope", () => {
    const repo = project();
    const outside = [
      "src/a.ts",
      "docs/a.md",
      "memory-bank/bolts/a.md",
      "src/agents/a.md",
    ];
    stage(repo, {
      "agents/a.md": "x\u200By\n",
      ...Object.fromEntries(outside.map((path) => [path, "x\u200By\n"])),
    });

    const result = commit(repo);

    expect(result.status, result.stderr).toBe(1);
    expect(result.stderr).toContain(
      "git hook [unicode]: agents/a.md:1: U+200B",
    );
    for (const path of outside) {
      expect(result.stderr).not.toContain(path);
    }
  });

  it("leaves paths outside the scope uncovered", () => {
    for (const path of [
      "src/a.ts",
      "docs/a.md",
      "README.md",
      "memory-bank/bolts/a.md",
      "src/agents/a.md",
      "src/.claude/a.md",
      "agents-extra/a.md",
      "CLAUDE.local.md",
      "docs/NOT-CLAUDE.md",
    ]) {
      expect(isUnicodeScoped(path), path).toBe(false);
    }
  });
});

const FORMS = [
  "cd /home/alice/work",
  "see /Users/bobby/work",
  "open C:\\Users\\carol\\file.txt",
];

describe("personal path refusal", () => {
  it("refuses a commit for each of the three forms without printing the value", () => {
    const repo = project();
    const before = head(repo);
    stage(repo, { "docs/setup.md": `intro\n${FORMS.join("\n")}\n` });

    const result = commit(repo);

    expect(result.error).toBeUndefined();
    expect(result.status, result.stderr).toBe(1);
    for (const line of [2, 3, 4]) {
      expect(result.stderr).toContain(
        `git hook [personal-path]: docs/setup.md:${String(line)}: personal path`,
      );
    }
    expect(result.stderr + result.stdout).not.toMatch(/alice|bobby|carol/);
    expect(head(repo)).toBe(before);
  });

  it("refuses through the source hook in every scoped location", async () => {
    const repo = project();
    const paths = [
      "docs/a.md",
      ".claude/a.md",
      "agents/a.md",
      "deploy/a.sh",
      "scripts/a.sh",
      "README.md",
      "nested/README.ru.md",
    ];
    stage(
      repo,
      Object.fromEntries(paths.map((path) => [path, "/home/alice/work\n"])),
    );

    const result = await sourceHook(repo);

    expect(result.code, result.stderr).toBe(1);
    for (const path of paths) {
      expect(result.stderr).toContain(
        `git hook [personal-path]: ${path}:1: personal path`,
      );
    }
    expect(result.stderr).not.toContain("alice");
  });

  it("detects the home forms with every drive separator", () => {
    for (const line of [
      ...FORMS,
      "/home/alice",
      "HOME=/home/alice",
      '"/Users/bobby"',
      "d:/Users/carol/x",
      '"C:\\\\Users\\\\carol\\\\x"',
    ]) {
      expect(hasPersonalPath(line), line).toBe(true);
    }
  });

  it("covers the scoped roots and every README file", () => {
    for (const path of [
      "docs/en/a.md",
      ".claude/a.md",
      "agents/a.md",
      "deploy/a.yaml",
      "scripts/a.sh",
      "README.md",
      "README.ru.md",
      "a/b/README-dev.md",
    ]) {
      expect(isPersonalPathScoped(path), path).toBe(true);
    }
  });
});

const PLACEHOLDERS = [
  "/home/<name>/work",
  "/home/$USER/work",
  "/home/{user}/work",
  "/home/*/work",
  "/home/.../work",
  "C:\\Users\\%USERNAME%\\work",
  ...[
    "user",
    "username",
    "name",
    "you",
    "yourname",
    "your-name",
    "youruser",
    "example",
    "public",
    "shared",
    "User",
    "Public",
  ].map((name) => `/Users/${name}/work`),
];

describe("placeholder acceptance", () => {
  it("accepts placeholders and URL paths", () => {
    for (const line of [
      ...PLACEHOLDERS,
      "https://example.org/home/alice",
      "https://example.org/api/v1/Users/alice",
      "./home/alice",
      "my-dir_/home/alice",
    ]) {
      expect(hasPersonalPath(line), line).toBe(false);
    }
  });

  it("accepts a commit of placeholders and refuses a following real name", async () => {
    const repo = project();
    stage(repo, { "docs/a.md": `${PLACEHOLDERS.join("\n")}\n` });
    const accepted = await sourceHook(repo);
    expect(accepted.code, accepted.stderr).toBe(0);
    expect(accepted.stderr).not.toContain("[personal-path]");

    stage(repo, {
      "docs/a.md": `${PLACEHOLDERS.join("\n")}\n/home/alice/work\n`,
    });
    const refused = await sourceHook(repo);

    expect(refused.code, refused.stderr).toBe(1);
    expect(refused.stderr).toContain(
      `git hook [personal-path]: docs/a.md:${String(PLACEHOLDERS.length + 1)}: personal path`,
    );
  });
});

describe("project memory path acceptance", () => {
  it("leaves every path under the project memory uncovered", () => {
    for (const path of [
      "memory-bank/a.md",
      "memory-bank/standards/a.md",
      "memory-bank/docs/a.md",
      "memory-bank/README.md",
      "src/a.ts",
      "src/docs/a.md",
    ]) {
      expect(isPersonalPathScoped(path), path).toBe(false);
    }
  });

  it("refuses the public file only when the same path is also in the project memory", () => {
    const repo = project();
    stage(repo, {
      "memory-bank/notes/a.md": "/home/alice/work\n",
      "memory-bank/README.md": "/home/alice/work\n",
      "docs/a.md": "/home/alice/work\n",
    });

    const result = commit(repo);

    expect(result.status, result.stderr).toBe(1);
    expect(result.stderr).toContain(
      "git hook [personal-path]: docs/a.md:1: personal path",
    );
    expect(result.stderr).not.toContain("memory-bank/");
  });
});
