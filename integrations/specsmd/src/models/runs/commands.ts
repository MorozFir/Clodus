// EN: Commands `aidlc-models record`, `summary` and `report` (design 8; decisions D2-D6, D8, D10-D13).
// RU: Команды `aidlc-models record`, `summary` и `report` (дизайн 8; решения D2-D6, D8, D10-D13).
import type { CommandSpec } from "../../shared/cli.js";

// EN: Sentinel of a stub body; the implementation replaces the stub.
// RU: Сигнальная ошибка тела-заглушки; реализация заменяет заглушку.
class NotImplementedError extends Error {
  constructor(what: string) {
    super(`${what} is not implemented`);
    this.name = "NotImplementedError";
  }
}

export const recordCommand: CommandSpec = {
  name: "record",
  summary:
    "Append one delegation outcome to the run log of a bolt or an intent.",
  options: {
    bolt: { type: "string", valueName: "id", description: "Bolt id" },
    intent: { type: "string", valueName: "id", description: "Intent id" },
    stage: {
      type: "string",
      required: true,
      valueName: "key",
      description: "Stage key of the catalogue",
    },
    executor: {
      type: "string",
      required: true,
      valueName: "orca|subagent|session",
      description: "Executor of the delegation",
    },
    outcome: {
      type: "string",
      required: true,
      valueName: "completed|failed",
      description: "Outcome of the delegation",
    },
    gate: {
      type: "string",
      valueName: "passed|failed",
      description: "Result of the gate that followed",
    },
    failure: {
      type: "string",
      valueName: "unknown-model|other",
      description: "Failure kind; only with --outcome failed",
    },
    "input-tokens": {
      type: "string",
      valueName: "n",
      description: "Input tokens",
    },
    "output-tokens": {
      type: "string",
      valueName: "n",
      description: "Output tokens",
    },
    "observed-model": {
      type: "string",
      valueName: "id",
      description: "Model reported by the executor",
    },
    "orca-dispatch": {
      type: "string",
      valueName: "id",
      description: "Orca dispatch whose worker usage is read",
    },
    note: {
      type: "string",
      multiple: true,
      valueName: "text",
      description: "Note (repeatable)",
    },
    input: {
      type: "string",
      valueName: "file",
      description: "JSON file with optional record fields",
    },
    client: {
      type: "string",
      valueName: "id",
      description: "Client of the catalogue (default: the configured one)",
    },
  },
  run: () => {
    throw new NotImplementedError("record");
  },
};

export const summaryCommand: CommandSpec = {
  name: "summary",
  summary: "Write the model usage table into bolt.md.",
  options: {
    bolt: {
      type: "string",
      required: true,
      valueName: "id",
      description: "Bolt id",
    },
  },
  run: () => {
    throw new NotImplementedError("summary");
  },
};

export const reportCommand: CommandSpec = {
  name: "report",
  summary: "Cost and quality report of a bolt or an intent.",
  options: {
    bolt: { type: "string", valueName: "id", description: "Bolt id" },
    intent: { type: "string", valueName: "id", description: "Intent id" },
    baseline: {
      type: "string",
      valueName: "tier",
      description: "Reprice the recorded tokens at the first model of the tier",
    },
    client: {
      type: "string",
      valueName: "id",
      description: "Client of the catalogue (default: the configured one)",
    },
  },
  run: () => {
    throw new NotImplementedError("report");
  },
};

export const runRecordsCommands: readonly CommandSpec[] = [
  recordCommand,
  summaryCommand,
  reportCommand,
];
