// EN: Shapes of the delegation of a stage to its executor (design 6.1).
// RU: Формы делегирования стадии ее исполнителю (дизайн 6.1).
import { AidlcError } from "../../shared/errors.js";
import { GATE_EXIT } from "../../shared/exit-codes.js";
import type { Effort, Tier } from "../config/scales.js";
import type { ClientDescriptor, ExecutorChoice } from "../config/types.js";
import type { Assignment } from "../resolve/types.js";

/**
 * EN: Sentinel of a body that is not written yet.
 * RU: Маркер тела, которое еще не написано.
 */
export class NotImplementedError extends Error {
  constructor(message = "not implemented") {
    super(message);
    this.name = "NotImplementedError";
  }
}

export type ExecutorKind = "orca" | "subagent" | "session";

// EN: Result of the Orca probe: reachability and the notes that explain an unreachable runtime.
// RU: Результат проверки Orca: доступность и примечания, объясняющие недоступность.
export interface OrcaProbe {
  readonly reachable: boolean;
  readonly notes: string[];
}

// EN: Model and client effort a native subagent is spawned with.
// RU: Модель и усилие клиента, с которыми запускается нативный субагент.
export interface SpawnSpec {
  readonly model: string;
  readonly effort: string | null;
}

// EN: Input of the executor selection; `probe` is `null` when no probe ran.
// RU: Вход выбора исполнителя; `probe` равен `null`, если проверка не выполнялась.
export interface SelectInput {
  readonly assignment: Assignment;
  readonly descriptor: ClientDescriptor;
  readonly executor: ExecutorChoice | undefined;
  readonly interactive: boolean;
  readonly sessionModel: string | undefined;
  readonly probe: OrcaProbe | null;
}

export interface ExecutorChoiceResult {
  readonly executor: ExecutorKind;
  readonly spawn: SpawnSpec | null;
  readonly recommendation: string | null;
}

// EN: Decision of the `delegate` command, as printed in the `result` of `--json`.
// RU: Решение команды `delegate`, как печатается в `result` для `--json`.
export interface ExecutorDecision {
  readonly stage: string;
  readonly bolt: string;
  readonly client: string;
  readonly executor: ExecutorKind;
  readonly tier: Tier;
  readonly model: string;
  readonly effort: Effort;
  readonly client_effort: string | null;
  readonly argv: string[] | null;
  readonly spawn: SpawnSpec | null;
  readonly recommendation: string | null;
  readonly notes: string[];
}

/**
 * EN: No executor can run the stage, or an explicit executor choice cannot be honoured; exit code 3.
 * RU: Ни один исполнитель не может выполнить стадию либо явный выбор исполнителя невыполним; код завершения 3.
 */
export class DelegationError extends AidlcError {
  constructor(message: string, options: { readonly cause?: unknown } = {}) {
    super("model-delegation", message, {
      exitCode: GATE_EXIT.FAIL,
      ...options,
    });
  }
}
