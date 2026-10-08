import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { SYNC_EXIT } from "../shared/exit-codes.js";
import { loadContext } from "./context.js";
import {
  WORK_DIR,
  applyChanges,
  resolveInsideReal,
  withSyncLock,
  type Change,
} from "./fs-ops.js";
import {
  renderInstalledManifest,
  sameInstalledManifest,
  type InstalledManifestData,
} from "./installed-manifest.js";
import {
  computeDrift,
  findOrphans,
  readWork,
  type DriftEntry,
} from "./targets.js";

// EN: `aidlc-sync materialize` (design 3.5): writes T(ref) and the installed manifest; overlay and unmapped files are never touched.
// RU: `aidlc-sync materialize` (дизайн 3.5): записывает T(ref) и установочный манифест; overlay и неотображенные файлы не затрагиваются.

export interface PlannedWrite {
  readonly path: string;
  readonly action: "create" | "update" | "unchanged";
}

export interface MaterializeReport {
  readonly exit: number;
  readonly dry_run: boolean;
  readonly planned: readonly PlannedWrite[];
  readonly drift: readonly DriftEntry[];
  readonly written: readonly string[];
  readonly backed_up: readonly string[];
  readonly orphans: readonly string[];
  readonly installed_manifest: "created" | "updated" | "unchanged";
}

export interface MaterializeOptions {
  readonly root: string;
  /** EN: Overwrite drifted targets after backing them up. RU: Перезаписывать измененные цели после резервного копирования. */
  readonly force?: boolean;
  readonly dryRun?: boolean;
  /** EN: Clock (test seam). RU: Часы (точка подмены в тестах). */
  readonly now?: () => Date;
  readonly lockTimeoutMs?: number;
  /** EN: Called per staged file (test seam for disk errors). RU: Вызывается для каждого подготовленного файла (точка для имитации ошибок диска). */
  readonly onStaged?: (path: string) => void | Promise<void>;
}

async function run(options: MaterializeOptions): Promise<MaterializeReport> {
  const { root } = options;
  const dryRun = options.dryRun === true;
  const ctx = await loadContext(root);
  const { manifest } = ctx.doc;
  const drift = await computeDrift(root, ctx.targets, manifest.patches);
  const modified = drift.filter((entry) => entry.kind === "modified");
  const modifiedPaths = new Set(modified.map((entry) => entry.path));
  const missingPaths = new Set(
    drift
      .filter((entry) => entry.kind === "missing")
      .map((entry) => entry.path),
  );
  const planned: PlannedWrite[] = [...ctx.targets.keys()]
    .sort()
    .map((path) => ({
      path,
      action: missingPaths.has(path)
        ? "create"
        : modifiedPaths.has(path)
          ? "update"
          : "unchanged",
    }));
  const orphans = await findOrphans(root, ctx.doc, ctx.targets);

  const installedData: InstalledManifestData = {
    flow: "aidlc",
    version: manifest.upstream.version,
    tools: manifest.installed_manifest.tools,
  };
  const installedPath = manifest.installed_manifest.path;
  const existing = await readWork(root, installedPath);
  const installedState: MaterializeReport["installed_manifest"] =
    existing === undefined
      ? "created"
      : sameInstalledManifest(existing.content.toString("utf8"), installedData)
        ? "unchanged"
        : "updated";

  const blocked = modified.length > 0 && options.force !== true;
  const report = (extra: Partial<MaterializeReport>): MaterializeReport => ({
    exit: blocked ? SYNC_EXIT.DRIFT : SYNC_EXIT.OK,
    dry_run: dryRun,
    planned,
    drift: modified,
    written: [],
    backed_up: [],
    orphans,
    installed_manifest: installedState,
    ...extra,
  });
  if (blocked || dryRun) {
    return report({});
  }

  const backedUp: string[] = [];
  for (const path of [...modifiedPaths].sort()) {
    const current = await readWork(root, path);
    if (current !== undefined) {
      const destination = await resolveInsideReal(
        root,
        `${WORK_DIR}/backup/${path}`,
      );
      await mkdir(dirname(destination), { recursive: true });
      await writeFile(destination, current.content);
      backedUp.push(path);
    }
  }

  const writes = planned.filter((item) => item.action !== "unchanged");
  const changes: Change[] = writes.map((item) => {
    const state = ctx.targets.get(item.path);
    if (state === undefined) {
      throw new Error(`internal: no content for ${item.path}`);
    }
    return {
      kind: "write",
      path: item.path,
      content: state.content,
      mode: state.mode,
    };
  });
  if (installedState !== "unchanged") {
    changes.push({
      kind: "write",
      path: installedPath,
      content: Buffer.from(
        renderInstalledManifest(
          installedData,
          (options.now ?? (() => new Date()))(),
        ),
      ),
      mode: "100644",
    });
  }
  await applyChanges(root, changes, {
    onStaged: (change) => options.onStaged?.(change.path),
  });
  return report({
    written: writes.map((item) => item.path),
    backed_up: backedUp,
  });
}

/**
 * EN: Writes all mapped targets (pristine + mapping + patches) and `.specsmd/manifest.yaml`.
 * EN: Without `--force` a drifted target stops the command with exit code 4 before anything is written.
 * RU: Записывает все отображенные цели (pristine + маппинг + патчи) и `.specsmd/manifest.yaml`.
 * RU: Без `--force` измененная цель останавливает команду с кодом 4 до начала записи.
 */
export function materialize(
  options: MaterializeOptions,
): Promise<MaterializeReport> {
  return withSyncLock(options.root, () => run(options), {
    ...(options.lockTimeoutMs === undefined
      ? {}
      : { timeoutMs: options.lockTimeoutMs }),
  });
}
