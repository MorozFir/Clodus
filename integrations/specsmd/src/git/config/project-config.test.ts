// EN: Tests of story git-config-schema AC-5: the committed `memory-bank/git.yaml` of this repository.
// RU: Тесты истории git-config-schema AC-5: закоммиченный `memory-bank/git.yaml` этого репозитория.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { REPOSITORY_ROOT } from "../../shared/test-helpers.js";
import { GitConfigError, loadGitConfig, validateGitConfig } from "./config.js";

const FILE = join(REPOSITORY_ROOT, "memory-bank", "git.yaml");

const KEYS = [
  "schema",
  "target_branch",
  "protected_branches",
  "bolt_branches",
  "remote",
  "worktree_provider",
  "worktree_root",
  "bolt_integration",
  "merge_strategy",
  "pr_tool",
  "name_max_length",
  "commit",
  "merge_request",
  "suite",
];

// EN: Built-in attribution signature patterns the project file keeps.
// RU: Встроенные шаблоны подписей авторства, которые сохраняет файл проекта.
const SIGNATURE_PATTERNS = ["Co-[Aa]uthored-[Bb]y:", "[Gg]enerated (with|by)"];

const COMMIT_KEYS = [
  "convention",
  "types",
  "scope",
  "body_required",
  "forbidden_patterns",
  "language",
  "style",
];

describe("memory-bank/git.yaml", () => {
  it("git-config-schema AC-5 the file exists with every key and schema aidlc-git/v1", () => {
    expect(existsSync(FILE)).toBe(true);
    const document = parse(readFileSync(FILE, "utf8")) as Record<
      string,
      unknown
    >;
    expect(Object.keys(document).sort()).toEqual([...KEYS].sort());
    expect(document["schema"]).toBe("aidlc-git/v1");
  });

  it("git-config-schema AC-5 the commit section holds every commit rule key", () => {
    expect(existsSync(FILE)).toBe(true);
    const document = parse(readFileSync(FILE, "utf8")) as Record<
      string,
      unknown
    >;
    const commit = document["commit"] as Record<string, unknown> | undefined;
    expect(Object.keys(commit ?? {}).sort()).toEqual([...COMMIT_KEYS].sort());
    expect(commit?.["convention"]).toBe("conventional-commits");
  });

  it("git-config-schema AC-5 commit.forbidden_patterns holds the signature patterns and further project patterns", () => {
    expect(existsSync(FILE)).toBe(true);
    const document = parse(readFileSync(FILE, "utf8")) as Record<
      string,
      unknown
    >;
    const commit = document["commit"] as Record<string, unknown> | undefined;
    const patterns = commit?.["forbidden_patterns"];
    expect(Array.isArray(patterns)).toBe(true);
    const list = patterns as unknown[];
    expect(list.every((pattern) => typeof pattern === "string")).toBe(true);
    expect(list).toEqual(expect.arrayContaining(SIGNATURE_PATTERNS));
    const further = list.filter(
      (pattern) => !SIGNATURE_PATTERNS.includes(pattern as string),
    );
    expect(further.length).toBeGreaterThanOrEqual(1);
    expect(new Set(list).size).toBe(list.length);
  });

  it("git-config-schema AC-5 the file starts with a bilingual header comment", () => {
    expect(existsSync(FILE)).toBe(true);
    const lines = readFileSync(FILE, "utf8").split("\n");
    const header: string[] = [];
    for (const line of lines) {
      if (!line.startsWith("#")) {
        break;
      }
      header.push(line);
    }
    expect(header.some((line) => line.startsWith("# EN:"))).toBe(true);
    expect(header.some((line) => line.startsWith("# RU:"))).toBe(true);
    const firstEn = header.findIndex((line) => line.startsWith("# EN:"));
    const firstRu = header.findIndex((line) => line.startsWith("# RU:"));
    expect(firstEn).toBeLessThan(firstRu);
  });

  it("git-config-schema AC-5 the file passes validation", async () => {
    expect(existsSync(FILE)).toBe(true);
    const config = await loadGitConfig(REPOSITORY_ROOT);
    expect(config.merge_strategy).toBe("no-ff");
  });

  it("declares reviewed literal local inputs explicitly and preserves them through validation", async () => {
    const document = parse(readFileSync(FILE, "utf8")) as Record<
      string,
      unknown
    >;
    const suite = document["suite"] as Record<string, unknown>;
    expect(Object.keys(suite).sort()).toEqual(["trusted_ignored_paths"]);
    const paths = suite["trusted_ignored_paths"] as unknown[];
    expect(Array.isArray(paths)).toBe(true);
    expect(paths.length).toBeGreaterThan(0);
    expect(
      paths.every((path) => typeof path === "string" && path.length > 0),
    ).toBe(true);
    expect(paths).toEqual(
      expect.arrayContaining([
        "node_modules/",
        "integrations/specsmd/node_modules/",
        "integrations/specsmd/dist/",
        "integrations/specsmd/coverage/",
        "CLAUDE.local.md",
        ".clodus/state.db",
      ]),
    );
    expect(new Set(paths).size).toBe(paths.length);
    for (const forbidden of [
      "/",
      ".",
      "./",
      "**",
      "node_modules*",
      "memory-bank/",
    ]) {
      expect(paths).not.toContain(forbidden);
    }
    const config = await loadGitConfig(REPOSITORY_ROOT);
    expect(config.suite.trusted_ignored_paths).toEqual(paths);
    expect(config.suite.commands).toEqual([
      ["make", "check"],
      ["npm", "run", "check"],
    ]);
  });

  it.each(["top-level", "suite"])(
    "continues rejecting arbitrary %s schema keys",
    (location) => {
      const document = parse(readFileSync(FILE, "utf8")) as Record<
        string,
        unknown
      >;
      const raw =
        location === "top-level"
          ? { ...document, arbitrary_trust_policy: true }
          : {
              ...document,
              suite: {
                ...(document["suite"] as Record<string, unknown>),
                arbitrary_trust_policy: true,
              },
            };
      let error: unknown;
      try {
        validateGitConfig(raw, REPOSITORY_ROOT);
      } catch (failure) {
        error = failure;
      }
      expect(error).toBeInstanceOf(GitConfigError);
      expect((error as Error).message).toContain(
        location === "top-level"
          ? "arbitrary_trust_policy"
          : "suite.arbitrary_trust_policy",
      );
      expect((error as Error).message).toContain("unknown key");
    },
  );
});
