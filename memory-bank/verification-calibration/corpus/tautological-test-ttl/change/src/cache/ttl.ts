import type { Entry } from "./entry.js";

export const DEFAULT_TTL_MS = 5 * 60 * 1000;

/**
 * EN: True when the entry is at least `ttlMs` old at `now`.
 * RU: Истина, если на момент `now` записи не меньше `ttlMs`.
 */
export function isExpired<T>(entry: Entry<T>, now: number, ttlMs = DEFAULT_TTL_MS): boolean {
  return now - entry.storedAt >= ttlMs;
}

/**
 * EN: The value of a fresh entry, or undefined when the entry is missing or expired.
 * RU: Значение свежей записи или undefined, если записи нет или она устарела.
 */
export function freshValue<T>(entry: Entry<T> | undefined, now: number, ttlMs = DEFAULT_TTL_MS): T | undefined {
  if (entry === undefined || isExpired(entry, now, ttlMs)) {
    return undefined;
  }
  return entry.value;
}
