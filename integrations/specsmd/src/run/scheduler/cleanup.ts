// EN: Cleanup of an intent: stops the Orca workers of ended runs, then removes their bolt worktrees
// EN: (`git worktree remove`) and deletes their bolt branches (`git branch -d`), and marks the runs `cleaned`. Items of a
// EN: run without `ended` are kept (`running`), an unmerged branch (`unmerged`) and a worktree with changes (`dirty`)
// EN: too. Only worktrees registered in `git worktree list` on the branch `bolt/<id>` of a run of the intent are removed.
// RU: Очистка интента: останавливает воркеры Orca завершенных запусков, затем удаляет их worktree болтов
// RU: (`git worktree remove`) и ветки болтов (`git branch -d`) и помечает запуски `cleaned`. Элементы запуска без
// RU: `ended` сохраняются (`running`), как и неслитая ветка (`unmerged`) и worktree с изменениями (`dirty`). Удаляются
// RU: только worktree, зарегистрированные в `git worktree list` на ветке `bolt/<id>` запуска интента.
import { resolvePorts, topicBranchOf, type SchedulerPorts } from "./ports.js";
import { markCleaned, readRunState } from "./state.js";
import type {
  CleanupItem,
  CleanupResult,
  KeepReason,
  KeptItem,
  RunEntry,
} from "./types.js";

/**
 * EN: Context of the cleanup.
 * RU: Контекст очистки.
 */
export interface CleanupContext {
  readonly root: string;
  readonly now?: () => Date;
  readonly ports?: Partial<SchedulerPorts>;
}

const unique = <T>(values: readonly T[]): T[] => [...new Set(values)];

/**
 * EN: Cleans the intent, or only `bolt` when given. A bolt whose latest run has no `ended` keeps all its items
 * EN: (`running`). For an ended bolt the Orca workers of its runs are stopped first, then its worktree is removed (kept
 * EN: as `dirty` with uncommitted changes, as `unmerged` when the branch is not merged into the topic branch), then its
 * EN: branch is deleted with `git branch -d` (kept as `unmerged`). A worktree that is not registered on `bolt/<id>` or
 * EN: is the main work tree is never removed and is reported as absent. The runs of a bolt without kept items are marked
 * EN: `cleaned`.
 * RU: Очищает интент или только `bolt`, если он задан. Болт, у последнего запуска которого нет `ended`, сохраняет все
 * RU: свои элементы (`running`). У завершенного болта сначала останавливаются воркеры Orca его запусков, затем удаляется
 * RU: worktree (сохраняется как `dirty` при незакоммиченных изменениях и как `unmerged`, если ветка не слита в ветку
 * RU: topic), затем ветка удаляется через `git branch -d` (сохраняется как `unmerged`). Worktree, не зарегистрированный
 * RU: на `bolt/<id>` или являющийся основным деревом, никогда не удаляется и сообщается как отсутствующий. Запуски
 * RU: болта без сохраненных элементов помечаются `cleaned`.
 */
export async function cleanupIntent(
  ctx: CleanupContext,
  options: { readonly intent: string; readonly bolt?: string },
): Promise<CleanupResult> {
  const ports = resolvePorts(ctx.ports);
  const { root } = ctx;
  const { intent } = options;
  const state = await readRunState(root, intent);

  const groups = new Map<string, { run: RunEntry; index: number }[]>();
  for (const [index, run] of state.runs.entries()) {
    if (options.bolt !== undefined && run.bolt !== options.bolt) {
      continue;
    }
    groups.set(run.bolt, [...(groups.get(run.bolt) ?? []), { run, index }]);
  }

  const topic = await topicBranchOf(root, intent);
  const into =
    topic !== undefined && (await ports.git.branchExists(root, topic))
      ? `refs/heads/${topic}`
      : "HEAD";
  const registered = await ports.git.worktreeList(root);

  const removed: CleanupItem[] = [];
  const kept: KeptItem[] = [];
  const absent: CleanupItem[] = [];
  const cleaned: number[] = [];

  for (const [bolt, entries] of groups) {
    if (entries.every(({ run }) => run.status === "cleaned")) {
      continue;
    }
    const runs = entries.map(({ run }) => run);
    const latest = runs[runs.length - 1] as RunEntry;
    const handles = unique(
      runs.flatMap((run) =>
        run.backend === "orca" && run.handle !== null ? [run.handle] : [],
      ),
    );
    const worktrees = unique(
      runs.flatMap((run) => (run.worktree === null ? [] : [run.worktree])),
    );
    const branch = `bolt/${bolt}`;
    const branches = unique(
      runs.flatMap((run) => (run.branch === branch ? [branch] : [])),
    );
    const keptBefore = kept.length;

    if (latest.ended === null) {
      const hold = (kind: CleanupItem["kind"], target: string): void => {
        kept.push({ bolt, kind, target, reason: "running" });
      };
      handles.forEach((handle) => {
        hold("worker", handle);
      });
      worktrees.forEach((path) => {
        hold("worktree", path);
      });
      branches.forEach((name) => {
        hold("branch", name);
      });
      continue;
    }

    for (const handle of handles) {
      try {
        await ports.stopOrcaWorker(handle);
        removed.push({ bolt, kind: "worker", target: handle });
      } catch {
        // EN: A worker that cannot be stopped is kept and does not stop the cleanup of the other items and bolts.
        // RU: Воркер, который не удалось остановить, сохраняется и не прерывает очистку остальных элементов и болтов.
        kept.push({ bolt, kind: "worker", target: handle, reason: "running" });
      }
    }

    const exists = new Map<string, boolean>();
    const merged = new Map<string, boolean>();
    for (const name of branches) {
      const present = await ports.git.branchExists(root, name);
      exists.set(name, present);
      merged.set(name, present && (await ports.git.isMerged(root, name, into)));
    }
    const unmerged = branches.some(
      (name) => exists.get(name) === true && merged.get(name) !== true,
    );
    const keep = (
      kind: CleanupItem["kind"],
      target: string,
      reason: KeepReason,
    ): void => {
      kept.push({ bolt, kind, target, reason });
    };

    let held: KeepReason | undefined;
    for (const path of worktrees) {
      const item: CleanupItem = { bolt, kind: "worktree", target: path };
      const entry = registered.find((candidate) => candidate.path === path);
      if (
        entry === undefined ||
        entry === registered[0] ||
        entry.branch !== branch
      ) {
        absent.push(item);
      } else if (!(await ports.pathExists(path))) {
        await ports.git.worktreePrune(root);
        absent.push(item);
      } else if (!(await ports.git.isClean(path))) {
        keep("worktree", path, "dirty");
        held ??= "dirty";
      } else if (unmerged) {
        keep("worktree", path, "unmerged");
        held ??= "unmerged";
      } else {
        await ports.git.worktreeRemove(root, path);
        removed.push(item);
      }
    }

    for (const name of branches) {
      const item: CleanupItem = { bolt, kind: "branch", target: name };
      if (exists.get(name) !== true) {
        absent.push(item);
      } else if (merged.get(name) !== true) {
        keep("branch", name, "unmerged");
      } else if (held !== undefined) {
        keep("branch", name, held);
      } else {
        await ports.git.branchDelete(root, name, into);
        removed.push(item);
      }
    }

    if (kept.length === keptBefore) {
      cleaned.push(...entries.map(({ index }) => index));
    }
  }

  if (cleaned.length > 0) {
    await markCleaned(root, intent, cleaned, {
      ...(ctx.now === undefined ? {} : { now: ctx.now }),
    });
  }
  return { removed, kept, absent };
}
