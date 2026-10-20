// EN: Shared helpers of the resolution tests: layer builders, a placeholder catalogue and error probes.
// RU: Общие помощники тестов разрешения: построители слоев, каталог с условными значениями и проверки ошибок.
import { join } from "node:path";
import { expect } from "vitest";
import { loadBuiltinCatalogue } from "../catalog/catalogue.js";
import { STAGE_MAPPING } from "../catalog/coverage.js";
import type { Catalogue } from "../catalog/types.js";
import { ROOT, SPECSMD } from "../catalog/test-helpers.js";
import { ModelConfigError } from "../config/errors.js";
import { emptyPersonalSettings } from "../config/personal.js";
import { emptyProjectRules } from "../config/project.js";
import { mergeProfiles } from "../config/profiles.js";
import type { Complexity, Tier } from "../config/scales.js";
import type {
  ClientDescriptor,
  ClientProfile,
  EffectiveProfile,
  EffortMap,
  PersonalSettings,
  ProjectRules,
  TierCandidates,
} from "../config/types.js";
import { ResolutionError } from "./errors.js";
import type { ResolveContext } from "./types.js";

export { ROOT } from "../catalog/test-helpers.js";

export const RESOLVE_FIXTURES = join(SPECSMD, "testdata", "models", "resolve");
export const FIXTURE_AGENTS = join(RESOLVE_FIXTURES, "agents");

export const DESCRIPTOR: ClientDescriptor = {
  executor_kinds: ["subagent"],
  list_command: null,
};

// EN: Stage keys of the placeholder catalogue.
// RU: Ключи стадий каталога с условными значениями.
export const IMPLEMENT = "construction.ddd.implement";
export const TEST_STAGE = "construction.ddd.test";
export const ROUTE = "master.route";
export const VERIFY_IMPLEMENTER = "verify.implementer";
export const VERIFY_SECURITY = "verify.security-verifier";

export function testCatalogue(): Catalogue {
  return {
    schema: "aidlc-models-catalog/v1",
    tier_effort: { fast: "low", standard: "medium", deep: "high" },
    clients: {
      "client-a": DESCRIPTOR,
      "client-b": DESCRIPTOR,
    },
    stages: {
      [IMPLEMENT]: {
        by_complexity: { low: "fast", medium: "standard", high: "deep" },
      },
      [TEST_STAGE]: { tier: "standard", effort: "low" },
      [ROUTE]: { tier: "fast" },
      [VERIFY_IMPLEMENTER]: {
        by_complexity: { low: "standard", medium: "standard", high: "deep" },
      },
      [VERIFY_SECURITY]: { tier: "deep" },
    },
  };
}

// EN: Placeholder catalogue that has every stage key of the bolt types and the six verify roles at tier `standard`.
// RU: Каталог с условными значениями, где каждый ключ стадий типов болтов и шесть ролей verify имеют уровень `standard`.
export function freezeCatalogue(): Catalogue {
  const base = testCatalogue();
  const keys = new Set([
    ...Object.values(STAGE_MAPPING),
    "verify.test-author",
    "verify.implementer",
    "verify.security-verifier",
    "verify.functional-verifier",
    "verify.edge-case-auditor",
    "verify.finding-refuter",
  ]);
  return {
    ...base,
    stages: Object.fromEntries(
      [...keys].map((key) => [key, { tier: "standard" }]),
    ),
  };
}

export const EFFORT_MAP = { low: "l", medium: "m", high: "h", max: "x" };

// EN: Profile with the given models per tier (a tier without models is marked unsupported).
// RU: Профиль с заданными моделями по уровням (уровень без моделей помечен unsupported).
export function profileOf(
  tiers: Partial<Record<Tier, readonly string[]>>,
): ClientProfile {
  const entry = (models: readonly string[] | undefined): TierCandidates =>
    models === undefined || models.length === 0
      ? { models: [], unsupported: true }
      : { models };
  return {
    tiers: {
      fast: entry(tiers.fast),
      standard: entry(tiers.standard),
      deep: entry(tiers.deep),
    },
    effort: EFFORT_MAP,
  };
}

export const DEFAULT_TIERS = {
  fast: ["model-a"],
  standard: ["model-b", "model-c"],
  deep: ["model-d", "model-e"],
} as const;

export function effectiveProfile(
  tiers: Partial<Record<Tier, readonly string[]>> = DEFAULT_TIERS,
): EffectiveProfile {
  return mergeProfiles(DESCRIPTOR, profileOf(tiers));
}

export function projectWith(
  patch: Omit<Partial<ProjectRules>, "constraints"> & {
    constraints?: Partial<ProjectRules["constraints"]>;
  } = {},
): ProjectRules {
  const empty = emptyProjectRules();
  return {
    ...empty,
    default_client: "client-a",
    clients: { "client-a": profileOf(DEFAULT_TIERS) },
    ...patch,
    constraints: { ...empty.constraints, ...patch.constraints },
  };
}

export function personalWith(
  patch: Partial<PersonalSettings> = {},
): PersonalSettings {
  return { ...emptyPersonalSettings(), ...patch };
}

export function contextWith(
  patch: Partial<ResolveContext> = {},
): ResolveContext {
  return {
    catalogue: testCatalogue(),
    project: projectWith(),
    personal: personalWith(),
    agentsDir: FIXTURE_AGENTS,
    ...patch,
  };
}

// EN: Models of a discovered claude-code profile by tier.
// RU: Модели обнаруженного профиля claude-code по уровням.
export const CLAUDE_MODELS: Readonly<Record<Tier, string>> = {
  fast: "haiku",
  standard: "sonnet",
  deep: "opus",
};

export const CLAUDE_EFFORT = {
  low: "low",
  medium: "medium",
  high: "high",
  max: "max",
} as const;

// EN: Discovered claude-code profile: haiku, sonnet and opus on the three tiers; `effort` replaces the effort map.
// RU: Обнаруженный профиль claude-code: haiku, sonnet и opus на трех уровнях; `effort` заменяет карту усилий.
export function claudeProfile(
  effort: EffortMap = CLAUDE_EFFORT,
): ClientProfile {
  return {
    discovered_at: "2026-10-15T21:28:29Z",
    tiers: {
      fast: { models: [CLAUDE_MODELS.fast] },
      standard: { models: [CLAUDE_MODELS.standard] },
      deep: { models: [CLAUDE_MODELS.deep] },
    },
    effort,
  };
}

// EN: Project rules with the claude-code profile as the default client, plus `patch`.
// RU: Правила проекта с профилем claude-code как клиентом по умолчанию, плюс `patch`.
export function claudeProject(patch: Partial<ProjectRules> = {}): ProjectRules {
  return {
    ...emptyProjectRules(),
    default_client: "claude-code",
    clients: { "claude-code": claudeProfile() },
    ...patch,
  };
}

// EN: Built-in catalogue of the repository.
// RU: Встроенный каталог репозитория.
export function builtinCatalogue(): Catalogue {
  return loadBuiltinCatalogue(ROOT);
}

// EN: Context of the built-in catalogue and the claude-code project for a bolt of `level`, plus `patch`.
// RU: Контекст встроенного каталога и проекта claude-code для болта уровня `level`, плюс `patch`.
export function builtinContext(
  level: Complexity,
  patch: Partial<ResolveContext> = {},
): ResolveContext {
  return {
    catalogue: builtinCatalogue(),
    project: claudeProject(),
    personal: personalWith(),
    agentsDir: FIXTURE_AGENTS,
    bolt: { complexity: { level, source: "rubric" }, pin: null },
    ...patch,
  };
}

// EN: Returns what `fn` throws; fails the test when nothing is thrown.
// RU: Возвращает то, что выбросила `fn`; тест падает, если ничего не выброшено.
export function thrown(fn: () => unknown): unknown {
  try {
    fn();
  } catch (error) {
    return error;
  }
  throw new Error("expected the call to throw");
}

export async function thrownAsync(
  fn: () => Promise<unknown>,
): Promise<unknown> {
  try {
    await fn();
  } catch (error) {
    return error;
  }
  throw new Error("expected the call to throw");
}

// EN: Asserts a `ResolutionError` with exit code 3 and returns it.
// RU: Проверяет `ResolutionError` с кодом завершения 3 и возвращает ее.
export function resolutionError(error: unknown): ResolutionError {
  expect(error).toBeInstanceOf(ResolutionError);
  const typed = error as ResolutionError;
  expect(typed.exitCode).toBe(3);
  expect(typed.code).toBe("model-resolution");
  return typed;
}

// EN: Asserts a `ModelConfigError` with exit code 5 and returns it.
// RU: Проверяет `ModelConfigError` с кодом завершения 5 и возвращает ее.
export function configError(error: unknown): ModelConfigError {
  expect(error).toBeInstanceOf(ModelConfigError);
  const typed = error as ModelConfigError;
  expect(typed.exitCode).toBe(5);
  return typed;
}
