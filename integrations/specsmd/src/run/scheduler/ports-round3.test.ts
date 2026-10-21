// EN: The git port of the cleanup keeps the guard of `git branch -d`: a merged bolt branch that is checked out in a
// EN: linked worktree or in the main work tree is not deleted (findings f-bf199204b733 and f-c7cf79d54458).
// RU: Порт git очистки сохраняет защиту `git branch -d`: слитая ветка болта, выбранная в связанном worktree или в
// RU: основном рабочем дереве, не удаляется (замечания f-bf199204b733 и f-c7cf79d54458).
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, gitSync } from "../../shared/test-helpers.js";
import { defaultPorts } from "./ports.js";
import {
  A,
  addBoltWorktree,
  boltBranches,
  commitWork,
  integrateBolt,
  makeTopicRepo,
  TOPIC,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

// EN: Full ref name of HEAD of a work tree; git fails when HEAD is detached.
// RU: Полное имя ссылки HEAD рабочего дерева; git завершается ошибкой при отсоединенном HEAD.
const headBranch = (dir: string): string =>
  gitSync(dir, "symbolic-ref", "--quiet", "HEAD");

// EN: Calls the real branchDelete of bolt/A into the topic branch; true when it refused (rejected).
// RU: Вызывает настоящий branchDelete для bolt/A в ветку topic; true, если он отказал (отклонил).
async function deleteRefused(repo: string): Promise<boolean> {
  try {
    await defaultPorts().git.branchDelete(
      repo,
      `bolt/${A}`,
      `refs/heads/${TOPIC}`,
    );
    return false;
  } catch {
    return true;
  }
}

describe("branchDelete of a branch that is checked out", () => {
  it("f-bf199204b733 loop-state-resume#AC-5 a merged bolt branch checked out in a linked worktree is refused and kept", async () => {
    // EN: bolt/A is merged into the topic branch and is still checked out in its worktree.
    // RU: bolt/A слит в ветку topic и все еще выбран в своем worktree.
    const repo = makeTopicRepo({ [A]: {} });
    const worktree = addBoltWorktree(repo, A);
    commitWork(worktree, A);
    integrateBolt(repo, A);
    const tip = gitSync(repo, "rev-parse", `refs/heads/bolt/${A}`);

    const refused = await deleteRefused(repo);

    expect(boltBranches(repo)).toEqual([`bolt/${A}`]);
    expect(refused).toBe(true);
    expect(gitSync(repo, "rev-parse", `refs/heads/bolt/${A}`)).toBe(tip);
    expect(headBranch(worktree)).toBe(`refs/heads/bolt/${A}`);
  });

  it("f-bf199204b733 loop-state-resume#AC-5 a merged bolt branch checked out in the main work tree is refused and kept", async () => {
    // EN: The main work tree is on bolt/A, which is merged into the topic branch.
    // RU: Основное рабочее дерево на bolt/A, которая слита в ветку topic.
    const repo = makeTopicRepo({ [A]: {} });
    gitSync(repo, "switch", "-q", "-c", `bolt/${A}`);
    commitWork(repo, A);
    gitSync(repo, "switch", "-q", TOPIC);
    integrateBolt(repo, A);
    gitSync(repo, "switch", "-q", `bolt/${A}`);

    const refused = await deleteRefused(repo);

    expect(boltBranches(repo)).toEqual([`bolt/${A}`]);
    expect(refused).toBe(true);
    expect(headBranch(repo)).toBe(`refs/heads/bolt/${A}`);
    expect(gitSync(repo, "rev-parse", "--verify", "HEAD")).not.toBe("");
  });

  it("f-c7cf79d54458 loop-state-resume#AC-5 a merged bolt branch checked out in a moved worktree is refused and kept", async () => {
    // EN: The worktree of A was moved with `git worktree move`; bolt/A stays checked out at the new path.
    // RU: Worktree болта A перемещен через `git worktree move`; bolt/A остается выбранной по новому пути.
    const repo = makeTopicRepo({ [A]: {} });
    const worktree = addBoltWorktree(repo, A);
    commitWork(worktree, A);
    integrateBolt(repo, A);
    const moved = `${worktree}-moved`;
    gitSync(repo, "worktree", "move", worktree, moved);

    const refused = await deleteRefused(repo);

    expect(boltBranches(repo)).toEqual([`bolt/${A}`]);
    expect(refused).toBe(true);
    expect(headBranch(moved)).toBe(`refs/heads/bolt/${A}`);
  });
});
