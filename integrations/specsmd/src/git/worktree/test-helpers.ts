// EN: Helpers of the worktree tests: a fake Orca client that works on real git repositories and a recording git runner.
// EN: Excluded from the build and from coverage.
// RU: Вспомогательные функции тестов worktree: поддельный клиент Orca на настоящих git-репозиториях и записывающий запуск git.
// RU: Исключены из сборки и покрытия.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { exec } from "../../shared/exec.js";
import { gitSync, writeFiles } from "../../shared/test-helpers.js";
import type {
  GitRun,
  GitRunResult,
  OrcaClient,
  OrcaCreateOptions,
  OrcaStatus,
  OrcaWorktree,
} from "./types.js";

/**
 * EN: How one `create` call behaves: `normal` prefixes the account to the sanitized name; `exact-name` returns the
 * EN: requested branch; `own-commit` adds a commit to the new branch; `other-head` starts the branch at `otherHead`;
 * EN: `fail` exits non-zero and creates nothing.
 * RU: Как ведет себя один вызов `create`: `normal` добавляет аккаунт к очищенному имени; `exact-name` возвращает
 * RU: запрошенную ветку; `own-commit` добавляет коммит в новую ветку; `other-head` начинает ветку с `otherHead`;
 * RU: `fail` завершается с ошибкой и ничего не создает.
 */
export type CreateMode =
  | "normal"
  | "exact-name"
  | "exact-name-own-commit"
  | "own-commit"
  | "other-head"
  | "fail";

export interface FakeOrcaOptions {
  /** EN: Repository whose branches and worktrees the fake creates. RU: Репозиторий, в котором fake создает ветки и worktree. */
  readonly repo: string;
  /** EN: Directory of the created worktrees (a resolved path). RU: Каталог создаваемых worktree (разрешенный путь). */
  readonly root: string;
  readonly account?: string;
  readonly reachable?: boolean;
  readonly reason?: string;
  /** EN: `status` rejects with this message. RU: `status` завершается ошибкой с этим сообщением. */
  readonly statusError?: string;
  /** EN: Behavior per `create` call, in order; later calls are `normal`. RU: Поведение по вызовам `create` по порядку; остальные вызовы - `normal`. */
  readonly createModes?: readonly CreateMode[];
  /** EN: Revision for the `other-head` mode. RU: Ревизия для режима `other-head`. */
  readonly otherHead?: string;
}

export type FakeOrcaCall =
  | { readonly method: "status" }
  | { readonly method: "create"; readonly options: OrcaCreateOptions }
  | { readonly method: "remove"; readonly path: string }
  | { readonly method: "list" };

/**
 * EN: Name as Orca derives the directory: `/` and `--` become `-`.
 * RU: Имя, из которого Orca выводит каталог: `/` и `--` становятся `-`.
 */
export function orcaSanitized(name: string): string {
  return name.replaceAll("/", "-").replaceAll("--", "-");
}

/**
 * EN: Orca double: ignores the requested branch name like the real runtime (branch `<account>/<sanitized>`, directory
 * EN: `<root>/<sanitized>`), records every call, and `remove` also deletes the branch.
 * RU: Двойник Orca: игнорирует запрошенное имя ветки, как настоящая среда (ветка `<account>/<sanitized>`, каталог
 * RU: `<root>/<sanitized>`), записывает каждый вызов, а `remove` удаляет и ветку.
 */
export class FakeOrca implements OrcaClient {
  readonly calls: FakeOrcaCall[] = [];
  readonly created: OrcaWorktree[] = [];

  constructor(private readonly options: FakeOrcaOptions) {}

  /** EN: Options of the `create` calls in order. RU: Параметры вызовов `create` по порядку. */
  get createCalls(): OrcaCreateOptions[] {
    return this.calls.flatMap((call) =>
      call.method === "create" ? [call.options] : [],
    );
  }

  /** EN: Paths passed to `remove`. RU: Пути, переданные в `remove`. */
  get removed(): string[] {
    return this.calls.flatMap((call) =>
      call.method === "remove" ? [call.path] : [],
    );
  }

  status(): Promise<OrcaStatus> {
    this.calls.push({ method: "status" });
    if (this.options.statusError !== undefined) {
      return Promise.reject(new Error(this.options.statusError));
    }
    const reachable = this.options.reachable ?? true;
    return Promise.resolve(
      reachable
        ? { reachable }
        : {
            reachable,
            reason: this.options.reason ?? "the runtime is not running",
          },
    );
  }

  create(options: OrcaCreateOptions): Promise<OrcaWorktree> {
    const index = this.createCalls.length;
    this.calls.push({ method: "create", options });
    const mode = this.options.createModes?.[index] ?? "normal";
    if (mode === "fail") {
      return Promise.reject(new Error("orca worktree create failed"));
    }
    const sanitized = orcaSanitized(options.name);
    const branch =
      mode === "exact-name" || mode === "exact-name-own-commit"
        ? options.name
        : `${this.options.account ?? "tester"}/${sanitized}`;
    const path = join(this.options.root, sanitized);
    const start =
      mode === "other-head"
        ? (this.options.otherHead ?? "HEAD")
        : options.baseBranch;
    gitSync(
      this.options.repo,
      "worktree",
      "add",
      "-q",
      "-b",
      branch,
      path,
      start,
    );
    if (mode === "own-commit" || mode === "exact-name-own-commit") {
      writeFiles(path, { "own-commit.txt": "own\n" });
      gitSync(path, "add", "-A");
      gitSync(path, "commit", "-q", "-m", "own commit");
    }
    const created: OrcaWorktree = {
      path,
      branch,
      head: gitSync(path, "rev-parse", "HEAD"),
    };
    this.created.push(created);
    return Promise.resolve(created);
  }

  remove(path: string): Promise<void> {
    this.calls.push({ method: "remove", path });
    // EN: The branch checked out now, which may have been renamed after the creation.
    // RU: Ветка, выбранная сейчас; после создания она могла быть переименована.
    const branch = gitSync(path, "rev-parse", "--abbrev-ref", "HEAD");
    gitSync(this.options.repo, "worktree", "remove", "--force", path);
    gitSync(this.options.repo, "branch", "-D", branch);
    return Promise.resolve();
  }

  list(): Promise<OrcaWorktree[]> {
    this.calls.push({ method: "list" });
    return Promise.resolve(
      this.created
        .filter((item) => existsSync(item.path))
        .map((item) => ({
          path: item.path,
          branch: gitSync(item.path, "rev-parse", "--abbrev-ref", "HEAD"),
          head: gitSync(item.path, "rev-parse", "HEAD"),
        })),
    );
  }
}

/**
 * EN: Git runner that records the arguments of every call and runs the real git.
 * RU: Запуск git, который записывает аргументы каждого вызова и выполняет настоящий git.
 */
export function recordingGit(): { run: GitRun; calls: string[][] } {
  const calls: string[][] = [];
  const run: GitRun = async (args, options): Promise<GitRunResult> => {
    calls.push([...args]);
    const result = await exec(["git", ...args], {
      cwd: options.cwd,
      env: { GIT_TERMINAL_PROMPT: "0", LC_ALL: "C" },
    });
    return {
      status: result.status,
      stdout: result.stdout,
      stderr: result.stderr,
    };
  };
  return { run, calls };
}
