// EN: Repro test of the review finding f-41d350813a9d: when the `bolt.md` recorded in a branch cannot be parsed, the
// EN: id check is not complete, so it reports `incomplete` (exit 5) with a warning instead of `free`.
// RU: Тест-воспроизведение замечания ревью f-41d350813a9d: если записанный в ветке `bolt.md` не разбирается, проверка
// RU: id неполная, поэтому она сообщает `incomplete` (код 5) с предупреждением, а не `free`.
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import { DEFAULT_GIT_CONFIG, type GitConfig } from "../config/config.js";
import {
  makeRepoWithRemote,
  parseSingleJson,
  runGitCli,
} from "../test-helpers.js";
import { checkId } from "./check.js";

afterEach(cleanupTempDirs);

const CONFIG: GitConfig = {
  ...DEFAULT_GIT_CONFIG,
  base_branch: "dev",
  protected_branches: ["main", "dev"],
  remote: "origin",
  name_max_length: 120,
};

const BOLT_ID = "core-naming-1a2b3c4d";

// EN: A branch whose name does not mention the bolt but whose tree holds a `bolt.md` with broken frontmatter.
// RU: Ветка, имя которой не упоминает болт, но в дереве которой лежит `bolt.md` с поврежденным frontmatter.
function repoWithBrokenBolt(): string {
  const { repo } = makeRepoWithRemote();
  gitSync(repo, "checkout", "-q", "-b", "feature/unrelated");
  writeFiles(repo, {
    [`memory-bank/bolts/${BOLT_ID}/bolt.md`]:
      "---\nid: [unclosed\ngit: {\n---\n",
  });
  gitSync(repo, "add", "-A");
  gitSync(repo, "commit", "-q", "-m", "broken bolt");
  gitSync(repo, "checkout", "-q", "main");
  return repo;
}

describe("id check with an unreadable recorded bolt.md", () => {
  it("f-41d350813a9d checkId reports incomplete with a warning that names the unreadable bolt.md", async () => {
    const repo = repoWithBrokenBolt();
    const result = await checkId({
      root: repo,
      config: CONFIG,
      kind: "bolt",
      id: BOLT_ID,
      fetch: false,
    });
    expect(result.status).toBe("incomplete");
    expect(result.locations).toEqual([]);
    expect(result.warnings.some((warning) => warning.includes("bolt.md"))).toBe(
      true,
    );
  });

  it("f-41d350813a9d aidlc-git id check exits 5 with status incomplete", async () => {
    const repo = repoWithBrokenBolt();
    const result = await runGitCli(repo, [
      "id",
      "check",
      "--kind",
      "bolt",
      "--id",
      BOLT_ID,
      "--no-fetch",
      "--json",
    ]);
    expect(result.code, result.err).toBe(5);
    expect(parseSingleJson(result.out)).toMatchObject({
      result: { status: "incomplete" },
    });
  });
});
