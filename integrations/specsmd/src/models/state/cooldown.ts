// EN: Cooldown state file `memory-bank/model-selection.state.yaml` of free routing (local, git-ignored).
// RU: Файл состояния паузы `memory-bank/model-selection.state.yaml` бесплатной маршрутизации (локальный, вне git).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse, stringify } from "yaml";
import { writeAtomic } from "../../shared/fs-atomic.js";

export const STATE_FILE = "memory-bank/model-selection.state.yaml";
export const STATE_SCHEMA = "aidlc-models-state/v1";

export interface CooldownState {
  readonly blocked_until: string;
  readonly reason: string;
}

/**
 * EN: Active block at `now`; a missing, corrupt, malformed or expired file is no block and never throws.
 * RU: Действующая блокировка на момент `now`; отсутствующий, поврежденный, неверной формы или истекший файл - не блокировка, без исключений.
 */
export function readCooldown(root: string, now: Date): CooldownState | null {
  try {
    const value: unknown = parse(readFileSync(join(root, STATE_FILE), "utf8"), {
      schema: "core",
    });
    if (typeof value !== "object" || value === null) {
      return null;
    }
    const { blocked_until: until, reason } = value as Record<string, unknown>;
    if (typeof until !== "string") {
      return null;
    }
    const time = Date.parse(until);
    if (Number.isNaN(time) || time <= now.getTime()) {
      return null;
    }
    return {
      blocked_until: new Date(time).toISOString(),
      reason: typeof reason === "string" ? reason : "",
    };
  } catch {
    return null;
  }
}

/**
 * EN: Writes the block atomically (temporary file and rename) with `blocked_until = now + minutes`.
 * RU: Атомарно записывает блокировку (временный файл и rename) с `blocked_until = now + minutes`.
 */
export async function blockFree(
  root: string,
  minutes: number,
  reason: string,
  now: Date,
): Promise<CooldownState> {
  const state: CooldownState = {
    blocked_until: new Date(now.getTime() + minutes * 60_000).toISOString(),
    reason,
  };
  await writeAtomic(
    join(root, STATE_FILE),
    stringify({ schema: STATE_SCHEMA, ...state }),
  );
  return state;
}

/**
 * EN: Clears the block (a successful free run): the file keeps the schema line only.
 * RU: Снимает блокировку (успешный бесплатный запуск): в файле остается только строка схемы.
 */
export async function clearCooldown(root: string): Promise<void> {
  await writeAtomic(
    join(root, STATE_FILE),
    stringify({ schema: STATE_SCHEMA }),
  );
}
