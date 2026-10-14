// EN: Delegation of one stage: resolution, probe, executor choice and the launch arguments.
// RU: Делегирование одной стадии: разрешение, проверка, выбор исполнителя и аргументы запуска.
import { isAbsolute, join, resolve } from "node:path";
import { AidlcError, ExecError } from "../../shared/errors.js";
import { exec } from "../../shared/exec.js";
import { stageDefault } from "../catalog/catalogue.js";
import { BOLTS_DIR, contextFor, loadLayers } from "../cli/context.js";
import { ModelsInputError } from "../cli/errors.js";
import { resolveForCommand } from "../cli/resolve.js";
import { ModelConfigError } from "../config/errors.js";
import { effectiveProfile } from "../resolve/resolve.js";
import { probeOrca, selectExecutor } from "./executor.js";
import { orcaLaunchArgs } from "./orca.js";
import type { ExecutorDecision } from "./types.js";

export interface DelegateOptions {
  readonly cwd: string;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly stage: string;
  readonly bolt: string;
  readonly client: string | undefined;
  readonly sessionModel: string | undefined;
  readonly spec: string | undefined;
}

export interface LaunchOptions {
  readonly cwd: string;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly timeoutMs?: number;
}

// EN: Launch timeout of a worker start in milliseconds.
// RU: Тайм-аут запуска рабочего процесса в миллисекундах.
export const LAUNCH_TIMEOUT_MS = 600_000;

/**
 * EN: Resolves the stage, probes Orca when needed and returns the decision.
 * RU: Разрешает стадию, при необходимости проверяет Orca и возвращает решение.
 */
export async function delegateStage(
  options: DelegateOptions,
): Promise<ExecutorDecision> {
  // EN: An empty or blank brief path is rejected before anything is resolved.
  // RU: Пустой путь к заданию отклоняется до любого разрешения.
  if (options.spec !== undefined && options.spec.trim() === "") {
    throw new ModelsInputError("--spec must not be empty");
  }
  const assignment = await resolveForCommand({
    cwd: options.cwd,
    stage: options.stage,
    bolt: options.bolt,
    client: options.client,
  });
  const layers = loadLayers(options.cwd);
  const context = contextFor(layers, assignment.client);
  const descriptor = effectiveProfile(context, assignment.client);
  const interactive =
    stageDefault(layers.catalogue, options.stage, assignment.complexity.level)
      ?.interactive === true;
  const executor = layers.personal.executor;
  const wantsProbe =
    !interactive &&
    descriptor.executor_kinds.includes("orca") &&
    options.sessionModel !== assignment.model &&
    executor !== "subagent";
  const probe = wantsProbe
    ? await probeOrca({ cwd: options.cwd, env: options.env })
    : null;
  const choice = selectExecutor({
    assignment,
    descriptor,
    executor,
    interactive,
    sessionModel: options.sessionModel,
    probe,
  });
  let argv: string[] | null = null;
  if (choice.executor === "orca") {
    if (descriptor.orca_agent === undefined) {
      throw new ModelConfigError(layers.root, [
        {
          path: `catalogue.clients.${assignment.client}.orca_agent`,
          message: "an orca executor needs orca_agent",
        },
      ]);
    }
    const brief =
      options.spec === undefined
        ? join(
            layers.root,
            BOLTS_DIR,
            options.bolt,
            "models",
            "briefs",
            `${options.stage}.md`,
          )
        : isAbsolute(options.spec)
          ? options.spec
          : resolve(options.cwd, options.spec);
    argv = orcaLaunchArgs({
      agent: descriptor.orca_agent,
      model: assignment.model,
      clientEffort: assignment.client_effort,
      spec: brief,
    });
  }
  return {
    stage: assignment.stage,
    bolt: options.bolt,
    client: assignment.client,
    executor: choice.executor,
    tier: assignment.tier,
    model: assignment.model,
    effort: assignment.effort,
    client_effort: assignment.client_effort,
    argv,
    spawn: choice.spawn,
    recommendation: choice.recommendation,
    notes: [...assignment.notes, ...(probe?.notes ?? [])],
  };
}

/**
 * EN: Runs the Orca array of a decision; a failed start is an error.
 * RU: Выполняет массив Orca из решения; неудачный запуск - ошибка.
 */
export async function launchOrca(
  decision: ExecutorDecision,
  options: LaunchOptions,
): Promise<void> {
  if (decision.argv === null) {
    throw new AidlcError(
      "model-delegation-launch",
      `stage ${decision.stage} has no orca launch: executor is ${decision.executor}`,
    );
  }
  let result;
  try {
    result = await exec(decision.argv, {
      cwd: options.cwd,
      env: options.env,
      timeoutMs: options.timeoutMs ?? LAUNCH_TIMEOUT_MS,
    });
  } catch (error) {
    throw new AidlcError(
      "model-delegation-launch",
      `orca worker-start failed: ${error instanceof ExecError ? error.message : String(error)}`,
      { cause: error },
    );
  }
  if (result.status !== 0) {
    const line =
      result.stderr
        .split("\n")
        .map((text) => text.trim())
        .find((text) => text !== "") ?? "";
    throw new AidlcError(
      "model-delegation-launch",
      `orca worker-start failed: exited ${String(result.status ?? result.signal)}${line === "" ? "" : `: ${line}`}`,
    );
  }
}
