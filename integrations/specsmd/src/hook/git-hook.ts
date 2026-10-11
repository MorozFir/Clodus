// EN: Repository git hooks (FR-17): `commit-msg`, `pre-commit` and `pre-push` rules behind `aidlc-hook git-hook <name>`.
// RU: Хуки git репозитория (FR-17): правила `commit-msg`, `pre-commit` и `pre-push` за `aidlc-hook git-hook <name>`.

/**
 * EN: Raised by the stub body until the implementation exists.
 * RU: Бросается телом заглушки, пока реализации нет.
 */
export class NotImplementedError extends Error {
  constructor(what: string) {
    super(`NotImplementedError: ${what}`);
    this.name = "NotImplementedError";
  }
}

/**
 * EN: Environment of one hook run: working directory, environment, standard input and standard error.
 * RU: Окружение одного запуска хука: рабочий каталог, переменные окружения, стандартный ввод и стандартная ошибка.
 */
export interface GitHookIo {
  readonly cwd: string;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly stdin: () => Promise<string>;
  readonly stderr: (text: string) => void;
}

/**
 * EN: Runs the hook `name` with the hook arguments `args`; returns 0 (accepted), 1 (refused or error) or 2 (usage).
 * RU: Выполняет хук `name` с аргументами `args`; возвращает 0 (принято), 1 (отказ или ошибка) или 2 (использование).
 */
export function runGitHook(
  name: string,
  args: readonly string[],
  io: GitHookIo,
): Promise<number> {
  return Promise.reject(
    new NotImplementedError(
      `runGitHook ${name} (${String(args.length)} arguments) in ${io.cwd}`,
    ),
  );
}
