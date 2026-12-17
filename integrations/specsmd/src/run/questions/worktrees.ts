// EN: Work trees of the coordinator repository: the coordinator work tree of an intent (from a bolt work tree cwd) and
// EN: the check that a path given by a worker lies inside a listed work tree.
// RU: Рабочие деревья репозитория координатора: рабочее дерево координатора намерения (из каталога рабочего дерева
// RU: болта) и проверка, что путь от рабочего лежит внутри перечисленного рабочего дерева.
import { realpathSync } from "node:fs";
import {
  basename,
  dirname,
  isAbsolute,
  relative,
  resolve,
  sep,
} from "node:path";
import {
  coordinatorRoot,
  intentExists,
  readRequirements,
} from "../../autonomy/level.js";
import {
  resolveTrustedLevel,
  worktreeKind,
} from "../../autonomy/trusted-root.js";
import { defaultGitRun, gitText } from "../../git/worktree/git-run.js";
import { listGitWorktrees } from "../../git/worktree/git-provider.js";
import type { WorktreeEntry } from "../../git/worktree/types.js";
import { AidlcError } from "../../shared/errors.js";
import { asRecord, stringField } from "./context.js";

/**
 * EN: Work trees of the repository of `root` from `git worktree list --porcelain`; empty outside a repository.
 * RU: Рабочие деревья репозитория `root` из `git worktree list --porcelain`; пусто вне репозитория.
 */
export async function listWorktrees(root: string): Promise<WorktreeEntry[]> {
  try {
    return await listGitWorktrees(defaultGitRun, root);
  } catch (error) {
    if (error instanceof AidlcError) {
      return [];
    }
    throw error;
  }
}

async function currentBranch(root: string): Promise<string | null> {
  try {
    return await gitText(
      defaultGitRun,
      root,
      ["rev-parse", "--abbrev-ref", "HEAD"],
      "current branch",
    );
  } catch (error) {
    if (error instanceof AidlcError) {
      return null;
    }
    throw error;
  }
}

/**
 * EN: `git.topic_branch` of the intent's `requirements.md` under `root`, or `null` when the key is not a string.
 * RU: `git.topic_branch` из `requirements.md` намерения внутри `root` либо `null`, если ключ не строка.
 */
export async function topicBranch(
  root: string,
  intent: string,
): Promise<string | null> {
  const requirements = await readRequirements(root, intent);
  return stringField(
    asRecord(requirements.document?.get("git")),
    "topic_branch",
  );
}

/**
 * EN: Coordinator work tree of the intent: when `root` is not on the intent's `git.topic_branch`, the work tree of that
 * EN: branch from `git worktree list`; otherwise `git.topic_worktree` or `root` (`coordinatorRoot`). In a bolt
 * EN: worktree (or a work tree that may be one) it is only the topic worktree of the trusted topic; when that cannot be
 * EN: resolved, or resolves by real path to the bolt worktree or inside it, an `AidlcError` with the reason is thrown,
 * EN: and neither the bolt worktree nor a path inside it is returned.
 * RU: Рабочее дерево координатора намерения: если `root` не на ветке `git.topic_branch` намерения - рабочее дерево этой
 * RU: ветки из `git worktree list`; иначе `git.topic_worktree` или `root` (`coordinatorRoot`). В рабочем дереве болта
 * RU: (или в дереве, которое может им быть) это только тематическое рабочее дерево доверенной темы; если его нельзя
 * RU: определить или оно по реальному пути совпадает с рабочим деревом болта либо лежит внутри него, бросается
 * RU: `AidlcError` с причиной, и ни рабочее дерево болта, ни путь внутри него не возвращаются.
 */
export async function resolveCoordinatorRoot(
  root: string,
  intent: string,
): Promise<string> {
  if (!(await intentExists(root, intent))) {
    return root;
  }
  // EN: In a bolt worktree `requirements.md` is a file the worker can write, so neither `git.topic_branch` nor
  // EN: `git.topic_worktree` is read from it: the coordinator work tree comes from the topic branch of the repository
  // EN: (`resolveTrustedLevel`). A topic that fails closed, or a trusted topic that names no existing topic worktree,
  // EN: is an error: the work tree itself is a tree the worker can write and is never the coordinator root.
  // RU: В рабочем дереве болта `requirements.md` - файл, доступный рабочему для записи, поэтому ни `git.topic_branch`,
  // RU: ни `git.topic_worktree` из него не читаются: рабочее дерево координатора берется по ветке темы репозитория
  // RU: (`resolveTrustedLevel`). Тема с отказом или доверенная тема без существующего тематического рабочего дерева -
  // RU: ошибка: само рабочее дерево доступно рабочему для записи и никогда не является корнем координатора.
  if ((await worktreeKind(root)).kind !== "other") {
    const trusted = await resolveTrustedLevel(root, intent);
    if (trusted.status !== "trusted") {
      throw new AidlcError(
        "coordinator-root",
        `the coordinator work tree of intent ${intent} cannot be resolved from ${root}: ${trusted.reason}`,
      );
    }
    if (trusted.coordinatorRoot === null) {
      throw new AidlcError(
        "coordinator-root",
        `the coordinator work tree of intent ${intent} cannot be resolved from ${root}: the trusted topic (${trusted.source}) names no existing topic worktree`,
      );
    }
    // EN: A trusted topic worktree that is the bolt worktree or lies inside it, by real path (a relative
    // EN: `git.topic_worktree`, a symlink or a nested work tree), is a tree the worker can write, so it is rejected.
    // RU: Доверенное тематическое рабочее дерево, которое по реальному пути является рабочим деревом болта или лежит
    // RU: внутри него (относительный `git.topic_worktree`, символическая ссылка или вложенное дерево), доступно рабочему
    // RU: для записи, поэтому отклоняется.
    const resolved = canonical(trusted.coordinatorRoot);
    if (isSameOrInside(resolved, canonical(root))) {
      throw new AidlcError(
        "coordinator-root",
        `the coordinator work tree of intent ${intent} cannot be resolved from ${root}: the trusted topic (${trusted.source}) names the topic worktree ${resolved}, which is the bolt worktree ${root} or lies inside it`,
      );
    }
    return trusted.coordinatorRoot;
  }
  const topic = await topicBranch(root, intent);
  if (topic !== null && (await currentBranch(root)) !== topic) {
    const entry = (await listWorktrees(root)).find(
      (item) => item.branch === topic,
    );
    if (entry !== undefined) {
      return entry.path;
    }
  }
  return coordinatorRoot(root, intent);
}

// EN: Real path of `path`, or of its nearest existing parent joined with the rest, so a missing file still compares.
// RU: Реальный путь `path` или его ближайшего существующего родителя с остатком, чтобы сравнивать и отсутствующий файл.
function canonical(path: string): string {
  const absolute = resolve(path);
  try {
    return realpathSync(absolute);
  } catch {
    const parent = dirname(absolute);
    return parent === absolute
      ? absolute
      : resolve(canonical(parent), basename(absolute));
  }
}

// EN: True when the real path `target` equals the real path `base` or lies below it; a sibling that only shares the
// EN: path prefix of `base` (`wt-topic` next to `wt`) is not inside.
// RU: True, если реальный путь `target` равен реальному пути `base` или лежит под ним; соседний путь, лишь
// RU: начинающийся с пути `base` (`wt-topic` рядом с `wt`), не считается внутренним.
function isSameOrInside(target: string, base: string): boolean {
  const inside = relative(base, target);
  return (
    inside === "" ||
    (inside !== ".." && !inside.startsWith(`..${sep}`) && !isAbsolute(inside))
  );
}

/**
 * EN: True when `path` (absolute) lies inside one of `worktrees`, compared by real paths.
 * RU: True, если `path` (абсолютный) лежит внутри одного из `worktrees`, сравнение по реальным путям.
 */
export function isInsideWorktree(
  path: string,
  worktrees: readonly WorktreeEntry[],
): boolean {
  if (!isAbsolute(path)) {
    return false;
  }
  const target = canonical(path);
  return worktrees.some((entry) => {
    const inside = relative(canonical(entry.path), target);
    return inside !== "" && !inside.startsWith("..") && !isAbsolute(inside);
  });
}
