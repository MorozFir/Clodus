// EN: `aidlc-run start <bolt-id>`: validation, model, backend selection, worktree, brief, profile and launch.
// RU: `aidlc-run start <bolt-id>`: проверка, модель, выбор бэкенда, worktree, задание, профиль и запуск.
import { existsSync } from "node:fs";
import { mkdir, rm, rmdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadGitConfig } from "../git/config/config.js";
import { isWorkerRole, workerRoleText } from "../gate/loop/worker-role.js";
import { assertIdentifier } from "../git/ids/ids.js";
import { buildBoltBranchName } from "../git/rules/branch-names.js";
import { IntegrationHistory } from "../git/state/integration.js";
import { gitWorktreePath } from "../git/worktree/git-provider.js";
import { contextFor, loadBolt, loadLayers } from "../models/cli/context.js";
import { routeForCommand } from "../models/cli/resolve.js";
import { nativeModelPattern } from "../models/delegate/executor.js";
import { FREE_CLIENT } from "../models/resolve/free-routing.js";
import { effectiveProfile, resolveStage } from "../models/resolve/resolve.js";
import type { Assignment } from "../models/resolve/types.js";
import { readCooldown } from "../models/state/cooldown.js";
import type { CommandOutcome } from "../shared/cli.js";
import {
  AidlcError,
  UsageError,
  exitCodeOf,
  formatError,
} from "../shared/errors.js";
import { exec as defaultExec } from "../shared/exec.js";
import { readFrontmatter } from "../shared/frontmatter.js";
import { admitRun } from "./admission.js";
import { FREE_RUN_NOTE } from "./fallback-class.js";
import { boltTypeStages, renderBrief } from "./brief.js";
import {
  loadExecutionConfig,
  readIntentBackend,
  readPersonalExecutor,
} from "./execution-config.js";
import {
  buildAgentLaunch,
  buildOrcaLaunch,
  checkLaunchValue,
  runOrcaLaunch,
  type AgentLaunch,
  type OrcaLaunch,
} from "./launch.js";
import { probeOrca, resolveOrcaBinary } from "./orca-binary.js";
import {
  buildPermissionProfile,
  checkOwnedPaths,
  type PermissionProfile,
} from "./profile.js";
import { activeRun, readRunState } from "./run-state.js";
import { dependenciesInstalled, installDependencies } from "./start-install.js";
import { loadExecutionLimits } from "./scheduler/limits.js";
import { resolvePorts, type SchedulerPorts } from "./scheduler/ports.js";
import {
  isValidHandle,
  markFinished,
  recordRun,
  removeStartingRun,
  resumeRun,
  setHandle,
  setPlace,
} from "./scheduler/state.js";
import { SUBAGENT_CLIENT, selectBackend, type Selection } from "./select.js";
import { buildSpawnSpec, type SpawnSpec } from "./subagent.js";
import {
  RunConfigError,
  RunRefusedError,
  type Backend,
  type Env,
  type OrcaProbeResult,
  type RunDeps,
} from "./types.js";

// EN: Stage key of a whole-bolt worker in the catalogue (CP3 decision 13).
// RU: Ключ стадии рабочего целого болта в каталоге (решение CP3 13).
export const WORKER_STAGE = "construction.worker";

// EN: Timeout of `aidlc-git bolt start` in milliseconds.
// RU: Тайм-аут `aidlc-git bolt start` в миллисекундах.
const GIT_STEP_TIMEOUT_MS = 600_000;

// EN: Entry point of `aidlc-git` next to the entry point of `aidlc-run` in the built package.
// RU: Точка входа `aidlc-git` рядом с точкой входа `aidlc-run` в собранном пакете.
export const GIT_ENTRY = fileURLToPath(
  new URL("../bin/aidlc-git.js", import.meta.url),
);

export interface StartOptions {
  readonly root: string;
  readonly env: Env;
  readonly bolt: string;
  readonly backend: Backend | null;
  readonly coordinatorMode: string | null;
  readonly dryRun: boolean;
  // EN: Continue the recorded run of the bolt in its worktree instead of starting a new one.
  // RU: Продолжить записанный запуск болта в его worktree вместо нового запуска.
  readonly resume: boolean;
  // EN: Handle of the worker (Orca dispatch id or subagent agent id), `null` when the coordinator sets it later.
  // RU: Handle рабочего (id отправки Orca или id субагента), `null`, если координатор задаст его позже.
  readonly handle: string | null;
  // EN: Free routing applies to the model of the bolt (default `true`); `false` resolves the main client and ignores a
  // EN: frozen free assignment (the fallback).
  // RU: Бесплатная маршрутизация применяется к модели болта (по умолчанию `true`); `false` разрешает основной клиент и
  // RU: игнорирует замороженное бесплатное назначение (фолбэк).
  readonly route?: boolean;
  // EN: The brief states that the worktree may be partially done (a continued run after a failed worker).
  // RU: Задание сообщает, что worktree может быть выполнен частично (продолжение после неудавшегося рабочего).
  readonly partial?: boolean;
  // EN: Notes added to the run entry on a resume.
  // RU: Примечания, добавляемые к записи запуска при продолжении.
  readonly extraNotes?: readonly string[];
}

// EN: Paths of the run files of a bolt in the coordinator root.
// RU: Пути файлов запуска болта в корне координатора.
export function runFiles(
  root: string,
  bolt: string,
): { dir: string; brief: string; profile: string } {
  const dir = join(root, "memory-bank", "bolts", bolt, "run");
  return {
    dir,
    brief: join(dir, "brief.md"),
    profile: join(dir, "permissions.json"),
  };
}

/**
 * EN: Dispatches a prepared two-step Orca run without creating a worktree or resuming its ledger entry.
 * RU: Отправляет подготовленный двухшаговый запуск Orca без создания worktree или продолжения записи запуска.
 */
export async function runPreparedLaunch(
  options: { readonly root: string; readonly env: Env; readonly bolt: string },
  deps: RunDeps,
): Promise<CommandOutcome> {
  if (isWorkerRole(options.env)) {
    throw new RunRefusedError(
      `aidlc-run launch is refused under the worker role (${workerRoleText(options.env)}); use the coordinator session`,
    );
  }
  assertIdentifier(options.bolt, "bolt id");
  const bolt = await readPlannedBolt(options.root, options.bolt);
  const run = activeRun(await readRunState(options.root, bolt.intent), bolt.id);
  if (run === undefined || run.backend !== "orca") {
    throw new RunRefusedError(`bolt ${bolt.id} has no prepared Orca run`);
  }
  if (run.status !== "starting" || run.handle !== null) {
    throw new RunRefusedError(`bolt ${bolt.id} has already been dispatched`);
  }
  const files = runFiles(options.root, bolt.id);
  if (
    run.notes.includes(PROFILE_NOT_ENFORCED_NOTE) ||
    !existsSync(files.brief) ||
    !existsSync(files.profile)
  ) {
    throw new RunRefusedError(
      `bolt ${bolt.id} has no prepared two-step Orca launch; run aidlc-run start --resume first`,
    );
  }
  const registered = await registeredWorktrees(
    options.root,
    resolvePorts(deps.scheduler),
  );
  if (run.worktree === null || !registered.has(resolve(run.worktree))) {
    throw new RunRefusedError(
      `bolt ${bolt.id} has no registered prepared worktree`,
    );
  }
  const launch = buildOrcaLaunch({
    binary: resolveOrcaBinary(options.env, deps.platform ?? process.platform),
    root: options.root,
    bolt: bolt.id,
    worktree: run.worktree,
    brief: files.brief,
    profile: files.profile,
    model: run.model,
    effort: run.effort,
  });
  const result = await runOrcaLaunch(
    {
      ...launch,
      reconciliationRoot: options.root,
      reconciliationPath: join(
        dirname(files.profile),
        "terminal-reconciliation.json",
      ),
      argv: [...launch.argv, "--json"],
    },
    deps.exec ?? defaultExec,
  );
  if (result.dispatch === undefined || !isValidHandle(result.dispatch)) {
    throw new RunRefusedError(
      `Orca terminal ${result.terminal} received the task without a usable dispatch id; inspect the terminal before retrying`,
    );
  }
  await setHandle(options.root, bolt.intent, bolt.id, result.dispatch, {
    now: () => new Date((deps.now ?? isoSeconds)()),
  });
  return {
    result: { result },
    text: `bolt ${bolt.id}: terminal ${result.terminal}, dispatch ${result.dispatch}`,
  };
}

export interface PlannedBolt {
  readonly id: string;
  readonly intent: string;
  readonly unit: string;
  readonly type: string;
  readonly status: string;
  readonly stories: readonly string[];
  readonly requires: readonly string[];
  readonly ownedPaths: readonly string[];
  readonly avgComplexity: number | null;
}

const stringList = (value: unknown, what: string): string[] => {
  if (value === undefined || value === null) {
    return [];
  }
  if (
    !Array.isArray(value) ||
    !value.every((item): item is string => typeof item === "string")
  ) {
    throw new RunRefusedError(`${what} must be a list of strings`);
  }
  return value;
};

const nonEmptyString = (value: unknown, what: string): string => {
  if (typeof value !== "string" || value === "") {
    throw new RunRefusedError(`${what} must be a non-empty string`);
  }
  return value;
};

export async function readPlannedBolt(
  root: string,
  id: string,
): Promise<PlannedBolt> {
  const relative = `memory-bank/bolts/${id}/bolt.md`;
  const file = join(root, relative);
  if (!existsSync(file)) {
    throw new RunRefusedError(`unknown bolt ${id}: ${relative} does not exist`);
  }
  const document = await readFrontmatter(file);
  const complexity = document.get("complexity");
  const average =
    typeof complexity === "object" && complexity !== null
      ? (complexity as Record<string, unknown>)["avg_complexity"]
      : undefined;
  const status = document.get("status");
  return {
    id,
    intent: nonEmptyString(document.get("intent"), `${relative}: intent`),
    unit: nonEmptyString(document.get("unit"), `${relative}: unit`),
    type: nonEmptyString(document.get("type"), `${relative}: type`),
    status: typeof status === "string" ? status : "missing",
    stories: stringList(document.get("stories"), `${relative}: stories`),
    requires: stringList(
      document.get("requires_bolts"),
      `${relative}: requires_bolts`,
    ),
    ownedPaths: stringList(
      document.get("owned_paths"),
      `${relative}: owned_paths`,
    ),
    avgComplexity: typeof average === "number" ? average : null,
  };
}

// EN: The required bolts without an integration commit (trailer `Bolt: <id>` or the integration subject) reachable
// EN: from the head of the coordinator root.
// RU: Требуемые болты без коммита интеграции (трейлер `Bolt: <id>` или заголовок интеграции), достижимого из вершины
// RU: корня координатора.
async function notIntegrated(
  root: string,
  bolt: PlannedBolt,
): Promise<string[]> {
  if (bolt.requires.length === 0) {
    return [];
  }
  const history = await IntegrationHistory.read(root, "HEAD");
  const missing: string[] = [];
  for (const id of bolt.requires) {
    assertIdentifier(id, "required bolt id");
    const file = join(root, "memory-bank", "bolts", id, "bolt.md");
    const recorded = existsSync(file)
      ? (await readFrontmatter(file)).get("intent")
      : undefined;
    const intent = typeof recorded === "string" ? recorded : bolt.intent;
    if (history.find(id, intent) === null) {
      missing.push(id);
    }
  }
  return missing;
}

// EN: Checks done before anything is created: the bolt is not running, is planned, has safe `owned_paths`, its required
// EN: bolts are integrated and its type has a definition.
// RU: Проверки до создания чего-либо: болт не выполняется, запланирован, имеет безопасные `owned_paths`, требуемые болты
// RU: интегрированы, а у типа есть определение.
async function validate(root: string, bolt: PlannedBolt): Promise<void> {
  if (activeRun(await readRunState(root, bolt.intent), bolt.id) !== undefined) {
    throw new RunRefusedError(`bolt ${bolt.id} is already running`);
  }
  if (bolt.status !== "planned") {
    throw new RunRefusedError(
      `bolt ${bolt.id} has status ${bolt.status}; only a planned bolt can be started`,
    );
  }
  checkOwnedPaths(bolt.id, bolt.ownedPaths);
  const missing = await notIntegrated(root, bolt);
  if (missing.length > 0) {
    throw new RunRefusedError(
      `bolt ${bolt.id} requires bolts that are not integrated: ${missing.join(", ")}`,
    );
  }
  await boltTypeStages(root, bolt.type);
}

async function currentBranch(root: string, deps: RunDeps): Promise<string> {
  const run = deps.exec ?? defaultExec;
  const result = await run(["git", "rev-parse", "--abbrev-ref", "HEAD"], {
    cwd: root,
  });
  const branch = result.stdout.trim();
  if (result.status !== 0 || branch === "") {
    throw new RunRefusedError(
      `cannot read the branch of ${root}: git rev-parse exited ${String(result.status)}`,
    );
  }
  return branch;
}

// EN: Worktree and branch a start would create: the git provider path of `bolt/<id>`, or the root for `session`.
// RU: Worktree и ветка, которые создаст запуск: путь провайдера git для `bolt/<id>` или корень для `session`.
async function plannedPlace(
  root: string,
  bolt: string,
  backend: Backend,
  deps: RunDeps,
): Promise<{ worktree: string; branch: string }> {
  if (backend === "session") {
    return { worktree: root, branch: await currentBranch(root, deps) };
  }
  const config = await loadGitConfig(root);
  const branch = buildBoltBranchName(bolt, config);
  const base =
    config.worktree_root === null
      ? dirname(root)
      : resolve(root, config.worktree_root);
  return { worktree: gitWorktreePath(base, branch), branch };
}

interface Plan {
  readonly bolt: PlannedBolt;
  readonly selection: Selection;
  readonly client: string;
  readonly model: string;
  readonly effort: string | null;
  readonly notes: readonly string[];
  readonly binary: string;
  // EN: Orca agent of a client other than the subagent client: the worker starts in one step without the profile and
  // EN: the worker marker; `null` for the two-step launch with both.
  // RU: Агент Orca клиента, отличного от клиента субагентов: рабочий запускается в один шаг без профиля и маркера
  // RU: рабочего; `null` для двухшагового запуска с ними.
  readonly agent: string | null;
}

// EN: Note of a run whose launch carries no permission profile and no worker marker.
// RU: Примечание запуска, который не несет профиль разрешений и маркер рабочего.
export const PROFILE_NOT_ENFORCED_NOTE = "profile_enforced: false";

const profileEnforced = (plan: Plan): boolean =>
  !(plan.selection.backend === "orca" && plan.agent !== null);

function launchOf(
  plan: Plan,
  root: string,
  worktree: string,
): { launch: OrcaLaunch | AgentLaunch | null; spawn: SpawnSpec | null } {
  const files = runFiles(root, plan.bolt.id);
  if (plan.selection.backend === "orca" && plan.agent !== null) {
    return {
      launch: buildAgentLaunch({
        binary: plan.binary,
        agent: plan.agent,
        worktree,
        brief: files.brief,
        model: plan.model,
        effort: plan.effort,
      }),
      spawn: null,
    };
  }
  if (plan.selection.backend === "orca") {
    return {
      launch: buildOrcaLaunch({
        binary: plan.binary,
        bolt: plan.bolt.id,
        root,
        worktree,
        brief: files.brief,
        profile: files.profile,
        model: plan.model,
        effort: plan.effort,
      }),
      spawn: null,
    };
  }
  if (plan.selection.backend === "subagent") {
    return {
      launch: null,
      spawn: buildSpawnSpec({
        bolt: plan.bolt.id,
        worktree,
        brief: files.brief,
        model: plan.model,
        effort: plan.effort,
      }),
    };
  }
  return { launch: null, spawn: null };
}

function resultOf(
  plan: Plan,
  root: string,
  place: { worktree: string; branch: string },
  dryRun: boolean,
): Record<string, unknown> {
  const files = runFiles(root, plan.bolt.id);
  const { launch, spawn } = launchOf(plan, root, place.worktree);
  return {
    bolt: plan.bolt.id,
    intent: plan.bolt.intent,
    unit: plan.bolt.unit,
    type: plan.bolt.type,
    backend: plan.selection.backend,
    rule: plan.selection.rule,
    client: plan.client,
    model: plan.model,
    effort: plan.effort,
    worktree: place.worktree,
    branch: place.branch,
    brief: files.brief,
    permission_profile: profileEnforced(plan) ? files.profile : null,
    launch,
    spawn,
    notes: plan.notes,
    dry_run: dryRun,
  };
}

function textOf(result: Record<string, unknown>): string {
  const lines = [
    `bolt ${String(result["bolt"])}: backend ${String(result["backend"])} (rule ${String(result["rule"])}), model ${String(result["model"])}${typeof result["effort"] === "string" ? ` effort ${result["effort"]}` : ""}`,
    `worktree ${String(result["worktree"])} on ${String(result["branch"])}`,
    `brief ${String(result["brief"])}`,
    `permission profile ${String(result["permission_profile"])}`,
  ];
  const launch = result["launch"] as Partial<OrcaLaunch> | null;
  if (launch !== null) {
    if (launch.prepare !== undefined) {
      lines.push(`prepare: ${JSON.stringify(launch.prepare)}`);
    }
    if (launch.wait !== undefined) {
      lines.push(`wait: ${JSON.stringify(launch.wait)}`);
    }
    lines.push(`launch: ${JSON.stringify(launch.argv)}`);
  }
  const spawn = result["spawn"] as SpawnSpec | null;
  if (spawn !== null) {
    lines.push(`spawn: ${JSON.stringify(spawn)}`);
  }
  if (result["dry_run"] === true) {
    lines.push("dry run: nothing was created");
  }
  return lines.join("\n");
}

// EN: Ordinary assignment of the worker stage without routing and without the frozen assignment.
// RU: Обычное назначение стадии рабочего без маршрутизации и без замороженного назначения.
async function mainClientAssignment(
  root: string,
  bolt: string,
): Promise<Assignment> {
  const layers = loadLayers(root);
  const base = contextFor(layers, undefined);
  const loaded = await loadBolt(layers, base, bolt);
  return resolveStage(
    { ...base, bolt: loaded.models, frozen: null },
    WORKER_STAGE,
  );
}

// EN: Assignment of the worker stage through the routing step; during a cooldown a free assignment (also a frozen one)
// EN: gives way to the main client.
// RU: Назначение стадии рабочего через шаг маршрутизации; во время паузы бесплатное назначение (в том числе замороженное)
// RU: уступает основному клиенту.
async function workerAssignment(
  options: StartOptions,
  bolt: PlannedBolt,
): Promise<Assignment> {
  const { root } = options;
  if (options.route === false) {
    return mainClientAssignment(root, bolt.id);
  }
  const { assignment } = await routeForCommand({
    cwd: root,
    stage: WORKER_STAGE,
    bolt: bolt.id,
    client: undefined,
  });
  return assignment.client === FREE_CLIENT &&
    readCooldown(root, new Date()) !== null
    ? mainClientAssignment(root, bolt.id)
    : assignment;
}

async function makePlan(
  options: StartOptions,
  deps: RunDeps,
  bolt: PlannedBolt,
): Promise<Plan> {
  const { root, env } = options;
  const assignment = await workerAssignment(options, bolt);
  const intentSetting = await readIntentBackend(root, bolt.intent);
  const personal = await readPersonalExecutor(root);
  const config = await loadExecutionConfig(root);
  const platform = deps.platform ?? process.platform;
  const binary = resolveOrcaBinary(env, platform);
  const layers = loadLayers(root);
  const descriptor = effectiveProfile(
    contextFor(layers, assignment.client),
    assignment.client,
  );
  const nativeModel =
    nativeModelPattern(descriptor)?.test(assignment.model) === true;
  const probe = (): Promise<OrcaProbeResult> =>
    probeOrca({
      env,
      platform,
      cwd: root,
      ...(deps.exec === undefined ? {} : { exec: deps.exec }),
    });
  const selection = await selectBackend(
    {
      flag: options.backend,
      intentSetting,
      personal,
      projectSetting: config.backend,
      client: assignment.client,
      bolt: {
        id: bolt.id,
        type: bolt.type,
        avgComplexity: bolt.avgComplexity,
        storiesCount: bolt.stories.length,
      },
      orcaRequired: config.orca_required[bolt.id] ?? [],
      coordinatorMode: options.coordinatorMode,
      acceptCoordinatorPrompts: config.accept_coordinator_prompts,
      nativeModel,
    },
    probe,
  );
  const agent =
    assignment.client === SUBAGENT_CLIENT
      ? null
      : (descriptor.orca_agent ?? null);
  if (
    selection.backend === "orca" &&
    assignment.client !== SUBAGENT_CLIENT &&
    agent === null
  ) {
    throw new RunConfigError(
      `client ${assignment.client} names no orca_agent in the catalogue, so no Orca worker can be started for it`,
    );
  }
  checkLaunchValue("model", assignment.model);
  if (assignment.client_effort !== null) {
    checkLaunchValue("effort", assignment.client_effort);
  }
  return {
    bolt,
    selection,
    client: assignment.client,
    model: assignment.model,
    effort: assignment.client_effort,
    notes: [
      ...assignment.notes,
      ...(assignment.client === FREE_CLIENT ? [FREE_RUN_NOTE] : []),
      ...selection.notes,
      ...(selection.backend === "orca" && agent !== null
        ? [PROFILE_NOT_ENFORCED_NOTE]
        : []),
    ],
    binary,
    agent,
  };
}

interface GitPlace {
  readonly worktree: string;
  readonly branch: string;
}

// EN: Runs `aidlc-git bolt start` (`--isolated` unless the backend is `session`). Every failure names the class
// EN: `git failure` and the command: a non-zero exit keeps its exit code; a timeout, a spawn failure or an output
// EN: without the JSON result also names the planned branch and worktree, which the command may have created and which
// EN: are left in place.
// RU: Выполняет `aidlc-git bolt start` (`--isolated`, если бэкенд не `session`). Каждый сбой называет класс
// RU: `git failure` и команду: ненулевой код сохраняет свой код завершения; тайм-аут, сбой запуска процесса или вывод
// RU: без JSON-результата также называют планируемые ветку и worktree, которые команда могла создать и которые
// RU: остаются на месте.
async function gitStart(
  options: StartOptions,
  deps: RunDeps,
  backend: Backend,
  planned: GitPlace,
): Promise<GitPlace> {
  const run = deps.exec ?? defaultExec;
  const command = `aidlc-git bolt start ${options.bolt}`;
  const leftInPlace = `it may have created branch ${planned.branch} and worktree ${planned.worktree}, which are left in place: check them and remove them before the next start`;
  const argv = [
    process.execPath,
    GIT_ENTRY,
    "bolt",
    "start",
    options.bolt,
    ...(backend === "session" ? [] : ["--isolated"]),
    "--json",
  ];
  const result = await run(argv, {
    cwd: options.root,
    env: options.env,
    timeoutMs: GIT_STEP_TIMEOUT_MS,
  }).catch((error: unknown) => {
    throw new AidlcError(
      "run-git-step",
      `git failure: ${command} did not complete: ${formatError(error)}; ${leftInPlace}`,
      { cause: error, exitCode: exitCodeOf(error) },
    );
  });
  const status = result.status ?? 1;
  if (status !== 0) {
    const line =
      result.stderr
        .split("\n")
        .map((text) => text.trim())
        .find((text) => text !== "") ?? "";
    throw new AidlcError(
      "run-git-step",
      `git failure: ${command} exited ${String(status)}${line === "" ? "" : `: ${line}`}`,
      { exitCode: status },
    );
  }
  const json = result.stdout
    .trim()
    .split("\n")
    .filter((text) => text.startsWith("{"))
    .at(-1);
  let parsed: unknown;
  try {
    parsed = JSON.parse(json ?? "");
  } catch (error) {
    throw new RunConfigError(
      `git failure: ${command} exited 0 but printed no JSON result; ${leftInPlace}`,
      { cause: error },
    );
  }
  const inner = (
    parsed as { result?: { worktree?: unknown; branch?: unknown } }
  ).result;
  if (typeof inner?.worktree !== "string" || typeof inner.branch !== "string") {
    throw new RunConfigError(
      `git failure: ${command} exited 0 but printed no worktree and branch; ${leftInPlace}`,
    );
  }
  return { worktree: inner.worktree, branch: inner.branch };
}

// EN: Removes the brief, the profile and the run directory when it is empty afterwards.
// RU: Удаляет задание, профиль и каталог запуска, если он после этого пуст.
async function removeRunFiles(root: string, bolt: string): Promise<void> {
  const files = runFiles(root, bolt);
  await rm(files.brief, { force: true });
  await rm(files.profile, { force: true });
  await rmdir(files.dir).catch(() => undefined);
}

// EN: Writes the brief and, when the launch enforces it, the permission profile of a run for `worktree`.
// RU: Записывает задание и, если запуск его применяет, профиль разрешений запуска для `worktree`.
async function writeRunFiles(
  options: StartOptions,
  deps: RunDeps,
  plan: Plan,
  bolt: PlannedBolt,
  worktree: string,
): Promise<void> {
  const files = runFiles(options.root, bolt.id);
  const contents = await runFilesFor(options, deps, plan, bolt, worktree);
  await mkdir(files.dir, { recursive: true });
  await writeFile(files.brief, contents.brief);
  if (contents.profile !== null) {
    await writeFile(
      files.profile,
      `${JSON.stringify(contents.profile, null, 2)}\n`,
    );
  }
}

const isoSeconds = (): string =>
  new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

/**
 * EN: Runs the start of a bolt and returns the `result`: validation (exit 3 for an unknown, running or not planned
 * EN: bolt, unsafe `owned_paths`, required bolts that are not integrated), the admission by the scheduler (exit 3 with
 * EN: its message for the limits, the free memory, overlapping `owned_paths` and unmet dependencies), the model of
 * EN: `construction.worker`, the backend of the decision table with one Orca probe; without `--dry-run` the run is
 * EN: recorded `starting` with the limits snapshot, then `aidlc-git bolt start`, `npm ci` in an isolated worktree with
 * EN: a `package-lock.json` (a failure is exit 3 naming `npm ci`), the brief and the profile follow, and
 * EN: `--handle` sets the worker handle (the run is then `running`). The admission is repeated on the state read under
 * EN: the run-state lock and the run is recorded in the same critical section. A failure after the run was recorded
 * EN: rolls back the brief, the profile and the run; the original error is thrown and a failing rollback is appended to
 * EN: its message. `--resume` continues the recorded run instead (see `runResume`).
 * RU: Выполняет запуск болта и возвращает `result`: проверка (код 3 для неизвестного, выполняющегося или не
 * RU: запланированного болта, небезопасных `owned_paths`, неинтегрированных требуемых болтов), допуск планировщиком
 * RU: (код 3 с его сообщением для лимитов, свободной памяти, пересекающихся `owned_paths` и невыполненных зависимостей),
 * RU: модель `construction.worker`, бэкенд по таблице решений с одной проверкой Orca; без `--dry-run` запуск
 * RU: записывается как `starting` со снимком лимитов, затем идут `aidlc-git bolt start`, `npm ci` в изолированном
 * RU: worktree с `package-lock.json` (сбой - код 3 с именем `npm ci`), задание и профиль, а `--handle`
 * RU: задает handle рабочего (запуск становится `running`). Допуск повторяется над состоянием, прочитанным под
 * RU: блокировкой состояния запусков, и запуск записывается в той же критической секции. Сбой после записи запуска
 * RU: откатывает задание, профиль и запуск; бросается исходная ошибка, а сбой отката дописывается к ее сообщению.
 * RU: `--resume` вместо этого продолжает записанный запуск (см. `runResume`).
 */
export async function runStart(
  options: StartOptions,
  deps: RunDeps,
): Promise<CommandOutcome> {
  const { root } = options;
  assertIdentifier(options.bolt, "bolt id");
  if (options.handle !== null && !isValidHandle(options.handle)) {
    throw new UsageError(
      `invalid --handle ${JSON.stringify(options.handle)}: a handle starts with a letter or a digit`,
    );
  }
  const bolt = await readPlannedBolt(root, options.bolt);
  if (options.resume) {
    return runResume(options, deps, bolt);
  }
  await validate(root, bolt);
  // EN: Preliminary admission: a refused bolt stops before the backend probe; a dry run reports this decision.
  // RU: Предварительный допуск: отклоненный болт останавливается до проверки бэкенда; пробный запуск сообщает это решение.
  await admitRun({ root, intent: bolt.intent, bolt: bolt.id }, deps.scheduler);
  const plan = await makePlan(options, deps, bolt);
  const backend = plan.selection.backend;
  const planned = await plannedPlace(root, bolt.id, backend, deps);
  if (options.dryRun) {
    const result = resultOf(plan, root, planned, true);
    return { result: { result }, text: textOf(result) };
  }
  const started = (deps.now ?? isoSeconds)();
  const clock = { now: (): Date => new Date(started) };
  // EN: The admission above is preliminary; the deciding one runs again on the state read under the run-state lock and
  // EN: the run is appended in the same critical section, so concurrent starts never exceed a limit.
  // RU: Допуск выше предварительный; решающий выполняется повторно над состоянием, прочитанным под блокировкой
  // RU: состояния запусков, и запуск добавляется в той же критической секции, поэтому одновременные запуски никогда не
  // RU: превышают лимит.
  await recordRun(
    root,
    bolt.intent,
    async (state) => {
      const admitted = await admitRun(
        { root, intent: bolt.intent, bolt: bolt.id },
        deps.scheduler,
        state,
      );
      return {
        bolt: bolt.id,
        backend,
        rule: plan.selection.rule,
        model: plan.model,
        effort: plan.effort,
        worktree: planned.worktree,
        branch: planned.branch,
        limits: admitted.limits,
        notes: [...admitted.notes, ...plan.notes],
      };
    },
    clock,
  );
  let created: GitPlace | null = null;
  try {
    // EN: Brief and profile are computed for the planned worktree before anything is created, so a configuration
    // EN: error stops the start before the git step.
    // RU: Задание и профиль вычисляются для планируемого worktree до создания чего-либо, поэтому ошибка конфигурации
    // RU: останавливает запуск до шага git.
    await runFilesFor(options, deps, plan, bolt, planned.worktree);
    const place = await gitStart(options, deps, backend, planned);
    created = place;
    // EN: An isolated worktree starts at the tip of the topic branch without installed dependencies; they are
    // EN: installed before the brief and the profile are written, so a failed install leaves no run files.
    // RU: Изолированный worktree начинается с вершины ветки topic без установленных зависимостей; они ставятся до
    // RU: записи задания и профиля, поэтому неудачная установка не оставляет файлов запуска.
    if (backend !== "session") {
      await installDependencies(place.worktree, deps.exec ?? defaultExec);
    }
    await writeRunFiles(options, deps, plan, bolt, place.worktree);
    const result = resultOf(plan, root, place, false);
    if (
      place.worktree !== planned.worktree ||
      place.branch !== planned.branch
    ) {
      await setPlace(root, bolt.intent, bolt.id, place, clock);
    }
    if (options.handle !== null) {
      await setHandle(root, bolt.intent, bolt.id, options.handle, clock);
    }
    return { result: { result }, text: textOf(result) };
  } catch (error) {
    const failedRollback = await rollBack(root, bolt, started);
    if (created === null) {
      if (failedRollback === null) {
        throw error;
      }
      throw new AidlcError(
        error instanceof AidlcError ? error.code : "run-start",
        `${formatError(error)}; ${failedRollback}`,
        { cause: error, exitCode: exitCodeOf(error) },
      );
    }
    throw new AidlcError(
      "run-after-git-step",
      `start of bolt ${bolt.id} failed after aidlc-git created branch ${created.branch} and worktree ${created.worktree}: ${formatError(error)}; ${failedRollback ?? "the brief, the profile and the run entry were rolled back"}; remove the branch and the worktree before the next start`,
      { cause: error, exitCode: exitCodeOf(error) },
    );
  }
}

// EN: Rolls back the brief, the profile and the starting run entry of a failed start. Resolves with `null` when the
// EN: rollback succeeded, else with the text of the failed rollback step, which the caller appends to the original
// EN: error instead of replacing it.
// RU: Откатывает задание, профиль и запись запуска `starting` неудавшегося запуска. Разрешается `null`, если откат
// RU: удался, иначе текстом сбойного шага отката, который вызывающий дописывает к исходной ошибке, а не заменяет ее.
async function rollBack(
  root: string,
  bolt: PlannedBolt,
  started: string,
): Promise<string | null> {
  const failures: string[] = [];
  await removeRunFiles(root, bolt.id).catch((error: unknown) => {
    failures.push(
      `the brief and the profile in ${runFiles(root, bolt.id).dir} were not removed: ${formatError(error)}`,
    );
  });
  await removeStartingRun(root, bolt.intent, bolt.id, started).catch(
    (error: unknown) => {
      failures.push(
        `the starting run entry of bolt ${bolt.id} was not removed from memory-bank/intents/${bolt.intent}/run-state.json: ${formatError(error)}`,
      );
    },
  );
  return failures.length === 0
    ? null
    : `the rollback failed: ${failures.join("; ")}`;
}

// EN: The worktrees registered in `git worktree list` of `root`, as resolved paths.
// RU: Worktree, зарегистрированные в `git worktree list` для `root`, в виде нормализованных путей.
async function registeredWorktrees(
  root: string,
  ports: SchedulerPorts,
): Promise<ReadonlySet<string>> {
  return new Set(
    (await ports.git.worktreeList(root)).map((entry) => resolve(entry.path)),
  );
}

/**
 * EN: `aidlc-run start <bolt> --resume`: continues the latest run of the bolt in its recorded worktree and branch with
 * EN: `resumeRun` (the previous open run is closed as failed). Refuses (exit 3) a bolt without a run, an integrated
 * EN: bolt and a recorded worktree that is not registered in `git worktree list`. No admission, no new worktree and no
 * EN: `aidlc-git bolt start`; an isolated worktree without a finished install (no install marker, also when an
 * EN: interrupted `npm ci` left part of `node_modules`) gets `npm ci` (a worktree whose install finished gets no new
 * EN: install) and the brief and the profile are rewritten for the recorded worktree.
 * RU: `aidlc-run start <bolt> --resume`: продолжает последний запуск болта в записанных worktree и ветке через
 * RU: `resumeRun` (предыдущий открытый запуск закрывается как failed). Отказ (код 3) для болта без запуска,
 * RU: интегрированного болта и записанного worktree, не зарегистрированного в `git worktree list`. Без допуска, нового
 * RU: worktree и `aidlc-git bolt start`; изолированный worktree без завершенной установки (нет маркера установки, в том
 * RU: числе когда прерванный `npm ci` оставил часть `node_modules`) получает `npm ci` (worktree с завершенной установкой
 * RU: новой установки не получает), а задание и профиль переписываются для записанного worktree.
 */
export async function runResume(
  options: StartOptions,
  deps: RunDeps,
  bolt: PlannedBolt,
): Promise<CommandOutcome> {
  const { root } = options;
  const ports = resolvePorts(deps.scheduler);
  const runs = (await readRunState(root, bolt.intent)).runs.filter(
    (run) => run.bolt === bolt.id,
  );
  const last = runs.at(-1);
  if (last === undefined) {
    throw new RunRefusedError(`bolt ${bolt.id} has no run to resume`);
  }
  if (last.status === "integrated") {
    throw new RunRefusedError(
      `bolt ${bolt.id} is integrated; there is nothing to resume`,
    );
  }
  const registered = await registeredWorktrees(root, ports);
  if (last.worktree === null || !registered.has(resolve(last.worktree))) {
    throw new RunRefusedError(
      `missing worktree: cannot resume bolt ${bolt.id}: worktree ${last.worktree ?? "(none recorded)"} is not registered in git worktree list of ${root}`,
    );
  }
  const place = { worktree: last.worktree, branch: last.branch ?? "" };
  const plan = await makePlan(options, deps, bolt);
  if (options.dryRun) {
    const result = resultOf(plan, root, place, true);
    return { result: { result }, text: textOf(result) };
  }
  // EN: Brief and profile are computed first, so a configuration error leaves the run state as it is.
  // RU: Задание и профиль вычисляются первыми, поэтому ошибка конфигурации оставляет состояние запусков как есть.
  await runFilesFor(options, deps, plan, bolt, place.worktree);
  // EN: The recorded worktree of an isolated run lost its dependencies, or the start stopped before they were
  // EN: installed: install them before the run state changes; a session run works in the root and installs nothing.
  // RU: Записанный worktree изолированного запуска лишился зависимостей или запуск остановился до их установки: они
  // RU: ставятся до изменения состояния запусков; запуск session работает в корне и ничего не устанавливает.
  if (
    resolve(place.worktree) !== resolve(root) &&
    !dependenciesInstalled(place.worktree)
  ) {
    await installDependencies(place.worktree, deps.exec ?? defaultExec);
  }
  const started = (deps.now ?? isoSeconds)();
  const clock = { now: (): Date => new Date(started) };
  await resumeRun(
    root,
    bolt.intent,
    bolt.id,
    {
      backend: plan.selection.backend,
      rule: plan.selection.rule,
      model: plan.model,
      effort: plan.effort,
      limits: (await loadExecutionLimits(root)).limits,
      notes: [...plan.notes, ...(options.extraNotes ?? [])],
    },
    {
      ...clock,
      pathExists: async (path) =>
        (await registeredWorktrees(root, ports)).has(resolve(path)) &&
        (await ports.pathExists(path)),
    },
  );
  try {
    await writeRunFiles(options, deps, plan, bolt, place.worktree);
    const result = resultOf(plan, root, place, false);
    if (options.handle !== null) {
      await setHandle(root, bolt.intent, bolt.id, options.handle, clock);
    }
    return { result: { result }, text: textOf(result) };
  } catch (error) {
    await markFinished(root, bolt.intent, bolt.id, "failed", clock);
    throw error;
  }
}

// EN: Brief text and permission profile of a run for a worktree; no profile for a launch that does not enforce it.
// RU: Текст задания и профиль разрешений запуска для worktree; без профиля для запуска, который его не применяет.
async function runFilesFor(
  options: StartOptions,
  deps: RunDeps,
  plan: Plan,
  bolt: PlannedBolt,
  worktree: string,
): Promise<{ brief: string; profile: PermissionProfile | null }> {
  const { root } = options;
  const backend = plan.selection.backend;
  const enforced = profileEnforced(plan);
  const brief = await renderBrief({
    root,
    bolt: bolt.id,
    intent: bolt.intent,
    unit: bolt.unit,
    type: bolt.type,
    stories: bolt.stories,
    worktree,
    backend,
    profileEnforced: enforced,
    ...(options.partial === true ? { partial: true } : {}),
  });
  if (!enforced) {
    return { brief, profile: null };
  }
  const platform = deps.platform ?? process.platform;
  const profile = await buildPermissionProfile({
    root,
    bolt: bolt.id,
    intent: bolt.intent,
    unit: bolt.unit,
    type: bolt.type,
    worktree,
    ownedPaths: bolt.ownedPaths,
    ...(backend === "orca"
      ? {
          orcaBinaries: [
            ...new Set([
              plan.binary,
              resolveOrcaBinary(
                { ...options.env, ORCA_TERMINAL_HANDLE: "worker-terminal" },
                platform,
              ),
            ]),
          ],
        }
      : {}),
  });
  return { brief, profile };
}
