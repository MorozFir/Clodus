/* eslint-disable @typescript-eslint/no-unused-vars -- stub until implemented / заглушка до реализации */
// EN: Delegation of one stage: resolution, probe, executor choice and the launch arguments.
// RU: Делегирование одной стадии: разрешение, проверка, выбор исполнителя и аргументы запуска.
import { NotImplementedError, type ExecutorDecision } from "./types.js";

export interface DelegateOptions {
  readonly cwd: string;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly stage: string;
  readonly bolt: string;
  readonly client: string | undefined;
  readonly sessionModel: string | undefined;
  readonly spec: string | undefined;
}

export interface LaunchOptions {
  readonly cwd: string;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly timeoutMs?: number;
}

/**
 * EN: Resolves the stage, probes Orca when needed and returns the decision.
 * RU: Разрешает стадию, при необходимости проверяет Orca и возвращает решение.
 */
export function delegateStage(
  _options: DelegateOptions,
): Promise<ExecutorDecision> {
  return Promise.reject(new NotImplementedError("delegateStage"));
}

/**
 * EN: Runs the Orca array of a decision; a failed start is an error.
 * RU: Выполняет массив Orca из решения; неудачный запуск - ошибка.
 */
export function launchOrca(
  _decision: ExecutorDecision,
  _options: LaunchOptions,
): Promise<void> {
  return Promise.reject(new NotImplementedError("launchOrca"));
}
