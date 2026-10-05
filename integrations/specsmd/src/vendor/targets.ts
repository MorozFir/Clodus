import { lstat, readFile, readdir, readlink } from "node:fs/promises";
import { join, posix } from "node:path";
import { sha256Hex } from "../shared/hash.js";
import { globMatchAny } from "../shared/glob.js";
import { mapSource } from "./mapping.js";
import type { ManifestDocument, PatchEntry } from "./manifest.js";
import { applyFilePatch, parsePatch, type FilePatch } from "./patch.js";
import type { FileMap, FileState } from "./pristine.js";
import {
  PatchApplyError,
  PatchFormatError,
  ProvenanceError,
} from "./sync-errors.js";

// EN: Construction of M(ref) and T(ref) in memory, drift and orphan detection (design 3.1, 3.5).
// RU: Построение M(ref) и T(ref) в памяти, обнаружение drift и orphan (дизайн 3.1, 3.5).

export type TargetMap = Map<string, FileState>;

export interface LoadedPatch {
  readonly entry: PatchEntry;
  readonly files: ReadonlyMap<string, FilePatch>;
}

export interface DriftEntry {
  readonly path: string;
  readonly kind: "missing" | "modified";
  readonly patch_candidates: readonly string[];
}

/**
 * EN: M(ref): every pristine file placed at its target paths.
 * RU: M(ref): каждый файл pristine, размещенный по своим целевым путям.
 */
export function buildBase(doc: ManifestDocument, pristine: FileMap): TargetMap {
  const targets: TargetMap = new Map();
  for (const [source, state] of pristine) {
    for (const target of mapSource(doc.manifest.mapping, source) ?? []) {
      targets.set(target, state);
    }
  }
  return targets;
}

/**
 * EN: Reads and parses the patch files listed in the manifest, in manifest order.
 * RU: Читает и разбирает файлы патчей из манифеста в порядке манифеста.
 */
export async function loadPatches(
  root: string,
  doc: ManifestDocument,
): Promise<LoadedPatch[]> {
  const loaded: LoadedPatch[] = [];
  for (const entry of doc.manifest.patches) {
    let text: string;
    try {
      text = await readFile(join(root, entry.file), "utf8");
    } catch (error) {
      throw new ProvenanceError(
        `patch "${entry.id}": cannot read ${entry.file}`,
        { cause: error },
      );
    }
    let parsed: FilePatch[];
    try {
      parsed = parsePatch(text);
    } catch (error) {
      if (error instanceof PatchFormatError) {
        throw new PatchFormatError(
          `patch "${entry.id}" (${entry.file}): ${error.message}`,
          {
            cause: error,
          },
        );
      }
      throw error;
    }
    loaded.push({
      entry,
      files: new Map(parsed.map((file) => [file.path, file])),
    });
  }
  return loaded;
}

/**
 * EN: Applies one patch to a copy of the state: base_sha256 is checked, the context must match exactly, result_sha256 is checked.
 * RU: Применяет один патч к копии состояния: проверяется base_sha256, контекст должен совпасть точно, проверяется result_sha256.
 */
export function applyPatch(state: TargetMap, patch: LoadedPatch): TargetMap {
  const { entry } = patch;
  const fileSet = [...patch.files.keys()].sort().join("\n");
  if (fileSet !== [...entry.targets].sort().join("\n")) {
    throw new PatchApplyError(
      `patch "${entry.id}": files of ${entry.file} differ from the manifest targets`,
      { patchId: entry.id },
    );
  }
  const next: TargetMap = new Map(state);
  for (const target of entry.targets) {
    const current = state.get(target);
    if (current === undefined) {
      throw new PatchApplyError(
        `patch "${entry.id}": target ${target} does not exist`,
        {
          patchId: entry.id,
          path: target,
        },
      );
    }
    if (sha256Hex(current.content) !== entry.base_sha256[target]) {
      throw new PatchApplyError(
        `patch "${entry.id}": base_sha256 of ${target} does not match the content it applies to`,
        { patchId: entry.id, path: target },
      );
    }
    let content: Buffer;
    try {
      content = applyFilePatch(
        current.content,
        patch.files.get(target) as FilePatch,
      );
    } catch (error) {
      throw new PatchApplyError(
        `patch "${entry.id}": ${(error as Error).message}`,
        {
          patchId: entry.id,
          path: target,
        },
        { cause: error },
      );
    }
    if (sha256Hex(content) !== entry.result_sha256[target]) {
      throw new PatchApplyError(
        `patch "${entry.id}": result_sha256 of ${target} does not match the applied result`,
        { patchId: entry.id, path: target },
      );
    }
    next.set(target, { content, mode: current.mode });
  }
  return next;
}

/**
 * EN: Applies the first `count` patches (all by default) in order.
 * RU: Применяет первые `count` патчей (по умолчанию все) по порядку.
 */
export function applyPatches(
  base: TargetMap,
  patches: readonly LoadedPatch[],
  count = patches.length,
): TargetMap {
  let state = base;
  for (const patch of patches.slice(0, count)) {
    state = applyPatch(state, patch);
  }
  return state;
}

/**
 * EN: Working file as state, or undefined when it does not exist.
 * RU: Рабочий файл как состояние или undefined, если файла нет.
 */
export async function readWork(
  root: string,
  path: string,
): Promise<FileState | undefined> {
  const full = join(root, path);
  try {
    const info = await lstat(full);
    if (info.isSymbolicLink()) {
      return { content: Buffer.from(await readlink(full)), mode: "120000" };
    }
    if (!info.isFile()) {
      return undefined;
    }
    return {
      content: await readFile(full),
      mode: (info.mode & 0o111) !== 0 ? "100755" : "100644",
    };
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "ENOTDIR") {
      return undefined;
    }
    throw error;
  }
}

/**
 * EN: Ids of the patches that list `path` as a target, in manifest order.
 * RU: Идентификаторы патчей, у которых `path` указан среди целей, в порядке манифеста.
 */
export function patchCandidates(
  patches: readonly PatchEntry[],
  path: string,
): string[] {
  return patches
    .filter((patch) => patch.targets.includes(path))
    .map((patch) => patch.id);
}

/**
 * EN: Drift of the work tree against the expected targets: missing or modified files.
 * RU: Drift рабочего дерева относительно ожидаемых целей: отсутствующие или измененные файлы.
 */
export async function computeDrift(
  root: string,
  targets: TargetMap,
  patches: readonly PatchEntry[],
): Promise<DriftEntry[]> {
  const drift: DriftEntry[] = [];
  for (const path of [...targets.keys()].sort()) {
    const expected = targets.get(path) as FileState;
    const actual = await readWork(root, path);
    if (actual === undefined) {
      drift.push({
        path,
        kind: "missing",
        patch_candidates: patchCandidates(patches, path),
      });
    } else if (
      !actual.content.equals(expected.content) ||
      actual.mode !== expected.mode
    ) {
      drift.push({
        path,
        kind: "modified",
        patch_candidates: patchCandidates(patches, path),
      });
    }
  }
  return drift;
}

async function listFiles(dir: string, relative = ""): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(join(dir, relative), { withFileTypes: true });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "ENOTDIR") {
      return [];
    }
    throw error;
  }
  const out: string[] = [];
  for (const entry of entries) {
    const path = posix.join(relative, entry.name);
    if (entry.isDirectory()) {
      out.push(...(await listFiles(dir, path)));
    } else {
      out.push(path);
    }
  }
  return out;
}

/**
 * EN: Files below the literal prefixes of the mapping targets that are neither targets nor overlay (installer-owned area).
 * RU: Файлы под литеральными префиксами целей маппинга, которые не являются целями и не входят в overlay (область установщика).
 */
export async function findOrphans(
  root: string,
  doc: ManifestDocument,
  targets: ReadonlyMap<string, unknown>,
): Promise<string[]> {
  const prefixes = new Set<string>();
  for (const rule of doc.manifest.mapping) {
    for (const template of rule.to) {
      prefixes.add(template.split("{")[0] ?? "");
    }
  }
  const found = new Set<string>();
  for (const prefix of prefixes) {
    if (prefix === "") {
      continue;
    }
    const dir = prefix.includes("/")
      ? prefix.slice(0, prefix.lastIndexOf("/"))
      : ".";
    for (const file of await listFiles(join(root, dir))) {
      const path = dir === "." ? file : posix.join(dir, file);
      if (
        path.startsWith(prefix) &&
        !targets.has(path) &&
        !globMatchAny(doc.manifest.overlay, path)
      ) {
        found.add(path);
      }
    }
  }
  return [...found].sort();
}

/**
 * EN: Existing files that match the overlay globs (searched below the literal directory prefix of each glob).
 * RU: Существующие файлы, подходящие под glob-шаблоны overlay (поиск ниже литерального префикса каталога каждого шаблона).
 */
export async function findOverlayFiles(
  root: string,
  doc: ManifestDocument,
): Promise<string[]> {
  const found = new Set<string>();
  for (const glob of doc.manifest.overlay) {
    const literal = glob.split(/[*?{[]/)[0] ?? "";
    const dir = literal.includes("/")
      ? literal.slice(0, literal.lastIndexOf("/"))
      : ".";
    for (const file of await listFiles(join(root, dir))) {
      const path = dir === "." ? file : posix.join(dir, file);
      if (globMatchAny([glob], path)) {
        found.add(path);
      }
    }
  }
  return [...found].sort();
}
