import { findOverlayFiles } from "./targets.js";
import { loadManifest } from "./manifest.js";
import { readState } from "./upgrade-state.js";
import { verify } from "./verify.js";

// EN: `aidlc-sync status` (design 3.5): pinned version, patches, drift summary, overlay count, pending upgrade.
// RU: `aidlc-sync status` (дизайн 3.5): закрепленная версия, патчи, сводка drift, число overlay, незавершенное обновление.

export interface StatusReport {
  readonly exit: number;
  readonly upstream: {
    readonly version: string;
    readonly ref: string;
    readonly commit: string;
    readonly tree: string;
  };
  readonly patches: readonly {
    readonly id: string;
    readonly order: number;
    readonly targets: number;
  }[];
  readonly drift: number;
  readonly overlay: { readonly globs: number; readonly files: number };
  readonly verify_exit: number;
  readonly pending_upgrade: null | {
    readonly ref: string;
    readonly version: string;
    readonly pending_patch: string | null;
    readonly completed: readonly string[];
    readonly conflicted: readonly {
      readonly path: string;
      readonly kind: string;
    }[];
  };
}

/**
 * EN: Informational summary; the exit code is 0 unless the manifest or patches cannot be read.
 * RU: Информационная сводка; код завершения 0, если манифест и патчи читаются.
 */
export async function status(options: {
  readonly root: string;
  readonly resolveDependency?: (dependency: string, root: string) => boolean;
  readonly lockTimeoutMs?: number;
}): Promise<StatusReport> {
  const { root } = options;
  const doc = await loadManifest(root);
  doc.requireValid();
  const report = await verify({
    root,
    ...(options.resolveDependency === undefined
      ? {}
      : { resolveDependency: options.resolveDependency }),
    ...(options.lockTimeoutMs === undefined
      ? {}
      : { lockTimeoutMs: options.lockTimeoutMs }),
  });
  const state = await readState(root);
  const { upstream } = doc.manifest;
  return {
    exit: 0,
    upstream: {
      version: upstream.version,
      ref: upstream.ref,
      commit: upstream.commit,
      tree: upstream.tree,
    },
    patches: doc.manifest.patches.map((patch, index) => ({
      id: patch.id,
      order: index + 1,
      targets: patch.targets.length,
    })),
    drift: report.drift.length,
    overlay: {
      globs: doc.manifest.overlay.length,
      files: (await findOverlayFiles(root, doc)).length,
    },
    verify_exit: report.exit,
    pending_upgrade:
      state === undefined
        ? null
        : {
            ref: state.ref,
            version: state.version,
            pending_patch: state.pending,
            completed: state.completed,
            conflicted: state.conflicted.map((item) => ({
              path: item.path,
              kind: item.kind,
            })),
          },
  };
}
