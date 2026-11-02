// EN: Effective `max_parallel_refuters` of the gate: `memory-bank/execution.yaml` over the bolt override over
// EN: `memory-bank/verification.yaml` over the default.
// RU: Действующее `max_parallel_refuters` gate: `memory-bank/execution.yaml` важнее переопределения болта, оно важнее
// RU: `memory-bank/verification.yaml`, а тот - значения по умолчанию.
import { NotImplementedError } from "./go-subtests.js";

/**
 * EN: A raw `loop.max_parallel_refuters` value with the repository-relative file that holds it.
 * RU: Исходное значение `loop.max_parallel_refuters` с путем файла относительно корня репозитория.
 */
export interface RefuterSetting {
  readonly file: string;
  readonly value: number | undefined;
}

/**
 * EN: Inputs: the working root (its `memory-bank/execution.yaml` is read), the project value and the bolt value.
 * RU: Входные данные: рабочий корень (читается его `memory-bank/execution.yaml`), значение проекта и значение болта.
 */
export interface GateRefutersInput {
  readonly root: string;
  readonly project: RefuterSetting;
  readonly bolt: RefuterSetting;
}

/**
 * EN: The effective value, its source (the repository-relative file whose value applies, or `default`) and the
 * EN: warnings of the resolution.
 * RU: Действующее значение, его источник (путь файла, значение которого действует, или `default`) и предупреждения
 * RU: разрешения.
 */
export interface GateRefuters {
  readonly value: number;
  readonly source: string;
  readonly warnings: readonly string[];
}

/**
 * EN: Resolves `max_parallel_refuters`: the bolt value replaces the project value, then `resolveRefuters` applies the
 * EN: precedence of `execution.yaml`.
 * RU: Разрешает `max_parallel_refuters`: значение болта заменяет значение проекта, затем `resolveRefuters` применяет
 * RU: приоритет `execution.yaml`.
 */
export function resolveGateRefuters(
  input: GateRefutersInput,
): Promise<GateRefuters> {
  void input;
  return Promise.reject(new NotImplementedError("resolveGateRefuters"));
}
