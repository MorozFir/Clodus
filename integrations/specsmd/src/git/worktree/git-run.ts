import { exec } from "../../shared/exec.js";
import { RefusalError } from "../errors.js";
import type { GitRun, GitRunResult, WorktreeRecord } from "./types.js";

// EN: Git calls shared by the worktree providers: the default runner, commit lookup and the removal rule.
// RU: Вызовы git, общие для провайдеров worktree: запуск по умолчанию, поиск коммита и правило удаления.

const GIT_ENV: Record<string, string> = {
  GIT_TERMINAL_PROMPT: "0",
  LC_ALL: "C",
};

/**
 * EN: Runs the real `git` with an argument array and without a shell.
 * RU: Запускает настоящий `git` с массивом аргументов и без shell.
 */
export const defaultGitRun: GitRun = async (
  args,
  options,
): Promise<GitRunResult> => {
  const result = await exec(["git", "-c", "core.quotepath=off", ...args], {
    cwd: options.cwd,
    env: GIT_ENV,
  });
  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  };
};

/**
 * EN: Runs git and returns literal stdout; a non-zero status is a refusal (exit 3) that names `what` and the git output.
 * RU: Выполняет git и возвращает stdout без изменений; ненулевой статус - отказ (код 3) с названием `what` и выводом git.
 */
export async function gitRaw(
  run: GitRun,
  cwd: string,
  args: readonly string[],
  what: string,
): Promise<string> {
  const result = await run(args, { cwd });
  if (result.status !== 0) {
    const detail = result.stderr.trim();
    throw new RefusalError(
      `${what}: git ${args.join(" ")} exited with ${String(result.status)}${detail === "" ? "" : `: ${detail}`}`,
    );
  }
  return result.stdout;
}

// EN: Text consumers retain whitespace trimming; pathname streams use gitRaw instead.
// RU: Текстовые потребители сохраняют обрезку пробелов; потоки путей используют gitRaw.
export async function gitText(
  run: GitRun,
  cwd: string,
  args: readonly string[],
  what: string,
): Promise<string> {
  return (await gitRaw(run, cwd, args, what)).trim();
}

/**
 * EN: Full id of the commit `ref` points to, or undefined when `ref` is not a commit.
 * RU: Полный id коммита, на который указывает `ref`, либо undefined, если `ref` не коммит.
 */
export async function commitOf(
  run: GitRun,
  cwd: string,
  ref: string,
): Promise<string | undefined> {
  if (ref === "" || ref.startsWith("-")) {
    return undefined;
  }
  const result = await run(
    ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`],
    {
      cwd,
    },
  );
  const id = result.stdout.trim();
  return result.status === 0 && id !== "" ? id : undefined;
}

/**
 * EN: True when the local branch exists.
 * RU: Истина, если локальная ветка существует.
 */
export async function branchExists(
  run: GitRun,
  cwd: string,
  branch: string,
): Promise<boolean> {
  const result = await run(
    ["rev-parse", "--verify", "--quiet", `refs/heads/${branch}`],
    { cwd },
  );
  return result.status === 0;
}

/**
 * EN: Refuses (exit 3) unless the head of the branch is contained in `target` (`merge-base --is-ancestor`).
 * RU: Отказывает (код 3), если голова ветки не содержится в `target` (`merge-base --is-ancestor`).
 */
export async function assertContained(
  run: GitRun,
  root: string,
  record: WorktreeRecord,
  target: string,
): Promise<void> {
  if ((await commitOf(run, root, target)) === undefined) {
    throw new RefusalError(
      `cannot remove branch ${record.branch}: target ${target} is not a commit`,
    );
  }
  const result = await run(
    ["merge-base", "--is-ancestor", `refs/heads/${record.branch}`, target],
    { cwd: root },
  );
  if (result.status === 1) {
    throw new RefusalError(
      `cannot remove branch ${record.branch}: it is not contained in ${target} (own commits); worktree ${record.worktree} and the branch are kept`,
    );
  }
  if (result.status !== 0) {
    throw new RefusalError(
      `cannot remove branch ${record.branch}: ancestor check against ${target} failed${result.stderr.trim() === "" ? "" : `: ${result.stderr.trim()}`}`,
    );
  }
}

/**
 * EN: Deletes the local branch after the ancestor check has passed.
 * RU: Удаляет локальную ветку после успешной проверки предка.
 */
export async function deleteBranch(
  run: GitRun,
  root: string,
  branch: string,
): Promise<void> {
  if (await branchExists(run, root, branch)) {
    await gitText(
      run,
      root,
      ["branch", "-D", branch],
      `delete branch ${branch}`,
    );
  }
}
