// EN: Tests of the deferred finding f-11e061bfe38e (rule R1 of git-workflow-87d7fac1): `id check --kind bolt` reads no
// EN: part of a branch name as an id. A bolt id matches `bolt/<bolt-id>` and a branch recorded in `git.branch` of its
// EN: `bolt.md` (work tree or tree of any ref); an old work branch that only carries the bolt segment and an intent in
// EN: its name, with no record, does not take the id, with or without `--intent`. Temporary repositories.
// RU: Тесты отложенного замечания f-11e061bfe38e (правило R1 git-workflow-87d7fac1): `id check --kind bolt` не читает
// RU: ни одной части имени ветки как id. Id болта совпадает с `bolt/<bolt-id>` и с веткой, записанной в `git.branch`
// RU: его `bolt.md` (рабочее дерево или дерево любой ссылки); старая рабочая ветка, которая лишь содержит в имени
// RU: сегмент болта и интент, без записи не занимает id ни с `--intent`, ни без него. Временные репозитории.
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
  makeRepoWithRemote,
  parseSingleJson,
  runGitCli,
} from "../test-helpers.js";
import { checkId } from "./check.js";

afterEach(cleanupTempDirs);

const CONFIG: GitConfig = {
  ...DEFAULT_GIT_CONFIG,
  protected_branches: ["main", "dev"],
  remote: "origin",
  name_max_length: 120,
};

const BOLT = "core-naming-1a2b3c4d";
const OLD = `feature/x--construction--core-naming--${INTENT_ID}`;
const RECORD = `---\nid: ${BOLT}\nunit: core\nintent: ${INTENT_ID}\nstatus: complete\ngit:\n  provider: git\n  branch: ${OLD}\n  worktree: /gone/old\n  base_commit: abc\n---\n\n# Bolt\n`;

function check(repo: string, intent: string | undefined) {
  return checkId({
    root: repo,
    config: CONFIG,
    kind: "bolt",
    id: BOLT,
    fetch: false,
    ...(intent === undefined ? {} : { intent }),
  });
}

// EN: Commits the bolt record on a new branch `holder` without checking it out.
// RU: Коммитит запись болта в новую ветку `holder`, не переключаясь на нее.
function recordOnBranch(repo: string): void {
  const dir = join(makeTempDir("aidlc-holder-"), "w");
  gitSync(repo, "worktree", "add", "-q", "-b", "holder", dir);
  writeFiles(dir, { [`memory-bank/bolts/${BOLT}/bolt.md`]: RECORD });
  gitSync(dir, "add", "-A");
  gitSync(dir, "commit", "-q", "-m", "docs(core): record the bolt");
  gitSync(repo, "worktree", "remove", "--force", dir);
}

describe("id check of a bolt and old work branch names", () => {
  it("f-11e061bfe38e an old work branch without a record does not take the bolt id without --intent", async () => {
    const { repo } = makeRepoWithRemote();
    gitSync(repo, "branch", OLD);
    const result = await check(repo, undefined);
    expect(result.locations).toEqual([]);
    expect(result.status).toBe("free");
  });

  it("f-11e061bfe38e an old work branch without a record does not take the bolt id with --intent of the intent in its name", async () => {
    const { repo } = makeRepoWithRemote();
    gitSync(repo, "branch", OLD);
    const result = await check(repo, INTENT_ID);
    expect(result.locations).toEqual([]);
    expect(result.status).toBe("free");
  });

  it("f-11e061bfe38e aidlc-git id check --kind bolt exits 0 with status free when only an unrecorded old work branch names the bolt segment", async () => {
    const { repo } = makeRepoWithRemote();
    gitSync(repo, "branch", OLD);
    const run = await runGitCli(repo, [
      "id",
      "check",
      "--kind",
      "bolt",
      "--id",
      BOLT,
      "--no-fetch",
      "--json",
    ]);
    expect(run.code, run.err).toBe(0);
    expect(parseSingleJson(run.out)).toMatchObject({
      result: { status: "free", locations: [] },
    });
  });

  it("regression f-11e061bfe38e an old work branch recorded in git.branch of the bolt.md on another branch takes the bolt id", async () => {
    const { repo } = makeRepoWithRemote();
    gitSync(repo, "branch", OLD);
    recordOnBranch(repo);
    for (const intent of [undefined, INTENT_ID]) {
      const result = await check(repo, intent);
      expect(result.status).toBe("taken");
      expect(result.locations).toContain(`local branch ${OLD}`);
    }
  });

  it("regression f-11e061bfe38e an old work branch recorded in git.branch of the bolt.md of the work tree takes the bolt id", async () => {
    const { repo } = makeRepoWithRemote({
      [`memory-bank/bolts/${BOLT}/bolt.md`]: RECORD,
    });
    gitSync(repo, "branch", OLD);
    const result = await check(repo, undefined);
    expect(result.status).toBe("taken");
    expect(result.locations).toContain(`local branch ${OLD}`);
  });

  it("regression f-11e061bfe38e bolt/<bolt-id> takes the bolt id", async () => {
    const { repo } = makeRepoWithRemote();
    gitSync(repo, "branch", `bolt/${BOLT}`);
    const result = await check(repo, undefined);
    expect(result.status).toBe("taken");
    expect(result.locations).toEqual([`local branch bolt/${BOLT}`]);
  });
});
