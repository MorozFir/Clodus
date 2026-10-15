// EN: Argument array of the Orca worker start (design 6.2).
// RU: Массив аргументов запуска рабочего процесса Orca (дизайн 6.2).
import { ModelsInputError } from "../cli/errors.js";
import { MODEL_ID_PATTERN } from "../config/check.js";

export interface OrcaLaunchInput {
  readonly agent: string;
  readonly model: string;
  readonly clientEffort: string | null;
  readonly spec: string;
}

/**
 * EN: Fails with a `ModelsInputError` (exit 5) when the value is not a safe process argument.
 * RU: Бросает `ModelsInputError` (код 5), если значение не годится как безопасный аргумент процесса.
 */
export function checkLaunchValue(name: string, value: string): void {
  if (!MODEL_ID_PATTERN.test(value) || value.startsWith("-")) {
    throw new ModelsInputError(
      `invalid ${name} ${JSON.stringify(value)} for the Orca launch; expected ${MODEL_ID_PATTERN.source} without a leading dash`,
    );
  }
}

/**
 * EN: The exact `orca orchestration worker-start` array; every value is one element.
 * RU: Точный массив `orca orchestration worker-start`; каждое значение - один элемент.
 */
export function orcaLaunchArgs(input: OrcaLaunchInput): string[] {
  checkLaunchValue("agent", input.agent);
  checkLaunchValue("model", input.model);
  if (input.clientEffort !== null) {
    checkLaunchValue("effort", input.clientEffort);
  }
  return [
    "orca",
    "orchestration",
    "worker-start",
    "--worktree",
    "current",
    "--agent",
    input.agent,
    "--model",
    input.model,
    ...(input.clientEffort === null ? [] : ["--effort", input.clientEffort]),
    "--spec",
    input.spec,
  ];
}
