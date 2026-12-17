// EN: Helpers shared by tests only; excluded from the build and from coverage.
// RU: Вспомогательные функции только для тестов; исключены из сборки и покрытия.
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const created: string[] = [];

/**
 * EN: Creates a temporary directory removed by `cleanupTempDirs`.
 * RU: Создает временный каталог, удаляемый функцией `cleanupTempDirs`.
 */
export function makeTempDir(prefix = "aidlc-test-"): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  created.push(dir);
  return dir;
}

/**
 * EN: Removes every directory created by `makeTempDir`.
 * RU: Удаляет все каталоги, созданные через `makeTempDir`.
 */
export function cleanupTempDirs(): void {
  for (const dir of created.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * EN: Runs git synchronously with a deterministic environment and returns trimmed stdout.
 * RU: Синхронно запускает git с детерминированным окружением и возвращает stdout без краевых пробелов.
 */
export function gitSync(cwd: string, ...args: string[]): string {
  return gitSyncEnv(cwd, {}, ...args);
}

/**
 * EN: Same as `gitSync` with additional environment variables.
 * RU: То же, что `gitSync`, с дополнительными переменными окружения.
 */
export function gitSyncEnv(
  cwd: string,
  extraEnv: NodeJS.ProcessEnv,
  ...args: string[]
): string {
  const result = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    env: { ...gitTestEnv(), ...extraEnv },
  });
  if (result.status !== 0) {
    throw new Error(
      `git ${args.join(" ")} failed (${String(result.status)}): ${result.stderr}`,
    );
  }
  return result.stdout.trim();
}

/**
 * EN: Environment that isolates git from user and system configuration.
 * RU: Окружение, изолирующее git от пользовательской и системной конфигурации.
 */
export function gitTestEnv(): NodeJS.ProcessEnv {
  return {
    ...process.env,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_AUTHOR_NAME: "Test",
    GIT_AUTHOR_EMAIL: "test@example.invalid",
    GIT_COMMITTER_NAME: "Test",
    GIT_COMMITTER_EMAIL: "test@example.invalid",
  };
}

/**
 * EN: Keys of the `verification:` frontmatter block that `aidlc-gate init` requires: all built-in roles and their selector.
 * RU: Ключи блока `verification:`, обязательные для `aidlc-gate init`: все встроенные роли и выбравший их.
 */
export const SELECTION_KEYS =
  "  roles: [security, functional, edge-case]\n  roles_selected_by: Test Developer\n";

/**
 * EN: The whole `verification:` block of a fixture `bolt.md` with that selection.
 * RU: Весь блок `verification:` фикстуры `bolt.md` с этим выбором.
 */
export const SELECTION_BLOCK = `verification:\n${SELECTION_KEYS}`;

/**
 * EN: Creates a repository with one commit that contains `files` (path -> content).
 * RU: Создает репозиторий с одним коммитом, содержащим `files` (путь -> содержимое).
 */
export function makeRepo(files: Record<string, string> = {}): string {
  const dir = makeTempDir("aidlc-repo-");
  gitSync(dir, "init", "-q", "-b", "main");
  gitSync(dir, "config", "commit.gpgsign", "false");
  gitSync(dir, "config", "core.autocrlf", "false");
  writeFiles(dir, { "README.md": "init\n", ...files });
  gitSync(dir, "add", "-A");
  gitSync(dir, "commit", "-q", "-m", "init");
  return dir;
}

/**
 * EN: Writes files (path -> content) below `dir`, creating directories.
 * RU: Записывает файлы (путь -> содержимое) в `dir`, создавая каталоги.
 */
export function writeFiles(dir: string, files: Record<string, string>): void {
  for (const [path, content] of Object.entries(files)) {
    const full = join(dir, path);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content);
  }
}

/**
 * EN: Marks a file executable.
 * RU: Делает файл исполняемым.
 */
export function makeExecutable(path: string): void {
  chmodSync(path, 0o755);
}

/**
 * EN: Absolute path of the package root `integrations/specsmd`.
 * RU: Абсолютный путь к корню пакета `integrations/specsmd`.
 */
export const PACKAGE_ROOT = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);

/**
 * EN: Absolute path of the repository root.
 * RU: Абсолютный путь к корню репозитория.
 */
export const REPOSITORY_ROOT = join(PACKAGE_ROOT, "..", "..");

/**
 * EN: Transpiles the listed `src/shared` modules to ES modules in a new temporary directory,
 * EN: so that real child processes can import them without a build step.
 * RU: Транспилирует указанные модули `src/shared` в ES-модули во временном каталоге,
 * RU: чтобы дочерние процессы могли импортировать их без сборки.
 */
export function transpileShared(modules: readonly string[]): string {
  const out = makeTempDir("aidlc-js-");
  writeFileSync(join(out, "package.json"), '{"type":"module"}\n');
  const sourceDir = join(PACKAGE_ROOT, "src", "shared");
  for (const name of modules) {
    const source = readFileSync(join(sourceDir, `${name}.ts`), "utf8");
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ES2022,
      },
    });
    writeFileSync(join(out, `${name}.js`), outputText);
  }
  return out;
}

/**
 * EN: Lists a directory in a stable order.
 * RU: Возвращает содержимое каталога в стабильном порядке.
 */
export function listDir(dir: string): string[] {
  return readdirSync(dir).sort();
}
