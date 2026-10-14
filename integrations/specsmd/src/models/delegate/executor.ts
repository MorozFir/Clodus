/* eslint-disable @typescript-eslint/no-unused-vars -- stub until implemented / заглушка до реализации */
// EN: Executor selection and the Orca reachability probe (design 6.1).
// RU: Выбор исполнителя и проверка доступности Orca (дизайн 6.1).
import type { exec } from "../../shared/exec.js";
import type { ClientDescriptor } from "../config/types.js";
import {
  NotImplementedError,
  type ExecutorChoiceResult,
  type OrcaProbe,
  type SelectInput,
} from "./types.js";

export const NATIVE_MODEL_PATTERNS: Readonly<Record<string, RegExp>> = {
  alias: /^[a-z]+$/,
};

/**
 * EN: Pattern of the model ids a native subagent accepts, or `null` when the client descriptor names no known kind.
 * RU: Шаблон идентификаторов моделей, которые принимает нативный субагент, либо `null`, если вид не задан или неизвестен.
 */
export function nativeModelPattern(_profile: ClientDescriptor): RegExp | null {
  throw new NotImplementedError("nativeModelPattern");
}

export interface ProbeOptions {
  readonly cwd: string;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly run?: typeof exec;
}

/**
 * EN: Probes `orca status --json` and `orca worktree current --json`; never throws.
 * RU: Проверяет `orca status --json` и `orca worktree current --json`; не бросает исключений.
 */
export function probeOrca(_options: ProbeOptions): Promise<OrcaProbe> {
  return Promise.reject(new NotImplementedError("probeOrca"));
}

/**
 * EN: Chooses the executor of a stage; a `DelegationError` when none applies.
 * RU: Выбирает исполнителя стадии; `DelegationError`, если ни один не подходит.
 */
export function selectExecutor(_input: SelectInput): ExecutorChoiceResult {
  throw new NotImplementedError("selectExecutor");
}
