import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { UsageError } from "../shared/errors.js";
import { SYNC_EXIT } from "../shared/exit-codes.js";
import { mergeFile } from "../shared/git.js";
import { sha256Hex } from "../shared/hash.js";
import { loadContext, type SyncContext } from "./context.js";
import {
  MIN_GIT_VERSION,
  compareVersions,
  detectGitVersion,
} from "./environment.js";
import {
  fetchUpstream,
  type FetchedUpstream,
  type UpgradeSource,
} from "./fetch.js";
import {
  WORK_DIR,
  applyChanges,
  resolveInsideReal,
  withSyncLock,
  type Change,
} from "./fs-ops.js";
import {
  sameInstalledManifest,
  renderInstalledManifest,
} from "./installed-manifest.js";
import {
  ManifestDocument,
  MANIFEST_RELATIVE_PATH,
  type PatchEntry,
} from "./manifest.js";
import { mapSources, validateRules } from "./mapping.js";
import {
  applyFilePatch,
  diffFile,
  formatPatch,
  type FilePatch,
} from "./patch.js";
import { inventoryOf, readFileMap, type FileMap } from "./pristine.js";
import { ProvenanceError } from "./sync-errors.js";
import {
  computeDrift,
  buildBase,
  readWork,
  type DriftEntry,
  type TargetMap,
} from "./targets.js";
import {
  STATE_SCHEMA,
  backupOnce,
  cleanupUpgrade,
  newDir,
  originalOf,
  readResolutions,
  readState,
  restoreBackups,
  statePath,
  writeResolutions,
  writeState,
  type UpgradeState,
} from "./upgrade-state.js";
import { verifyUnlocked } from "./verify.js";

// EN: `aidlc-sync upgrade` (design 3.5): per-patch 3-way rebase onto a new upstream with `git merge-file`.
// RU: `aidlc-sync upgrade` (дизайн 3.5): пофайловое трехстороннее перенесение патчей на новый upstream через `git merge-file`.

export type { UpgradeSource };

export interface ConflictInfo {
  readonly path: string;
  readonly kind: "content" | "deleted-upstream" | "drift";
  readonly hunks: number;
}

export interface PatchPlan {
  readonly id: string;
  readonly status: "clean" | "conflict" | "empty";
  readonly conflicts: readonly ConflictInfo[];
}

export interface UpgradeReport {
  readonly exit: number;
  readonly mode: "start" | "continue" | "abort";
  readonly dry_run: boolean;
  readonly ref: string;
  readonly version: string;
  readonly added: readonly string[];
  readonly removed: readonly string[];
  readonly changed: readonly string[];
  readonly patches: readonly PatchPlan[];
  readonly drift: readonly DriftEntry[];
  readonly conflicted: readonly ConflictInfo[];
  readonly pending_patch: string | null;
  readonly dropped_patches: readonly string[];
  readonly warnings: readonly string[];
  readonly verify_exit: number | null;
}

export interface UpgradeOptions {
  readonly root: string;
  readonly ref?: string;
  readonly source?: UpgradeSource;
  readonly from?: string;
  readonly expectTree?: string;
  readonly allowDrift?: boolean;
  readonly dryRun?: boolean;
  readonly continue?: boolean;
  readonly abort?: boolean;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly now?: () => Date;
  /** EN: Git version probe (test seam). RU: Проверка версии git (точка подмены в тестах). */
  readonly gitVersion?: () => Promise<string | undefined>;
  readonly lockTimeoutMs?: number;
  readonly onStaged?: (path: string) => void | Promise<void>;
}

interface ConflictFile extends ConflictInfo {
  readonly merged?: Buffer;
}

interface RebasedPatch {
  readonly entry: PatchEntry;
  readonly text: string;
}

interface Rebase {
  readonly patches: readonly RebasedPatch[];
  readonly plans: readonly PatchPlan[];
  readonly dropped: readonly string[];
  readonly targets: TargetMap;
  readonly deletedUpstream: ReadonlySet<string>;
  readonly completed: readonly string[];
  readonly conflict?: {
    readonly pending: string;
    readonly files: readonly ConflictFile[];
  };
}

interface RebaseOptions {
  /** EN: Plan mode: conflicts do not stop the rebase, the patched side is kept. RU: Режим плана: конфликты не останавливают перенос, сохраняется версия с патчем. */
  readonly plan?: boolean;
  /** EN: Resolutions of earlier rounds: patch id -> path -> content. RU: Разрешения прошлых раундов: идентификатор патча -> путь -> содержимое. */
  readonly resolutions?: ReadonlyMap<string, ReadonlyMap<string, Buffer>>;
}

const MARKER = /^(?:<{7}|>{7}|\|{7})(?: .*)?$/m;
const LABELS = ["patched", "base", "upstream"] as const;

function sortedRecord(record: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.keys(record)
      .sort()
      .map((key) => [key, record[key] as string]),
  );
}

async function rebase(
  ctx: SyncContext,
  newFiles: FileMap,
  options: RebaseOptions,
): Promise<Rebase> {
  const bold: TargetMap = new Map(ctx.base);
  const bnew: TargetMap = buildBase(ctx.doc, newFiles);
  const rebased: RebasedPatch[] = [];
  const plans: PatchPlan[] = [];
  const dropped: string[] = [];
  const completed: string[] = [];
  const deletedUpstream = new Set<string>();
  for (const patch of ctx.patches) {
    const { entry } = patch;
    const resolution = options.resolutions?.get(entry.id);
    const resolving = resolution !== undefined;
    const conflicts: ConflictFile[] = [];
    const finals = new Map<string, Buffer | undefined>();
    const ours = new Map<string, Buffer>();
    for (const path of [...entry.targets].sort()) {
      const base = bold.get(path);
      if (base === undefined) {
        throw new Error(`internal: ${path} is missing in the old base`);
      }
      const patched = applyFilePatch(
        base.content,
        patch.files.get(path) as FilePatch,
      );
      ours.set(path, patched);
      const theirs = bnew.get(path);
      if (theirs === undefined) {
        if (resolving || options.plan === true) {
          finals.set(path, undefined);
          deletedUpstream.add(path);
        }
        if (!resolving) {
          conflicts.push({ path, kind: "deleted-upstream", hunks: 0 });
        }
        continue;
      }
      const merged = await mergeFile(
        { ours: patched, base: base.content, theirs: theirs.content },
        { labels: LABELS, diff3: true },
      );
      if (merged.conflicts === 0) {
        finals.set(path, merged.merged);
      } else if (resolving) {
        const content = resolution.get(path);
        if (content === undefined) {
          throw new Error(`internal: no resolution for ${path}`);
        }
        finals.set(path, content);
      } else {
        conflicts.push({
          path,
          kind: "content",
          hunks: merged.conflicts,
          merged: merged.merged,
        });
        if (options.plan === true) {
          finals.set(path, patched);
        }
      }
    }
    const infos: ConflictInfo[] = conflicts.map(({ path, kind, hunks }) => ({
      path,
      kind,
      hunks,
    }));
    if (conflicts.length > 0 && options.plan !== true) {
      plans.push({ id: entry.id, status: "conflict", conflicts: infos });
      return {
        patches: rebased,
        plans,
        dropped,
        targets: bnew,
        deletedUpstream,
        completed,
        conflict: { pending: entry.id, files: conflicts },
      };
    }
    const files: FilePatch[] = [];
    const base: Record<string, string> = {};
    const result: Record<string, string> = {};
    for (const [path, final] of finals) {
      const before = bnew.get(path);
      if (final !== undefined && before !== undefined) {
        const diff = diffFile(path, before.content, final);
        if (diff !== undefined) {
          files.push(diff);
          base[path] = sha256Hex(before.content);
          result[path] = sha256Hex(final);
        }
        bnew.set(path, { content: final, mode: before.mode });
      }
    }
    for (const [path, content] of ours) {
      const previous = bold.get(path);
      if (previous !== undefined) {
        bold.set(path, { content, mode: previous.mode });
      }
    }
    files.sort((a, b) => (a.path < b.path ? -1 : 1));
    if (files.length === 0) {
      dropped.push(entry.id);
      plans.push({
        id: entry.id,
        status: conflicts.length > 0 ? "conflict" : "empty",
        conflicts: infos,
      });
    } else {
      const targets = files.map((file) => file.path);
      rebased.push({
        entry: {
          ...entry,
          targets,
          base_sha256: sortedRecord(base),
          result_sha256: sortedRecord(result),
        },
        text: formatPatch(files),
      });
      plans.push({
        id: entry.id,
        status: conflicts.length > 0 ? "conflict" : "clean",
        conflicts: infos,
      });
    }
    completed.push(entry.id);
  }
  return {
    patches: rebased,
    plans,
    dropped,
    targets: bnew,
    deletedUpstream,
    completed,
  };
}

interface DriftMerge {
  readonly merged: ReadonlyMap<string, Buffer>;
  readonly conflicts: readonly ConflictFile[];
  readonly removedUpstream: readonly string[];
}

async function mergeDrift(
  ctx: SyncContext,
  newTargets: TargetMap,
  drifted: readonly string[],
  root: string,
  skip: ReadonlySet<string>,
): Promise<DriftMerge> {
  const merged = new Map<string, Buffer>();
  const conflicts: ConflictFile[] = [];
  const removedUpstream: string[] = [];
  for (const path of [...drifted].sort()) {
    if (skip.has(path)) {
      continue;
    }
    const theirs = newTargets.get(path);
    const base = ctx.targets.get(path);
    const ours = await originalOf(root, path);
    if (base === undefined || ours === undefined) {
      continue;
    }
    if (theirs === undefined) {
      removedUpstream.push(path);
      continue;
    }
    const result = await mergeFile(
      { ours, base: base.content, theirs: theirs.content },
      { labels: ["working", "base", "upstream"], diff3: true },
    );
    if (result.conflicts === 0) {
      merged.set(path, result.merged);
    } else {
      conflicts.push({
        path,
        kind: "drift",
        hunks: result.conflicts,
        merged: result.merged,
      });
    }
  }
  return { merged, conflicts, removedUpstream };
}

function diffInventories(
  oldFiles: FileMap,
  newFiles: FileMap,
): { added: string[]; removed: string[]; changed: string[] } {
  const added = [...newFiles.keys()]
    .filter((path) => !oldFiles.has(path))
    .sort();
  const removed = [...oldFiles.keys()]
    .filter((path) => !newFiles.has(path))
    .sort();
  const changed = [...newFiles.keys()]
    .filter((path) => {
      const before = oldFiles.get(path);
      const after = newFiles.get(path);
      return (
        before !== undefined &&
        after !== undefined &&
        (!before.content.equals(after.content) || before.mode !== after.mode)
      );
    })
    .sort();
  return { added, removed, changed };
}

function validateOptions(options: UpgradeOptions): void {
  const resuming = options.continue === true || options.abort === true;
  if (options.continue === true && options.abort === true) {
    throw new UsageError("--continue and --abort are mutually exclusive");
  }
  if (resuming) {
    if (
      options.ref !== undefined ||
      options.source !== undefined ||
      options.from !== undefined ||
      options.expectTree !== undefined ||
      options.allowDrift === true ||
      options.dryRun === true
    ) {
      throw new UsageError(
        "--continue and --abort cannot be combined with other upgrade options",
      );
    }
    return;
  }
  if (options.ref === undefined || options.ref === "") {
    throw new UsageError("--ref is required");
  }
  if (options.ref.startsWith("-")) {
    throw new UsageError(`invalid ref "${options.ref}"`);
  }
  if ((options.source ?? "git") === "dir") {
    if (options.from === undefined) {
      throw new UsageError("--from is required for --source dir");
    }
    if (options.expectTree === undefined) {
      throw new UsageError("--expect-tree is required for --source dir");
    }
  } else if (options.from !== undefined) {
    throw new UsageError("--from is only valid with --source dir");
  }
}

interface Session {
  readonly options: UpgradeOptions;
  readonly ctx: SyncContext;
  readonly newFiles: FileMap;
  readonly fetched: Pick<
    FetchedUpstream,
    "version" | "ref" | "commit" | "tree" | "npm"
  > & {
    readonly fetched_at: string;
    readonly source: UpgradeSource;
  };
  readonly drift: readonly DriftEntry[];
  readonly allowDrift: boolean;
  readonly warnings: readonly string[];
}

function baseReport(
  session: Session,
  mode: UpgradeReport["mode"],
  extra: Partial<UpgradeReport>,
): UpgradeReport {
  const inventory = diffInventories(session.ctx.pristine, session.newFiles);
  return {
    exit: SYNC_EXIT.OK,
    mode,
    dry_run: session.options.dryRun === true,
    ref: session.fetched.ref,
    version: session.fetched.version,
    ...inventory,
    patches: [],
    drift: session.drift,
    conflicted: [],
    pending_patch: null,
    dropped_patches: [],
    warnings: session.warnings,
    verify_exit: null,
    ...extra,
  };
}

async function manifestSha(root: string): Promise<string> {
  return sha256Hex(await readFile(join(root, MANIFEST_RELATIVE_PATH)));
}

async function enterConflict(
  session: Session,
  mode: UpgradeReport["mode"],
  rebased: Rebase,
  files: readonly ConflictFile[],
  pending: string | null,
): Promise<UpgradeReport> {
  const { root } = session.options;
  const drifted = session.drift
    .filter((entry) => entry.kind === "modified")
    .map((entry) => entry.path);
  const writable = files.filter(
    (file) => file.kind !== "deleted-upstream" && file.merged !== undefined,
  );
  const absent: string[] = [];
  for (const path of new Set([
    ...writable.map((file) => file.path),
    ...(session.allowDrift ? drifted : []),
  ])) {
    if (!(await backupOnce(root, path))) {
      absent.push(path);
    }
  }
  const state: UpgradeState = {
    schema: STATE_SCHEMA,
    ref: session.fetched.ref,
    source: session.fetched.source,
    version: session.fetched.version,
    commit: session.fetched.commit,
    tree: session.fetched.tree,
    npm: session.fetched.npm,
    fetched_at: session.fetched.fetched_at,
    manifest_sha256: await manifestSha(root),
    allow_drift: session.allowDrift,
    drifted,
    pending,
    completed: rebased.completed,
    conflicted: files.map(({ path, kind, hunks }) => ({ path, kind, hunks })),
    absent: absent.filter((path) =>
      writable.some((file) => file.path === path),
    ),
  };
  await writeState(root, state);
  const changes: Change[] = writable.map((file) => {
    const current = session.ctx.targets.get(file.path);
    return {
      kind: "write",
      path: file.path,
      content: file.merged as Buffer,
      mode: current?.mode ?? "100644",
    };
  });
  try {
    await applyChanges(root, changes);
  } catch (error) {
    await restoreBackups(root, state);
    await cleanupUpgrade(root);
    throw error;
  }
  return baseReport(session, mode, {
    exit: SYNC_EXIT.CONFLICT,
    patches: rebased.plans,
    conflicted: files.map(({ path, kind, hunks }) => ({ path, kind, hunks })),
    pending_patch: pending,
  });
}

async function finalize(
  session: Session,
  mode: UpgradeReport["mode"],
  rebased: Rebase,
  drift: DriftMerge,
  keep: ReadonlySet<string>,
): Promise<UpgradeReport> {
  const { root } = session.options;
  const { ctx, newFiles, fetched } = session;
  const doc = ManifestDocument.parse(ctx.doc.toString());
  doc.setUpstream({
    ...ctx.doc.manifest.upstream,
    version: fetched.version,
    ref: fetched.ref,
    commit: fetched.commit,
    tree: fetched.tree,
    npm: fetched.npm,
    fetched_at: fetched.fetched_at,
  });
  doc.setPristineFiles(inventoryOf(newFiles));
  doc.setPatches(rebased.patches.map((patch) => patch.entry));
  const problems = doc.problems();
  if (problems.length > 0) {
    throw new ProvenanceError(
      `upgraded manifest is invalid:\n- ${problems.join("\n- ")}`,
    );
  }

  const changes: Change[] = [
    {
      kind: "replaceDir",
      path: ctx.doc.manifest.pristine.path,
      files: new Map(
        [...newFiles].map(([path, file]) => [
          path,
          { content: file.content, mode: file.mode },
        ]),
      ),
    },
  ];
  const keptFiles = new Set(rebased.patches.map((patch) => patch.entry.file));
  for (const patch of rebased.patches) {
    changes.push({
      kind: "write",
      path: patch.entry.file,
      content: Buffer.from(patch.text),
      mode: "100644",
    });
  }
  for (const entry of ctx.doc.manifest.patches) {
    if (!keptFiles.has(entry.file)) {
      changes.push({ kind: "delete", path: entry.file });
    }
  }
  changes.push({
    kind: "write",
    path: MANIFEST_RELATIVE_PATH,
    content: Buffer.from(doc.toString()),
    mode: "100644",
  });
  const written: string[] = [];
  for (const [path, state] of [...rebased.targets].sort(([a], [b]) =>
    a < b ? -1 : 1,
  )) {
    if (keep.has(path)) {
      continue;
    }
    const content = drift.merged.get(path) ?? state.content;
    const current = await readWork(root, path);
    if (
      current === undefined ||
      !current.content.equals(content) ||
      current.mode !== state.mode
    ) {
      changes.push({ kind: "write", path, content, mode: state.mode });
      written.push(path);
    }
  }
  const warnings = [...session.warnings];
  for (const path of ctx.targets.keys()) {
    if (rebased.targets.has(path) || rebased.deletedUpstream.has(path)) {
      continue;
    }
    if ((await readWork(root, path)) !== undefined) {
      if (drift.removedUpstream.includes(path)) {
        const backup = await resolveInsideReal(
          root,
          `${WORK_DIR}/backup/${path}`,
        );
        const saved = await readWork(root, path);
        await mkdir(join(backup, ".."), { recursive: true });
        await writeFile(backup, saved?.content ?? Buffer.alloc(0));
        warnings.push(
          `${path} was removed upstream; the drifted copy is saved under ${WORK_DIR}/backup/`,
        );
      }
      changes.push({ kind: "delete", path });
    }
  }
  const installed = {
    flow: "aidlc",
    version: fetched.version,
    tools: ctx.doc.manifest.installed_manifest.tools,
  };
  const installedPath = ctx.doc.manifest.installed_manifest.path;
  const existing = await readWork(root, installedPath);
  if (
    existing === undefined ||
    !sameInstalledManifest(existing.content.toString("utf8"), installed)
  ) {
    changes.push({
      kind: "write",
      path: installedPath,
      content: Buffer.from(
        renderInstalledManifest(
          installed,
          (session.options.now ?? (() => new Date()))(),
        ),
      ),
      mode: "100644",
    });
  }
  await applyChanges(root, changes, {
    onStaged: (change) => session.options.onStaged?.(change.path),
  });
  await cleanupUpgrade(root);
  const verified = await verifyUnlocked({ root });
  return baseReport(session, mode, {
    patches: rebased.plans,
    dropped_patches: rebased.dropped,
    warnings,
    verify_exit: verified.exit,
  });
}

function checkNewInventory(session: Session): void {
  const { ctx, newFiles } = session;
  const mapped = mapSources(ctx.doc.manifest.mapping, newFiles.keys());
  const problems = [
    ...validateRules(ctx.doc.manifest.mapping),
    ...mapped.unmapped.map(
      (path) => `upstream file "${path}" is not covered by the mapping`,
    ),
    ...mapped.collisions.map(
      (item) =>
        `target "${item.target}" is produced by ${item.sources.join(", ")}`,
    ),
  ];
  if (problems.length > 0) {
    throw new ProvenanceError(
      `new upstream tree does not fit the mapping:\n- ${problems.join("\n- ")}`,
    );
  }
  const scratch = ManifestDocument.parse(ctx.doc.toString());
  scratch.setPristineFiles(inventoryOf(newFiles));
  scratch.requireNoCollisions();
}

async function runStart(options: UpgradeOptions): Promise<UpgradeReport> {
  const { root } = options;
  const source = options.source ?? "git";
  const gitVersion = await (
    options.gitVersion ?? (() => detectGitVersion(options.env))
  )();
  if (gitVersion === undefined) {
    throw new ProvenanceError("git was not found; git >= 2.40 is required");
  }
  if (compareVersions(gitVersion, MIN_GIT_VERSION) < 0) {
    throw new ProvenanceError(
      `git ${gitVersion} is installed, git >= ${MIN_GIT_VERSION} is required`,
    );
  }
  const ctx = await loadContext(root);
  const drift = await computeDrift(root, ctx.targets, ctx.doc.manifest.patches);
  const allowDrift = options.allowDrift === true;
  const ref = options.ref as string;
  if (drift.length > 0 && !allowDrift) {
    return {
      exit: SYNC_EXIT.DRIFT,
      mode: "start",
      dry_run: options.dryRun === true,
      ref,
      version: "",
      added: [],
      removed: [],
      changed: [],
      patches: [],
      drift,
      conflicted: [],
      pending_patch: null,
      dropped_patches: [],
      warnings: [
        "working files differ from pristine + patches; use --allow-drift or fix the drift first",
      ],
      verify_exit: null,
    };
  }
  await cleanupUpgrade(root);
  try {
    const fetched = await fetchUpstream({
      root,
      doc: ctx.doc,
      ref,
      source,
      ...(options.from === undefined ? {} : { from: options.from }),
      ...(options.expectTree === undefined
        ? {}
        : { expectTree: options.expectTree }),
      ...(options.env === undefined ? {} : { env: options.env }),
      workDir: newDir(root),
    });
    const session: Session = {
      options,
      ctx,
      newFiles: fetched.files,
      fetched: {
        ...fetched,
        source,
        fetched_at: (options.now ?? (() => new Date()))()
          .toISOString()
          .replace(/\.\d{3}Z$/, "Z"),
      },
      drift,
      allowDrift,
      warnings: fetched.warnings,
    };
    checkNewInventory(session);
    if (options.dryRun === true) {
      const plan = await rebase(ctx, fetched.files, { plan: true });
      const conflicted = plan.plans.some((item) => item.status === "conflict");
      await cleanupUpgrade(root);
      return baseReport(session, "start", {
        exit: conflicted ? SYNC_EXIT.CONFLICT : SYNC_EXIT.OK,
        patches: plan.plans,
      });
    }
    const rebased = await rebase(ctx, fetched.files, {});
    if (rebased.conflict !== undefined) {
      return await enterConflict(
        session,
        "start",
        rebased,
        rebased.conflict.files,
        rebased.conflict.pending,
      );
    }
    const driftPaths = allowDrift
      ? drift
          .filter((entry) => entry.kind === "modified")
          .map((entry) => entry.path)
      : [];
    const merged = await mergeDrift(
      ctx,
      rebased.targets,
      driftPaths,
      root,
      new Set(),
    );
    if (merged.conflicts.length > 0) {
      return await enterConflict(
        session,
        "start",
        rebased,
        merged.conflicts,
        null,
      );
    }
    return await finalize(session, "start", rebased, merged, new Set());
  } catch (error) {
    if ((await readState(root)) === undefined) {
      await cleanupUpgrade(root);
    }
    throw error;
  }
}

async function runContinue(
  options: UpgradeOptions,
  state: UpgradeState,
): Promise<UpgradeReport> {
  const { root } = options;
  if ((await manifestSha(root)) !== state.manifest_sha256) {
    throw new UsageError(
      "UPSTREAM.yaml changed since the upgrade was interrupted; run --abort and start again",
    );
  }
  const newFiles = await readFileMap(join(newDir(root), "aidlc"));
  if (newFiles.size === 0) {
    throw new UsageError(
      `${WORK_DIR}/new is missing; run --abort and start again`,
    );
  }
  const ctx = await loadContext(root);
  const unresolved: ConflictInfo[] = [];
  const resolved = new Map<string, Buffer>();
  const resolvedDrift = new Map<string, Buffer>();
  for (const conflict of state.conflicted) {
    if (conflict.kind === "deleted-upstream") {
      continue;
    }
    const current = await readWork(root, conflict.path);
    if (current === undefined) {
      throw new UsageError(
        `${conflict.path} was deleted; restore the resolved file or run --abort`,
      );
    }
    if (MARKER.test(current.content.toString("utf8"))) {
      unresolved.push(conflict);
    } else {
      (conflict.kind === "content" ? resolved : resolvedDrift).set(
        conflict.path,
        current.content,
      );
    }
  }
  const drift = await computeDrift(root, ctx.targets, ctx.doc.manifest.patches);
  const session: Session = {
    options,
    ctx,
    newFiles,
    fetched: {
      version: state.version,
      ref: state.ref,
      commit: state.commit,
      tree: state.tree,
      npm: state.npm,
      fetched_at: state.fetched_at,
      source: state.source,
    },
    drift,
    allowDrift: state.allow_drift,
    warnings: [],
  };
  if (unresolved.length > 0) {
    return baseReport(session, "continue", {
      exit: SYNC_EXIT.CONFLICT,
      conflicted: unresolved,
      pending_patch: state.pending,
      warnings: [
        `resolve the conflict markers in ${unresolved.map((item) => item.path).join(", ")} and run --continue again`,
      ],
    });
  }
  const resolutions = await readResolutions(root);
  if (state.pending !== null) {
    resolutions.set(state.pending, resolved);
    await writeResolutions(root, resolutions);
  }
  const rebased = await rebase(ctx, newFiles, { resolutions });
  if (rebased.conflict !== undefined) {
    return enterConflict(
      session,
      "continue",
      rebased,
      rebased.conflict.files,
      rebased.conflict.pending,
    );
  }
  const skip = new Set([
    ...[...resolutions.values()].flatMap((files) => [...files.keys()]),
    ...resolvedDrift.keys(),
  ]);
  const merged = await mergeDrift(
    ctx,
    rebased.targets,
    state.allow_drift ? state.drifted : [],
    root,
    skip,
  );
  if (merged.conflicts.length > 0) {
    return enterConflict(session, "continue", rebased, merged.conflicts, null);
  }
  return finalize(
    session,
    "continue",
    rebased,
    merged,
    new Set(resolvedDrift.keys()),
  );
}

async function runAbort(
  options: UpgradeOptions,
  state: UpgradeState,
): Promise<UpgradeReport> {
  const { root } = options;
  await restoreBackups(root, state);
  await cleanupUpgrade(root);
  return {
    exit: SYNC_EXIT.OK,
    mode: "abort",
    dry_run: false,
    ref: state.ref,
    version: state.version,
    added: [],
    removed: [],
    changed: [],
    patches: [],
    drift: [],
    conflicted: [],
    pending_patch: null,
    dropped_patches: [],
    warnings: [],
    verify_exit: null,
  };
}

async function run(options: UpgradeOptions): Promise<UpgradeReport> {
  const state = await readState(options.root);
  if (options.abort === true || options.continue === true) {
    if (state === undefined) {
      throw new UsageError("no upgrade is in progress");
    }
    return options.abort === true
      ? runAbort(options, state)
      : runContinue(options, state);
  }
  if (state !== undefined) {
    throw new UsageError(
      `an upgrade to ${state.ref} is in progress (${statePath(options.root)}); use --continue or --abort`,
    );
  }
  return runStart(options);
}

/**
 * EN: Upgrades to a new upstream ref; conflicts stop the command with exit code 3 and a saved state.
 * RU: Обновляет до новой ревизии upstream; конфликты останавливают команду с кодом 3 и сохраненным состоянием.
 */
export async function upgrade(options: UpgradeOptions): Promise<UpgradeReport> {
  validateOptions(options);
  return withSyncLock(options.root, () => run(options), {
    ...(options.lockTimeoutMs === undefined
      ? {}
      : { timeoutMs: options.lockTimeoutMs }),
  });
}
