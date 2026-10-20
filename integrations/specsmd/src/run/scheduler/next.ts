// EN: The ready set of an intent: dependencies, bolt status, running bolts, `owned_paths` overlaps and execution limits,
// EN: with a reason `<kind>:<detail>` for every blocked bolt.
// RU: Множество готовых болтов интента: зависимости, статус болта, запущенные болты, пересечения `owned_paths` и лимиты
// RU: выполнения, с причиной `<kind>:<detail>` для каждого заблокированного болта.
import { boltsOverlap } from "./overlap.js";
import type {
  BlockedBolt,
  BoltNode,
  LimitKey,
  LimitsReport,
  LoadedLimits,
  NextResult,
  RunEntry,
  RunState,
} from "./types.js";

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

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

// EN: Statuses of a bolt that is done; such a bolt is neither ready nor blocked.
// RU: Статусы завершенного болта; такой болт не готов и не заблокирован.
const DONE_STATUSES = new Set(["complete", "completed", "integrated", "done"]);

// EN: Statuses that keep a bolt from starting, reported as `status:<status>`.
// RU: Статусы, не позволяющие запустить болт, сообщаются как `status:<status>`.
const HOLD_STATUSES = new Set(["blocked", "in-progress"]);

/**
 * EN: The limits of `LoadedLimits` as the `limits` object of `next` and `state`.
 * RU: Лимиты из `LoadedLimits` в виде объекта `limits` команд `next` и `state`.
 */
export function limitsReport(loaded: LoadedLimits): LimitsReport {
  const { limits, sources } = loaded;
  const value: Record<LimitKey, number | string> = {
    backend: limits.backend,
    max_parallel_bolts: limits.max_parallel_bolts,
    verifiers_per_bolt: limits.verifiers_per_bolt,
    max_parallel_refuters: limits.max_parallel_refuters,
    min_free_memory_mb: limits.min_free_memory_mb,
    "tests.max_parallel_runs": limits.tests.max_parallel_runs,
    "tests.max_workers": limits.tests.max_workers,
  };
  return Object.fromEntries(
    (Object.keys(value) as LimitKey[]).map((key) => [
      key,
      { value: value[key], source: sources[key] },
    ]),
  ) as LimitsReport;
}

// EN: The latest run of every bolt, in the order of the state file.
// RU: Последний запуск каждого болта в порядке файла состояния.
function latestRuns(state: RunState): Map<string, RunEntry> {
  const latest = new Map<string, RunEntry>();
  for (const run of state.runs) {
    latest.set(run.bolt, run);
  }
  return latest;
}

/**
 * EN: The ready set. Reasons: `requires:<id>`, `status:<status>`, `overlap:<other>:<own pattern>~<other pattern>`,
 * EN: `owned-paths-missing`, `limit:max_parallel_bolts=<n>`, `memory:available=<a>MB<<min>MB`. A bolt counts as
 * EN: running when its latest run has no `ended`; a bolt whose latest run did not fail and that is not integrated holds
 * EN: its paths and blocks overlapping bolts. Candidates are taken in id order, so of overlapping bolts the first is
 * EN: ready; a bolt without `owned_paths` starts only when no other bolt holds paths.
 * RU: Множество готовых болтов. Причины: `requires:<id>`, `status:<status>`, `overlap:<other>:<own pattern>~<other
 * RU: pattern>`, `owned-paths-missing`, `limit:max_parallel_bolts=<n>`, `memory:available=<a>MB<<min>MB`. Болт считается
 * RU: запущенным, если у его последнего запуска нет `ended`; болт, чей последний запуск не завершился сбоем и который
 * RU: не интегрирован, удерживает свои пути и блокирует пересекающиеся болты. Кандидаты берутся в порядке id, поэтому из
 * RU: пересекающихся болтов готов первый; болт без `owned_paths` запускается, только если пути не удерживает другой болт.
 */
export function computeNext(input: NextInput): NextResult {
  const { limits, integrated } = input;
  const nodes = [...input.nodes].sort((a, b) => compare(a.id, b.id));
  const latest = latestRuns(input.state);
  const notes = new Set<string>();

  const running = nodes
    .filter((node) => {
      const run = latest.get(node.id);
      return run !== undefined && run.ended === null;
    })
    .map((node) => node.id);
  const holders = nodes.filter((node) => {
    const run = latest.get(node.id);
    return (
      run !== undefined &&
      run.status !== "failed" &&
      run.status !== "cleaned" &&
      !integrated.has(node.id)
    );
  });
  const runningSet = new Set(running);
  const holderIds = new Set(holders.map((node) => node.id));

  const threshold = limits.limits.min_free_memory_mb;
  let memoryReason: string | undefined;
  if (threshold > 0) {
    if (input.memAvailableMb === undefined) {
      notes.add("memory:unavailable");
    } else if (input.memAvailableMb < threshold) {
      memoryReason = `memory:available=${String(input.memAvailableMb)}MB<${String(threshold)}MB`;
    }
  }
  const slots = Math.max(0, limits.limits.max_parallel_bolts - running.length);

  const held: BoltNode[] = [...holders];
  const ready: string[] = [];
  const blocked: BlockedBolt[] = [];
  for (const node of nodes) {
    if (
      integrated.has(node.id) ||
      DONE_STATUSES.has(node.status) ||
      runningSet.has(node.id) ||
      holderIds.has(node.id)
    ) {
      continue;
    }
    const reasons: string[] = [];
    for (const required of [...node.requires].sort(compare)) {
      if (!integrated.has(required)) {
        reasons.push(`requires:${required}`);
      }
    }
    if (HOLD_STATUSES.has(node.status)) {
      reasons.push(`status:${node.status}`);
    }
    const conflict = [...held]
      .sort((a, b) => compare(a.id, b.id))
      .find((other) => {
        if (node.ownedPaths.length === 0 || other.ownedPaths.length === 0) {
          return true;
        }
        return boltsOverlap(node, other) !== undefined;
      });
    if (conflict !== undefined) {
      if (node.ownedPaths.length === 0) {
        reasons.push("owned-paths-missing");
      } else if (conflict.ownedPaths.length === 0) {
        reasons.push(`owned-paths-missing:${conflict.id}`);
      } else {
        const found = boltsOverlap(node, conflict);
        if (found !== undefined) {
          reasons.push(`overlap:${conflict.id}:${found.a}~${found.b}`);
        }
      }
    }
    if (memoryReason !== undefined) {
      reasons.push(memoryReason);
    }
    if (reasons.length === 0 && ready.length >= slots) {
      reasons.push(
        `limit:max_parallel_bolts=${String(limits.limits.max_parallel_bolts)}`,
      );
    }
    if (reasons.length === 0) {
      ready.push(node.id);
      held.push(node);
    } else {
      blocked.push({ bolt: node.id, reasons });
    }
  }
  return {
    ready,
    blocked,
    running,
    limits: limitsReport(limits),
    notes: [...notes].sort(compare),
  };
}
