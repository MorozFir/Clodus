// EN: Typed shapes of the model configuration layers (field names follow the YAML keys of design 2.2-2.4).
// RU: Типизированные формы слоев конфигурации моделей (имена полей совпадают с ключами YAML из дизайна 2.2-2.4).
import type { ClientTier, Complexity, Effort, Tier } from "./scales.js";

export type OnUnavailable = "nearest-higher" | "nearest-lower" | "fail";
export type ExecutorChoice = "auto" | "orca" | "subagent";

export interface TierCandidates {
  readonly models: readonly string[];
  readonly unsupported?: boolean;
}

export type EffortMap = Readonly<Partial<Record<Effort, string>>>;

export interface ModelProvenance {
  readonly source?: string;
  readonly probe?: string;
  readonly effort?: readonly Effort[];
}

// EN: Capability descriptor of the built-in catalogue: no model data.
// RU: Описание возможностей клиента во встроенном каталоге: без данных о моделях.
export interface ClientDescriptor {
  readonly executor_kinds: readonly string[];
  readonly orca_agent?: string;
  readonly native_model_kind?: string;
  readonly list_command: readonly string[] | null;
  readonly probe_command?: readonly string[];
  // EN: Discovery keeps only listed ids matching this regular expression and records them under `list_tier`.
  // RU: Обнаружение оставляет только перечисленные идентификаторы, подходящие под это регулярное выражение, и записывает их в `list_tier`.
  readonly list_filter?: string;
  readonly list_tier?: ClientTier;
  // EN: `json-events`: the probe stdout is JSON lines and an `error` event fails the probe even with exit code 0.
  // RU: `json-events`: stdout проверки - строки JSON, событие `error` проваливает проверку даже при коде 0.
  readonly probe_format?: "json-events";
}

// EN: Model data of one client in the project or personal layer.
// RU: Данные о моделях одного клиента в слое проекта или персональном слое.
export interface ClientProfile {
  readonly discovered_at?: string;
  readonly tiers: Readonly<Partial<Record<ClientTier, TierCandidates>>>;
  readonly effort?: EffortMap;
  readonly models?: Readonly<Record<string, ModelProvenance>>;
}

export interface PersonalClientOverride {
  readonly tiers?: Readonly<Partial<Record<Tier, TierCandidates>>>;
}

// EN: Descriptor fields plus the model data resolved from the layers.
// RU: Поля описания клиента плюс данные о моделях, полученные из слоев.
export interface EffectiveProfile extends ClientDescriptor {
  readonly tiers: Readonly<Partial<Record<Tier, TierCandidates>>>;
  readonly effort?: EffortMap;
}

export interface StageRule {
  readonly tier?: Tier;
  readonly by_complexity?: Readonly<Record<Complexity, Tier>>;
  readonly effort?: Effort;
  readonly model?: string;
  readonly interactive?: boolean;
}

export interface StageConstraint {
  readonly min_tier?: Tier;
  readonly max_tier?: Tier;
}

// EN: Routing of simple stages to free `opencode` models (defaults applied by the validator).
// RU: Маршрутизация простых стадий на бесплатные модели `opencode` (значения по умолчанию задает проверка).
export interface FreeRouting {
  readonly enabled: boolean;
  readonly stages: readonly string[];
  readonly cooldown_minutes: number;
  // EN: Chosen free models in preference order; null means every discovered model of the tier `free`.
  // RU: Выбранные бесплатные модели в порядке предпочтения; null - все найденные модели уровня `free`.
  readonly models: readonly string[] | null;
}

export interface ProjectRules {
  readonly default_client?: string;
  readonly on_unavailable?: OnUnavailable;
  readonly discovery?: { readonly max_age_days: number };
  // EN: Project effort by bolt complexity, any subset of the levels; it overrides the catalogue map.
  // RU: Усилие проекта по сложности болта, любое подмножество уровней; переопределяет карту каталога.
  readonly effort_by_complexity?: Readonly<Partial<Record<Complexity, Effort>>>;
  readonly free_routing?: FreeRouting;
  readonly clients: Readonly<Record<string, ClientProfile>>;
  readonly stages: Readonly<Record<string, StageRule>>;
  readonly constraints: {
    readonly stages: Readonly<Record<string, StageConstraint>>;
    readonly forbidden_models: readonly string[];
    readonly allowed_models: readonly string[] | null;
  };
  readonly prices: Readonly<
    Record<string, { readonly input: number; readonly output: number }>
  >;
}

export interface PersonalSettings {
  readonly client?: string;
  readonly executor?: ExecutorChoice;
  readonly available_models: readonly string[] | null;
  readonly unavailable_models: readonly string[];
  readonly clients: Readonly<Record<string, PersonalClientOverride>>;
  readonly tiers: Readonly<Partial<Record<Tier, { readonly effort?: Effort }>>>;
  readonly stages: Readonly<Record<string, StageRule>>;
}

export interface LoaderOptions {
  // EN: Stage keys of the catalogue; any other key under `stages` is rejected.
  // RU: Ключи стадий каталога; любой другой ключ под `stages` отвергается.
  readonly knownStages: ReadonlySet<string>;
}
