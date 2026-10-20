// EN: The ready set of an intent: dependencies, bolt status, running bolts, `owned_paths` overlaps and execution limits,
// EN: with a reason `<kind>:<detail>` for every blocked bolt.
// RU: Множество готовых болтов интента: зависимости, статус болта, запущенные болты, пересечения `owned_paths` и лимиты
// RU: выполнения, с причиной `<kind>:<detail>` для каждого заблокированного болта.
import { NotImplementedError } from "./errors.js";
import type { BoltNode, LoadedLimits, NextResult, RunState } from "./types.js";

/**
 * EN: Input of `computeNext`.
 * RU: Вход `computeNext`.
 */
export interface NextInput {
  readonly nodes: readonly BoltNode[];
  /** EN: Integrated bolt ids, including required bolts of other intents. RU: Id интегрированных болтов, включая требуемые болты других интентов. */
  readonly integrated: ReadonlySet<string>;
  readonly state: RunState;
  readonly limits: LoadedLimits;
  readonly memAvailableMb: number | undefined;
}

/**
 * EN: The ready set. Reasons: `requires:<id>`, `status:<status>`, `overlap:<other>:<own pattern>~<other pattern>`,
 * EN: `owned-paths-missing`, `limit:max_parallel_bolts=<n>`, `memory:available=<a>MB<<min>MB`. A bolt counts as
 * EN: running when its latest run has no `ended`; a started bolt that is not integrated blocks overlapping bolts (stub).
 * RU: Множество готовых болтов. Причины: `requires:<id>`, `status:<status>`, `overlap:<other>:<own pattern>~<other
 * RU: pattern>`, `owned-paths-missing`, `limit:max_parallel_bolts=<n>`, `memory:available=<a>MB<<min>MB`. Болт считается
 * RU: запущенным, если у его последнего запуска нет `ended`; запущенный и не интегрированный болт блокирует
 * RU: пересекающиеся болты (заглушка).
 */
export function computeNext(_input: NextInput): NextResult {
  throw new NotImplementedError("computeNext");
}
