// EN: Repro tests of check-id-uniqueness AC-2: a hashed bolt id is taken by its work branch without --intent,
// EN: because the hash of the bolt id identifies the owning intent.
// RU: Тесты воспроизведения check-id-uniqueness AC-2: id болта с хешем занят его рабочей веткой без --intent,
// RU: так как хеш id болта определяет владеющий интент.
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, gitSync } from "../../shared/test-helpers.js";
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
  base_branch: "dev",
  protected_branches: ["main", "dev"],
  remote: "origin",
  name_max_length: 120,
};

const BOLT_ID = "core-naming-1a2b3c4d";
const OWN_BRANCH = `feature/a--construction--core-naming--${INTENT_ID}`;
// EN: Same bolt segment, different intent hash: a bolt of another intent, not this one.
// RU: Тот же сегмент болта, другой хеш интента: болт другого интента, а не этот.
const FOREIGN_BRANCH = "feature/b--construction--core-naming--beta-9f8e7d6c";

// EN: Repository whose only trace of the bolt is its local work branch, next to a branch of another intent.
// RU: Репозиторий, где болт оставил след только в своей локальной рабочей ветке, рядом с веткой другого интента.
function repoWithWorkBranch(): string {
  const { repo } = makeRepoWithRemote();
  gitSync(repo, "branch", OWN_BRANCH);
  gitSync(repo, "branch", FOREIGN_BRANCH);
  return repo;
}

describe("id check of a hashed bolt without --intent", () => {
  it("check-id-uniqueness AC-2 checkId finds the work branch of a hashed bolt from the hash of the bolt id", async () => {
    const repo = repoWithWorkBranch();
    const result = await checkId({
      root: repo,
      config: CONFIG,
      kind: "bolt",
      id: BOLT_ID,
      fetch: false,
    });
    expect(result.status).toBe("taken");
    expect(result.locations).toEqual([`local branch ${OWN_BRANCH}`]);
  });

  it("check-id-uniqueness AC-2 aidlc-git id check --kind bolt without --intent exits 4 with the work branch", async () => {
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
    const locations = (json["result"] as { locations?: unknown }).locations;
    expect(locations).toEqual([`local branch ${OWN_BRANCH}`]);
  });
});
