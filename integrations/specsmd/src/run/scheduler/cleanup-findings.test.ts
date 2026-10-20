// EN: `aidlc-run cleanup` partial failures and kept items: a failing Orca worker stop does not abort the cleanup of the
// EN: other bolts (finding f-11032a68b8d1), merged bolt branches are deleted when the main work tree is not on the topic
// EN: branch (finding f-9757cbdc44e8), and the merged branch of a dirty worktree is listed in `kept`
// EN: (finding f-16ce92ee9bae).
// RU: Частичные сбои и сохраненные элементы `aidlc-run cleanup`: неудачная остановка воркера Orca не прерывает очистку
// RU: остальных болтов (замечание f-11032a68b8d1), слитые ветки болтов удаляются, когда основное рабочее дерево не на
// RU: ветке topic (замечание f-9757cbdc44e8), а слитая ветка worktree с изменениями указывается в `kept`
// RU: (замечание f-16ce92ee9bae).
import { existsSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import { RefusalError } from "./errors.js";
import type { SchedulerPorts } from "./ports.js";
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
  resultOf,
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

// EN: Bolts A and B with committed work in their worktrees; `integrate` names the bolts merged into the topic branch.
// RU: Болты A и B с закоммиченной работой в своих worktree; `integrate` называет болты, слитые в ветку topic.
function twoBolts(integrate: readonly string[]): {
  repo: string;
  worktrees: Record<string, string>;
} {
  const repo = makeTopicRepo({ [A]: {}, [B]: {} });
  const worktrees: Record<string, string> = {};
  for (const id of [A, B]) {
    worktrees[id] = addBoltWorktree(repo, id);
    commitWork(worktrees[id], id);
  }
  for (const id of integrate) {
    integrateBolt(repo, id);
  }
  return { repo, worktrees };
}

const stopFails = (fake: FakePorts): Partial<SchedulerPorts> => ({
  ...fake.ports,
  stopOrcaWorker: () =>
    Promise.reject(new RefusalError("cannot stop the Orca worker")),
});

describe("cleanup with a failing Orca worker stop", () => {
  it("f-11032a68b8d1 loop-state-resume#AC-6 a failing stop of an already stopped worker does not abort the cleanup of another bolt", async () => {
    // EN: A is unmerged and its worker is gone (a stop of it fails); B is integrated and ran as a subagent.
    // RU: A не слит и его воркер уже остановлен (его остановка завершается сбоем); B интегрирован и работал как subagent.
    const { repo, worktrees } = twoBolts([B]);
    writeRunState(repo, [
      finishedRun(A, {
        handle: `orca-${A}`,
        worktree: worktrees[A] ?? null,
        branch: `bolt/${A}`,
      }),
      finishedRun(B, {
        backend: "subagent",
        handle: null,
        worktree: worktrees[B] ?? null,
        branch: `bolt/${B}`,
      }),
    ]);

    const outcome = await cleanup(repo, stopFails(new FakePorts()));

    expect(outcome.exitCode).toBe(3);
    const result = resultAny<CleanupResult>(outcome);
    expect(result.removed).toEqual(
      expect.arrayContaining([
        item(B, "worktree", worktrees[B] ?? ""),
        item(B, "branch", `bolt/${B}`),
      ]),
    );
    expect(result.kept).toContainEqual({
      ...item(A, "branch", `bolt/${A}`),
      reason: "unmerged",
    });
    expect(boltBranches(repo)).toEqual([`bolt/${A}`]);
    expect(existsSync(worktrees[B] ?? "")).toBe(false);
    expect(
      readRunStateFile(repo).runs.map((entry) => [entry.bolt, entry.status]),
    ).toEqual([
      [A, "finished"],
      [B, "cleaned"],
    ]);
  });

  it("f-11032a68b8d1 loop-state-resume#AC-6 a worker that cannot be stopped is kept and the other bolt is cleaned", async () => {
    // EN: Orca does not answer for A's worker and its stop fails; both bolts are integrated.
    // RU: Orca не отвечает для воркера A, и его остановка завершается сбоем; оба болта интегрированы.
    const { repo, worktrees } = twoBolts([A, B]);
    writeRunState(repo, [
      finishedRun(A, {
        handle: `orca-${A}`,
        worktree: worktrees[A] ?? null,
        branch: `bolt/${A}`,
      }),
      finishedRun(B, {
        backend: "subagent",
        handle: null,
        worktree: worktrees[B] ?? null,
        branch: `bolt/${B}`,
      }),
    ]);
    const fake = new FakePorts({ workers: { [`orca-${A}`]: "unknown" } });

    const outcome = await cleanup(repo, stopFails(fake));

    expect(outcome.exitCode).toBe(3);
    const result = resultAny<CleanupResult>(outcome);
    expect(result.kept).toContainEqual({
      ...item(A, "worker", `orca-${A}`),
      reason: expect.any(String) as string,
    });
    expect(result.removed).not.toContainEqual(item(A, "worker", `orca-${A}`));
    expect(result.removed).toEqual(
      expect.arrayContaining([
        item(B, "worktree", worktrees[B] ?? ""),
        item(B, "branch", `bolt/${B}`),
      ]),
    );
    expect(boltBranches(repo)).not.toContain(`bolt/${B}`);
    expect(
      readRunStateFile(repo).runs.map((entry) => [entry.bolt, entry.status]),
    ).toEqual([
      [A, "finished"],
      [B, "cleaned"],
    ]);
  });
});

describe("cleanup when the main work tree is not on the topic branch", () => {
  it("f-9757cbdc44e8 loop-state-resume#AC-5 merged bolt branches are deleted when the main work tree is on another branch", async () => {
    const repo = makeTopicRepo({ [A]: {} });
    const worktree = addBoltWorktree(repo, A);
    commitWork(worktree, A);
    integrateBolt(repo, A);
    writeRunState(repo, [
      finishedRun(A, {
        backend: "subagent",
        handle: null,
        worktree,
        branch: `bolt/${A}`,
      }),
    ]);
    // EN: The main work tree moves to a branch that lacks the integration merge.
    // RU: Основное рабочее дерево переходит на ветку без слияния интеграции.
    gitSync(repo, "switch", "-q", "-c", "elsewhere", `${TOPIC}~1`);

    const result = resultOf<CleanupResult>(
      await cleanup(repo, new FakePorts().ports),
    );

    expect(result.removed).toEqual(
      expect.arrayContaining([
        item(A, "worktree", worktree),
        item(A, "branch", `bolt/${A}`),
      ]),
    );
    expect(result.kept).toEqual([]);
    expect(boltBranches(repo)).toEqual([]);
    expect(worktreePaths(repo)).toEqual([repo]);
    expect(readRunStateFile(repo).runs.map((entry) => entry.status)).toEqual([
      "cleaned",
    ]);
  });
});

describe("cleanup of a dirty worktree", () => {
  it("f-16ce92ee9bae loop-state-resume#AC-6 the merged branch of a dirty worktree is listed as kept", async () => {
    const { repo, worktrees } = twoBolts([A, B]);
    writeRunState(
      repo,
      [A, B].map((id) =>
        finishedRun(id, {
          handle: `orca-${id}`,
          worktree: worktrees[id] ?? null,
          branch: `bolt/${id}`,
        }),
      ),
    );
    writeFiles(worktrees[A] ?? "", { "notes.txt": "unsaved\n" });
    const fake = new FakePorts({
      workers: { [`orca-${A}`]: "alive", [`orca-${B}`]: "alive" },
    });

    const outcome = await cleanup(repo, fake.ports);

    expect(outcome.exitCode).toBe(3);
    const result = resultAny<CleanupResult>(outcome);
    expect(boltBranches(repo)).toEqual([`bolt/${A}`]);
    expect(result.kept).toContainEqual({
      ...item(A, "worktree", worktrees[A] ?? ""),
      reason: "dirty",
    });
    expect(result.kept).toContainEqual({
      ...item(A, "branch", `bolt/${A}`),
      reason: "dirty",
    });
    expect(result.removed).toEqual(
      expect.arrayContaining([
        item(B, "worktree", worktrees[B] ?? ""),
        item(B, "branch", `bolt/${B}`),
      ]),
    );
  });
});
