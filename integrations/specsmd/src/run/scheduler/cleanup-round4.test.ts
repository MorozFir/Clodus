// EN: `aidlc-run cleanup` never removes the worktree or deletes the branch of a bolt whose Orca worker could not be
// EN: stopped and may still run: the worker keeps using its worktree, so the worktree and the branch are kept and
// EN: listed with the reason `worker-alive` until a later cleanup stops the worker (findings f-07ec77d0bd32 and
// EN: f-dc4b67087288).
// RU: `aidlc-run cleanup` никогда не удаляет worktree и ветку болта, чей воркер Orca не удалось остановить и который
// RU: может еще работать: воркер продолжает использовать свой worktree, поэтому worktree и ветка сохраняются и
// RU: указываются с причиной `worker-alive`, пока следующая очистка не остановит воркер (замечания f-07ec77d0bd32 и
// RU: f-dc4b67087288).
import { existsSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import { RefusalError } from "./errors.js";
import type { OrcaWorkerState, SchedulerPorts } from "./ports.js";
import {
  A,
  addBoltWorktree,
  B,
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

const aliveItem = (bolt: string, kind: string, target: string) => ({
  ...item(bolt, kind, target),
  reason: "worker-alive",
});

const cleanup = (repo: string, ports: Partial<SchedulerPorts>) =>
  run(repo, ["cleanup", "--intent", INTENT, "--json"], ports);

// EN: Bolts with committed work in their worktrees, integrated into the topic branch, each with an ended Orca run.
// RU: Болты с закоммиченной работой в своих worktree, интегрированные в ветку topic, у каждого завершенный запуск
// RU: на Orca.
function integratedBolts(ids: readonly string[]): {
  repo: string;
  worktrees: Record<string, string>;
} {
  const repo = makeTopicRepo(Object.fromEntries(ids.map((id) => [id, {}])));
  const worktrees: Record<string, string> = {};
  for (const id of ids) {
    const worktree = addBoltWorktree(repo, id);
    commitWork(worktree, id);
    integrateBolt(repo, id);
    worktrees[id] = worktree;
  }
  writeRunState(
    repo,
    ids.map((id) =>
      finishedRun(id, {
        handle: `orca-${id}`,
        worktree: worktrees[id] ?? null,
        branch: `bolt/${id}`,
      }),
    ),
  );
  return { repo, worktrees };
}

// EN: Ports whose stop of the worker of A always fails while Orca reports it `state`; other workers stop normally.
// RU: Порты, у которых остановка воркера A всегда завершается сбоем, а Orca сообщает его состояние `state`; другие
// RU: воркеры останавливаются обычно.
function failingStopOfA(
  state: OrcaWorkerState,
  others: readonly string[] = [],
): Partial<SchedulerPorts> {
  const workers: Record<string, OrcaWorkerState> = { [`orca-${A}`]: state };
  for (const id of others) {
    workers[`orca-${id}`] = "alive";
  }
  const fake = new FakePorts({ workers });
  const stop = fake.ports.stopOrcaWorker;
  return {
    ...fake.ports,
    stopOrcaWorker: (handle: string) =>
      handle === `orca-${A}` || stop === undefined
        ? Promise.reject(
            new RefusalError(`cannot stop the Orca worker ${handle}`),
          )
        : stop(handle),
  };
}

// EN: Checks the outcome of a cleanup that could not stop the worker of A: the worker, the worktree and the branch of
// EN: A are kept as `worker-alive`, nothing of A is removed, the worktree stays registered and on disk, bolt/A stays,
// EN: the run of A stays `finished` and the command exits 3.
// RU: Проверяет результат очистки, которая не смогла остановить воркер A: воркер, worktree и ветка A сохраняются как
// RU: `worker-alive`, ничего из A не удаляется, worktree остается зарегистрированным и на диске, bolt/A остается,
// RU: запуск A остается `finished`, и команда завершается с кодом 3.
function expectWorkerHeld(
  repo: string,
  worktree: string,
  outcome: Awaited<ReturnType<typeof cleanup>>,
): void {
  expect(worktreePaths(repo)).toContain(worktree);
  expect(existsSync(worktree)).toBe(true);
  expect(boltBranches(repo)).toContain(`bolt/${A}`);
  const result = resultAny<CleanupResult>(outcome);
  expect(result.removed.filter((entry) => entry.bolt === A)).toEqual([]);
  expect(result.kept.filter((entry) => entry.bolt === A)).toHaveLength(3);
  expect(result.kept).toEqual(
    expect.arrayContaining([
      aliveItem(A, "worker", `orca-${A}`),
      aliveItem(A, "worktree", worktree),
      aliveItem(A, "branch", `bolt/${A}`),
    ]),
  );
  expect(outcome.exitCode).toBe(3);
  expect(readRunStateFile(repo).runs[0]?.status).toBe("finished");
}

describe("cleanup of a bolt whose Orca worker could not be stopped", () => {
  it("f-07ec77d0bd32 loop-state-resume#AC-5 a worker whose stop fails while Orca reports it alive keeps its worktree and branch as worker-alive", async () => {
    // EN: The run of A ended; worker-stop fails and worker-show answers running.
    // RU: Запуск A завершен; worker-stop завершается сбоем, а worker-show отвечает running.
    const { repo, worktrees } = integratedBolts([A]);
    const worktree = worktrees[A] ?? "";

    const outcome = await cleanup(repo, failingStopOfA("alive"));

    expectWorkerHeld(repo, worktree, outcome);
    expect(worktreePaths(repo)).toEqual([repo, worktree]);
    expect(boltBranches(repo)).toEqual([`bolt/${A}`]);
    expect(resultAny<CleanupResult>(outcome).removed).toEqual([]);
  });

  it("f-07ec77d0bd32 loop-state-resume#AC-5 a worker whose stop fails while Orca reports it unknown keeps its worktree and branch as worker-alive", async () => {
    // EN: The run of A ended; worker-stop fails and Orca cannot tell whether the worker runs.
    // RU: Запуск A завершен; worker-stop завершается сбоем, и Orca не может сказать, работает ли воркер.
    const { repo, worktrees } = integratedBolts([A]);
    const worktree = worktrees[A] ?? "";

    const outcome = await cleanup(repo, failingStopOfA("unknown"));

    expectWorkerHeld(repo, worktree, outcome);
    expect(worktreePaths(repo)).toEqual([repo, worktree]);
    expect(boltBranches(repo)).toEqual([`bolt/${A}`]);
    expect(resultAny<CleanupResult>(outcome).removed).toEqual([]);
  });

  it("f-07ec77d0bd32 loop-state-resume#AC-5 a later cleanup that stops the worker removes the held worktree and branch", async () => {
    // EN: The first cleanup cannot stop the worker of A; the second one stops it.
    // RU: Первая очистка не может остановить воркер A; вторая останавливает его.
    const { repo, worktrees } = integratedBolts([A]);
    const worktree = worktrees[A] ?? "";
    const first = await cleanup(repo, failingStopOfA("alive"));
    expectWorkerHeld(repo, worktree, first);

    const second = await cleanup(
      repo,
      new FakePorts({ workers: { [`orca-${A}`]: "alive" } }).ports,
    );

    expect(second.exitCode).toBe(0);
    const result = resultAny<CleanupResult>(second);
    expect(result.kept).toEqual([]);
    expect(result.removed).toEqual(
      expect.arrayContaining([
        item(A, "worker", `orca-${A}`),
        item(A, "worktree", worktree),
        item(A, "branch", `bolt/${A}`),
      ]),
    );
    expect(worktreePaths(repo)).toEqual([repo]);
    expect(boltBranches(repo)).toEqual([]);
    expect(readRunStateFile(repo).runs.map((entry) => entry.status)).toEqual([
      "cleaned",
    ]);
  });

  it("f-07ec77d0bd32 loop-state-resume#AC-5 a later cleanup after Orca reports the worker dead removes the held worktree and branch", async () => {
    // EN: The first cleanup cannot stop the worker of A; before the second one the worker exits, its stop still fails
    // EN: and worker-show answers dead.
    // RU: Первая очистка не может остановить воркер A; до второй воркер завершается, его остановка по-прежнему
    // RU: завершается сбоем, а worker-show отвечает dead.
    const { repo, worktrees } = integratedBolts([A]);
    const worktree = worktrees[A] ?? "";
    const first = await cleanup(repo, failingStopOfA("alive"));
    expectWorkerHeld(repo, worktree, first);

    const second = await cleanup(repo, failingStopOfA("dead"));

    expect(second.exitCode).toBe(0);
    const result = resultAny<CleanupResult>(second);
    expect(result.kept).toEqual([]);
    expect(result.absent).toContainEqual(item(A, "worker", `orca-${A}`));
    expect(result.removed).toEqual(
      expect.arrayContaining([
        item(A, "worktree", worktree),
        item(A, "branch", `bolt/${A}`),
      ]),
    );
    expect(worktreePaths(repo)).toEqual([repo]);
    expect(boltBranches(repo)).toEqual([]);
    expect(readRunStateFile(repo).runs.map((entry) => entry.status)).toEqual([
      "cleaned",
    ]);
  });
});

describe("cleanup of a worker that could not be stopped next to other items", () => {
  it("f-dc4b67087288 loop-state-resume#AC-5 the worktree and branch of a worker that could not be stopped while Orca is unreachable are kept in the same cleanup", async () => {
    // EN: worker-stop fails and worker-show fails too, so the state of the worker is unknown.
    // RU: worker-stop завершается сбоем, worker-show тоже, поэтому состояние воркера неизвестно.
    const { repo, worktrees } = integratedBolts([A]);
    const worktree = worktrees[A] ?? "";
    const ports: Partial<SchedulerPorts> = {
      ...failingStopOfA("alive"),
      orcaWorker: (handle: string) =>
        Promise.reject(new RefusalError(`Orca is unreachable for ${handle}`)),
    };

    const outcome = await cleanup(repo, ports);

    expectWorkerHeld(repo, worktree, outcome);
    expect(worktreePaths(repo)).toEqual([repo, worktree]);
    expect(boltBranches(repo)).toEqual([`bolt/${A}`]);
  });

  it("f-dc4b67087288 loop-state-resume#AC-6 a worker that could not be stopped holds only its own bolt and the other bolt is cleaned", async () => {
    // EN: The stop of the worker of A fails while Orca reports it alive; the worker of B stops normally.
    // RU: Остановка воркера A завершается сбоем, а Orca сообщает, что он работает; воркер B останавливается обычно.
    const { repo, worktrees } = integratedBolts([A, B]);
    const worktreeA = worktrees[A] ?? "";
    const worktreeB = worktrees[B] ?? "";

    const outcome = await cleanup(repo, failingStopOfA("alive", [B]));

    expectWorkerHeld(repo, worktreeA, outcome);
    const result = resultAny<CleanupResult>(outcome);
    expect(result.kept.filter((entry) => entry.bolt === B)).toEqual([]);
    expect(result.removed).toEqual(
      expect.arrayContaining([
        item(B, "worker", `orca-${B}`),
        item(B, "worktree", worktreeB),
        item(B, "branch", `bolt/${B}`),
      ]),
    );
    expect(worktreePaths(repo)).toEqual([repo, worktreeA]);
    expect(boltBranches(repo)).toEqual([`bolt/${A}`]);
    expect(readRunStateFile(repo).runs.map((entry) => entry.status)).toEqual([
      "finished",
      "cleaned",
    ]);
  });
});
