// EN: `aidlc-run cleanup` keeps the guard of `git branch -d`: a merged bolt branch that is still checked out in a
// EN: worktree that the cleanup did not remove is never deleted (findings f-bf199204b733 and f-c7cf79d54458). A failed
// EN: stop of the Orca worker of an ended run is not reported as `running`: a worker that Orca reports dead counts as
// EN: already absent, a worker that may still run is kept with its own reason and stopped again by the next cleanup
// EN: (finding f-4bd07b90e4fb).
// RU: `aidlc-run cleanup` сохраняет защиту `git branch -d`: слитая ветка болта, все еще выбранная в worktree, который
// RU: очистка не удалила, никогда не удаляется (замечания f-bf199204b733 и f-c7cf79d54458). Неудачная остановка воркера
// RU: Orca завершенного запуска не сообщается как `running`: воркер, который Orca считает остановленным, считается уже
// RU: отсутствующим, а воркер, который может еще работать, сохраняется со своей причиной и снова останавливается
// RU: следующей очисткой (замечание f-4bd07b90e4fb).
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, gitSync } from "../../shared/test-helpers.js";
import { RefusalError } from "./errors.js";
import type { OrcaWorkerState, SchedulerPorts } from "./ports.js";
import {
  A,
  addBoltWorktree,
  boltBranches,
  commitWork,
  FakePorts,
  finishedRun,
  INTENT,
  integrateBolt,
  makeTopicRepo,
  readRunStateFile,
  resultAny,
  run,
  TOPIC,
  worktreePaths,
  writeRunState,
} from "./test-helpers.js";
import type { CleanupResult } from "./types.js";

afterEach(cleanupTempDirs);

const item = (bolt: string, kind: string, target: string) => ({
  bolt,
  kind,
  target,
});

const cleanup = (repo: string, ports: Partial<SchedulerPorts>) =>
  run(repo, ["cleanup", "--intent", INTENT, "--json"], ports);

// EN: Registered worktrees whose checked-out branch no longer exists.
// RU: Зарегистрированные worktree, чья выбранная ветка больше не существует.
function worktreesOnMissingBranch(repo: string): string[] {
  const heads = new Set(
    gitSync(repo, "for-each-ref", "--format=%(refname)", "refs/heads/").split(
      "\n",
    ),
  );
  const orphaned: string[] = [];
  let path = "";
  for (const line of gitSync(repo, "worktree", "list", "--porcelain").split(
    "\n",
  )) {
    if (line.startsWith("worktree ")) {
      path = line.slice("worktree ".length);
    } else if (line.startsWith("branch ")) {
      const ref = line.slice("branch ".length);
      if (!heads.has(ref)) {
        orphaned.push(path);
      }
    }
  }
  return orphaned;
}

// EN: Bolt A with committed work in its worktree, integrated into the topic branch.
// RU: Болт A с закоммиченной работой в своем worktree, интегрированный в ветку topic.
function integratedBolt(): { repo: string; worktree: string } {
  const repo = makeTopicRepo({ [A]: {} });
  const worktree = addBoltWorktree(repo, A);
  commitWork(worktree, A);
  integrateBolt(repo, A);
  return { repo, worktree };
}

// EN: Cleans bolt A whose worktree is recorded as `recorded` and checks that bolt/A is not deleted from under a
// EN: registered worktree: either the worktree on bolt/A was removed together with the branch, or the branch is kept
// EN: and listed.
// RU: Очищает болт A, чей worktree записан как `recorded`, и проверяет, что bolt/A не удалена из-под
// RU: зарегистрированного worktree: либо worktree на bolt/A удален вместе с веткой, либо ветка сохранена и указана в
// RU: результате.
async function expectBranchNotDeletedFromUnder(
  repo: string,
  recorded: string,
): Promise<void> {
  writeRunState(repo, [
    finishedRun(A, {
      backend: "subagent",
      handle: null,
      worktree: recorded,
      branch: `bolt/${A}`,
    }),
  ]);

  const outcome = await cleanup(repo, new FakePorts().ports);

  expect(worktreesOnMissingBranch(repo)).toEqual([]);
  const result = resultAny<CleanupResult>(outcome);
  const branchLeft = boltBranches(repo).includes(`bolt/${A}`);
  const isBranch = (entry: { kind: string; target: string }): boolean =>
    entry.kind === "branch" && entry.target === `bolt/${A}`;
  expect(result.kept.some(isBranch)).toBe(branchLeft);
  expect(result.removed.some(isBranch)).toBe(!branchLeft);
  expect(outcome.exitCode).toBe(branchLeft ? 3 : 0);
  expect(readRunStateFile(repo).runs.map((entry) => entry.status)).toEqual([
    branchLeft ? "finished" : "cleaned",
  ]);
}

describe("cleanup of a merged bolt branch that is still checked out", () => {
  it("f-c7cf79d54458 loop-state-resume#AC-5 a merged bolt branch checked out in a moved worktree is not deleted from under it", async () => {
    // EN: The worktree was moved with `git worktree move`; run-state.json still records the old path.
    // RU: Worktree перемещен через `git worktree move`; run-state.json все еще хранит старый путь.
    const { repo, worktree } = integratedBolt();
    gitSync(repo, "worktree", "move", worktree, `${worktree}-moved`);

    await expectBranchNotDeletedFromUnder(repo, worktree);
  });

  it("f-bf199204b733 loop-state-resume#AC-5 a merged bolt branch checked out in a worktree recorded with a trailing slash is not deleted from under it", async () => {
    // EN: run-state.json records the worktree with a trailing slash; git lists it without one.
    // RU: run-state.json хранит путь worktree с завершающей косой чертой; git выводит его без нее.
    const { repo, worktree } = integratedBolt();

    await expectBranchNotDeletedFromUnder(repo, `${worktree}/`);
  });

  it("f-bf199204b733 loop-state-resume#AC-5 a merged bolt branch checked out in the main work tree is kept and listed", async () => {
    // EN: The main work tree is on bolt/A, which is merged into the topic branch.
    // RU: Основное рабочее дерево на bolt/A, которая слита в ветку topic.
    const repo = makeTopicRepo({ [A]: {} });
    gitSync(repo, "switch", "-q", "-c", `bolt/${A}`);
    commitWork(repo, A);
    gitSync(repo, "switch", "-q", TOPIC);
    integrateBolt(repo, A);
    gitSync(repo, "switch", "-q", `bolt/${A}`);
    writeRunState(repo, [
      finishedRun(A, {
        backend: "subagent",
        handle: null,
        worktree: repo,
        branch: `bolt/${A}`,
      }),
    ]);

    const outcome = await cleanup(repo, new FakePorts().ports);

    expect(outcome.exitCode).toBe(3);
    const result = resultAny<CleanupResult>(outcome);
    expect(result.kept).toContainEqual({
      ...item(A, "branch", `bolt/${A}`),
      reason: expect.any(String) as string,
    });
    expect(result.removed).not.toContainEqual(item(A, "branch", `bolt/${A}`));
    expect(boltBranches(repo)).toEqual([`bolt/${A}`]);
    expect(worktreesOnMissingBranch(repo)).toEqual([]);
    expect(worktreePaths(repo)).toEqual([repo]);
    expect(readRunStateFile(repo).runs.map((entry) => entry.status)).toEqual([
      "finished",
    ]);
  });
});

describe("cleanup when the stop of an Orca worker fails", () => {
  // EN: Ports whose worker stop always fails and that count the stop attempts.
  // RU: Порты, у которых остановка воркера всегда завершается сбоем и которые считают попытки остановки.
  function failingStop(state: OrcaWorkerState): {
    ports: Partial<SchedulerPorts>;
    attempts: string[];
  } {
    const fake = new FakePorts({ workers: { [`orca-${A}`]: state } });
    const attempts: string[] = [];
    return {
      attempts,
      ports: {
        ...fake.ports,
        stopOrcaWorker: (handle: string) => {
          attempts.push(handle);
          return Promise.reject(
            new RefusalError(`cannot stop the Orca worker ${handle}`),
          );
        },
      },
    };
  }

  it("f-4bd07b90e4fb loop-state-resume#AC-5 a worker that Orca reports dead is not kept when its stop fails and the bolt is cleaned", async () => {
    // EN: The dispatch of A is already released: worker-stop fails, worker-show answers dead.
    // RU: Отправка A уже освобождена: worker-stop завершается сбоем, worker-show отвечает dead.
    const { repo, worktree } = integratedBolt();
    writeRunState(repo, [
      finishedRun(A, {
        handle: `orca-${A}`,
        worktree,
        branch: `bolt/${A}`,
      }),
    ]);
    const { ports } = failingStop("dead");

    const outcome = await cleanup(repo, ports);

    expect(outcome.exitCode).toBe(0);
    const result = resultAny<CleanupResult>(outcome);
    expect(result.kept).toEqual([]);
    expect(result.absent).toContainEqual(item(A, "worker", `orca-${A}`));
    expect(result.removed).toEqual(
      expect.arrayContaining([
        item(A, "worktree", worktree),
        item(A, "branch", `bolt/${A}`),
      ]),
    );
    expect(boltBranches(repo)).toEqual([]);
    expect(worktreePaths(repo)).toEqual([repo]);
    expect(readRunStateFile(repo).runs.map((entry) => entry.status)).toEqual([
      "cleaned",
    ]);
  });

  it.each<OrcaWorkerState>(["alive", "unknown"])(
    "f-4bd07b90e4fb loop-state-resume#AC-6 a worker whose stop fails while Orca reports it %s is kept with a reason other than running and stopped again by the next cleanup",
    async (state) => {
      // EN: The run of A ended; the stop of its worker fails on every call and Orca does not report the worker dead.
      // RU: Запуск A завершен; остановка его воркера завершается сбоем при каждом вызове, и Orca не сообщает, что
      // RU: воркер остановлен.
      const { repo, worktree } = integratedBolt();
      writeRunState(repo, [
        finishedRun(A, {
          handle: `orca-${A}`,
          worktree,
          branch: `bolt/${A}`,
        }),
      ]);
      const { ports, attempts } = failingStop(state);

      const first = await cleanup(repo, ports);
      const second = await cleanup(repo, ports);

      for (const outcome of [first, second]) {
        expect(outcome.exitCode).toBe(3);
        const kept = resultAny<CleanupResult>(outcome).kept.filter(
          (entry) => entry.kind === "worker" && entry.bolt === A,
        );
        expect(kept.map((entry) => entry.target)).toEqual([`orca-${A}`]);
        const reason = kept[0]?.reason ?? "";
        expect(reason).not.toBe("");
        // EN: The run ended, the branch is merged and the worktree is clean, so none of these reasons applies.
        // RU: Запуск завершен, ветка слита и worktree чист, поэтому ни одна из этих причин не подходит.
        expect(["running", "unmerged", "dirty"]).not.toContain(reason);
      }
      expect(attempts).toEqual([`orca-${A}`, `orca-${A}`]);
      expect(readRunStateFile(repo).runs.map((entry) => entry.status)).toEqual([
        "finished",
      ]);
    },
  );
});
