import { lstat, readFile, readdir, readlink } from "node:fs/promises";
import { join, posix } from "node:path";
import { writeTreeOfPaths } from "../shared/git.js";
import { sha256Hex } from "../shared/hash.js";
import type { ManifestDocument } from "./manifest.js";

// EN: Reading and checking the pristine copy: sha256, mode, set equality and git tree id (design 3.5 verify step 2).
// RU: Чтение и проверка pristine-копии: sha256, режим, равенство наборов файлов и идентификатор дерева git (дизайн 3.5, verify, шаг 2).

export interface FileState {
  readonly content: Buffer;
  /** EN: Git file mode: 100644, 100755 or 120000. RU: Режим файла git: 100644, 100755 или 120000. */
  readonly mode: string;
}

export type FileMap = Map<string, FileState>;

export interface PristineMismatch {
  readonly path: string;
  readonly kind: "sha256" | "mode" | "missing" | "extra";
  readonly expected?: string;
  readonly actual?: string;
}

export interface TreeCheck {
  readonly expected: string;
  readonly actual: string | null;
  readonly ok: boolean;
}

export interface PristineCheck {
  readonly files: FileMap;
  readonly mismatches: readonly PristineMismatch[];
  readonly tree: TreeCheck;
  readonly ok: boolean;
}

/**
 * EN: Reads every file below `dir` (relative POSIX path -> content and mode); a missing directory gives an empty map.
 * RU: Читает все файлы каталога `dir` (относительный POSIX-путь -> содержимое и режим); отсутствующий каталог дает пустую карту.
 */
export async function readFileMap(dir: string): Promise<FileMap> {
  const out: FileMap = new Map();
  const walk = async (relative: string): Promise<void> => {
    const entries = await readdir(join(dir, relative), { withFileTypes: true });
    for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const path = posix.join(relative, entry.name);
      if (entry.isDirectory()) {
        await walk(path);
      } else if (entry.isSymbolicLink()) {
        out.set(path, {
          content: Buffer.from(await readlink(join(dir, path))),
          mode: "120000",
        });
      } else if (entry.isFile()) {
        const info = await lstat(join(dir, path));
        out.set(path, {
          content: await readFile(join(dir, path)),
          mode: (info.mode & 0o111) !== 0 ? "100755" : "100644",
        });
      }
    }
  };
  try {
    await walk("");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }
  return out;
}

/**
 * EN: Compares the pristine directory with the manifest inventory and the recorded tree id.
 * RU: Сравнивает каталог pristine с инвентарем манифеста и записанным идентификатором дерева.
 */
export async function checkPristine(
  root: string,
  doc: ManifestDocument,
): Promise<PristineCheck> {
  const { pristine, upstream } = doc.manifest;
  const files = await readFileMap(join(root, pristine.path));
  const mismatches: PristineMismatch[] = [];
  for (const [path, expected] of Object.entries(pristine.files)) {
    const actual = files.get(path);
    if (actual === undefined) {
      mismatches.push({ path, kind: "missing" });
      continue;
    }
    const actualHash = sha256Hex(actual.content);
    if (actualHash !== expected.sha256) {
      mismatches.push({
        path,
        kind: "sha256",
        expected: expected.sha256,
        actual: actualHash,
      });
    } else if (actual.mode !== expected.mode) {
      mismatches.push({
        path,
        kind: "mode",
        expected: expected.mode,
        actual: actual.mode,
      });
    }
  }
  for (const path of files.keys()) {
    if (!(path in pristine.files)) {
      mismatches.push({ path, kind: "extra" });
    }
  }
  let actualTree: string | null = null;
  if (files.size > 0) {
    actualTree = await writeTreeOfPaths(root, [pristine.path], {
      prefix: `${pristine.path}/`,
    });
  }
  const tree: TreeCheck = {
    expected: upstream.tree,
    actual: actualTree,
    ok: actualTree === upstream.tree,
  };
  return { files, mismatches, tree, ok: mismatches.length === 0 && tree.ok };
}

/**
 * EN: Inventory (sha256 and mode per path) of a file map, sorted by path.
 * RU: Инвентарь (sha256 и режим по путям) карты файлов, отсортированный по пути.
 */
export function inventoryOf(
  files: FileMap,
): Record<string, { sha256: string; mode: string }> {
  return Object.fromEntries(
    [...files.keys()].sort().map((path) => {
      const file = files.get(path) as FileState;
      return [path, { sha256: sha256Hex(file.content), mode: file.mode }];
    }),
  );
}
