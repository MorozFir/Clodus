import { UsageError } from "../shared/errors.js";
import { sha256Hex } from "../shared/hash.js";
import { loadContext, type SyncContext } from "./context.js";
import { applyChanges, withSyncLock, type Change } from "./fs-ops.js";
import {
  MANIFEST_RELATIVE_PATH,
  loadManifest,
  type PatchEntry,
} from "./manifest.js";
import { diffFile, formatPatch, type FilePatch } from "./patch.js";
import { applyPatches, computeDrift, readWork } from "./targets.js";

// EN: `aidlc-sync patch list|record|drop` (design 3.5): patches are named, ordered, per-file unified diffs.
// RU: `aidlc-sync patch list|record|drop` (дизайн 3.5): патчи - именованные упорядоченные unified diff по файлам.

export interface PatchListEntry {
  readonly id: string;
  readonly order: number;
  readonly file: string;
  readonly summary: string;
  readonly rationale: string;
  readonly targets: readonly string[];
  readonly base_sha256: Readonly<Record<string, string>>;
  readonly result_sha256: Readonly<Record<string, string>>;
}

export interface RecordOptions {
  readonly root: string;
  readonly id: string;
  readonly files?: readonly string[];
  readonly summary?: string;
  readonly rationale?: string;
  readonly lockTimeoutMs?: number;
}

export interface RecordReport {
  readonly id: string;
  readonly created: boolean;
  readonly changed: boolean;
  readonly targets: readonly string[];
  readonly removed_targets: readonly string[];
  readonly message: string;
}

export interface DropReport {
  readonly id: string;
  readonly materialize_required: true;
  readonly message: string;
}

const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PATCH_DIR = "third_party/specsmd/patches";

function sortedRecord(
  record: Readonly<Record<string, string>>,
): Record<string, string> {
  return Object.fromEntries(
    Object.keys(record)
      .sort()
      .map((key) => [key, record[key] as string]),
  );
}

function lockOptions(timeout: number | undefined): { timeoutMs?: number } {
  return timeout === undefined ? {} : { timeoutMs: timeout };
}

/**
 * EN: Patches in application order with targets and hashes.
 * RU: Патчи в порядке применения с целями и хешами.
 */
export async function listPatches(root: string): Promise<PatchListEntry[]> {
  return withSyncLock(root, async () => {
    const doc = await loadManifest(root);
    doc.requireValid();
    return doc.manifest.patches.map((entry, index) => ({
      id: entry.id,
      order: index + 1,
      file: entry.file,
      summary: entry.summary,
      rationale: entry.rationale,
      targets: [...entry.targets].sort(),
      base_sha256: entry.base_sha256,
      result_sha256: entry.result_sha256,
    }));
  });
}

async function writeManifestChanges(
  ctx: SyncContext,
  entries: readonly PatchEntry[],
  extra: readonly Change[],
): Promise<void> {
  ctx.doc.setPatches(entries);
  await applyChanges(ctx.root, [
    ...extra,
    {
      kind: "write",
      path: MANIFEST_RELATIVE_PATH,
      content: Buffer.from(ctx.doc.toString()),
      mode: "100644",
    },
  ]);
}

async function record(options: RecordOptions): Promise<RecordReport> {
  const { root, id } = options;
  if (!KEBAB.test(id)) {
    throw new UsageError(`patch id "${id}" must be kebab-case`);
  }
  const ctx = await loadContext(root);
  const entries = [...ctx.doc.manifest.patches];
  const existingIndex = entries.findIndex((entry) => entry.id === id);
  const existing = existingIndex === -1 ? undefined : entries[existingIndex];
  const position = existing === undefined ? entries.length : existingIndex;
  const before = applyPatches(ctx.base, ctx.patches, position);

  let files: string[];
  if (options.files !== undefined && options.files.length > 0) {
    files = [...new Set(options.files)];
  } else if (existing === undefined) {
    const drift = await computeDrift(root, ctx.targets, entries);
    files = drift
      .filter((item) => item.kind === "modified")
      .map((item) => item.path);
  } else {
    files = [...existing.targets];
  }
  files.sort();

  const recorded = new Map<string, FilePatch | undefined>();
  const contents = new Map<string, Buffer>();
  for (const path of files) {
    const original = before.get(path);
    if (original === undefined) {
      throw new UsageError(`${path} is not a mapped target`);
    }
    const later = entries
      .slice(position + 1)
      .filter((entry) => entry.targets.includes(path));
    const last = later.at(-1);
    if (last !== undefined) {
      throw new UsageError(
        `${path} is touched by later patch "${last.id}"; record the change in the last patch touching the file: ${last.id}`,
      );
    }
    const work = await readWork(root, path);
    if (work === undefined) {
      throw new UsageError(
        `${path} does not exist in the work tree; a deletion cannot be recorded`,
      );
    }
    recorded.set(path, diffFile(path, original.content, work.content));
    contents.set(path, work.content);
  }

  const filePatches = new Map<string, FilePatch>();
  const base: Record<string, string> = {};
  const result: Record<string, string> = {};
  const removed: string[] = [];
  const loaded = ctx.patches[position];
  if (existing !== undefined && loaded !== undefined) {
    for (const path of existing.targets) {
      if (!recorded.has(path)) {
        filePatches.set(path, loaded.files.get(path) as FilePatch);
        base[path] = existing.base_sha256[path] as string;
        result[path] = existing.result_sha256[path] as string;
      }
    }
  }
  for (const [path, diff] of recorded) {
    if (diff === undefined) {
      if (existing?.targets.includes(path) === true) {
        removed.push(path);
      }
      continue;
    }
    filePatches.set(path, diff);
    base[path] = sha256Hex((before.get(path) as { content: Buffer }).content);
    result[path] = sha256Hex(contents.get(path) as Buffer);
  }

  const targets = [...filePatches.keys()].sort();
  if (targets.length === 0) {
    if (existing !== undefined) {
      throw new UsageError(
        `recording would leave patch "${id}" empty; use "patch drop ${id}" to remove it`,
      );
    }
    return {
      id,
      created: false,
      changed: false,
      targets: [],
      removed_targets: [],
      message: "no difference to record",
    };
  }
  const text = formatPatch(
    targets.map((path) => filePatches.get(path) as FilePatch),
  );
  const entry: PatchEntry = {
    id,
    file: existing?.file ?? `${PATCH_DIR}/${id}.patch`,
    summary: options.summary ?? existing?.summary ?? "",
    rationale: options.rationale ?? existing?.rationale ?? "",
    targets,
    base_sha256: sortedRecord(base),
    result_sha256: sortedRecord(result),
    upstreamable: existing?.upstreamable ?? false,
  };
  if (existing !== undefined && loaded !== undefined) {
    const oldText = formatPatch(
      [...loaded.files.keys()]
        .sort()
        .map((path) => loaded.files.get(path) as FilePatch),
    );
    const sameEntry =
      JSON.stringify({
        ...existing,
        targets: [...existing.targets].sort(),
        base_sha256: sortedRecord(existing.base_sha256),
        result_sha256: sortedRecord(existing.result_sha256),
      }) === JSON.stringify(entry);
    if (oldText === text && sameEntry) {
      return {
        id,
        created: false,
        changed: false,
        targets,
        removed_targets: [],
        message: "no difference to record",
      };
    }
  }
  entries.splice(position, existing === undefined ? 0 : 1, entry);
  await writeManifestChanges(ctx, entries, [
    {
      kind: "write",
      path: entry.file,
      content: Buffer.from(text),
      mode: "100644",
    },
  ]);
  return {
    id,
    created: existing === undefined,
    changed: true,
    targets,
    removed_targets: removed,
    message: `${existing === undefined ? "created" : "updated"} patch "${id}" with ${String(targets.length)} file(s)`,
  };
}

/**
 * EN: Creates or replaces a patch from the difference between the state before the patch and the work tree.
 * RU: Создает или заменяет патч по разнице между состоянием до патча и рабочим деревом.
 */
export function recordPatch(options: RecordOptions): Promise<RecordReport> {
  return withSyncLock(
    options.root,
    () => record(options),
    lockOptions(options.lockTimeoutMs),
  );
}

/**
 * EN: Removes a patch that no later patch depends on; `materialize` is required afterwards.
 * RU: Удаляет патч, от которого не зависят поздние патчи; после этого требуется `materialize`.
 */
export function dropPatch(options: {
  readonly root: string;
  readonly id: string;
  readonly lockTimeoutMs?: number;
}): Promise<DropReport> {
  return withSyncLock(
    options.root,
    async () => {
      const ctx = await loadContext(options.root);
      const entries = [...ctx.doc.manifest.patches];
      const index = entries.findIndex((entry) => entry.id === options.id);
      const entry = entries[index];
      if (entry === undefined) {
        throw new UsageError(`unknown patch "${options.id}"`);
      }
      const dependents = entries
        .slice(index + 1)
        .filter((later) =>
          later.targets.some((path) => entry.targets.includes(path)),
        );
      if (dependents.length > 0) {
        throw new UsageError(
          `patch "${entry.id}" cannot be dropped: later patches depend on its files (${dependents.map((later) => later.id).join(", ")})`,
        );
      }
      entries.splice(index, 1);
      await writeManifestChanges(ctx, entries, [
        { kind: "delete", path: entry.file },
      ]);
      return {
        id: entry.id,
        materialize_required: true as const,
        message: `dropped patch "${entry.id}"; run "aidlc-sync materialize --force" to restore the files`,
      };
    },
    lockOptions(options.lockTimeoutMs),
  );
}
