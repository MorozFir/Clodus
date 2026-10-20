// EN: Repro tests of check-id-uniqueness AC-2, revised for f-11e061bfe38e: a hashed bolt id is taken without --intent by
// EN: the work branch that its bolt.md records in `git.branch`; no part of a branch name is read as an id, so a branch
// EN: of another intent with the same bolt segment is not reported.
// RU: Тесты воспроизведения check-id-uniqueness AC-2, пересмотренные для f-11e061bfe38e: id болта с хешем занят без
// RU: --intent рабочей веткой, которую его bolt.md записывает в `git.branch`; ни одна часть имени ветки не читается как
// RU: id, поэтому ветка другого интента с тем же сегментом болта не сообщается.
import { afterEach, describe, expect, it } from "vitest";
import { join } from "node:path";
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

// EN: The defaults spelled out, so the check does not depend on the default table under test elsewhere.
// RU: Значения по умолчанию заданы явно, чтобы проверка не зависела от таблицы, проверяемой в другом месте.
const CONFIG: GitConfig = {
  ...DEFAULT_GIT_CONFIG,
  protected_branches: ["main", "dev"],
  remote: "origin",
  name_max_length: 120,
};

const BOLT_ID = "core-naming-1a2b3c4d";
const OWN_BRANCH = `feature/a--construction--core-naming--${INTENT_ID}`;
// EN: Same bolt segment, different intent hash: a bolt of another intent, not this one.
// RU: Тот же сегмент болта, другой хеш интента: болт другого интента, а не этот.
const FOREIGN_BRANCH = "feature/b--construction--core-naming--beta-9f8e7d6c";

// EN: Repository whose only trace of the bolt is its local work branch, which holds the bolt.md that records it, next
// EN: to a branch of another intent with the same bolt segment.
// RU: Репозиторий, где болт оставил след только в своей локальной рабочей ветке с bolt.md, записывающим ее, рядом с
// RU: веткой другого интента с тем же сегментом болта.
function repoWithWorkBranch(): string {
  const { repo } = makeRepoWithRemote();
  const dir = join(makeTempDir("aidlc-wt-"), "w");
  gitSync(repo, "worktree", "add", "-q", "-b", OWN_BRANCH, dir);
  writeFiles(dir, {
    [`memory-bank/bolts/${BOLT_ID}/bolt.md`]: `---\nid: ${BOLT_ID}\nunit: core\nintent: ${INTENT_ID}\nstatus: in-progress\ngit:\n  provider: git\n  branch: ${OWN_BRANCH}\n  worktree: /gone/a\n  base_commit: abc\n---\n`,
  });
  gitSync(dir, "add", "-A");
  gitSync(dir, "commit", "-q", "-m", "docs(core): start the bolt");
  gitSync(repo, "worktree", "remove", "--force", dir);
  gitSync(repo, "branch", FOREIGN_BRANCH);
  return repo;
}

describe("id check of a hashed bolt without --intent", () => {
  it("check-id-uniqueness AC-2 f-11e061bfe38e checkId finds the work branch recorded in the bolt.md of a hashed bolt and not the branch of another intent", async () => {
    const repo = repoWithWorkBranch();
    const result = await checkId({
      root: repo,
      config: CONFIG,
      kind: "bolt",
      id: BOLT_ID,
      fetch: false,
    });
    expect(result.status).toBe("taken");
    expect(result.locations).toContain(`local branch ${OWN_BRANCH}`);
    expect(
      result.locations.filter((item) => item.includes(FOREIGN_BRANCH)),
    ).toEqual([]);
  });

  it("check-id-uniqueness AC-2 f-11e061bfe38e aidlc-git id check --kind bolt without --intent exits 4 with the recorded work branch", async () => {
    const repo = repoWithWorkBranch();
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
    expect(result.code).toBe(4);
    const json = parseSingleJson(result.out);
    expect(json).toMatchObject({
      command: "id check",
      ok: false,
      exit_code: 4,
      result: { status: "taken" },
    });
    const locations = (json["result"] as { locations: string[] }).locations;
    expect(locations).toContain(`local branch ${OWN_BRANCH}`);
    expect(locations.filter((item) => item.includes(FOREIGN_BRANCH))).toEqual(
      [],
    );
  });
});
