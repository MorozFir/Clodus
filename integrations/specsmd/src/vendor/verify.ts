import { SYNC_EXIT } from "../shared/exit-codes.js";
import { defaultResolveDependency } from "./environment.js";
import { withSyncLock } from "./fs-ops.js";
import {
  loadManifest,
  type Collision,
  type ManifestDocument,
} from "./manifest.js";
import { checkPristine, type PristineMismatch } from "./pristine.js";
import { PatchApplyError, worstExit } from "./sync-errors.js";
import {
  applyPatch,
  buildBase,
  computeDrift,
  findOrphans,
  loadPatches,
  readWork,
  type DriftEntry,
  type TargetMap,
} from "./targets.js";

// EN: `aidlc-sync verify` (design 3.5): manifest, pristine integrity, patch applicability, drift, overlay, requirements.
// RU: `aidlc-sync verify` (дизайн 3.5): манифест, целостность pristine, применимость патчей, drift, overlay, требования.

export type { PristineMismatch, DriftEntry };

export interface PatchStatus {
  readonly id: string;
  readonly status: "ok" | "failed" | "skipped";
  readonly error?: string;
}

export interface VerifyReport {
  readonly exit: number;
  readonly pristine: {
    readonly files: number;
    readonly mismatches: readonly PristineMismatch[];
    readonly tree: {
      readonly expected: string;
      readonly actual: string | null;
      readonly ok: boolean;
    };
  };
  readonly patches: readonly PatchStatus[];
  readonly drift: readonly DriftEntry[];
  readonly collisions: readonly Collision[];
  readonly orphans: readonly string[];
  readonly warnings: readonly string[];
}

export interface VerifyOptions {
  readonly root: string;
  /** EN: Dependency resolution probe (test seam). RU: Проверка разрешения зависимостей (точка подмены в тестах). */
  readonly resolveDependency?: (dependency: string, root: string) => boolean;
  readonly lockTimeoutMs?: number;
}

/**
 * EN: Warnings about script dependencies that do not resolve from `.specsmd/aidlc/scripts/`.
 * RU: Предупреждения о зависимостях скриптов, не разрешаемых из `.specsmd/aidlc/scripts/`.
 */
export function dependencyProblems(
  doc: ManifestDocument,
  root: string,
  resolve: (dependency: string, root: string) => boolean,
): string[] {
  return doc.manifest.requirements.script_dependencies
    .filter((dependency) => !resolve(dependency, root))
    .map(
      (dependency) =>
        `${dependency} is not resolvable from .specsmd/aidlc/scripts/ (run "npm ci" at the repository root)`,
    );
}

export async function verifyUnlocked(
  options: VerifyOptions,
): Promise<VerifyReport> {
  const { root } = options;
  const doc = await loadManifest(root);
  doc.requireValid();
  const check = await checkPristine(root, doc);
  const pristine = {
    files: Object.keys(doc.manifest.pristine.files).length,
    mismatches: check.mismatches,
    tree: check.tree,
  };
  const collisions = doc.collisions();
  if (!check.ok) {
    return {
      exit: SYNC_EXIT.PROVENANCE,
      pristine,
      patches: [],
      drift: [],
      collisions,
      orphans: [],
      warnings: [],
    };
  }
  const patches = await loadPatches(root, doc);
  const statuses: PatchStatus[] = [];
  let state: TargetMap = buildBase(doc, check.files);
  let failed = false;
  for (const patch of patches) {
    if (failed) {
      statuses.push({ id: patch.entry.id, status: "skipped" });
      continue;
    }
    try {
      state = applyPatch(state, patch);
      statuses.push({ id: patch.entry.id, status: "ok" });
    } catch (error) {
      if (!(error instanceof PatchApplyError)) {
        throw error;
      }
      failed = true;
      statuses.push({
        id: patch.entry.id,
        status: "failed",
        error: error.message,
      });
    }
  }
  const drift = failed
    ? []
    : await computeDrift(root, state, doc.manifest.patches);
  const orphans = await findOrphans(root, doc, state);
  const warnings: string[] = [
    ...orphans.map(
      (path) => `orphan: ${path} is neither a mapped target nor overlay`,
    ),
    ...dependencyProblems(
      doc,
      root,
      options.resolveDependency ?? defaultResolveDependency,
    ).map((text) => `dependency: ${text}`),
  ];
  const installed = await readWork(root, doc.manifest.installed_manifest.path);
  if (installed === undefined) {
    warnings.push(
      `installed manifest ${doc.manifest.installed_manifest.path} is missing (run materialize)`,
    );
  }
  const exit = worstExit([
    ...(failed ? [SYNC_EXIT.DRIFT] : []),
    ...(drift.length > 0 ? [SYNC_EXIT.DRIFT] : []),
    ...(collisions.length > 0 ? [SYNC_EXIT.COLLISION] : []),
  ]);
  return {
    exit,
    pristine,
    patches: statuses,
    drift,
    collisions,
    orphans,
    warnings,
  };
}

/**
 * EN: Read-only verification of the repository; the exit code is in `report.exit` (0, 4, 5 or 6).
 * EN: Invalid or missing manifests and unreadable patch files are thrown as typed errors (exit 5).
 * RU: Проверка репозитория только для чтения; код завершения в `report.exit` (0, 4, 5 или 6).
 * RU: Некорректный или отсутствующий манифест и нечитаемые файлы патчей бросаются как типизированные ошибки (код 5).
 */
export function verify(options: VerifyOptions): Promise<VerifyReport> {
  return withSyncLock(options.root, () => verifyUnlocked(options), {
    ...(options.lockTimeoutMs === undefined
      ? {}
      : { timeoutMs: options.lockTimeoutMs }),
  });
}
