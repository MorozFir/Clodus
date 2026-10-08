import { loadManifest, type ManifestDocument } from "./manifest.js";
import { checkPristine, type FileMap, type PristineCheck } from "./pristine.js";
import { ProvenanceError } from "./sync-errors.js";
import {
  applyPatches,
  buildBase,
  loadPatches,
  type LoadedPatch,
  type TargetMap,
} from "./targets.js";

// EN: Validated repository state shared by `materialize`, `patch` and `upgrade`: manifest, pristine, M and T.
// RU: Проверенное состояние репозитория для `materialize`, `patch` и `upgrade`: манифест, pristine, M и T.

export interface SyncContext {
  readonly root: string;
  readonly doc: ManifestDocument;
  readonly pristine: FileMap;
  readonly patches: readonly LoadedPatch[];
  /** EN: M(ref): mapped pristine without patches. RU: M(ref): отображенный pristine без патчей. */
  readonly base: TargetMap;
  /** EN: T(ref): M(ref) + all patches. RU: T(ref): M(ref) + все патчи. */
  readonly targets: TargetMap;
}

/**
 * EN: Human-readable list of pristine problems.
 * RU: Читаемый список проблем pristine.
 */
export function describePristine(check: PristineCheck): string {
  const items = check.mismatches.map((item) => `${item.path} (${item.kind})`);
  if (!check.tree.ok) {
    items.push(
      `tree id ${check.tree.actual ?? "n/a"} differs from ${check.tree.expected}`,
    );
  }
  return items.join(", ");
}

/**
 * EN: Loads and validates the manifest, checks the pristine copy and builds M and T.
 * EN: Throws `ProvenanceError` (5), `CollisionError` (6) or `PatchApplyError` (4).
 * RU: Загружает и проверяет манифест, проверяет копию pristine и строит M и T.
 * RU: Бросает `ProvenanceError` (5), `CollisionError` (6) или `PatchApplyError` (4).
 */
export async function loadContext(root: string): Promise<SyncContext> {
  const doc = await loadManifest(root);
  doc.requireValid();
  const check = await checkPristine(root, doc);
  if (!check.ok) {
    throw new ProvenanceError(
      `pristine copy does not match UPSTREAM.yaml: ${describePristine(check)}`,
    );
  }
  doc.requireNoCollisions();
  const patches = await loadPatches(root, doc);
  const base = buildBase(doc, check.files);
  const targets = applyPatches(base, patches);
  return { root, doc, pristine: check.files, patches, base, targets };
}
