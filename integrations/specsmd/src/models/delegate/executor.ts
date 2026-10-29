// EN: Native model id patterns of the clients; the `PreToolUse` hook forces the resolved model of `aidlc-*` roles only
// EN: when the client accepts the id natively.
// RU: Шаблоны нативных идентификаторов моделей клиентов; хук `PreToolUse` навязывает разрешенную модель ролям `aidlc-*`
// RU: только когда клиент принимает идентификатор нативно.
import type { ClientDescriptor } from "../config/types.js";

export const NATIVE_MODEL_PATTERNS: Readonly<Record<string, RegExp>> = {
  alias: /^[a-z]+$/,
};

/**
 * EN: Pattern of the model ids a native subagent accepts, or `null` when the client descriptor names no known kind.
 * RU: Шаблон идентификаторов моделей, которые принимает нативный субагент, либо `null`, если вид не задан или неизвестен.
 */
export function nativeModelPattern(profile: ClientDescriptor): RegExp | null {
  const kind = profile.native_model_kind;
  return kind !== undefined && Object.hasOwn(NATIVE_MODEL_PATTERNS, kind)
    ? (NATIVE_MODEL_PATTERNS[kind] ?? null)
    : null;
}
