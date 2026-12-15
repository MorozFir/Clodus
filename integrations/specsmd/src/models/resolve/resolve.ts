// EN: Resolution of one stage to an assignment and its byte-stable serialization.
// RU: Разрешение одной стадии в назначение и его побайтно стабильная сериализация.
import { resolveFromDefinition } from "../catalog/definition.js";
import { ModelConfigError } from "../config/errors.js";
import {
  mapEffort,
  mergeProfiles,
  nearestEffort,
  nearestSupportedEffort,
} from "../config/profiles.js";
import { TIERS, type Effort, type Tier } from "../config/scales.js";
import type { EffectiveProfile, ProjectRules } from "../config/types.js";
import { selectModel, tierCandidates } from "./availability.js";
import {
  checkExplicitModel,
  checkModelBounds,
  clampTier,
  stageBounds,
} from "./constraints.js";
import { ResolutionError } from "./errors.js";
import { mergeStage, stageEffort } from "./merge.js";
import type {
  Assignment,
  BoltModels,
  EffortSource,
  FrozenAssignment,
  ModelSource,
  ResolveContext,
} from "./types.js";
import { LEGACY_PIN_SOURCE } from "./pin.js";

const DEFAULT_COMPLEXITY: BoltModels["complexity"] = {
  level: "medium",
  source: "defaulted",
};

// EN: Client by precedence: option, personal file, project default, first client of the catalogue.
// RU: Клиент по приоритету: параметр, персональный файл, значение проекта, первый клиент каталога.
export function chooseClient(context: ResolveContext): string {
  const client =
    context.client ??
    context.personal.client ??
    context.project.default_client ??
    Object.keys(context.catalogue.clients)[0];
  if (
    client === undefined ||
    !Object.hasOwn(context.catalogue.clients, client)
  ) {
    throw new ModelConfigError("model-catalog.yaml", [
      {
        path: `clients.${client ?? ""}`,
        message: `client "${client ?? ""}" is not defined in the catalogue`,
      },
    ]);
  }
  return client;
}

export function effectiveProfile(
  context: ResolveContext,
  client: string,
): EffectiveProfile {
  const { project, personal } = context;
  return mergeProfiles(
    context.catalogue.clients[client] ?? {
      executor_kinds: [],
      list_command: null,
    },
    Object.hasOwn(project.clients, client)
      ? project.clients[client]
      : undefined,
    Object.hasOwn(personal.clients, client)
      ? personal.clients[client]
      : undefined,
  );
}

// EN: Non-empty effort list of `model` in the project layer of `client`; `null` when the model has no such list.
// RU: Непустой список усилий модели `model` в слое проекта для клиента `client`; `null`, если такого списка нет.
function listedEfforts(
  project: ProjectRules,
  client: string,
  model: string,
): readonly Effort[] | null {
  if (!Object.hasOwn(project.clients, client)) {
    return null;
  }
  const models = project.clients[client]?.models;
  if (models === undefined || !Object.hasOwn(models, model)) {
    return null;
  }
  const efforts = models[model]?.effort;
  return efforts === undefined || efforts.length === 0 ? null : efforts;
}

/**
 * EN: Note of an effort replaced for `subject` (`model <id>` or `client <id>`); empty when `requested` is kept.
 * RU: Примечание о замене усилия для `subject` (`model <id>` или `client <id>`); пусто, если `requested` сохранено.
 */
export function effortNote(
  requested: Effort,
  replaced: Effort,
  subject: string,
): string[] {
  return replaced === requested
    ? []
    : [`effort: ${requested} -> ${replaced} (not supported by ${subject})`];
}

function discoveryError(
  stage: string,
  tier: Tier,
  client: string,
  rejection: string | null,
): ResolutionError {
  const reason = rejection === null ? "" : ` (${rejection})`;
  return new ResolutionError(
    `stage ${stage}: no discovered models for client ${client}${reason}; run model discovery (model-setup)`,
    { stage, tier },
  );
}

/**
 * EN: Frozen entry, else merge, constraints, availability and effort mapping; throws `ResolutionError` (exit 3)
 * EN: or `ModelConfigError` (exit 5).
 * RU: Замороженная запись, иначе слияние, ограничения, доступность и отображение усилия; бросает `ResolutionError`
 * RU: (код 3) или `ModelConfigError` (код 5).
 */
export function resolveStage(
  context: ResolveContext,
  stage: string,
): Assignment {
  const frozenStages = context.frozen?.stages;
  if (frozenStages !== undefined && Object.hasOwn(frozenStages, stage)) {
    return { ...(frozenStages[stage] as Assignment), source: "frozen" };
  }
  const { catalogue, project, personal } = context;
  const client = chooseClient(context);
  const profile = effectiveProfile(context, client);
  const complexity = context.bolt?.complexity ?? DEFAULT_COMPLEXITY;
  const merged = mergeStage({
    catalogue,
    project,
    personal,
    pin: context.bolt?.pin ?? null,
    stage,
    level: complexity.level,
  });
  const bounds = stageBounds(project, stage);
  const clamp = clampTier(merged.tier, bounds);
  const listed = checkExplicitModel(merged.model, project, personal);
  const outside =
    listed.model === null
      ? null
      : checkModelBounds(listed.model, profile, bounds);
  const explicit = {
    model: outside === null ? listed.model : null,
    note: listed.note ?? outside,
  };
  const notes = [clamp.note, explicit.note].filter(
    (note): note is string => note !== null,
  );
  const boltNotes = context.bolt?.notes ?? [];

  const build = (fields: {
    tier: Tier;
    model: string;
    effort: Effort;
    effortSource: EffortSource;
    modelSource: ModelSource;
    source: Assignment["source"];
    notes: readonly string[];
  }): Assignment => {
    // EN: The effort list of the resolved model decides support when it is non-empty, else the client map does; an
    // EN: unsupported effort is replaced by the nearest supported one and reported in a note.
    // RU: Список усилий выбранной модели решает поддержку, если он непустой, иначе решает карта клиента; неподдерживаемое
    // RU: усилие заменяется ближайшим поддерживаемым и указывается в примечании.
    const preferLower = project.on_unavailable === "nearest-lower";
    const modelEfforts = listedEfforts(project, client, fields.model);
    const effort =
      modelEfforts === null
        ? nearestSupportedEffort(profile, fields.effort, preferLower)
        : nearestEffort(modelEfforts, fields.effort, preferLower);
    const subject =
      modelEfforts === null ? `client ${client}` : `model ${fields.model}`;
    return {
      stage,
      client,
      tier: fields.tier,
      model: fields.model,
      effort,
      client_effort: mapEffort(profile, effort),
      complexity,
      provenance: {
        tier: merged.tierSource,
        effort: fields.effortSource,
        model: fields.modelSource,
      },
      notes: [
        ...fields.notes,
        ...effortNote(fields.effort, effort, subject),
        ...boltNotes,
      ],
      source: fields.source,
    };
  };

  // EN: Effort of the stage on `tier` by the shared precedence of `stageEffort`.
  // RU: Усилие стадии на уровне `tier` по общему приоритету `stageEffort`.
  const effortFor = (tier: Tier): { effort: Effort; source: EffortSource } =>
    stageEffort({
      merged,
      catalogue,
      project,
      personal,
      tier,
      level: complexity.level,
    });

  if (explicit.model !== null && merged.modelSource !== null) {
    const { effort, source } = effortFor(clamp.tier);
    return build({
      tier: clamp.tier,
      model: explicit.model,
      effort,
      effortSource: source,
      modelSource:
        merged.modelSource === "pin" && context.bolt?.legacyPin === true
          ? LEGACY_PIN_SOURCE
          : merged.modelSource,
      source: "resolved",
      notes,
    });
  }

  const discovered = TIERS.some(
    (tier) => tierCandidates(profile, tier).length > 0,
  );
  if (!discovered) {
    const fallback = resolveFromDefinition(catalogue, stage, complexity.level, {
      agentsDir: context.agentsDir,
    });
    const accepted =
      fallback === null
        ? null
        : checkExplicitModel(fallback.model, project, personal);
    if (accepted?.model == null) {
      const dropped = [explicit.note, accepted?.note ?? null].filter(
        (note): note is string => note !== null,
      );
      throw discoveryError(
        stage,
        clamp.tier,
        client,
        dropped.length === 0 ? null : dropped.join("; "),
      );
    }
    const { effort, source } = effortFor(clamp.tier);
    return build({
      tier: clamp.tier,
      model: accepted.model,
      effort,
      effortSource: source,
      modelSource: "definition",
      source: "definition",
      notes,
    });
  }

  const selected = selectModel({
    stage,
    tier: clamp.tier,
    bounds,
    policy: project.on_unavailable ?? "nearest-higher",
    profile,
    project,
    personal,
  });
  const { effort, source } = effortFor(selected.tier);
  return build({
    tier: selected.tier,
    model: selected.model,
    effort,
    effortSource: source,
    modelSource: "profile",
    source: "resolved",
    notes: selected.note === null ? notes : [...notes, selected.note],
  });
}

// EN: Copy with object keys sorted at every level; arrays keep their order.
// RU: Копия с ключами объектов, отсортированными на каждом уровне; массивы сохраняют порядок.
function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortKeys);
  }
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([key, item]) => [key, sortKeys(item)]),
    );
  }
  return value;
}

/**
 * EN: JSON with keys sorted at every level, two-space indent and a trailing newline.
 * RU: JSON с ключами, отсортированными на каждом уровне, отступом в два пробела и завершающим переводом строки.
 */
export function serializeAssignment(
  value: Assignment | FrozenAssignment | (Assignment & { routing: unknown }),
): string {
  return `${JSON.stringify(sortKeys(value), null, 2)}\n`;
}
