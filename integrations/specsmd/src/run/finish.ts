import { evaluateCapturedCost } from "./cost/warning.js";
import { clearCooldown } from "../models/state/cooldown.js";
// EN: `aidlc-run finish <bolt-id>`: one run record and the end of the run in `run-state.json`.
// RU: `aidlc-run finish <bolt-id>`: одна запись запуска и завершение запуска в `run-state.json`.
import { join } from "node:path";
import { parseArgs } from "node:util";
import { isWorkerRole, workerRoleText } from "../gate/loop/worker-role.js";
import { assertIdentifier } from "../git/ids/ids.js";
import { loadLayers, relativeTo } from "../models/cli/context.js";
import {
  assignedFields,
  clipNote,
  composeRecord,
} from "../models/runs/assemble.js";
import {
  appendRunRecord,
  readRunRecords,
  runsFileFor,
} from "../models/runs/log.js";
import { readOrcaUsage } from "../models/runs/orca.js";
import type { CachedUsage, RunRecord } from "../models/runs/types.js";
import type { CommandOutcome } from "../shared/cli.js";
import { UsageError, exitCodeOf, formatError } from "../shared/errors.js";
import { readFrontmatter } from "../shared/frontmatter.js";
import {
  FALLBACK_FROM_PREFIX,
  FALLBACK_REASON_PREFIX,
  isFreeRun,
  noteValue,
} from "./fallback-class.js";
import {
  integrableRun,
  integrateRun,
  type IntegrateRunResult,
} from "./integration.js";
import { activeRun, readRunState, type RunEntry } from "./run-state.js";
import { WORKER_STAGE } from "./start.js";
import { RunRefusedError, type Env, type RunDeps } from "./types.js";

// EN: Outcomes of a run.
// RU: Итоги запуска.
export const OUTCOMES = ["completed", "failed"] as const;
export type FinishOutcome = (typeof OUTCOMES)[number];

export interface FinishOptions {
  readonly root: string;
  readonly env: Env;
  readonly bolt: string;
  readonly outcome: FinishOutcome;
  readonly orcaDispatch: string | null;
  readonly observedModel: string | null;
}

export interface FinishResult {
  // EN: The run entry after the integration: `integrated`, `failed`, or unchanged when nothing was merged (`ended: null`
  // EN: for an active run).
  // RU: Запись запуска после интеграции: `integrated`, `failed` или без изменений, если ничего не слито (`ended: null` у
  // RU: активного запуска).
  readonly run: RunEntry;
  readonly outcome: FinishOutcome;
  readonly record: RunRecord;
  readonly file: string;
  readonly integration: IntegrateRunResult;
}

/**
 * EN: Parses an outcome; any other value is a `UsageError` (exit 2).
 * RU: Разбирает итог; любое другое значение - `UsageError` (код 2).
 */
export function parseOutcome(value: string): FinishOutcome {
  if (!(OUTCOMES as readonly string[]).includes(value)) {
    throw new UsageError(
      `invalid outcome ${JSON.stringify(value)}; expected ${OUTCOMES.join("|")}`,
    );
  }
  return value as FinishOutcome;
}

const isoSeconds = (): string =>
  new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

// EN: Intent of a bolt as named by its `bolt.md` in the coordinator root.
// RU: Намерение болта по его `bolt.md` в корне координатора.
async function intentOf(root: string, bolt: string): Promise<string> {
  const relative = `memory-bank/bolts/${bolt}/bolt.md`;
  let intent: unknown;
  try {
    intent = (await readFrontmatter(join(root, relative))).get("intent");
  } catch (error) {
    throw new RunRefusedError(
      `bolt ${bolt} was never started: ${relative} cannot be read (${formatError(error)})`,
      { cause: error },
    );
  }
  if (typeof intent !== "string" || intent === "") {
    throw new RunRefusedError(`bolt ${bolt}: ${relative} names no intent`);
  }
  return intent;
}

// EN: Note of a run record that ties it to its run: the `started` time of the run entry.
// RU: Примечание записи запуска, связывающее ее с ее запуском: время `started` записи запуска.
const runStartedNote = (run: RunEntry): string => `run-started:${run.started}`;

// EN: The `construction.worker` record already written for `run` (note `run-started:<started>`), `undefined` when the
// EN: run has none yet.
// RU: Запись `construction.worker`, уже написанная для `run` (примечание `run-started:<started>`), `undefined`, если у
// RU: запуска ее еще нет.
export async function recordOfRun(
  file: string,
  run: RunEntry,
): Promise<RunRecord | undefined> {
  const note = runStartedNote(run);
  return (await readRunRecords(file)).find(
    (record) =>
      record.stage === WORKER_STAGE &&
      record.bolt === run.bolt &&
      record.notes.includes(note) &&
      // EN: The record of the failed free attempt and the record of its fallback run may share a start time.
      // RU: Запись неудавшейся бесплатной попытки и запись ее запуска-фолбэка могут иметь одно время начала.
      (record.fallback_from !== undefined) ===
        (noteValue(run.notes, FALLBACK_FROM_PREFIX) !== undefined),
  );
}

// EN: The candidate record of a run: stage `construction.worker`, the backend as `executor`, the outcome, the usage of
// EN: the Orca dispatch and the notes `backend-rule:<rule>` and `run-started:<started>`.
// RU: Запись-кандидат запуска: стадия `construction.worker`, бэкенд в `executor`, итог, расход отправки Orca и
// RU: примечания `backend-rule:<rule>` и `run-started:<started>`.
export async function composeRunRecord(
  options: FinishOptions,
  deps: RunDeps,
  run: RunEntry,
  ts: string,
  extraNotes: readonly string[] = [],
): Promise<Record<string, unknown>> {
  const { root, bolt } = options;
  const ordinary = await assignedFields({
    cwd: root,
    stage: WORKER_STAGE,
    bolt,
    client: undefined,
  });
  // EN: A free run keeps its own client and model, not the ordinary resolution of the stage.
  // RU: Бесплатный запуск сохраняет свой клиент и модель, а не обычное разрешение стадии.
  const assigned = isFreeRun(run)
    ? {
        ...ordinary,
        client: "opencode",
        model: run.model,
        provenance:
          ordinary.provenance === null
            ? null
            : { ...ordinary.provenance, model: "profile" },
      }
    : ordinary;
  const fallbackFrom = noteValue(run.notes, FALLBACK_FROM_PREFIX);
  const fallbackReason = noteValue(run.notes, FALLBACK_REASON_PREFIX);
  const orca =
    options.orcaDispatch === null
      ? null
      : await readOrcaUsage(options.orcaDispatch, {
          cwd: root,
          env: options.env,
          ...(deps.platform === undefined ? {} : { platform: deps.platform }),
        });
  const usage: CachedUsage = {
    input_tokens: null,
    output_tokens: null,
    ...orca?.usage,
  };
  return composeRecord({
    ts,
    stage: WORKER_STAGE,
    target: { bolt },
    executor: run.backend,
    outcome: options.outcome,
    gate: null,
    failure: null,
    assigned,
    observedModel: options.observedModel ?? orca?.model ?? null,
    usage,
    notes: [
      `backend-rule:${run.rule}`,
      runStartedNote(run),
      ...extraNotes,
      ...(orca?.note == null ? [] : [clipNote(orca.note)]),
    ],
    prices: loadLayers(root).project.prices,
    ...(fallbackFrom === undefined || fallbackReason === undefined
      ? {}
      : { fallback: { from: fallbackFrom, reason: fallbackReason } }),
  });
}

/**
 * EN: Ends the active run of a bolt: composes one `aidlc-model-run/v1` record of stage `construction.worker` with the
 * EN: backend as `executor`, the outcome and the notes `backend-rule:<rule>` and `run-started:<started>`, appends it to
 * EN: `memory-bank/bolts/<bolt>/model-runs.jsonl` of the root unless the run already has its record (a retried finish
 * EN: reuses it), then integrates the run (`integrateRun`): a completed run requires the bolt record completed and
 * EN: committed by the worker, merges the bolt branch from the topic worktree, has its coordinator events committed and
 * EN: then becomes `integrated`; mode `pr` and a non-zero exit of `aidlc-git integrate` leave it active with the reason;
 * EN: a refused events commit leaves it `finished`, and a later completed finish retries it; a failed run becomes
 * EN: `failed`. No file of the bolt worktree is executed. A call under the worker role (`AIDLC_ROLE` of `options.env`)
 * EN: and a bolt without a run to end are a `RunRefusedError` (exit 3); the worker role is refused first, before
 * EN: anything is read or written.
 * RU: Завершает активный запуск болта: составляет одну запись `aidlc-model-run/v1` стадии `construction.worker` с
 * RU: бэкендом в `executor`, итогом и примечаниями `backend-rule:<rule>` и `run-started:<started>`, дописывает ее в
 * RU: `memory-bank/bolts/<bolt>/model-runs.jsonl` корня, если у запуска еще нет записи (повторный finish использует ее),
 * RU: затем интегрирует запуск (`integrateRun`): завершенный запуск требует запись болта, завершенную и закоммиченную
 * RU: рабочим, сливает ветку болта из worktree topic, коммитит события координатора и затем получает статус
 * RU: `integrated`; режим `pr` и ненулевой код `aidlc-git integrate` оставляют его активным с причиной; отклоненный
 * RU: коммит событий оставляет его `finished`, и следующий finish с итогом completed повторяет его; неудачный запуск
 * RU: становится `failed`. Ни один файл worktree болта не исполняется. Вызов под ролью рабочего (`AIDLC_ROLE` из
 * RU: `options.env`) и болт без запуска для завершения - `RunRefusedError` (код 3); роль рабочего отклоняется первой, до
 * RU: любого чтения или записи.
 */
export async function finishRun(
  options: FinishOptions,
  deps: RunDeps = {},
): Promise<FinishResult> {
  const { root, bolt } = options;
  if (isWorkerRole(options.env)) {
    throw new RunRefusedError(
      `aidlc-run finish ${bolt} is refused under the worker role (${workerRoleText(options.env)}): the worker completes and commits its bolt record and reports done, the coordinator ends the run`,
    );
  }
  assertIdentifier(bolt, "bolt id");
  const intent = await intentOf(root, bolt);
  const ts = (deps.now ?? isoSeconds)();
  const state = await readRunState(root, intent);
  const run =
    options.outcome === "completed"
      ? integrableRun(state, bolt)
      : activeRun(state, bolt);
  if (run === undefined) {
    throw new RunRefusedError(
      `bolt ${bolt} has no active run: it was never started or its run is already finished`,
    );
  }
  const file = runsFileFor(root, { bolt });
  const record =
    (await recordOfRun(file, run)) ??
    (await appendRunRecord(
      file,
      await composeRunRecord(options, deps, run, ts),
    ));
  await evaluateCapturedCost({ root, bolt, env: options.env });
  if (options.outcome === "completed" && isFreeRun(run)) {
    // EN: A successful free run lifts the cooldown of free routing.
    // RU: Успешный бесплатный запуск снимает паузу бесплатной маршрутизации.
    await clearCooldown(root);
  }
  const integration = await integrateRun(
    {
      root,
      intent,
      bolt,
      outcome: options.outcome,
      now: () => new Date(ts),
    },
    {
      ...(deps.integration === undefined ? {} : { steps: deps.integration }),
      ...(deps.exec === undefined ? {} : { exec: deps.exec }),
    },
  );
  return {
    run: integration.run,
    outcome: options.outcome,
    record,
    file,
    integration,
  };
}

/**
 * EN: The `finish` command outcome: the run, its record and the `integration` block (topic worktree, exit code of
 * EN: `aidlc-git integrate`, events commit, `--continue` procedure, mode, reason and MR/PR text). A run that was not
 * EN: merged is reported as not integrated with the reason; the exit code is the one of `aidlc-git integrate`.
 * RU: Итог команды `finish`: запуск, его запись и блок `integration` (worktree topic, код `aidlc-git integrate`, коммит
 * RU: событий, процедура `--continue`, режим, причина и текст MR/PR). Не слитый запуск сообщается как не
 * RU: интегрированный с причиной; код завершения - код `aidlc-git integrate`.
 */
export function finishOutcome(
  root: string,
  finished: FinishResult,
): CommandOutcome {
  const file = relativeTo(root, finished.file);
  const { integration } = finished;
  const merged =
    integration.status === "integrated" || integration.status === "failed";
  const lines = [
    merged
      ? `bolt ${finished.run.bolt}: run ended (${finished.outcome}), recorded in ${file}${integration.status === "integrated" ? ", integrated" : ""}`
      : `bolt ${finished.run.bolt}: run recorded (${finished.outcome}) in ${file}; not merged, the run is ${integration.status === "active" ? "still active" : "finished"} and not integrated`,
  ];
  if (!merged) {
    lines.push(
      integration.reason ??
        `aidlc-git integrate exited ${String(integration.exitCode)}`,
    );
    if (integration.mergeRequest !== null) {
      lines.push(
        "",
        integration.mergeRequest.title,
        "",
        integration.mergeRequest.body,
      );
    }
  }
  return {
    exitCode: integration.exitCode,
    result: {
      result: {
        bolt: finished.run.bolt,
        backend: finished.run.backend,
        rule: finished.run.rule,
        outcome: finished.outcome,
        status: finished.run.status,
        ended: finished.run.ended,
        file,
        record: finished.record,
        integration: {
          topic_worktree: integration.topicRoot,
          exit_code: integration.integrate?.exitCode ?? null,
          events_commit: integration.events?.sha ?? null,
          procedure: integration.procedure,
          status: integration.status,
          mode: integration.mode,
          reason: integration.reason,
          merge_request: integration.mergeRequest,
        },
      },
    },
    text: lines.join("\n"),
  };
}

export interface SeamContext {
  readonly root: string;
  readonly now?: () => Date;
  readonly env?: Env;
}

export interface SeamResult {
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}

/**
 * EN: `aidlc-run finish <bolt-id> --outcome completed|failed [--orca-dispatch <id>] [--observed-model <model>]
 * EN: [--json]` with the arguments after `finish`; errors become the exit code and a line on stderr.
 * RU: `aidlc-run finish <bolt-id> --outcome completed|failed [--orca-dispatch <id>] [--observed-model <model>]
 * RU: [--json]` с аргументами после `finish`; ошибки становятся кодом завершения и строкой в stderr.
 */
export async function runFinishCommand(
  argv: readonly string[],
  ctx: SeamContext,
): Promise<SeamResult> {
  try {
    let parsed;
    try {
      parsed = parseArgs({
        args: [...argv],
        options: {
          outcome: { type: "string" },
          "orca-dispatch": { type: "string" },
          "observed-model": { type: "string" },
          json: { type: "boolean" },
        },
        allowPositionals: true,
        strict: true,
      });
    } catch (error) {
      throw new UsageError((error as Error).message, { cause: error });
    }
    const [bolt, extra] = parsed.positionals;
    if (bolt === undefined || extra !== undefined) {
      throw new UsageError("exactly one <bolt-id> is required");
    }
    const outcome = parsed.values.outcome;
    if (outcome === undefined) {
      throw new UsageError("missing required option --outcome");
    }
    const now = ctx.now;
    const finished = await finishRun(
      {
        root: ctx.root,
        env: ctx.env ?? process.env,
        bolt,
        outcome: parseOutcome(outcome),
        orcaDispatch: parsed.values["orca-dispatch"] ?? null,
        observedModel: parsed.values["observed-model"] ?? null,
      },
      now === undefined
        ? {}
        : {
            now: () =>
              now()
                .toISOString()
                .replace(/\.\d{3}Z$/, "Z"),
          },
    );
    const outcomeOf = finishOutcome(ctx.root, finished);
    const exitCode = outcomeOf.exitCode ?? 0;
    const stdout =
      parsed.values.json === true
        ? `${JSON.stringify({ command: "finish", ok: exitCode === 0, exit_code: exitCode, ...outcomeOf.result })}\n`
        : `${outcomeOf.text ?? ""}\n`;
    return { exitCode, stdout, stderr: "" };
  } catch (error) {
    return {
      exitCode: exitCodeOf(error),
      stdout: "",
      stderr: `error: ${formatError(error)}\n`,
    };
  }
}
