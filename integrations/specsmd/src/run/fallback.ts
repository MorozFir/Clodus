// EN: `aidlc-run fallback <bolt-id>`: after a worker on the free client ended with a limit or availability error, records the
// EN: attempt, blocks free routing and relaunches the bolt once on the main client in the same worktree.
// RU: `aidlc-run fallback <bolt-id>`: после завершения рабочего на бесплатном клиенте с ошибкой лимита или доступности
// RU: записывает попытку, блокирует бесплатную маршрутизацию и один раз перезапускает болт на основном клиенте в том же
// RU: worktree.
import { readFile } from "node:fs/promises";
import { isWorkerRole, workerRoleText } from "../gate/loop/worker-role.js";
import { assertIdentifier } from "../git/ids/ids.js";
import { loadLayers } from "../models/cli/context.js";
import { defaultFreeRouting } from "../models/config/free-routing.js";
import { appendRunRecord, runsFileFor } from "../models/runs/log.js";
import { blockFree } from "../models/state/cooldown.js";
import type { CommandOutcome } from "../shared/cli.js";
import { formatError } from "../shared/errors.js";
import { exec as defaultExec } from "../shared/exec.js";
import {
  FALLBACK_FROM_PREFIX,
  FALLBACK_REASON_PREFIX,
  classifyEnd,
  fallbackSource,
  isFreeRun,
  type EndClass,
} from "./fallback-class.js";
import { composeRunRecord, recordOfRun } from "./finish.js";
import { resolveOrcaBinary } from "./orca-binary.js";
import { activeRun, readRunState } from "./run-state.js";
import { isValidHandle, setHandle } from "./scheduler/state.js";
import { readPlannedBolt, runPreparedLaunch, runResume } from "./start.js";
import { RunRefusedError, type Env, type RunDeps } from "./types.js";

// EN: Timeout of `orchestration worker-read` in milliseconds.
// RU: Тайм-аут `orchestration worker-read` в миллисекундах.
const READ_TIMEOUT_MS = 30_000;

export interface FallbackOptions {
  readonly root: string;
  readonly env: Env;
  readonly bolt: string;
  // EN: How the worker ended; `completed` never falls back.
  // RU: Как завершился рабочий; `completed` никогда не дает фолбэка.
  readonly endState: "failed" | "completed";
  // EN: File with the last output of the worker; takes precedence over `orcaDispatch`.
  // RU: Файл с последним выводом рабочего; имеет приоритет над `orcaDispatch`.
  readonly outputFile: string | null;
  // EN: Orca dispatch whose output is read with `orchestration worker-read`.
  // RU: Отправка Orca, вывод которой читается через `orchestration worker-read`.
  readonly orcaDispatch: string | null;
}

const isoSeconds = (): string =>
  new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

// EN: Last output of the worker; an unreadable source gives an empty output and a note, never an error.
// RU: Последний вывод рабочего; нечитаемый источник дает пустой вывод и примечание, но не ошибку.
async function readOutput(
  options: FallbackOptions,
  deps: RunDeps,
): Promise<{ output: string; note: string | null }> {
  try {
    if (options.outputFile !== null) {
      return { output: await readFile(options.outputFile, "utf8"), note: null };
    }
    if (options.orcaDispatch === null) {
      return { output: "", note: "no output source" };
    }
    const result = await (deps.exec ?? defaultExec)(
      [
        resolveOrcaBinary(options.env, deps.platform ?? process.platform),
        "orchestration",
        "worker-read",
        "--dispatch",
        options.orcaDispatch,
      ],
      { cwd: options.root, env: options.env, timeoutMs: READ_TIMEOUT_MS },
    );
    return result.status === 0
      ? { output: result.stdout, note: null }
      : { output: "", note: `worker-read exited ${String(result.status)}` };
  } catch (error) {
    return { output: "", note: `cannot read output: ${formatError(error)}` };
  }
}

interface Declined {
  readonly fallback: false;
  readonly reason: string;
  readonly class: EndClass;
}

const declined = (reason: string, endClass: EndClass): CommandOutcome => {
  const result: Declined = { fallback: false, reason, class: endClass };
  return {
    result: { result },
    text: `no fallback (${reason}); error class ${endClass}`,
  };
};

// EN: Dispatches the prepared relaunch: the two-step Orca launch, or the single-step launch of a client other than the
// EN: subagent client. A subagent or session relaunch is dispatched by the coordinator with the printed spawn spec.
// RU: Отправляет подготовленный перезапуск: двухшаговый запуск Orca или одношаговый запуск клиента, отличного от клиента
// RU: субагентов. Перезапуск subagent или session отправляет координатор по напечатанной спецификации.
async function dispatch(
  options: FallbackOptions,
  deps: RunDeps,
  prepared: Record<string, unknown>,
  intent: string,
): Promise<string | null> {
  const launch = prepared["launch"] as {
    prepare?: unknown;
    argv?: string[];
  } | null;
  if (prepared["backend"] !== "orca" || launch === null) {
    return null;
  }
  if (launch.prepare !== undefined) {
    const outcome = await runPreparedLaunch(
      { root: options.root, env: options.env, bolt: options.bolt },
      deps,
    );
    const inner = (
      outcome.result as { result?: { result?: { dispatch?: unknown } } }
    ).result?.result;
    return typeof inner?.dispatch === "string" ? inner.dispatch : null;
  }
  const started = await (deps.exec ?? defaultExec)([
    ...(launch.argv ?? []),
    "--json",
  ]);
  if (started.status !== 0) {
    throw new RunRefusedError(
      `fallback launch of bolt ${options.bolt} exited ${String(started.status)}`,
    );
  }
  let handle: unknown;
  try {
    handle = (
      JSON.parse(started.stdout) as { result?: { dispatchId?: unknown } }
    ).result?.dispatchId;
  } catch {
    handle = undefined;
  }
  if (typeof handle !== "string" || !isValidHandle(handle)) {
    throw new RunRefusedError(
      `fallback launch of bolt ${options.bolt} returned no usable dispatch id; inspect the worker before retrying`,
    );
  }
  await setHandle(options.root, intent, options.bolt, handle, {
    now: () => new Date((deps.now ?? isoSeconds)()),
  });
  return handle;
}

/**
 * EN: Classifies the end of the active run of a bolt and, for a limit or availability error of a free run that has not
 * EN: fallen back yet: appends the failed attempt record (`construction.worker`, note `fallback-trigger:<class>`), writes
 * EN: the cooldown block, resumes the run in the same worktree on the main client resolved without routing (the brief
 * EN: states that the worktree may be partially done, the run notes carry `fallback_from:` and `fallback_reason:`) and
 * EN: dispatches it. Any other class, a run that is not free and a run that already fell back give no relaunch (at most
 * EN: one fallback per bolt). A call under the worker role and a bolt without an active run are a `RunRefusedError`.
 * RU: Классифицирует завершение активного запуска болта и для ошибки лимита или доступности бесплатного запуска, еще не
 * RU: перешедшего на фолбэк: добавляет запись неудавшейся попытки (`construction.worker`, примечание
 * RU: `fallback-trigger:<class>`), пишет блокировку паузы, продолжает запуск в том же worktree на основном клиенте,
 * RU: разрешенном без маршрутизации (задание сообщает, что worktree может быть выполнен частично, примечания запуска
 * RU: несут `fallback_from:` и `fallback_reason:`), и отправляет его. Любой другой класс, небесплатный запуск и запуск,
 * RU: уже перешедший на фолбэк, перезапуска не дают (не более одного фолбэка на болт). Вызов под ролью рабочего и болт
 * RU: без активного запуска - `RunRefusedError`.
 */
export async function runFallback(
  options: FallbackOptions,
  deps: RunDeps = {},
): Promise<CommandOutcome> {
  const { root, bolt: id } = options;
  const began = Date.now();
  if (isWorkerRole(options.env)) {
    throw new RunRefusedError(
      `aidlc-run fallback ${id} is refused under the worker role (${workerRoleText(options.env)}); use the coordinator session`,
    );
  }
  assertIdentifier(id, "bolt id");
  const bolt = await readPlannedBolt(root, id);
  const state = await readRunState(root, bolt.intent);
  const run = activeRun(state, id);
  if (run === undefined) {
    throw new RunRefusedError(`bolt ${id} has no active run to fall back from`);
  }
  const { output, note } = await readOutput(options, deps);
  const verdict = classifyEnd({ state: options.endState, output });
  if (verdict.class === "other") {
    return declined(note ?? "not a limit or availability error", "other");
  }
  if (!isFreeRun(run)) {
    return declined("the run is not on the free client", verdict.class);
  }
  if (
    state.runs.some(
      (entry) =>
        entry.bolt === id &&
        entry.notes.some((value) => value.startsWith(FALLBACK_FROM_PREFIX)),
    )
  ) {
    return declined("the bolt already fell back once", verdict.class);
  }
  const from = fallbackSource(run.model);
  const ts = (deps.now ?? isoSeconds)();
  const file = runsFileFor(root, { bolt: id });
  if ((await recordOfRun(file, run)) === undefined) {
    await appendRunRecord(
      file,
      await composeRunRecord(
        {
          root,
          env: options.env,
          bolt: id,
          outcome: "failed",
          orcaDispatch: options.orcaDispatch,
          observedModel: null,
        },
        deps,
        run,
        ts,
        [`fallback-trigger:${verdict.class}`],
      ),
    );
  }
  const minutes = (
    loadLayers(root).project.free_routing ?? defaultFreeRouting()
  ).cooldown_minutes;
  const blocked = await blockFree(
    root,
    minutes,
    `${verdict.class}: ${verdict.type ?? "error"}`,
    new Date(),
  );
  const resumed = await runResume(
    {
      root,
      env: options.env,
      bolt: id,
      backend: null,
      coordinatorMode: null,
      dryRun: false,
      resume: true,
      handle: null,
      route: false,
      partial: true,
      extraNotes: [
        `${FALLBACK_FROM_PREFIX}${from}`,
        `${FALLBACK_REASON_PREFIX}${verdict.class}`,
      ],
    },
    deps,
    bolt,
  );
  const preparedMs = Date.now() - began;
  const prepared = (resumed.result as { result: Record<string, unknown> })
    .result;
  const handle = await dispatch(options, deps, prepared, bolt.intent);
  const result = {
    fallback: true,
    class: verdict.class,
    fallback_from: from,
    blocked_until: blocked.blocked_until,
    prepared_ms: preparedMs,
    handle,
    run: prepared,
  };
  return {
    result: { result },
    text: [
      `fallback of bolt ${id} from ${from} (${verdict.class}); free routing blocked until ${blocked.blocked_until}`,
      `relaunch prepared in ${String(preparedMs)} ms on ${String(prepared["client"])} model ${String(prepared["model"])}${handle === null ? "" : `, dispatch ${handle}`}`,
      ...(handle === null && prepared["spawn"] !== null
        ? [`spawn: ${JSON.stringify(prepared["spawn"])}`]
        : []),
    ].join("\n"),
  };
}
