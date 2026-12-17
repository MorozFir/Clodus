// EN: Tests of story check-id-uniqueness (AC-1..AC-5, EC-1) on temporary repositories with a bare local remote.
// RU: Тесты истории check-id-uniqueness (AC-1..AC-5, EC-1) на временных репозиториях с локальным bare-remote.
import { realpathSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  makeTempDir,
  writeFiles,
} from "../../shared/test-helpers.js";
import { DEFAULT_GIT_CONFIG, type GitConfig } from "../config/config.js";
import {
  INTENT_ID,
  breakRemote,
  makeRepoWithRemote,
  parseSingleJson,
  pushToRemote,
  requirementsFor,
  runGitCli,
} from "../test-helpers.js";
import { checkId, type CheckIdOptions } from "./check.js";

afterEach(cleanupTempDirs);

// EN: The defaults spelled out, so the check does not depend on the default table under test elsewhere.
// RU: Значения по умолчанию заданы явно, чтобы проверка не зависела от таблицы, проверяемой в другом месте.
const CONFIG: GitConfig = {
  ...DEFAULT_GIT_CONFIG,
  protected_branches: ["main", "dev"],
  remote: "origin",
  name_max_length: 120,
};

const OTHER_INTENT = "beta-9f8e7d6c";

function check(
  repo: string,
  options: Omit<CheckIdOptions, "root" | "config">,
): ReturnType<typeof checkId> {
  return checkId({ root: repo, config: CONFIG, ...options });
}

// EN: True when one location mentions every fragment.
// RU: Истина, если одно место упоминает все фрагменты.
function hasLocation(locations: readonly string[], ...fragments: string[]) {
  return locations.some((location) =>
    fragments.every((fragment) => location.includes(fragment)),
  );
}

function commitFiles(repo: string, files: Record<string, string>): void {
  writeFiles(repo, files);
  gitSync(repo, "add", "-A");
  gitSync(repo, "commit", "-q", "-m", "add files");
}

// EN: Commits `files` on a new local branch without checking it out.
// RU: Коммитит `files` в новую локальную ветку, не переключаясь на нее.
function commitOnBranch(
  repo: string,
  branch: string,
  files: Record<string, string>,
): void {
  const worktree = join(makeTempDir("aidlc-wt-"), "w");
  gitSync(repo, "worktree", "add", "-q", "-b", branch, worktree);
  commitFiles(worktree, files);
  gitSync(repo, "worktree", "remove", "--force", worktree);
}

describe("checkId", () => {
  it("check-id-uniqueness AC-1 an id absent everywhere is free", async () => {
    const { repo } = makeRepoWithRemote({
      [`memory-bank/intents/${OTHER_INTENT}/requirements.md`]:
        requirementsFor(OTHER_INTENT),
    });
    gitSync(repo, "branch", `feature/b--inception--${OTHER_INTENT}`);
    const result = await check(repo, { kind: "intent", id: INTENT_ID });
    expect(result).toEqual({ status: "free", locations: [], warnings: [] });
  });

  it("check-id-uniqueness AC-1 id check exits 0 and prints free", async () => {
    const { repo } = makeRepoWithRemote();
    const result = await runGitCli(repo, [
      "id",
      "check",
      "--kind",
      "intent",
      "--id",
      INTENT_ID,
    ]);
    expect(result.code).toBe(0);
    expect(result.out).toMatch(/\bfree\b/);
  });

  it("check-id-uniqueness AC-1 a remote branch deleted on the remote is pruned and not reported", async () => {
    const { repo, bare } = makeRepoWithRemote();
    const branch = `feature/a--inception--${INTENT_ID}`;
    pushToRemote(bare, branch, { "x.txt": "x\n" });
    gitSync(repo, "fetch", "-q", "origin");
    gitSync(bare, "branch", "-D", branch);
    const result = await check(repo, { kind: "intent", id: INTENT_ID });
    expect(result.status).toBe("free");
    expect(result.locations).toEqual([]);
  });

  it("check-id-uniqueness AC-2 an intent in memory-bank of the current tree is taken", async () => {
    const { repo } = makeRepoWithRemote();
    commitFiles(repo, {
      [`memory-bank/intents/${INTENT_ID}/requirements.md`]:
        requirementsFor(INTENT_ID),
    });
    const result = await check(repo, { kind: "intent", id: INTENT_ID });
    expect(result.status).toBe("taken");
    expect(
      hasLocation(result.locations, `memory-bank/intents/${INTENT_ID}`),
    ).toBe(true);
  });

  it("check-id-uniqueness AC-2 an uncommitted intent directory of the current tree is taken", async () => {
    const { repo } = makeRepoWithRemote();
    writeFiles(repo, {
      [`memory-bank/intents/${INTENT_ID}/requirements.md`]:
        requirementsFor(INTENT_ID),
    });
    const result = await check(repo, { kind: "intent", id: INTENT_ID });
    expect(result.status).toBe("taken");
    expect(
      hasLocation(result.locations, `memory-bank/intents/${INTENT_ID}`),
    ).toBe(true);
  });

  it("check-id-uniqueness AC-2 an intent only in origin/dev is taken after the fetch", async () => {
    const { repo, bare } = makeRepoWithRemote();
    pushToRemote(bare, "dev", {
      [`memory-bank/intents/${INTENT_ID}/requirements.md`]:
        requirementsFor(INTENT_ID),
    });
    const result = await check(repo, { kind: "intent", id: INTENT_ID });
    expect(result.status).toBe("taken");
    expect(
      hasLocation(
        result.locations,
        "origin/dev",
        `memory-bank/intents/${INTENT_ID}`,
      ),
    ).toBe(true);
  });

  it("check-id-uniqueness AC-2 a local branch name with the id as a segment is taken", async () => {
    const { repo } = makeRepoWithRemote();
    const branch = `feature/a--inception--${INTENT_ID}`;
    gitSync(repo, "branch", branch);
    const result = await check(repo, { kind: "intent", id: INTENT_ID });
    expect(result.status).toBe("taken");
    expect(hasLocation(result.locations, branch)).toBe(true);
  });

  it("check-id-uniqueness AC-2 a remote branch name pushed by another clone is taken after the fetch", async () => {
    const { repo, bare } = makeRepoWithRemote();
    const branch = `feature/r--construction--core-naming--${INTENT_ID}`;
    pushToRemote(bare, branch, { "x.txt": "x\n" });
    const result = await check(repo, { kind: "intent", id: INTENT_ID });
    expect(result.status).toBe("taken");
    expect(hasLocation(result.locations, `origin/${branch}`)).toBe(true);
  });

  it("check-id-uniqueness AC-2 a worktree branch is taken and reported with the worktree path", async () => {
    const { repo } = makeRepoWithRemote();
    const branch = `feature/w--operations--${INTENT_ID}`;
    const worktree = join(realpathSync(makeTempDir("aidlc-wt-")), "w");
    gitSync(repo, "worktree", "add", "-q", "-b", branch, worktree);
    const result = await check(repo, { kind: "intent", id: INTENT_ID });
    expect(result.status).toBe("taken");
    expect(hasLocation(result.locations, worktree)).toBe(true);
    expect(hasLocation(result.locations, branch)).toBe(true);
  });

  it("check-id-uniqueness AC-2 every location is reported when the id is in all sources", async () => {
    const { repo, bare } = makeRepoWithRemote();
    commitFiles(repo, {
      [`memory-bank/intents/${INTENT_ID}/requirements.md`]:
        requirementsFor(INTENT_ID),
    });
    pushToRemote(bare, "dev", {
      [`memory-bank/intents/${INTENT_ID}/units/core/unit-brief.md`]: "unit\n",
    });
    const local = `feature/l--inception--${INTENT_ID}`;
    const remote = `feature/r--operations--${INTENT_ID}`;
    const worktreeBranch = `fix/w--construction--core-x--${INTENT_ID}`;
    gitSync(repo, "branch", local);
    pushToRemote(bare, remote, { "x.txt": "x\n" });
    const worktree = join(realpathSync(makeTempDir("aidlc-wt-")), "w");
    gitSync(repo, "worktree", "add", "-q", "-b", worktreeBranch, worktree);

    const result = await check(repo, { kind: "intent", id: INTENT_ID });

    expect(result.status).toBe("taken");
    const missing = [
      ["tree", `memory-bank/intents/${INTENT_ID}/requirements.md`],
      ["base", "origin/dev"],
      ["local branch", local],
      ["remote branch", `origin/${remote}`],
      ["worktree", worktree],
      ["worktree branch", worktreeBranch],
    ].filter(([, fragment]) => !hasLocation(result.locations, fragment ?? ""));
    expect(missing).toEqual([]);
  });

  it("check-id-uniqueness AC-2 id check exits 4 taken with the locations in the JSON result", async () => {
    const { repo } = makeRepoWithRemote();
    const branch = `feature/a--inception--${INTENT_ID}`;
    gitSync(repo, "branch", branch);
    const result = await runGitCli(repo, [
      "id",
      "check",
      "--kind",
      "intent",
      "--id",
      INTENT_ID,
      "--json",
    ]);
    expect(result.code).toBe(4);
    const json = parseSingleJson(result.out);
    expect(json).toMatchObject({
      command: "id check",
      ok: false,
      exit_code: 4,
      result: { status: "taken" },
    });
    const locations = (json["result"] as { locations?: unknown }).locations;
    expect(Array.isArray(locations)).toBe(true);
    expect(hasLocation(locations as string[], branch)).toBe(true);
  });

  it("check-id-uniqueness AC-2 f-11e061bfe38e a bolt is taken by the work branch recorded in git.branch of its bolt.md, not by the parts of the branch name", async () => {
    const branch = `feature/a--construction--core-naming--${INTENT_ID}`;
    const { repo } = makeRepoWithRemote({
      [`memory-bank/intents/${INTENT_ID}/requirements.md`]:
        requirementsFor(INTENT_ID),
    });
    gitSync(repo, "branch", branch);
    const unrecorded = await check(repo, {
      kind: "bolt",
      id: "core-naming-1a2b3c4d",
      intent: INTENT_ID,
    });
    expect(hasLocation(unrecorded.locations, branch)).toBe(false);
    commitOnBranch(repo, "holder", {
      "memory-bank/bolts/core-naming-1a2b3c4d/bolt.md": `---\nid: core-naming-1a2b3c4d\nunit: core\nintent: ${INTENT_ID}\nstatus: complete\ngit:\n  provider: git\n  branch: ${branch}\n  worktree: /gone/a\n  base_commit: abc\n---\n`,
    });
    const result = await check(repo, {
      kind: "bolt",
      id: "core-naming-1a2b3c4d",
      intent: INTENT_ID,
    });
    expect(result.status).toBe("taken");
    expect(hasLocation(result.locations, branch)).toBe(true);
  });

  it("check-id-uniqueness AC-2 a bolt in memory-bank/bolts of the current tree is taken", async () => {
    const { repo } = makeRepoWithRemote({
      [`memory-bank/intents/${INTENT_ID}/requirements.md`]:
        requirementsFor(INTENT_ID),
      "memory-bank/bolts/core-naming-1a2b3c4d/bolt.md": "---\nid: x\n---\n",
    });
    const result = await check(repo, {
      kind: "bolt",
      id: "core-naming-1a2b3c4d",
      intent: INTENT_ID,
    });
    expect(result.status).toBe("taken");
    expect(
      hasLocation(result.locations, "memory-bank/bolts/core-naming-1a2b3c4d"),
    ).toBe(true);
  });

  it("check-id-uniqueness AC-3 a failed fetch with the id absent elsewhere is incomplete with a warning", async () => {
    const { repo } = makeRepoWithRemote();
    breakRemote(repo);
    const result = await check(repo, { kind: "intent", id: INTENT_ID });
    expect(result.status).toBe("incomplete");
    expect(result.locations).toEqual([]);
    expect(result.warnings.join("\n")).toMatch(/fetch/i);
  });

  it("check-id-uniqueness AC-3 a failed fetch still checks the other sources", async () => {
    const { repo } = makeRepoWithRemote();
    const branch = `feature/a--inception--${INTENT_ID}`;
    gitSync(repo, "branch", branch);
    commitFiles(repo, {
      [`memory-bank/intents/${INTENT_ID}/requirements.md`]:
        requirementsFor(INTENT_ID),
    });
    breakRemote(repo);
    const result = await check(repo, { kind: "intent", id: INTENT_ID });
    expect(result.status).toBe("taken");
    expect(hasLocation(result.locations, branch)).toBe(true);
    expect(
      hasLocation(result.locations, `memory-bank/intents/${INTENT_ID}`),
    ).toBe(true);
    expect(result.warnings.join("\n")).toMatch(/fetch/i);
  });

  it("check-id-uniqueness AC-3 id check exits 5 incomplete and logs a warning on stderr", async () => {
    const { repo } = makeRepoWithRemote();
    breakRemote(repo);
    const result = await runGitCli(repo, [
      "id",
      "check",
      "--kind",
      "intent",
      "--id",
      INTENT_ID,
      "--json",
    ]);
    expect(result.code).toBe(5);
    expect(result.err).toMatch(/fetch/i);
    const json = parseSingleJson(result.out);
    expect(json).toMatchObject({
      command: "id check",
      exit_code: 5,
      result: { status: "incomplete" },
    });
  });

  it("check-id-uniqueness AC-4 a unit in the units directory of the intent in the tree is taken", async () => {
    const { repo } = makeRepoWithRemote({
      [`memory-bank/intents/${INTENT_ID}/units/core/unit-brief.md`]: "unit\n",
    });
    const result = await check(repo, {
      kind: "unit",
      id: "core",
      intent: INTENT_ID,
    });
    expect(result.status).toBe("taken");
    expect(
      hasLocation(
        result.locations,
        `memory-bank/intents/${INTENT_ID}/units/core`,
      ),
    ).toBe(true);
  });

  it("check-id-uniqueness AC-4 a unit only in the units directory of the intent in origin/dev is taken", async () => {
    const { repo, bare } = makeRepoWithRemote();
    pushToRemote(bare, "dev", {
      [`memory-bank/intents/${INTENT_ID}/units/core/unit-brief.md`]: "unit\n",
    });
    const result = await check(repo, {
      kind: "unit",
      id: "core",
      intent: INTENT_ID,
    });
    expect(result.status).toBe("taken");
    expect(hasLocation(result.locations, "origin/dev")).toBe(true);
  });

  it("check-id-uniqueness AC-4 a unit only in the units directory of the intent on another branch is taken", async () => {
    const { repo } = makeRepoWithRemote();
    const branch = `feature/a--inception--${INTENT_ID}`;
    commitOnBranch(repo, branch, {
      [`memory-bank/intents/${INTENT_ID}/units/core/unit-brief.md`]: "unit\n",
    });
    const result = await check(repo, {
      kind: "unit",
      id: "core",
      intent: INTENT_ID,
    });
    expect(result.status).toBe("taken");
    expect(hasLocation(result.locations, branch)).toBe(true);
  });

  it("check-id-uniqueness AC-4 the same unit of another intent, a bolt path and a branch name segment are not searched", async () => {
    const { repo, bare } = makeRepoWithRemote({
      [`memory-bank/intents/${OTHER_INTENT}/units/core/unit-brief.md`]:
        "unit\n",
      "memory-bank/bolts/core/bolt.md": "bolt\n",
      [`memory-bank/intents/${INTENT_ID}/requirements.md`]:
        requirementsFor(INTENT_ID),
    });
    pushToRemote(bare, "dev", {
      [`memory-bank/intents/${OTHER_INTENT}/units/core/unit-brief.md`]:
        "unit\n",
    });
    gitSync(repo, "branch", "feature/core");
    const result = await check(repo, {
      kind: "unit",
      id: "core",
      intent: INTENT_ID,
    });
    expect(result).toEqual({ status: "free", locations: [], warnings: [] });
  });

  it("check-id-uniqueness AC-4 id check --kind unit --intent exits 4 for a unit of that intent", async () => {
    const { repo } = makeRepoWithRemote({
      [`memory-bank/intents/${INTENT_ID}/units/core/unit-brief.md`]: "unit\n",
    });
    const result = await runGitCli(repo, [
      "id",
      "check",
      "--kind",
      "unit",
      "--id",
      "core",
      "--intent",
      INTENT_ID,
    ]);
    expect(result.code).toBe(4);
  });

  it("check-id-uniqueness AC-5 a story in the stories directory of the unit is taken", async () => {
    const { repo } = makeRepoWithRemote({
      [`memory-bank/intents/${INTENT_ID}/units/core/stories/parse-input.md`]:
        "story\n",
    });
    const result = await check(repo, {
      kind: "story",
      id: "parse-input",
      intent: INTENT_ID,
      unit: "core",
    });
    expect(result.status).toBe("taken");
    expect(
      hasLocation(
        result.locations,
        `memory-bank/intents/${INTENT_ID}/units/core/stories/parse-input.md`,
      ),
    ).toBe(true);
  });

  it("check-id-uniqueness AC-5 a story only in origin/dev of the unit is taken", async () => {
    const { repo, bare } = makeRepoWithRemote();
    pushToRemote(bare, "dev", {
      [`memory-bank/intents/${INTENT_ID}/units/core/stories/parse-input.md`]:
        "story\n",
    });
    const result = await check(repo, {
      kind: "story",
      id: "parse-input",
      intent: INTENT_ID,
      unit: "core",
    });
    expect(result.status).toBe("taken");
    expect(hasLocation(result.locations, "origin/dev")).toBe(true);
  });

  it("check-id-uniqueness AC-5 the same story of another unit or intent and a branch name segment are not searched", async () => {
    const { repo } = makeRepoWithRemote({
      [`memory-bank/intents/${INTENT_ID}/units/other/stories/parse-input.md`]:
        "story\n",
      [`memory-bank/intents/${OTHER_INTENT}/units/core/stories/parse-input.md`]:
        "story\n",
    });
    gitSync(repo, "branch", "feature/parse-input");
    const result = await check(repo, {
      kind: "story",
      id: "parse-input",
      intent: INTENT_ID,
      unit: "core",
    });
    expect(result).toEqual({ status: "free", locations: [], warnings: [] });
  });

  it("check-id-uniqueness AC-5 id check --kind story --intent --unit exits 4 for a story of that unit", async () => {
    const { repo } = makeRepoWithRemote({
      [`memory-bank/intents/${INTENT_ID}/units/core/stories/parse-input.md`]:
        "story\n",
    });
    const result = await runGitCli(repo, [
      "id",
      "check",
      "--kind",
      "story",
      "--id",
      "parse-input",
      "--intent",
      INTENT_ID,
      "--unit",
      "core",
    ]);
    expect(result.code).toBe(4);
  });

  it("check-id-uniqueness EC-1 an id only inside file contents and commit messages is not reported", async () => {
    const { repo, bare } = makeRepoWithRemote();
    commitFiles(repo, {
      "memory-bank/notes.md": `See ${INTENT_ID} for details.\n`,
      [`memory-bank/intents/${OTHER_INTENT}/requirements.md`]: `---\nintent: ${OTHER_INTENT}\nrelated: ${INTENT_ID}\n---\n`,
    });
    gitSync(
      repo,
      "commit",
      "-q",
      "--allow-empty",
      "-m",
      `docs: mention ${INTENT_ID}`,
    );
    pushToRemote(bare, "dev", {
      "memory-bank/standards/ids.md": `Reserved: ${INTENT_ID}\n`,
    });
    gitSync(repo, "branch", `feature/${INTENT_ID}-notes`);
    const result = await check(repo, { kind: "intent", id: INTENT_ID });
    expect(result).toEqual({ status: "free", locations: [], warnings: [] });
  });
});
