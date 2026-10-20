// EN: The only Orca launch builder: the two-step launch `terminal create` + `orchestration worker-start --terminal`.
// RU: Единственный построитель запуска Orca: двухшаговый запуск `terminal create` + `orchestration worker-start --terminal`.
import { NotImplementedError } from "./types.js";

// EN: Placeholder of the terminal handle printed by `prepare`.
// RU: Заполнитель дескриптора терминала, который печатает `prepare`.
export const TERMINAL_PLACEHOLDER = "{terminal}";

export interface OrcaLaunchInput {
  readonly binary: string;
  readonly bolt: string;
  readonly root: string;
  readonly worktree: string;
  readonly brief: string;
  readonly profile: string;
  readonly model: string;
  readonly effort: string | null;
}

export interface OrcaLaunch {
  readonly prepare: string[];
  readonly argv: string[];
}

/**
 * EN: Fails with exit 5 when the value is not a safe process argument (stub).
 * RU: Завершается с кодом 5, если значение не годится как безопасный аргумент процесса (заглушка).
 */
export function checkLaunchValue(_name: string, _value: string): void {
  throw new NotImplementedError("checkLaunchValue");
}

/**
 * EN: The two launch arrays of an Orca bolt worker (stub).
 * RU: Два массива запуска рабочего болта Orca (заглушка).
 */
export function buildOrcaLaunch(_input: OrcaLaunchInput): OrcaLaunch {
  throw new NotImplementedError("buildOrcaLaunch");
}
