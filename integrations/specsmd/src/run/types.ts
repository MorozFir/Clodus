// EN: Shared types of the bolt runner `aidlc-run`: backends, rule ids, the Orca probe result and the injected dependencies.
// RU: Общие типы исполнителя болтов `aidlc-run`: бэкенды, идентификаторы правил, результат проверки Orca и зависимости.
import { AidlcError, type AidlcErrorOptions } from "../shared/errors.js";
import type { exec } from "../shared/exec.js";
import { GATE_EXIT } from "../shared/exit-codes.js";
import type { IntegrationSteps } from "./integration.js";
import type { SchedulerPorts } from "./scheduler/ports.js";

export { NotImplementedError } from "../metrics/types.js";

// EN: Backends a bolt can run on.
// RU: Бэкенды, на которых может выполняться болт.
export const BACKENDS = ["orca", "subagent", "session"] as const;
export type Backend = (typeof BACKENDS)[number];

// EN: Value of a backend setting (intent, project); `auto` selects no setting row.
// RU: Значение настройки бэкенда (намерение, проект); `auto` не выбирает строку настройки.
export type BackendSetting = Backend | "auto";

// EN: Values of `orca_required` of `memory-bank/execution.yaml`.
// RU: Значения `orca_required` из `memory-bank/execution.yaml`.
export type OrcaRequirement = "visible-terminal" | "survive-restart";

// EN: Rule ids reported in `result.rule` and in the run record note `backend-rule:<rule>`.
// RU: Идентификаторы правил в `result.rule` и в примечании записи запуска `backend-rule:<rule>`.
export type RuleId =
  | "flag"
  | "intent-setting"
  | "personal-override"
  | "project-setting"
  | "non-claude-client"
  | "survive-restart"
  | "visible-terminal"
  | "long-bolt"
  | "short-bolt"
  | "default-subagent"
  | "subagent-fallback";

// EN: Environment snapshot passed to the runner; the runner never reads `process.env` itself.
// RU: Снимок окружения, передаваемый исполнителю; сам исполнитель `process.env` не читает.
export type Env = Readonly<Record<string, string | undefined>>;

// EN: Process runner of the Orca probe and of `aidlc-git bolt start`.
// RU: Запуск процессов для проверки Orca и для `aidlc-git bolt start`.
export type RunExec = typeof exec;

// EN: Result of the single Orca probe of an invocation.
// RU: Результат единственной проверки Orca за вызов.
export interface OrcaProbeResult {
  // EN: The binary that was probed (the resolver result).
  // RU: Проверенная программа (результат разрешения).
  readonly binary: string;
  readonly reachable: boolean;
  // EN: The caller is an Orca worker (`AIDLC_ROLE` worker value or a live dispatch); `orca` is then unavailable.
  // RU: Вызывающий - рабочий Orca (значение рабочего в `AIDLC_ROLE` или живая рассылка); тогда `orca` недоступен.
  readonly callerIsWorker: boolean;
  readonly notes: readonly string[];
}

// EN: Dependencies of the runner commands; tests inject the process runner, the platform and the clock.
// RU: Зависимости команд исполнителя; тесты подставляют запуск процессов, платформу и часы.
export interface RunDeps {
  readonly exec?: RunExec;
  readonly platform?: NodeJS.Platform;
  // EN: Seconds-precision ISO time.
  // RU: Время ISO с точностью до секунд.
  readonly now?: () => string;
  // EN: Replaced ports of the scheduler (admission, resume, scheduler commands); the defaults otherwise.
  // RU: Подмененные порты планировщика (допуск, продолжение, команды планировщика); иначе значения по умолчанию.
  readonly scheduler?: Partial<SchedulerPorts>;
  // EN: Replaced steps of the integration of `finish`; the real steps otherwise.
  // RU: Подмененные шаги интеграции `finish`; иначе настоящие шаги.
  readonly integration?: Partial<IntegrationSteps>;
}

/**
 * EN: A start or finish the runner refuses (unknown bolt, status, dependencies, unavailable backend); exit code 3.
 * RU: Запуск или завершение, которые исполнитель отклоняет (неизвестный болт, статус, зависимости, недоступный бэкенд); код 3.
 */
export class RunRefusedError extends AidlcError {
  constructor(message: string, options: AidlcErrorOptions = {}) {
    super("run-refused", message, { ...options, exitCode: GATE_EXIT.FAIL });
  }
}

/**
 * EN: Invalid runner configuration (`execution.yaml`, intent setting, launch value); exit code 5.
 * RU: Неверная конфигурация исполнителя (`execution.yaml`, настройка намерения, значение запуска); код 5.
 */
export class RunConfigError extends AidlcError {
  constructor(message: string, options: AidlcErrorOptions = {}) {
    super("run-config", message, { ...options, exitCode: GATE_EXIT.CONFIG });
  }
}
