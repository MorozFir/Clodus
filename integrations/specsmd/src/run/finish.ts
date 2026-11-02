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
import { appendRunRecord, runsFileFor } from "../models/runs/log.js";
import { readOrcaUsage } from "../models/runs/orca.js";
import type { CachedUsage, RunRecord } from "../models/runs/types.js";
import type { CommandOutcome } from "../shared/cli.js";
import { UsageError, exitCodeOf, formatError } from "../shared/errors.js";
import { readFrontmatter } from "../shared/frontmatter.js";
import { integrateRun, type IntegrateRunResult } from "./integration.js";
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
  // EN: The run entry after the integration: `integrated`, `finished` (conflict) or `failed`.
  // RU: Запись запуска после интеграции: `integrated`, `finished` (конфликт) или `failed`.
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

/**
 * EN: Ends the active run of a bolt: composes one `aidlc-model-run/v1` record of stage `construction.worker` with the
 * EN: backend as `executor`, the outcome and the note `backend-rule:<rule>`, appends it to
 * EN: `memory-bank/bolts/<bolt>/model-runs.jsonl` of the root, then integrates the run (`integrateRun`): a completed run
 * EN: requires the bolt record completed and committed by the worker, merges the bolt branch from the topic worktree,
 * EN: becomes `integrated` and has its coordinator events committed; a conflict leaves it `finished`; a failed run
 * EN: becomes `failed`. No file of the bolt worktree is executed. A call under the worker role (`AIDLC_ROLE` of
 * EN: `options.env`) and a bolt without an active run are a `RunRefusedError` (exit 3); the worker role is refused first,
 * EN: before anything is read or written.
 * RU: Завершает активный запуск болта: составляет одну запись `aidlc-model-run/v1` стадии `construction.worker` с
 * RU: бэкендом в `executor`, итогом и примечанием `backend-rule:<rule>`, дописывает ее в
 * RU: `memory-bank/bolts/<bolt>/model-runs.jsonl` корня, затем интегрирует запуск (`integrateRun`): завершенный запуск
 * RU: требует запись болта, завершенную и закоммиченную рабочим, сливает ветку болта из worktree topic, получает статус
 * RU: `integrated`, а события координатора коммитятся; конфликт оставляет его `finished`; неудачный запуск становится
 * RU: `failed`. Ни один файл worktree болта не исполняется. Вызов под ролью рабочего (`AIDLC_ROLE` из `options.env`) и
 * RU: болт без активного запуска - `RunRefusedError` (код 3); роль рабочего отклоняется первой, до любого чтения или
 * RU: записи.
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
  const run = activeRun(await readRunState(root, intent), bolt);
  if (run === undefined) {
    throw new RunRefusedError(
      `bolt ${bolt} has no active run: it was never started or its run is already finished`,
    );
  }
  const assigned = await assignedFields({
    cwd: root,
    stage: WORKER_STAGE,
    bolt,
    client: undefined,
  });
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
  const composed = composeRecord({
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
      ...(orca?.note == null ? [] : [clipNote(orca.note)]),
    ],
    prices: loadLayers(root).project.prices,
  });
  const file = runsFileFor(root, { bolt });
  const record = await appendRunRecord(file, composed);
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
 * EN: The `finish` command outcome of a finished run.
 * RU: Итог команды `finish` для завершенного запуска.
 */
export function finishOutcome(
  root: string,
  finished: FinishResult,
): CommandOutcome {
  const file = relativeTo(root, finished.file);
  const { integration } = finished;
  const lines = [
    `bolt ${finished.run.bolt}: run ended (${finished.outcome}), recorded in ${file}${integration.status === "integrated" ? ", integrated" : ""}`,
  ];
  if (integration.status === "finished") {
    lines.push(
      `integration of bolt ${finished.run.bolt} exited ${String(integration.exitCode)}; the run is finished and not integrated`,
      integration.procedure ?? integration.integrate?.stderr.trim() ?? "",
    );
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
        },
      },
    },
    text: lines.filter((line) => line !== "").join("\n"),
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
