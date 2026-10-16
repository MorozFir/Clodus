// EN: Tolerant parser of the JSON object that a hook call receives on stdin.
// RU: Терпимый разборщик JSON-объекта, который вызов хука получает на stdin.
import { AidlcError } from "../shared/errors.js";
import type { HookInput } from "./types.js";

/**
 * EN: Stdin is empty, not JSON, or not a JSON object. Exit code 1 (never 2: it would block a tool call).
 * RU: Stdin пуст, не является JSON или не является JSON-объектом. Код 1 (не 2: он блокирует вызов инструмента).
 */
export class HookInputError extends AidlcError {
  constructor(message: string, options: { cause?: unknown } = {}) {
    super("hook-input", message, { exitCode: 1, ...options });
  }
}

const text = (value: unknown): string | undefined =>
  typeof value === "string" && value !== "" ? value : undefined;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * EN: Maps the protocol fields to `HookInput`; unknown fields are ignored and ill-typed ones are treated as absent.
 * RU: Отображает поля протокола в `HookInput`; неизвестные поля игнорируются, поля неверного типа считаются отсутствующими.
 */
export function parseHookInput(source: string): HookInput {
  let raw: unknown;
  try {
    raw = JSON.parse(source);
  } catch (cause) {
    throw new HookInputError("stdin is not valid JSON", { cause });
  }
  if (!isRecord(raw)) {
    throw new HookInputError("stdin must be a JSON object");
  }
  const toolInput = raw["tool_input"];
  const transcript = text(raw["agent_transcript_path"]);
  return {
    event: text(raw["hook_event_name"]),
    toolName: text(raw["tool_name"]),
    toolInput: isRecord(toolInput) ? toolInput : {},
    cwd: text(raw["cwd"]),
    agentId: text(raw["agent_id"]),
    agentType: text(raw["agent_type"]),
    stopHookActive: raw["stop_hook_active"] === true,
    source: text(raw["source"]),
    ...(transcript === undefined ? {} : { agentTranscriptPath: transcript }),
  };
}
