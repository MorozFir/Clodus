// EN: Resolution of one stage to an assignment and its byte-stable serialization.
// RU: Разрешение одной стадии в назначение и его побайтно стабильная сериализация.
import { notImplemented } from "./errors.js";
import type { Assignment, FrozenAssignment, ResolveContext } from "./types.js";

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
  return notImplemented("resolveStage", context, stage);
}

/**
 * EN: JSON with keys sorted at every level, two-space indent and a trailing newline.
 * RU: JSON с ключами, отсортированными на каждом уровне, отступом в два пробела и завершающим переводом строки.
 */
export function serializeAssignment(
  value: Assignment | FrozenAssignment,
): string {
  return notImplemented("serializeAssignment", value);
}
