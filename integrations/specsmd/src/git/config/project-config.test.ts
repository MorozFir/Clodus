// EN: Tests of story git-config-schema AC-5: the committed `memory-bank/git.yaml` of this repository.
// RU: Тесты истории git-config-schema AC-5: закоммиченный `memory-bank/git.yaml` этого репозитория.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { REPOSITORY_ROOT } from "../../shared/test-helpers.js";
import { loadGitConfig } from "./config.js";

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
});
