// EN: Helpers over the token usage of a run: cache members, input totals and the model match (decisions D14, D15).
// RU: Помощники над расходом токенов запуска: кэш-члены, итог входных токенов и совпадение модели (решения D14, D15).
import type { CachedUsage, RunUsage } from "./types.js";

// EN: Cache write and cache read figures of a usage; an absent member is `null` (unknown).
// RU: Величины записи и чтения кэша; отсутствующий член равен `null` (неизвестно).
export function cacheFigures(usage: RunUsage): {
  readonly creation: number | null;
  readonly read: number | null;
} {
  const cached: CachedUsage = usage;
  return {
    creation: cached.cache_creation_input_tokens ?? null,
    read: cached.cache_read_input_tokens ?? null,
  };
}

/**
 * EN: Input tokens counted with the cache figures; an unknown cache figure counts 0.
 * RU: Входные токены вместе с кэш-величинами; неизвестная кэш-величина считается нулем.
 */
export function totalInputTokens(usage: RunUsage): number {
  const cache = cacheFigures(usage);
  return (usage.input_tokens ?? 0) + (cache.creation ?? 0) + (cache.read ?? 0);
}

/**
 * EN: Whether an observed model matches the assigned one: equal, or the assigned value has no `-` and is a segment of the observed id.
 * RU: Совпадает ли наблюдаемая модель с назначенной: равны, либо назначенное значение без `-` является сегментом наблюдаемого идентификатора.
 */
export function modelsMatch(assigned: string, observed: string): boolean {
  return (
    assigned === observed ||
    (!assigned.includes("-") && observed.split("-").includes(assigned))
  );
}
