import {
  lstat,
  mkdtemp,
  mkdir,
  readdir,
  readlink,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join, posix } from "node:path";
import { ExecError, GitError, UsageError } from "./errors.js";
import { exec, type ExecOptions, type ExecResult } from "./exec.js";

// EN: Thin git wrappers; every call is an argument array without a shell and a deterministic environment.
// RU: Тонкие обертки над git; каждый вызов - массив аргументов без shell и с детерминированным окружением.

const GIT_ENV: Record<string, string> = {
  GIT_OPTIONAL_LOCKS: "0",
  GIT_TERMINAL_PROMPT: "0",
  LC_ALL: "C",
};

async function git(
  cwd: string,
  args: readonly string[],
  options: ExecOptions = {},
): Promise<ExecResult> {
  const argv = ["git", ...args];
  let result: ExecResult;
  try {
    result = await exec(argv, {
      ...options,
      cwd,
      env: { ...GIT_ENV, ...options.env },
    });
  } catch (error) {
    if (error instanceof ExecError) {
      throw new GitError(argv, null, error.message, { cause: error });
    }
    throw error;
  }
  if (result.status !== 0) {
    throw new GitError(argv, result.status, result.stderr);
  }
  return result;
}

function assertRevision(rev: string): void {
  if (rev === "" || rev.startsWith("-")) {
    throw new UsageError(`invalid revision "${rev}"`);
  }
}

/**
 * EN: Absolute path of the work tree root that contains `cwd`.
 * RU: Абсолютный путь корня рабочего дерева, содержащего `cwd`.
 */
export async function showToplevel(cwd: string): Promise<string> {
  return (await git(cwd, ["rev-parse", "--show-toplevel"])).stdout.trim();
}

/**
 * EN: Resolves a revision to an object id.
 * RU: Преобразует ревизию в идентификатор объекта.
 */
export async function revParse(cwd: string, rev: string): Promise<string> {
  assertRevision(rev);
  return (
    await git(cwd, ["rev-parse", "--verify", "--quiet", rev])
  ).stdout.trim();
}

export interface DiffRange {
  readonly base: string;
  /** EN: Omitted: compare with the work tree. RU: Не задано: сравнение с рабочим деревом. */
  readonly head?: string;
  readonly paths?: readonly string[];
}

function diffArgs(range: DiffRange): string[] {
  assertRevision(range.base);
  if (range.head !== undefined) {
    assertRevision(range.head);
  }
  return [
    "--no-color",
    "--no-ext-diff",
    "--no-renames",
    range.base,
    ...(range.head === undefined ? [] : [range.head]),
    ...(range.paths === undefined || range.paths.length === 0
      ? []
      : ["--", ...range.paths]),
  ];
}

/**
 * EN: Names of changed files (NUL-separated output, so unusual names are safe).
 * RU: Имена измененных файлов (вывод через NUL, поэтому необычные имена безопасны).
 */
export async function diffNameOnly(
  cwd: string,
  range: DiffRange,
): Promise<string[]> {
  const { stdout } = await git(cwd, [
    "-c",
    "core.quotepath=off",
    "diff",
    "--name-only",
    "-z",
    ...diffArgs(range),
  ]);
  return stdout.split("\0").filter((name) => name !== "");
}

/**
 * EN: Unified diff with zero context lines. The path prefixes are fixed to `a/` and `b/`, so the user's
 * EN: `diff.mnemonicPrefix`, `diff.noprefix`, `diff.srcPrefix` and `diff.dstPrefix` do not change the output.
 * RU: Унифицированный diff без строк контекста. Префиксы путей зафиксированы как `a/` и `b/`, поэтому пользовательские
 * RU: `diff.mnemonicPrefix`, `diff.noprefix`, `diff.srcPrefix` и `diff.dstPrefix` не меняют вывод.
 */
export async function diffUnified0(
  cwd: string,
  range: DiffRange,
): Promise<string> {
  return (
    await git(cwd, [
      "diff",
      "-U0",
      "--src-prefix=a/",
      "--dst-prefix=b/",
      ...diffArgs(range),
    ])
  ).stdout;
}

export interface MergeInputs {
  readonly ours: Uint8Array;
  readonly base: Uint8Array;
  readonly theirs: Uint8Array;
}

export interface MergeOptions {
  /** EN: Marker labels for ours, base and theirs. RU: Метки маркеров для ours, base и theirs. */
  readonly labels?: readonly [string, string, string];
  readonly diff3?: boolean;
}

export interface MergeResult {
  readonly merged: Buffer;
  readonly conflicts: number;
}

/**
 * EN: Three-way merge with `git merge-file -p`; `conflicts` is the number of conflict hunks.
 * RU: Трехстороннее слияние через `git merge-file -p`; `conflicts` - число конфликтных блоков.
 */
export async function mergeFile(
  inputs: MergeInputs,
  options: MergeOptions = {},
): Promise<MergeResult> {
  const dir = await mkdtemp(join(tmpdir(), "aidlc-merge-"));
  try {
    const files = {
      ours: join(dir, "ours"),
      base: join(dir, "base"),
      theirs: join(dir, "theirs"),
    };
    await Promise.all([
      writeFile(files.ours, inputs.ours),
      writeFile(files.base, inputs.base),
      writeFile(files.theirs, inputs.theirs),
    ]);
    const labels = (options.labels ?? []).flatMap((label) => ["-L", label]);
    const argv = [
      "git",
      "merge-file",
      "-p",
      ...(options.diff3 === true ? ["--diff3"] : []),
      ...labels,
      files.ours,
      files.base,
      files.theirs,
    ];
    const result = await exec(argv, { cwd: dir, env: GIT_ENV });
    // EN: 0 = clean, 1..127 = number of conflicts, anything else = error.
    // RU: 0 = чисто, 1..127 = число конфликтов, остальное - ошибка.
    if (result.status === null || result.status < 0 || result.status > 127) {
      throw new GitError(argv, result.status, result.stderr);
    }
    return { merged: result.stdoutBytes, conflicts: result.status };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export interface HashObjectOptions {
  /** EN: Store the object in the repository. RU: Сохранить объект в репозитории. */
  readonly write?: boolean;
}

/**
 * EN: Blob id of the bytes, without any content filters.
 * RU: Идентификатор blob для байтов без каких-либо фильтров содержимого.
 */
export async function hashObject(
  cwd: string,
  content: string | Uint8Array,
  options: HashObjectOptions = {},
): Promise<string> {
  const args = [
    "hash-object",
    "--no-filters",
    ...(options.write === true ? ["-w"] : []),
    "--stdin",
  ];
  return (await git(cwd, args, { input: content })).stdout.trim();
}

interface IndexEntry {
  readonly mode: string;
  readonly sha: string;
  readonly path: string;
}

async function collectFiles(
  root: string,
  relative: string,
  out: { path: string; symlink: boolean; executable: boolean }[],
): Promise<void> {
  const info = await lstat(join(root, relative));
  if (info.isDirectory()) {
    for (const name of (await readdir(join(root, relative))).sort()) {
      if (name !== ".git") {
        await collectFiles(root, posix.join(relative, name), out);
      }
    }
  } else if (info.isSymbolicLink()) {
    out.push({ path: relative, symlink: true, executable: false });
  } else if (info.isFile()) {
    out.push({
      path: relative,
      symlink: false,
      executable: (info.mode & 0o111) !== 0,
    });
  }
}

export interface WriteTreeOptions {
  /** EN: Write only the sub-tree at this prefix (with trailing slash). RU: Записать только поддерево по этому префиксу (с завершающим слэшем). */
  readonly prefix?: string;
}

/**
 * EN: Tree id of the given work tree paths, computed in a temporary `GIT_INDEX_FILE`; the real index is not touched.
 * EN: Paths are relative to `cwd`; files are hashed byte-exact; blobs are written to the object database.
 * RU: Идентификатор дерева для указанных путей рабочего дерева, вычисленный во временном `GIT_INDEX_FILE`; реальный индекс не затрагивается.
 * RU: Пути заданы относительно `cwd`; файлы хешируются побайтово; blob записываются в базу объектов.
 */
export async function writeTreeOfPaths(
  cwd: string,
  paths: readonly string[],
  options: WriteTreeOptions = {},
): Promise<string> {
  const normalized = paths.map((path) => {
    const clean = posix.normalize(path).replace(/\/$/, "");
    if (isAbsolute(path) || clean === ".." || clean.startsWith("../")) {
      throw new UsageError(`path "${path}" is outside the work tree`);
    }
    return clean;
  });
  // EN: Work from the top level so that every path is relative to the repository root.
  // RU: Работаем из корня репозитория, чтобы все пути были относительны корня.
  const top = await showToplevel(cwd);
  const showPrefix = (
    await git(cwd, ["rev-parse", "--show-prefix"])
  ).stdout.trim();
  const files: { path: string; symlink: boolean; executable: boolean }[] = [];
  for (const path of normalized) {
    const rooted = posix.normalize(`${showPrefix}${path}`).replace(/\/$/, "");
    try {
      await collectFiles(top, rooted, files);
    } catch (error) {
      throw new GitError(["lstat", path], null, (error as Error).message, {
        cause: error,
      });
    }
  }
  const entries: IndexEntry[] = [];
  const regular = files.filter((file) => !file.symlink);
  if (regular.length > 0) {
    const hashes = (
      await git(top, ["hash-object", "-w", "--no-filters", "--stdin-paths"], {
        input: `${regular.map((file) => file.path).join("\n")}\n`,
      })
    ).stdout
      .split("\n")
      .filter((line) => line !== "");
    regular.forEach((file, index) => {
      entries.push({
        mode: file.executable ? "100755" : "100644",
        sha: hashes[index] ?? "",
        path: file.path,
      });
    });
  }
  for (const file of files.filter((candidate) => candidate.symlink)) {
    const target = await readlink(join(top, file.path));
    entries.push({
      mode: "120000",
      sha: await hashObject(top, target, { write: true }),
      path: file.path,
    });
  }
  const dir = await mkdtemp(join(tmpdir(), "aidlc-index-"));
  try {
    await mkdir(dir, { recursive: true });
    const env = { GIT_INDEX_FILE: join(dir, "index") };
    const info = entries
      .map((entry) => `${entry.mode} ${entry.sha}\t${entry.path}\0`)
      .join("");
    if (info !== "") {
      await git(top, ["update-index", "--add", "-z", "--index-info"], {
        input: info,
        env,
      });
    }
    const treeArgs = [
      "write-tree",
      ...(options.prefix === undefined ? [] : [`--prefix=${options.prefix}`]),
    ];
    return (await git(top, treeArgs, { env })).stdout.trim();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/**
 * EN: Content of `path` at the revision, or `null` when the revision has no such file.
 * RU: Содержимое `path` в ревизии либо `null`, если в ревизии нет такого файла.
 */
export async function showFileAt(
  cwd: string,
  rev: string,
  path: string,
): Promise<string | null> {
  assertRevision(rev);
  const argv = ["git", "show", `${rev}:${path}`];
  const result = await exec(argv, { cwd, env: GIT_ENV });
  return result.status === 0 ? result.stdout : null;
}

export interface WorkTreeOptions {
  /** EN: Paths (relative to the repository root) that keep their content from the base tree. RU: Пути (относительно корня репозитория), сохраняющие содержимое из базового дерева. */
  readonly exclude?: readonly string[];
}

/**
 * EN: Tree id of the whole work tree (tracked, modified, deleted and untracked files that are not ignored), built in a
 * EN: temporary `GIT_INDEX_FILE` seeded from `base`; the real index is not touched. `exclude` paths keep their content
 * EN: from `base`, so `git diff <base> <tree>` lists only real changes and no out-of-scope file appears as deleted.
 * RU: Идентификатор дерева всего рабочего каталога (отслеживаемые, измененные, удаленные и неотслеживаемые неигнорируемые
 * RU: файлы), построенный во временном `GIT_INDEX_FILE` на основе `base`; реальный индекс не затрагивается. Пути из
 * RU: `exclude` сохраняют содержимое из `base`, поэтому `git diff <base> <tree>` показывает только реальные изменения,
 * RU: и ни один файл вне области не выглядит удаленным.
 */
export async function writeTreeOfWorkTree(
  cwd: string,
  base: string,
  options: WorkTreeOptions = {},
): Promise<string> {
  assertRevision(base);
  const top = await showToplevel(cwd);
  const baseTree = (
    await git(top, ["rev-parse", "--verify", "--quiet", `${base}^{tree}`])
  ).stdout.trim();
  const dir = await mkdtemp(join(tmpdir(), "aidlc-index-"));
  try {
    const env = { GIT_INDEX_FILE: join(dir, "index") };
    await git(top, ["read-tree", baseTree], { env });
    const exclude = (options.exclude ?? []).map(
      (path) => `:(exclude,literal)${path.replace(/\/+$/, "")}`,
    );
    await git(top, ["add", "-A", "--", ".", ...exclude], { env });
    return (await git(top, ["write-tree"], { env })).stdout.trim();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/**
 * EN: True when there are no modified or untracked files (optionally limited to paths).
 * RU: True, если нет измененных или неотслеживаемых файлов (при необходимости только в указанных путях).
 */
export async function isClean(
  cwd: string,
  paths: readonly string[] = [],
): Promise<boolean> {
  const args = [
    "status",
    "--porcelain",
    "--untracked-files=all",
    ...(paths.length === 0 ? [] : ["--", ...paths]),
  ];
  return (await git(cwd, args)).stdout === "";
}
