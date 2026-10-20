// EN: The coordinator loop over the fixture DAG "A, B independent, C requires A and B" with a fake backend on a real
// EN: repository: `next`, start, a simulated restart, finish, integration, `next` again and `cleanup`.
// RU: Цикл координатора на DAG фикстуры "A, B независимы, C требует A и B" с поддельным исполнителем на настоящем
// RU: репозитории: `next`, запуск, имитация перезапуска, завершение, интеграция, снова `next` и `cleanup`.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import { DEFAULT_LIMITS } from "./limits.js";
import { markFinished, recordRun, setHandle } from "./state.js";
import {
  A,
  addBoltWorktree,
  B,
  boltBranches,
  C,
  commitWork,
  FakePorts,
  INTENT,
  integrateBolt,
  makeTopicRepo,
  manualClock,
  readRunStateFile,
  resultOf,
  runStateFile,
  worktreePaths,
  type StateView,
} from "./test-helpers.js";
import { runSchedulerCommand } from "./commands.js";
import type { CleanupResult, NextResult, RunEntry } from "./types.js";

afterEach(cleanupTempDirs);

describe("loop-state-resume loop fixture", () => {
  it("loop-state-resume#AC-7 two independent bolts run concurrently, the dependent bolt starts after both are integrated", async () => {
    const repo = makeTopicRepo({ [A]: {}, [B]: {}, [C]: { requires: [A, B] } });
    const clock = manualClock();
    // EN: The fake backend: Orca workers that the test marks alive or dead; the integration check is the real one.
    // RU: Поддельный исполнитель: воркеры Orca, которые тест помечает живыми или мертвыми; проверка интеграции настоящая.
    const backend = new FakePorts({ realIntegration: true });
    const command = async <T>(...argv: string[]): Promise<T> =>
      resultOf<T>(
        await runSchedulerCommand([...argv, "--intent", INTENT, "--json"], {
          root: repo,
          now: clock.now,
          ports: backend.ports,
        }),
      );
    const worktrees: Record<string, string> = {};
    const start = async (id: string): Promise<void> => {
      worktrees[id] = addBoltWorktree(repo, id);
      await recordRun(
        repo,
        INTENT,
        {
          bolt: id,
          backend: "orca",
          rule: "fixture",
          model: "fixture-model",
          effort: null,
          worktree: worktrees[id] ?? null,
          branch: `bolt/${id}`,
          limits: DEFAULT_LIMITS,
        },
        { now: clock.now },
      );
      await setHandle(repo, INTENT, id, `orca-${id}`, { now: clock.now });
      backend.workers.set(`orca-${id}`, "alive");
    };
    const finish = async (id: string): Promise<void> => {
      commitWork(worktrees[id] ?? "", id);
      await markFinished(repo, INTENT, id, "finished", { now: clock.now });
      backend.workers.set(`orca-${id}`, "dead");
    };

    const first = await command<NextResult>("next");
    expect(first.ready).toEqual([A, B]);
    for (const id of first.ready) {
      await start(id);
      clock.advance(60);
    }

    // EN: Simulated coordinator restart: nothing is kept in memory; the state is read back from the file.
    // RU: Имитация перезапуска координатора: в памяти ничего не сохраняется; состояние читается из файла.
    const stateFile = readFileSync(runStateFile(repo), "utf8");
    const restarted = await command<StateView>("state");
    const again = await command<StateView>("state");
    expect(restarted.runs.map((entry) => [entry.bolt, entry.status])).toEqual([
      [A, "running"],
      [B, "running"],
    ]);
    expect(again).toEqual(restarted);
    expect(readFileSync(runStateFile(repo), "utf8")).toBe(stateFile);
    expect(restarted.running).toEqual([A, B]);

    await finish(A);
    clock.advance(60);
    await finish(B);
    clock.advance(60);
    const beforeIntegration = await command<NextResult>("next");
    expect(beforeIntegration.ready).toEqual([]);
    expect(beforeIntegration.blocked.map((item) => item.bolt)).toEqual([C]);

    integrateBolt(repo, A);
    integrateBolt(repo, B);
    const integratedAt = clock.iso();
    clock.advance(60);
    const afterIntegration = await command<NextResult>("next");
    expect(afterIntegration.ready).toEqual([C]);
    await start(C);
    clock.advance(60);
    await finish(C);
    integrateBolt(repo, C);
    clock.advance(60);

    const cleaned = await command<CleanupResult>("cleanup");

    expect(cleaned.kept).toEqual([]);
    expect(worktreePaths(repo)).toEqual([repo]);
    expect(boltBranches(repo)).toEqual([]);
    const runs = readRunStateFile(repo).runs;
    const runOf = (id: string): RunEntry => {
      const found = runs.find((entry) => entry.bolt === id);
      expect(found, id).toBeDefined();
      return found as RunEntry;
    };
    const interval = (entry: RunEntry): [number, number] => [
      Date.parse(entry.started),
      Date.parse(entry.ended ?? ""),
    ];
    const [aStart, aEnd] = interval(runOf(A));
    const [bStart, bEnd] = interval(runOf(B));
    const [cStart] = interval(runOf(C));
    expect(aStart < bEnd && bStart < aEnd).toBe(true);
    expect(cStart).toBeGreaterThan(
      Math.max(aEnd, bEnd, Date.parse(integratedAt)),
    );
    expect(runs.map((entry) => entry.status)).toEqual([
      "cleaned",
      "cleaned",
      "cleaned",
    ]);
  });
});
