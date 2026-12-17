// EN: Command specification of `aidlc-run`.
// RU: Описание команд `aidlc-run`.
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  refuseWorkerCommand,
  runAutonomyCommand,
  runDecideAllowedCommand,
} from "../autonomy/commands.js";
import {
  runCli,
  type CliIo,
  type CliSpec,
  type CommandContext,
  type CommandOutcome,
  type CommandSpec,
} from "../shared/cli.js";
import { AidlcError, UsageError } from "../shared/errors.js";
import { runFallback } from "./fallback.js";
import { finishOutcome, finishRun, parseOutcome } from "./finish.js";
import {
  QUESTION_COMMANDS,
  runQuestionsCommand,
} from "./questions/commands.js";
import {
  SCHEDULER_COMMANDS,
  runSchedulerCommand,
} from "./scheduler/commands.js";
import { runMcpCommand } from "./mcp/grant.js";
import { runPreparedLaunch, runStart } from "./start.js";
import { statusCommand } from "./status.js";
import { BACKENDS, type Backend, type Env, type RunDeps } from "./types.js";

interface RawResult {
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}

// EN: A command whose arguments go to its handler unparsed (the handler parses them itself).
// RU: Команда, аргументы которой передаются обработчику без разбора (обработчик разбирает их сам).
interface RawCommand {
  readonly name: string;
  readonly summary: string;
  readonly run: (
    args: string[],
    root: string,
    env: Env,
    deps: RunDeps,
    cwd: string,
  ) => Promise<RawResult>;
}

const isoNow = (deps: RunDeps): (() => string) =>
  deps.now ??
  ((): string => new Date().toISOString().replace(/\.\d{3}Z$/, "Z"));

const seamContext = (
  root: string,
  deps: RunDeps,
): { root: string; now: () => Date } => {
  const now = isoNow(deps);
  return { root, now: () => new Date(now()) };
};

// EN: The autonomy commands receive the root, the clock and the environment of the call.
// RU: Команды автономности получают корень, часы и окружение вызова.
const autonomyIo = (
  root: string,
  env: Env,
  deps: RunDeps,
): { root: string; now: () => string; env: Env } => ({
  root,
  now: isoNow(deps),
  env,
});

const RAW_COMMANDS: readonly RawCommand[] = [
  ...QUESTION_COMMANDS.map((name): RawCommand => ({
    name,
    summary: `Question routing to the coordinator (${name})`,
    run: (args, root, env, deps, cwd) =>
      runQuestionsCommand([name, ...args], {
        ...seamContext(root, deps),
        env,
        cwd,
      }),
  })),
  {
    name: "autonomy",
    summary:
      "Read (get) or set (set) the autonomy level of the project or an intent",
    run: (args, root, env, deps) => {
      const io = autonomyIo(root, env, deps);
      return runAutonomyCommand(args, io);
    },
  },
  {
    name: "mcp",
    summary:
      "Allow one denied MCP call (mcp grant --tool <name>), a human command",
    run: (args, root, env, deps) =>
      Promise.resolve(runMcpCommand(args, { root, now: isoNow(deps), env })),
  },
  {
    name: "decide-allowed",
    summary: "Decide who may take a decision at the current autonomy level",
    run: (args, root, env, deps) => {
      const io = autonomyIo(root, env, deps);
      return runDecideAllowedCommand(args, io);
    },
  },
  ...SCHEDULER_COMMANDS.map((name): RawCommand => ({
    name,
    summary: `Bolt scheduling (${name})`,
    run: (args, root, _env, deps) =>
      runSchedulerCommand([name, ...args], {
        ...seamContext(root, deps),
        ...(deps.scheduler === undefined ? {} : { ports: deps.scheduler }),
      }),
  })),
];

/**
 * EN: The repository root of `cwd`: the nearest ancestor (inclusive) with a `.git` entry, else `cwd`.
 * RU: Корень репозитория для `cwd`: ближайший предок (включительно) с записью `.git`, иначе `cwd`.
 */
export function repositoryRoot(cwd: string): string {
  let current = cwd;
  for (;;) {
    if (existsSync(join(current, ".git"))) {
      return current;
    }
    const parent = dirname(current);
    if (parent === current) {
      return cwd;
    }
    current = parent;
  }
}

async function runRaw(
  command: RawCommand,
  args: string[],
  io: CliIo,
  deps: RunDeps,
): Promise<RawResult> {
  const path =
    command.name === "autonomy" && args[0] !== undefined
      ? `${command.name} ${args[0]}`
      : command.name;
  const refused = refuseWorkerCommand(path, io.env);
  if (refused !== null) {
    return refused;
  }
  return command.run(args, repositoryRoot(io.cwd), io.env, deps, io.cwd);
}

// EN: Command spec of a raw command for the help and for argument lists without options.
// RU: Описание сырой команды для справки и для списков аргументов без опций.
function rawSpec(command: RawCommand, deps: RunDeps): CommandSpec {
  return {
    name: command.name,
    summary: command.summary,
    positionals: [
      { name: "args", description: "Arguments of the command", variadic: true },
    ],
    run: async (context: CommandContext): Promise<CommandOutcome> => {
      const result = await runRaw(
        command,
        [...context.positionals],
        {
          stdout: () => undefined,
          stderr: () => undefined,
          env: context.env,
          cwd: context.cwd,
        },
        deps,
      );
      if (result.exitCode !== 0) {
        throw new AidlcError(
          "run-command",
          result.stderr.trim().replace(/^error: /, ""),
          { exitCode: result.exitCode },
        );
      }
      return { text: result.stdout };
    },
  };
}

/**
 * EN: Coordinator root of `aidlc-run finish`: `AIDLC_COORDINATOR_ROOT` when set and non-empty, else the repository root
 * EN: of the working directory. A call under the worker role is refused by `finishRun` before anything is read or
 * EN: written.
 * RU: Корень координатора для `aidlc-run finish`: `AIDLC_COORDINATOR_ROOT`, если задан и непуст, иначе корень
 * RU: репозитория рабочего каталога. Вызов под ролью рабочего отклоняет `finishRun` до любого чтения или записи.
 */
function finishRoot(env: Env, cwd: string): string {
  const coordinator = env["AIDLC_COORDINATOR_ROOT"];
  return coordinator !== undefined && coordinator !== ""
    ? coordinator
    : repositoryRoot(cwd);
}

function startSpec(deps: RunDeps): CommandSpec {
  return {
    name: "start",
    summary:
      "Start a planned bolt: select the backend, create the worktree, write the brief and the permission profile, print the launch",
    positionals: [
      { name: "bolt-id", description: "Planned bolt", required: true },
    ],
    options: {
      backend: {
        type: "string",
        valueName: BACKENDS.join("|"),
        choices: BACKENDS,
        description: "Backend; the decision table selects it when absent",
      },
      "dry-run": {
        type: "boolean",
        description: "Print the result without creating anything",
      },
      resume: {
        type: "boolean",
        description:
          "Continue the recorded run of the bolt in its registered worktree (no new worktree, no admission)",
      },
      handle: {
        type: "string",
        valueName: "id",
        description:
          "Orca dispatch id or subagent agent id of the worker; sets the run running",
      },
      "coordinator-mode": {
        type: "string",
        valueName: "mode",
        description:
          "Permission mode of the coordinator session (acceptEdits and auto make subagent unavailable)",
      },
    },
    run: (context) =>
      runStart(
        {
          root: repositoryRoot(context.cwd),
          env: context.env,
          bolt: context.positionals[0] ?? "",
          backend: (context.getString("backend") ?? null) as Backend | null,
          coordinatorMode: context.getString("coordinator-mode") ?? null,
          dryRun: context.getFlag("dry-run"),
          resume: context.getFlag("resume"),
          handle: context.getString("handle") ?? null,
        },
        deps,
      ),
  };
}

function finishSpec(deps: RunDeps): CommandSpec {
  return {
    name: "finish",
    summary:
      "End the run of a bolt (coordinator only): append one run record with the backend and the rule, require the bolt record completed and committed by the worker, integrate the bolt, commit the coordinator events",
    positionals: [
      { name: "bolt-id", description: "Started bolt", required: true },
    ],
    options: {
      outcome: {
        type: "string",
        required: true,
        valueName: "completed|failed",
        description: "Outcome of the run",
      },
      "orca-dispatch": {
        type: "string",
        valueName: "id",
        description: "Orca dispatch whose worker usage is read",
      },
      "observed-model": {
        type: "string",
        valueName: "model",
        description: "Model reported by the worker",
      },
    },
    run: async (context) => {
      const outcome = parseOutcome(context.requireString("outcome"));
      const bolt = context.positionals[0] ?? "";
      const root = finishRoot(context.env, context.cwd);
      const finished = await finishRun(
        {
          root,
          env: context.env,
          bolt,
          outcome,
          orcaDispatch: context.getString("orca-dispatch") ?? null,
          observedModel: context.getString("observed-model") ?? null,
        },
        deps,
      );
      return finishOutcome(root, finished);
    },
  };
}

function fallbackSpec(deps: RunDeps): CommandSpec {
  return {
    name: "fallback",
    summary:
      "After a free-client worker ended (coordinator only): on a limit or availability error record the attempt, block free routing and relaunch the bolt once on the main client in the same worktree",
    positionals: [
      { name: "bolt-id", description: "Started bolt", required: true },
    ],
    options: {
      "end-state": {
        type: "string",
        valueName: "failed|completed",
        choices: ["failed", "completed"],
        description: "How the worker ended (default failed)",
      },
      "output-file": {
        type: "string",
        valueName: "path",
        description: "File with the last output of the worker",
      },
      "orca-dispatch": {
        type: "string",
        valueName: "id",
        description: "Orca dispatch whose output is read with worker-read",
      },
    },
    run: (context) =>
      runFallback(
        {
          root: finishRoot(context.env, context.cwd),
          env: context.env,
          bolt: context.positionals[0] ?? "",
          endState:
            context.getString("end-state") === "completed"
              ? "completed"
              : "failed",
          outputFile: context.getString("output-file") ?? null,
          orcaDispatch: context.getString("orca-dispatch") ?? null,
        },
        deps,
      ),
  };
}

/**
 * EN: The command tree of `aidlc-run`: `start`, `launch`, `finish`, the question commands, `autonomy`, `decide-allowed` and the
 * EN: scheduler commands.
 * RU: Дерево команд `aidlc-run`: `start`, `launch`, `finish`, команды вопросов, `autonomy`, `decide-allowed` и команды
 * RU: планировщика.
 */
export function createRunCli(deps: RunDeps = {}): CliSpec {
  return {
    name: "aidlc-run",
    summary:
      "Bolt runner: start a bolt on a worker, end its run, route questions and autonomy decisions",
    resultSchema: "aidlc-run-result/v1",
    commands: [
      statusCommand,
      startSpec(deps),
      {
        name: "launch",
        summary:
          "Dispatch a prepared two-step Orca run after terminal readiness",
        positionals: [
          { name: "bolt-id", description: "Prepared bolt", required: true },
        ],
        run: (context) =>
          runPreparedLaunch(
            {
              root: repositoryRoot(context.cwd),
              env: context.env,
              bolt: context.positionals[0] ?? "",
            },
            deps,
          ),
      },
      finishSpec(deps),
      fallbackSpec(deps),
      ...RAW_COMMANDS.map((command) => rawSpec(command, deps)),
    ],
  };
}

function defaultIo(): CliIo {
  return {
    stdout: (text) => {
      process.stdout.write(text);
    },
    stderr: (text) => {
      process.stderr.write(text);
    },
    env: process.env,
    cwd: process.cwd(),
  };
}

/**
 * EN: Runs one command line of `aidlc-run` and returns the exit code. A raw command (questions, autonomy,
 * EN: decide-allowed, scheduler) gets its arguments unparsed; `--help` and the other commands go through the command
 * EN: tree.
 * RU: Выполняет одну командную строку `aidlc-run` и возвращает код завершения. Сырая команда (вопросы, автономность,
 * RU: decide-allowed, планировщик) получает аргументы без разбора; `--help` и прочие команды идут через дерево команд.
 */
export async function runRunCli(
  argv: readonly string[],
  io: CliIo = defaultIo(),
  deps: RunDeps = {},
): Promise<number> {
  const [name, ...args] = argv;
  const raw = RAW_COMMANDS.find((command) => command.name === name);
  if (raw !== undefined && !args.includes("--help") && !args.includes("-h")) {
    try {
      const result = await runRaw(raw, args, io, deps);
      io.stdout(result.stdout);
      io.stderr(result.stderr);
      return result.exitCode;
    } catch (error) {
      if (error instanceof UsageError || error instanceof AidlcError) {
        io.stderr(`error: ${error.message}\n`);
        return error.exitCode;
      }
      io.stderr(
        `internal error: ${error instanceof Error ? error.message : String(error)}\n`,
      );
      return 1;
    }
  }
  return runCli(createRunCli(deps), argv, io);
}
