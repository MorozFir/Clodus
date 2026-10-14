/* eslint-disable @typescript-eslint/no-unused-vars -- stub until implemented / заглушка до реализации */
// EN: Argument array of the Orca worker start (design 6.2).
// RU: Массив аргументов запуска рабочего процесса Orca (дизайн 6.2).
import { NotImplementedError } from "./types.js";

export interface OrcaLaunchInput {
  readonly agent: string;
  readonly model: string;
  readonly clientEffort: string | null;
  readonly spec: string;
}

/**
 * EN: The exact `orca orchestration worker-start` array; every value is one element.
 * RU: Точный массив `orca orchestration worker-start`; каждое значение - один элемент.
 */
export function orcaLaunchArgs(_input: OrcaLaunchInput): string[] {
  throw new NotImplementedError("orcaLaunchArgs");
}

/**
 * EN: Fails with a `ModelsInputError` (exit 5) when the value is not a safe process argument.
 * RU: Бросает `ModelsInputError` (код 5), если значение не годится как безопасный аргумент процесса.
 */
export function checkLaunchValue(_name: string, _value: string): void {
  throw new NotImplementedError("checkLaunchValue");
}
