// EN: Admission of `aidlc-run start <bolt>`: overlap with a started bolt that is not integrated, `max_parallel_bolts`
// EN: and the free memory threshold; `ignoreLimits` lifts the limits (not the overlap) and adds the note
// EN: `limits-ignored`.
// RU: Допуск `aidlc-run start <bolt>`: пересечение с запущенным и не интегрированным болтом, `max_parallel_bolts` и
// RU: порог свободной памяти; `ignoreLimits` снимает лимиты (но не пересечение) и добавляет заметку `limits-ignored`.
import { computeNext } from "./next.js";
import type { BoltNode, LoadedLimits, RunState } from "./types.js";

/**
 * EN: Input of `admitStart`.
 * RU: Вход `admitStart`.
 */
export interface AdmitInput {
  readonly bolt: string;
  readonly nodes: readonly BoltNode[];
  readonly state: RunState;
  readonly integrated: ReadonlySet<string>;
  readonly limits: LoadedLimits;
  readonly memAvailableMb: number | undefined;
  readonly ignoreLimits: boolean;
}

/**
 * EN: Decision of `admitStart`: on refusal (`admitted: false`, exit 3 for the runner) `reasons` use the reason format of
 * EN: `next` and `message` names the conflicting bolt and patterns; `notes` go into the run entry.
 * RU: Решение `admitStart`: при отказе (`admitted: false`, код 3 для исполнителя) `reasons` используют формат причин
 * RU: `next`, а `message` называет конфликтующий болт и шаблоны; `notes` попадают в запись запуска.
 */
export interface AdmitResult {
  readonly admitted: boolean;
  readonly reasons: readonly string[];
  readonly notes: readonly string[];
  readonly message: string;
}

/**
 * EN: Decides whether `bolt` may start now; writes nothing. The decision is `computeNext` over `bolt` and the bolts that
 * EN: have a run, so only started bolts count against it. A bolt that is unknown, integrated, running or awaiting
 * EN: integration is refused; the overlap with a started bolt that is not integrated, the dependency, status and path
 * EN: rules always refuse; `max_parallel_bolts` and the memory threshold refuse unless `ignoreLimits` is set, which adds
 * EN: the note `limits-ignored`.
 * RU: Решает, можно ли запустить `bolt` сейчас; ничего не записывает. Решение - `computeNext` по `bolt` и болтам, у
 * RU: которых есть запуск, поэтому против него учитываются только запущенные болты. Неизвестный, интегрированный,
 * RU: выполняющийся или ожидающий интеграции болт отклоняется; пересечение с запущенным и не интегрированным болтом,
 * RU: правила зависимостей, статуса и путей отклоняют всегда; `max_parallel_bolts` и порог памяти отклоняют, если не
 * RU: задан `ignoreLimits`, который добавляет заметку `limits-ignored`.
 */
export function admitStart(input: AdmitInput): AdmitResult {
  const refuse = (reasons: readonly string[]): AdmitResult => ({
    admitted: false,
    reasons,
    notes: [],
    message: `bolt ${input.bolt} cannot start: ${reasons.join("; ")}`,
  });
  if (!input.nodes.some((node) => node.id === input.bolt)) {
    return refuse(["unknown-bolt"]);
  }
  if (input.integrated.has(input.bolt)) {
    return refuse(["integrated"]);
  }
  const latest = [...input.state.runs]
    .reverse()
    .find((run) => run.bolt === input.bolt);
  if (
    latest !== undefined &&
    latest.status !== "failed" &&
    latest.status !== "cleaned"
  ) {
    return refuse([latest.ended === null ? "running" : "awaiting-integration"]);
  }
  // EN: A bolt whose latest run failed or was cleaned is startable again, so it is not a started bolt.
  // RU: Болт, чей последний запуск завершился сбоем или очищен, снова можно запускать, поэтому он не считается запущенным.
  const latestRun = new Map(input.state.runs.map((run) => [run.bolt, run]));
  const started = new Set(
    [...latestRun.values()]
      .filter((run) => run.status !== "failed" && run.status !== "cleaned")
      .map((run) => run.bolt),
  );
  const next = computeNext({
    nodes: input.nodes.filter(
      (node) => node.id === input.bolt || started.has(node.id),
    ),
    integrated: input.integrated,
    state: input.state,
    limits: input.limits,
    memAvailableMb: input.memAvailableMb,
  });
  const blocked = next.blocked.find((item) => item.bolt === input.bolt);
  if (blocked === undefined) {
    return next.ready.includes(input.bolt)
      ? admit(input.ignoreLimits)
      : refuse(["not-startable"]);
  }
  const isLimit = (reason: string): boolean =>
    reason.startsWith("limit:") || reason.startsWith("memory:");
  const hard = blocked.reasons.filter((reason) => !isLimit(reason));
  if (hard.length > 0) {
    return refuse(hard);
  }
  return input.ignoreLimits ? admit(true) : refuse(blocked.reasons);
}

function admit(ignoreLimits: boolean): AdmitResult {
  return {
    admitted: true,
    reasons: [],
    notes: ignoreLimits ? ["limits-ignored"] : [],
    message: "",
  };
}
