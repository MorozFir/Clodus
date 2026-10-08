// EN: Work tree discovery and symlink-aware canonical paths. The hook receives `cwd` of the work tree, which differs from
// EN: the session directory when work happens in a linked work tree (design 6.1).
// RU: Поиск рабочего дерева и канонические пути с учетом симлинков. Хук получает `cwd` рабочего дерева, который отличается
// RU: от каталога сессии, когда работа идет в связанном рабочем дереве (дизайн 6.1).
import {
  existsSync,
  lstatSync,
  readdirSync,
  readlinkSync,
  realpathSync,
} from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

const MAX_LINKS = 40;

function nearest(start: string, marker: string): string | null {
  for (let current = start; ; current = dirname(current)) {
    if (existsSync(join(current, marker))) {
      return current;
    }
    if (dirname(current) === current) {
      return null;
    }
  }
}

// EN: The directory holds the state file of a verified bolt: `memory-bank/bolts/*/verification/state.json`.
// RU: В каталоге есть state-файл проверяемого болта: `memory-bank/bolts/*/verification/state.json`.
function holdsBoltState(dir: string): boolean {
  const bolts = join(dir, "memory-bank", "bolts");
  let names: string[];
  try {
    names = readdirSync(bolts);
  } catch {
    return false;
  }
  return names.some((name) =>
    existsSync(join(bolts, name, "verification", "state.json")),
  );
}

const isInside = (path: string, parent: string): boolean =>
  path === parent ||
  path.startsWith(parent.endsWith(sep) ? parent : parent + sep);

/**
 * EN: Real path of the work tree root of `cwd`. Start: the nearest ancestor that holds `.git` (a directory or the file of
 * EN: a linked work tree), else the nearest one that holds `memory-bank`. Then the root moves up to the outermost
 * EN: ancestor that holds `memory-bank/bolts/<bolt>/verification/state.json`, so a repository created inside the work tree
 * EN: cannot hide the guarded files. When `projectDir` (`CLAUDE_PROJECT_DIR`, the session root) contains `cwd`, the climb
 * EN: stops there; a linked work tree outside it is not bounded. `null` when `cwd` does not exist or lies in neither.
 * RU: Реальный путь корня рабочего дерева для `cwd`. Начало: ближайший предок с `.git` (каталог или файл связанного
 * RU: рабочего дерева), иначе ближайший с `memory-bank`. Затем корень поднимается до самого внешнего предка с
 * RU: `memory-bank/bolts/<bolt>/verification/state.json`, поэтому репозиторий, созданный внутри рабочего дерева, не скрывает
 * RU: охраняемые файлы. Если `projectDir` (`CLAUDE_PROJECT_DIR`, корень сессии) содержит `cwd`, подъем останавливается
 * RU: на нем; связанное рабочее дерево вне него не ограничивается. `null`, если `cwd` не существует или не лежит ни в одном.
 */
export function findWorktreeRoot(
  cwd: string,
  projectDir: string | undefined = process.env["CLAUDE_PROJECT_DIR"],
): string | null {
  let start: string;
  try {
    start = realpathSync(resolve(cwd));
  } catch {
    return null;
  }
  const nearestRoot = nearest(start, ".git") ?? nearest(start, "memory-bank");
  if (nearestRoot === null) {
    return null;
  }
  let bound: string | null = null;
  if (projectDir !== undefined && projectDir !== "") {
    try {
      const real = realpathSync(resolve(projectDir));
      bound = isInside(start, real) ? real : null;
    } catch {
      bound = null;
    }
  }
  let outermost: string | null = holdsBoltState(nearestRoot)
    ? nearestRoot
    : null;
  for (let current = dirname(nearestRoot); ; current = dirname(current)) {
    if (bound !== null && !isInside(current, bound)) {
      break;
    }
    if (holdsBoltState(current)) {
      outermost = current;
    }
    if (dirname(current) === current) {
      break;
    }
  }
  return outermost ?? nearestRoot;
}

/**
 * EN: Resolves symlinks segment by segment: a `..` after a link follows the link target, as the kernel does, and a missing
 * EN: tail is kept lexically. A link chain longer than 40 hops is left unresolved instead of failing.
 * RU: Разрешает симлинки по сегментам: `..` после ссылки идет от цели ссылки, как в ядре, а отсутствующий хвост
 * RU: сохраняется лексически. Цепочка длиннее 40 переходов остается неразрешенной вместо ошибки.
 */
export function resolveReal(path: string): string {
  const pending = path.split("/").reverse();
  let current = "/";
  let links = 0;
  while (pending.length > 0) {
    const segment = pending.pop() ?? "";
    if (segment === "" || segment === ".") {
      continue;
    }
    if (segment === "..") {
      current = dirname(current);
      continue;
    }
    const next = join(current, segment);
    let isLink: boolean;
    try {
      isLink = lstatSync(next).isSymbolicLink();
    } catch {
      current = next;
      continue;
    }
    if (!isLink || links >= MAX_LINKS) {
      current = next;
      continue;
    }
    links += 1;
    let target: string;
    try {
      target = readlinkSync(next);
    } catch {
      current = next;
      continue;
    }
    if (isAbsolute(target)) {
      current = "/";
    }
    pending.push(...target.split("/").reverse());
  }
  return current;
}

/**
 * EN: Path of `target` (absolute, or relative to `cwd`) relative to the real work tree `root` with POSIX separators; the
 * EN: root itself is `""`; `null` when the canonical path lies outside the root.
 * RU: Путь `target` (абсолютный или относительный к `cwd`) относительно реального рабочего дерева `root` с разделителями
 * RU: POSIX; сам корень - `""`; `null`, если канонический путь лежит вне корня.
 */
export function relativeToRoot(
  root: string,
  cwd: string,
  target: string,
): string | null {
  const absolute = isAbsolute(target) ? target : `${cwd}/${target}`;
  const real = resolveReal(isAbsolute(absolute) ? absolute : `/${absolute}`);
  const rel = relative(root, real);
  if (rel === "") {
    return "";
  }
  if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    return null;
  }
  return rel.split(sep).join("/");
}

const SKIPPED_DIRECTORIES = new Set([".git", "node_modules"]);

/**
 * EN: Directories of the work tree `root` as POSIX paths relative to it (`""` is the root), without `.git` and
 * EN: `node_modules` and without following symlinks. `null` when there are more than `limit` of them.
 * RU: Каталоги рабочего дерева `root` как пути POSIX относительно него (`""` - корень), без `.git` и `node_modules`
 * RU: и без перехода по симлинкам. `null`, если их больше `limit`.
 */
export function listDirectories(root: string, limit: number): string[] | null {
  const result: string[] = [""];
  for (let index = 0; index < result.length; index += 1) {
    const rel = result[index] ?? "";
    let entries;
    try {
      entries = readdirSync(rel === "" ? root : join(root, rel), {
        withFileTypes: true,
      });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (entry.isDirectory() && !SKIPPED_DIRECTORIES.has(entry.name)) {
        result.push(rel === "" ? entry.name : `${rel}/${entry.name}`);
        if (result.length - 1 > limit) {
          return null;
        }
      }
    }
  }
  return result;
}
