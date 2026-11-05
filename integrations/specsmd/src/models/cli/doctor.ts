// EN: Command `aidlc-models doctor`: table of every stage at every complexity level, with warnings.
// RU: Команда `aidlc-models doctor`: таблица всех стадий на каждом уровне сложности с предупреждениями.
import { existsSync, lstatSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { CommandSpec } from "../../shared/cli.js";
import { GATE_EXIT } from "../../shared/exit-codes.js";
import { readFrontmatter } from "../../shared/frontmatter.js";
import { isRecord } from "../config/check.js";
import { nearestSupportedEffort } from "../config/profiles.js";
import {
  COMPLEXITIES,
  TIERS,
  type Complexity,
  type Effort,
  type Tier,
} from "../config/scales.js";
import { tierCandidates } from "../resolve/availability.js";
import {
  clampTier,
  filterCandidates,
  stageBounds,
} from "../resolve/constraints.js";
import { ResolutionError } from "../resolve/errors.js";
import { mergeStage, stageEffort } from "../resolve/merge.js";
import {
  chooseClient,
  effectiveProfile,
  effortNote,
  resolveStage,
} from "../resolve/resolve.js";
import type { ResolveContext } from "../resolve/types.js";
import { discoveryWarnings } from "../discover/staleness.js";
import { BOLTS_DIR, contextFor, loadLayers } from "./context.js";

const NONE = "-";

export interface DoctorRow {
  readonly stage: string;
  readonly level: Complexity;
  readonly tier: Tier;
  readonly model: string;
  readonly effort: Effort;
  readonly layer: string;
  readonly flags: string[];
  readonly notes: string[];
  readonly error: string | null;
}

const byCode = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

// EN: Tier, effort and note of a stage from the layers alone, before any model is chosen; the effort follows the
// EN: precedence of resolve and the nearest effort the client supports, the note names a replaced effort.
// RU: Уровень, усилие и примечание стадии только по слоям, до выбора модели; усилие следует приоритету resolve и
// RU: ближайшему поддерживаемому клиентом усилию, примечание называет замененное усилие.
function layerRow(
  context: ResolveContext,
  stage: string,
  level: Complexity,
): Pick<DoctorRow, "tier" | "effort" | "layer" | "notes"> {
  const merged = mergeStage({
    catalogue: context.catalogue,
    project: context.project,
    personal: context.personal,
    pin: null,
    stage,
    level,
  });
  const { tier } = clampTier(merged.tier, stageBounds(context.project, stage));
  const { effort, source } = stageEffort({
    merged,
    catalogue: context.catalogue,
    project: context.project,
    personal: context.personal,
    tier,
    level,
  });
  const client = chooseClient(context);
  const profile = effectiveProfile(context, client);
  const replaced = nearestSupportedEffort(
    profile,
    effort,
    context.project.on_unavailable === "nearest-lower",
  );
  return {
    tier,
    effort: replaced,
    layer: `tier:${merged.tierSource} effort:${source}`,
    notes: effortNote(effort, replaced, `client ${client}`),
  };
}

function rowOf(
  context: ResolveContext,
  stage: string,
  level: Complexity,
  discovered: boolean,
): DoctorRow {
  const scoped: ResolveContext = {
    ...context,
    bolt: { complexity: { level, source: "rubric" }, pin: null },
  };
  try {
    const assignment = resolveStage(scoped, stage);
    const { provenance } = assignment;
    return {
      stage,
      level,
      tier: assignment.tier,
      model: assignment.model,
      effort: assignment.effort,
      layer: `tier:${provenance.tier} effort:${provenance.effort} model:${provenance.model}`,
      flags: [
        ...(assignment.notes.some((note) => note.startsWith("fallback:"))
          ? ["fallback"]
          : []),
        ...(assignment.notes.some((note) => note.startsWith("clamped:"))
          ? ["clamped"]
          : []),
      ],
      notes: [...assignment.notes],
      error: null,
    };
  } catch (error) {
    if (!(error instanceof ResolutionError)) {
      throw error;
    }
    return {
      stage,
      level,
      model: NONE,
      ...layerRow(context, stage, level),
      flags: discovered ? ["failed"] : [],
      error: discovered ? error.message : null,
    };
  }
}

// EN: Warnings about bolts: planned or running bolts that carry the legacy `executor` field.
// RU: Предупреждения о болтах: запланированные или выполняющиеся болты с устаревшим полем `executor`.
async function boltWarnings(root: string): Promise<string[]> {
  const base = join(root, BOLTS_DIR);
  let ids: string[];
  try {
    ids = readdirSync(base, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);
  } catch {
    return [];
  }
  const warnings: string[] = [];
  for (const id of ids) {
    const file = join(base, id, "bolt.md");
    if (!existsSync(file) || lstatSync(file).isSymbolicLink()) {
      continue;
    }
    try {
      const data = (await readFrontmatter(file)).data;
      const started =
        data["status"] === "planned" || data["status"] === "in-progress";
      const executor: unknown = data["executor"];
      if (executor === undefined || executor === null || executor === "") {
        continue;
      }
      const models: unknown = data["models"];
      const pinned = isRecord(models) && isRecord(models["pin"]);
      if (pinned) {
        warnings.push(`bolt ${id}: executor ignored, models.pin wins`);
      } else if (started) {
        warnings.push(`bolt ${id}: legacy executor field; use models.pin`);
      }
    } catch {
      warnings.push(`bolt ${id}: bolt.md cannot be read`);
    }
  }
  return warnings;
}

// EN: Warnings about the client: tiers without candidates.
// RU: Предупреждения о клиенте: уровни без кандидатов.
function clientWarnings(
  context: ResolveContext,
  client: string,
  discovered: boolean,
): string[] {
  if (!discovered) {
    return [
      `client ${client}: no discovered models; run model discovery (model-setup)`,
    ];
  }
  const profile = effectiveProfile(context, client);
  const warnings = TIERS.filter(
    (tier) =>
      filterCandidates(
        tierCandidates(profile, tier),
        context.project,
        context.personal,
      ).length === 0,
  ).map((tier) => `client ${client}: tier ${tier} has no candidates`);
  return warnings;
}

function table(rows: readonly DoctorRow[]): string {
  const cells = rows.map((row) => [
    row.stage,
    row.level,
    row.tier,
    row.model,
    row.effort,
    row.layer,
    [
      ...row.flags,
      ...row.notes.filter((note) => note.startsWith("effort: ")),
      ...(row.error === null ? [] : [row.error.replace(/\s+/g, " ")]),
    ].join(" "),
  ]);
  const head = [
    "stage",
    "level",
    "tier",
    "model",
    "effort",
    "deciding layer",
    "flags",
  ];
  const lines = [head, ...cells];
  const widths = head.map((_, column) =>
    Math.max(...lines.map((line) => (line[column] ?? "").length)),
  );
  return `${lines
    .map((line) =>
      line
        .map((cell, column) => cell.padEnd(widths[column] ?? 0))
        .join("  ")
        .trimEnd(),
    )
    .join("\n")}\n`;
}

export const doctorCommand: CommandSpec = {
  name: "doctor",
  summary:
    "Show tier, model, effort and deciding layer of every stage at every complexity level, and warn about the configuration",
  options: {
    client: {
      type: "string",
      valueName: "id",
      description: "Client of the catalogue (default: the configured one)",
    },
  },
  run: async (context) => {
    const layers = loadLayers(context.cwd);
    const base = contextFor(layers, context.getString("client"));
    const client = chooseClient(base);
    const profile = effectiveProfile(base, client);
    const discovered = TIERS.some(
      (tier) => tierCandidates(profile, tier).length > 0,
    );
    const stages = Object.keys(layers.catalogue.stages).sort(byCode);
    const rows = stages.flatMap((stage) =>
      COMPLEXITIES.map((level) => rowOf(base, stage, level, discovered)),
    );
    const warnings = [
      ...new Set([
        ...clientWarnings(base, client, discovered),
        ...(await boltWarnings(layers.root)),
        ...(await discoveryWarnings({
          root: layers.root,
          project: layers.project,
          client,
        })),
      ]),
    ].sort(byCode);
    const failed = rows.some((row) => row.flags.includes("failed"));
    if (!context.json) {
      for (const warning of warnings) {
        context.logger.warn(warning);
      }
    }
    return {
      exitCode: failed ? GATE_EXIT.FAIL : GATE_EXIT.PASS,
      text:
        warnings.length === 0
          ? table(rows)
          : `${table(rows)}\nWarnings:\n${warnings.map((warning) => `  ${warning}`).join("\n")}\n`,
      result: { rows, warnings },
    };
  },
};
