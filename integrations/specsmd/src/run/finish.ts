// EN: `aidlc-run finish <bolt-id>`: one run record and the end of the run in `run-state.json`.
// RU: `aidlc-run finish <bolt-id>`: одна запись запуска и завершение запуска в `run-state.json`.
import { join } from "node:path";
import { parseArgs } from "node:util";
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
import { activeRun, updateRunState, type RunEntry } from "./run-state.js";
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
  readonly run: RunEntry;
  readonly record: RunRecord;
  readonly file: string;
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
 * EN: backend as `executor`, the outcome and the note `backend-rule:<rule>`, marks the run ended in `run-state.json`
 * EN: and appends the record to `memory-bank/bolts/<bolt>/model-runs.jsonl` of the root. A bolt without an active run
 * EN: is a `RunRefusedError` (exit 3) and nothing is written; a failed append reopens the run.
 * RU: Завершает активный запуск болта: составляет одну запись `aidlc-model-run/v1` стадии `construction.worker` с
 * RU: бэкендом в `executor`, итогом и примечанием `backend-rule:<rule>`, помечает запуск завершенным в `run-state.json`
 * RU: и дописывает запись в `memory-bank/bolts/<bolt>/model-runs.jsonl` корня. Болт без активного запуска -
 * RU: `RunRefusedError` (код 3), ничего не пишется; неудачная дозапись снова открывает запуск.
 */
export async function finishRun(
  options: FinishOptions,
  deps: RunDeps = {},
): Promise<FinishResult> {
  const { root, bolt } = options;
  assertIdentifier(bolt, "bolt id");
  const intent = await intentOf(root, bolt);
  const ts = (deps.now ?? isoSeconds)();
  const ended = await updateRunState(root, intent, (state) => {
    const run = activeRun(state, bolt);
    if (run === undefined) {
      throw new RunRefusedError(
        `bolt ${bolt} has no active run: it was never started or its run is already finished`,
      );
    }
    const done: RunEntry = { ...run, ended: ts, outcome: options.outcome };
    return {
      state: {
        ...state,
        runs: state.runs.map((entry) => (entry === run ? done : entry)),
      },
      value: done,
    };
  });
  const reopen = (): Promise<void> =>
    updateRunState(root, intent, (state) => ({
      state: {
        ...state,
        runs: state.runs.map((entry) =>
          entry.bolt === bolt &&
          entry.started === ended.started &&
          entry.ended === ts
            ? { ...entry, ended: null, outcome: null }
            : entry,
        ),
      },
      value: undefined,
    }));
  try {
    const assigned = await assignedFields({
      cwd: root,
      stage: WORKER_STAGE,
      bolt,
      client: ended.client,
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
      executor: ended.backend,
      outcome: options.outcome,
      gate: null,
      failure: null,
      assigned,
      observedModel: options.observedModel ?? orca?.model ?? null,
      usage,
      notes: [
        `backend-rule:${ended.rule}`,
        ...(orca?.note == null ? [] : [clipNote(orca.note)]),
      ],
      prices: loadLayers(root).project.prices,
    });
    const file = runsFileFor(root, { bolt });
    const record = await appendRunRecord(file, composed);
    return { run: ended, record, file };
  } catch (error) {
    await reopen();
    throw error;
  }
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
  return {
    result: {
      result: {
        bolt: finished.run.bolt,
        backend: finished.run.backend,
        rule: finished.run.rule,
        outcome: finished.run.outcome,
        ended: finished.run.ended,
        file,
        record: finished.record,
      },
    },
    text: `bolt ${finished.run.bolt}: run ended (${String(finished.run.outcome)}), recorded in ${file}`,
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
    const stdout =
      parsed.values.json === true
        ? `${JSON.stringify({ command: "finish", ok: true, exit_code: 0, ...outcomeOf.result })}\n`
        : `${outcomeOf.text ?? ""}\n`;
    return { exitCode: 0, stdout, stderr: "" };
  } catch (error) {
    return {
      exitCode: exitCodeOf(error),
      stdout: "",
      stderr: `error: ${formatError(error)}\n`,
    };
  }
}
