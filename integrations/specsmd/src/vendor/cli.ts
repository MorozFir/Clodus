import type {
  CliSpec,
  CommandContext,
  CommandOutcome,
  CommandSpec,
} from "../shared/cli.js";
import { showToplevel } from "../shared/git.js";
import { doctor, type DoctorReport } from "./doctor.js";
import { materialize, type MaterializeReport } from "./materialize.js";
import { dropPatch, listPatches, recordPatch } from "./patch-ops.js";
import { status, type StatusReport } from "./status.js";
import { ProvenanceError } from "./sync-errors.js";
import { upgrade, type UpgradeReport, type UpgradeSource } from "./upgrade.js";
import { verify, type VerifyReport } from "./verify.js";

// EN: Command specification of `aidlc-sync` (design 3.6); all domain logic lives in the sibling modules.
// RU: Описание команд `aidlc-sync` (дизайн 3.6); вся доменная логика находится в соседних модулях.

export interface SyncDeps {
  /** EN: Script dependency probe (test seam). RU: Проверка зависимостей скриптов (точка подмены в тестах). */
  readonly resolveDependency?: (dependency: string, root: string) => boolean;
  readonly nodeVersion?: string;
  readonly gitVersion?: () => Promise<string | undefined>;
}

async function repositoryRoot(cwd: string): Promise<string> {
  try {
    return await showToplevel(cwd);
  } catch (error) {
    throw new ProvenanceError(`not inside a git work tree: ${cwd}`, {
      cause: error,
    });
  }
}

function withoutExit(report: {
  readonly exit: number;
}): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(report).filter(([key]) => key !== "exit"),
  );
}

function outcome(
  report: { readonly exit: number },
  lines: readonly string[],
): CommandOutcome {
  return {
    exitCode: report.exit,
    result: withoutExit(report),
    text: lines.join("\n"),
  };
}

function verifyLines(report: VerifyReport): string[] {
  const lines = [
    `pristine: ${String(report.pristine.files)} files, tree ${report.pristine.tree.ok ? "matches" : "DOES NOT MATCH"}`,
    ...report.pristine.mismatches.map((item) => `  ${item.kind} ${item.path}`),
  ];
  if (!report.pristine.tree.ok) {
    lines.push(
      `  expected ${report.pristine.tree.expected}, actual ${report.pristine.tree.actual ?? "n/a"}`,
    );
  }
  for (const patch of report.patches) {
    lines.push(
      `patch ${patch.id}: ${patch.status}${patch.error === undefined ? "" : ` (${patch.error})`}`,
    );
  }
  lines.push(`drift: ${String(report.drift.length)}`);
  for (const item of report.drift) {
    const candidates =
      item.patch_candidates.length === 0
        ? ""
        : ` (patch candidates: ${item.patch_candidates.join(", ")})`;
    lines.push(`  ${item.kind} ${item.path}${candidates}`);
  }
  for (const item of report.collisions) {
    lines.push(`collision: ${item.path} matches overlay ${item.glob}`);
  }
  for (const warning of report.warnings) {
    lines.push(`warning: ${warning}`);
  }
  lines.push(
    report.exit === 0 ? "result: OK" : `result: exit ${String(report.exit)}`,
  );
  return lines;
}

function statusLines(report: StatusReport): string[] {
  const lines = [
    `version: ${report.upstream.version} (${report.upstream.ref})`,
    `commit: ${report.upstream.commit}`,
    `tree: ${report.upstream.tree}`,
    "patches:",
    ...report.patches.map(
      (patch) =>
        `  ${String(patch.order)}. ${patch.id} (${String(patch.targets)} targets)`,
    ),
    `drift: ${String(report.drift)}`,
    `overlay: ${String(report.overlay.globs)} globs, ${String(report.overlay.files)} files`,
  ];
  if (report.pending_upgrade === null) {
    lines.push("pending upgrade: none");
  } else {
    lines.push(
      `pending upgrade: ${report.pending_upgrade.ref}, patch ${report.pending_upgrade.pending_patch ?? "(none)"}`,
      ...report.pending_upgrade.conflicted.map(
        (item) => `  conflict ${item.kind} ${item.path}`,
      ),
    );
  }
  return lines;
}

function doctorLines(report: DoctorReport): string[] {
  const lines = [
    `node: ${report.node.detected ?? "n/a"} (required ${report.node.required})`,
    `git: ${report.git.detected ?? "n/a"} (required ${report.git.required})`,
    ...report.dependencies.map(
      (item) =>
        `dependency ${item.name}: ${item.resolvable ? "resolvable" : "NOT resolvable"}`,
    ),
    ...report.problems.map((item) => `problem [${item.kind}] ${item.message}`),
    report.exit === 0 ? "result: OK" : `result: exit ${String(report.exit)}`,
  ];
  return lines;
}

function materializeLines(report: MaterializeReport): string[] {
  const lines = report.planned
    .filter((item) => item.action !== "unchanged")
    .map((item) => `${item.action} ${item.path}`);
  for (const item of report.drift) {
    lines.push(`drift: ${item.path} (use --force to overwrite)`);
  }
  for (const path of report.orphans) {
    lines.push(`warning: orphan ${path}`);
  }
  lines.push(
    report.dry_run
      ? "dry run: nothing written"
      : `written: ${String(report.written.length)} file(s)`,
    `installed manifest: ${report.installed_manifest}`,
  );
  return lines;
}

function upgradeLines(report: UpgradeReport): string[] {
  const lines: string[] = [];
  if (report.mode === "abort") {
    return [`upgrade to ${report.ref} aborted`];
  }
  lines.push(`upgrade to ${report.ref}${report.dry_run ? " (dry run)" : ""}`);
  for (const [label, items] of [
    ["added", report.added],
    ["removed", report.removed],
    ["changed", report.changed],
  ] as const) {
    for (const path of items) {
      lines.push(`  ${label} ${path}`);
    }
  }
  for (const item of report.drift) {
    lines.push(`drift ${item.kind} ${item.path}`);
  }
  for (const patch of report.patches) {
    lines.push(`patch ${patch.id}: ${patch.status}`);
    for (const conflict of patch.conflicts) {
      lines.push(
        `  conflict ${conflict.kind} ${conflict.path} (${String(conflict.hunks)} hunk(s))`,
      );
    }
  }
  for (const path of report.dropped_patches) {
    lines.push(`dropped patch ${path} (no remaining changes)`);
  }
  if (report.exit === 3) {
    for (const item of report.conflicted) {
      lines.push(`conflict ${item.kind} ${item.path}`);
    }
    lines.push(
      report.dry_run
        ? "conflicts expected; nothing written"
        : 'resolve the conflicts, then run "aidlc-sync upgrade --continue" (or "--abort")',
    );
  }
  for (const warning of report.warnings) {
    lines.push(`warning: ${warning}`);
  }
  if (report.verify_exit !== null) {
    lines.push(`verify: exit ${String(report.verify_exit)}`);
  }
  return lines;
}

/**
 * EN: Builds the command line of `aidlc-sync`; `deps` replace environment probes in tests.
 * RU: Строит командную строку `aidlc-sync`; `deps` заменяют проверки окружения в тестах.
 */
export function createSyncCli(deps: SyncDeps = {}): CliSpec {
  const resolveOption =
    deps.resolveDependency === undefined
      ? {}
      : { resolveDependency: deps.resolveDependency };
  const commands: CommandSpec[] = [
    {
      name: "status",
      summary:
        "Show the pinned upstream version, patches, drift summary and pending upgrade",
      run: async (ctx) => {
        const report = await status({
          root: await repositoryRoot(ctx.cwd),
          ...resolveOption,
        });
        return outcome(report, statusLines(report));
      },
    },
    {
      name: "verify",
      summary:
        "Verify pristine integrity, patch applicability, drift and overlay collisions",
      run: async (ctx) => {
        const report = await verify({
          root: await repositoryRoot(ctx.cwd),
          ...resolveOption,
        });
        return outcome(report, verifyLines(report));
      },
    },
    {
      name: "doctor",
      summary: "Run verify plus environment checks",
      run: async (ctx) => {
        const report = await doctor({
          root: await repositoryRoot(ctx.cwd),
          probe: {
            ...resolveOption,
            ...(deps.nodeVersion === undefined
              ? {}
              : { nodeVersion: deps.nodeVersion }),
            ...(deps.gitVersion === undefined
              ? {}
              : { gitVersion: deps.gitVersion }),
          },
        });
        return outcome(report, doctorLines(report));
      },
    },
    {
      name: "materialize",
      summary:
        "Write all mapped targets from pristine + patches and the installed manifest",
      options: {
        force: {
          type: "boolean",
          description: "Overwrite drifted targets after saving a backup",
        },
        "dry-run": {
          type: "boolean",
          description: "Print the planned writes and change nothing",
        },
      },
      run: async (ctx) => {
        const report = await materialize({
          root: await repositoryRoot(ctx.cwd),
          force: ctx.getFlag("force"),
          dryRun: ctx.getFlag("dry-run"),
        });
        return outcome(report, materializeLines(report));
      },
    },
    {
      name: "patch",
      summary: "List, record or drop recorded patches",
      subcommands: [
        {
          name: "list",
          summary: "List recorded patches in application order",
          run: async (ctx) => {
            const patches = await listPatches(await repositoryRoot(ctx.cwd));
            return {
              result: { patches },
              text: patches
                .map(
                  (item) =>
                    `${String(item.order)}. ${item.id}: ${item.targets.join(", ")}`,
                )
                .join("\n"),
            };
          },
        },
        {
          name: "record",
          summary:
            "Record local changes of upstream-named files as a named patch",
          positionals: [
            {
              name: "patch-id",
              description: "Kebab-case patch id",
              required: true,
            },
          ],
          options: {
            files: {
              type: "string",
              multiple: true,
              valueName: "target",
              description: "Target file to record",
            },
            summary: {
              type: "string",
              valueName: "text",
              description: "One-line summary",
            },
            rationale: {
              type: "string",
              valueName: "text",
              description: "Why the patch exists",
            },
          },
          run: async (ctx) => {
            const summary = ctx.getString("summary");
            const rationale = ctx.getString("rationale");
            const files = ctx.getStrings("files");
            const report = await recordPatch({
              root: await repositoryRoot(ctx.cwd),
              id: ctx.positionals[0] ?? "",
              ...(files.length === 0 ? {} : { files }),
              ...(summary === undefined ? {} : { summary }),
              ...(rationale === undefined ? {} : { rationale }),
            });
            return { result: { ...report }, text: report.message };
          },
        },
        {
          name: "drop",
          summary: "Remove a patch that no later patch depends on",
          positionals: [
            { name: "patch-id", description: "Patch id", required: true },
          ],
          run: async (ctx) => {
            const report = await dropPatch({
              root: await repositoryRoot(ctx.cwd),
              id: ctx.positionals[0] ?? "",
            });
            return { result: { ...report }, text: report.message };
          },
        },
      ],
    },
    {
      name: "upgrade",
      summary:
        "Rebase every recorded patch onto a new upstream with a three-way merge",
      options: {
        ref: {
          type: "string",
          valueName: "tag|commit",
          description: "Upstream tag or commit",
        },
        source: {
          type: "string",
          choices: ["git", "npm", "dir"],
          description: "Where to fetch the upstream tree (default git)",
        },
        from: {
          type: "string",
          valueName: "dir",
          description: "Directory with the upstream tree (--source dir)",
        },
        "expect-tree": {
          type: "string",
          valueName: "id",
          description: "Expected git tree id (required for --source dir)",
        },
        "allow-drift": {
          type: "boolean",
          description: "Merge drifted files as the local side",
        },
        "dry-run": {
          type: "boolean",
          description: "Print the plan and write nothing outside .aidlc-sync",
        },
        continue: {
          type: "boolean",
          description: "Continue after the conflicts were resolved",
        },
        abort: {
          type: "boolean",
          description: "Restore the files and drop the saved state",
        },
      },
      run: async (ctx: CommandContext) => {
        const ref = ctx.getString("ref");
        const source = ctx.getString("source") as UpgradeSource | undefined;
        const from = ctx.getString("from");
        const expectTree = ctx.getString("expect-tree");
        const report = await upgrade({
          root: await repositoryRoot(ctx.cwd),
          ...(ref === undefined ? {} : { ref }),
          ...(source === undefined ? {} : { source }),
          ...(from === undefined ? {} : { from }),
          ...(expectTree === undefined ? {} : { expectTree }),
          allowDrift: ctx.getFlag("allow-drift"),
          dryRun: ctx.getFlag("dry-run"),
          continue: ctx.getFlag("continue"),
          abort: ctx.getFlag("abort"),
          env: ctx.env,
          ...(deps.gitVersion === undefined
            ? {}
            : { gitVersion: deps.gitVersion }),
        });
        return outcome(report, upgradeLines(report));
      },
    },
  ];
  return {
    name: "aidlc-sync",
    summary: "Verify, materialize and upgrade the vendored AI-DLC flow",
    resultSchema: "aidlc-sync/v1",
    commands,
  };
}

export const syncCliSpec: CliSpec = createSyncCli();
