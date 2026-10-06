// EN: Work tree discovery and symlink-aware canonical paths. The hook receives `cwd` of the work tree, which differs from
// EN: the session directory when work happens in a linked work tree (design 6.1).
// RU: Поиск рабочего дерева и канонические пути с учетом симлинков. Хук получает `cwd` рабочего дерева, который отличается
// RU: от каталога сессии, когда работа идет в связанном рабочем дереве (дизайн 6.1).
import { existsSync, lstatSync, readlinkSync, realpathSync } from "node:fs";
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

/**
 * EN: Real path of the nearest ancestor of `cwd` that holds `.git` (a directory or the file of a linked work tree), else of
 * EN: the nearest one that holds `memory-bank`; `null` when `cwd` does not exist or lies in neither.
 * RU: Реальный путь ближайшего предка `cwd` с `.git` (каталог или файл связанного рабочего дерева), иначе ближайшего
 * RU: с `memory-bank`; `null`, если `cwd` не существует или не лежит ни в одном из них.
 */
export function findWorktreeRoot(cwd: string): string | null {
  let start: string;
  try {
    start = realpathSync(resolve(cwd));
  } catch {
    return null;
  }
  return nearest(start, ".git") ?? nearest(start, "memory-bank");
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
