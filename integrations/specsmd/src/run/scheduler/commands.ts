// EN: Handlers of `aidlc-run plan|next|state|cleanup` (`--intent`, `--json`, `--bolt`, `--set-handle`), registered by the
// EN: runner. With `--json` stdout is `{"result": ...}` with sorted keys; a failure prints
// EN: `{"error": {"exit_code": n, "message": "..."}}`. Exit codes: 0 ok, 2 usage, 3 refusal (cycle, missing bolt, kept
// EN: cleanup items), 5 configuration or corrupted state.
// RU: Обработчики `aidlc-run plan|next|state|cleanup` (`--intent`, `--json`, `--bolt`, `--set-handle`), регистрируемые
// RU: исполнителем. С `--json` stdout - `{"result": ...}` с отсортированными ключами; при сбое печатается
// RU: `{"error": {"exit_code": n, "message": "..."}}`. Коды: 0 успех, 2 использование, 3 отказ (цикл, отсутствующий
// RU: болт, сохраненные элементы очистки), 5 конфигурация или поврежденное состояние.
import { parseArgs } from "node:util";
import { AidlcError } from "../../shared/errors.js";
import { EXIT_USAGE } from "../../shared/exit-codes.js";
import { cleanupIntent } from "./cleanup.js";
import { buildPlan, IDENTIFIER, readIntentBolts } from "./dag.js";
import { EXIT_REFUSED } from "./errors.js";
import { loadExecutionLimits } from "./limits.js";
import { computeNext } from "./next.js";
import { resolvePorts, type SchedulerPorts } from "./ports.js";
import { classifyRuns, readRunState, setHandle } from "./state.js";
import type { BoltNode } from "./types.js";

/**
 * EN: Context of a command: the repository root, the clock and the ports (test seam).
 * RU: Контекст команды: корень репозитория, часы и порты (точка подмены в тестах).
 */
export interface SchedulerContext {
  readonly root: string;
  readonly now?: () => Date;
  readonly ports?: Partial<SchedulerPorts>;
}

/**
 * EN: Output of a command.
 * RU: Вывод команды.
 */
export interface SchedulerCommandResult {
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}

const SUBCOMMANDS = ["plan", "next", "state", "cleanup"] as const;

/**
 * EN: Commands this module answers, in help order.
 * RU: Команды, на которые отвечает этот модуль, в порядке справки.
 */
export const SCHEDULER_COMMANDS = SUBCOMMANDS;
type Subcommand = (typeof SUBCOMMANDS)[number];

// EN: JSON with the keys of every object in sorted order, so equal results print equal bytes.
// RU: JSON с ключами каждого объекта в отсортированном порядке, поэтому равные результаты печатаются одинаковыми байтами.
function stableJson(value: unknown, indent?: number): string {
  const sorted = (item: unknown): unknown => {
    if (Array.isArray(item)) {
      return item.map(sorted);
    }
    if (typeof item === "object" && item !== null) {
      return Object.fromEntries(
        Object.entries(item)
          .filter(([, entry]) => entry !== undefined)
          .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
          .map(([key, entry]) => [key, sorted(entry)]),
      );
    }
    return item;
  };
  return JSON.stringify(sorted(value), null, indent);
}

interface Parsed {
  readonly command: Subcommand;
  readonly intent: string;
  readonly json: boolean;
  readonly bolt: string | undefined;
  readonly setHandle: string | undefined;
}

class UsageProblem extends Error {}

function parse(argv: readonly string[]): Parsed {
  const [command, ...rest] = argv;
  if (command === undefined || !SUBCOMMANDS.includes(command as Subcommand)) {
    throw new UsageProblem(
      `unknown subcommand ${JSON.stringify(command ?? "")}; expected one of ${SUBCOMMANDS.join(", ")}`,
    );
  }
  let values: ReturnType<typeof parseArgs>["values"];
  try {
    ({ values } = parseArgs({
      args: [...rest],
      options: {
        intent: { type: "string" },
        json: { type: "boolean" },
        bolt: { type: "string" },
        "set-handle": { type: "string" },
      },
      strict: true,
      allowPositionals: false,
    }));
  } catch (error) {
    throw new UsageProblem(
      error instanceof Error ? error.message : "invalid options",
      {
        cause: error,
      },
    );
  }
  const intent = values["intent"];
  if (typeof intent !== "string" || !IDENTIFIER.test(intent)) {
    throw new UsageProblem(
      "--intent <intent-id> is required and must be a kebab-case identifier",
    );
  }
  const bolt = values["bolt"];
  const handle = values["set-handle"];
  if (typeof bolt === "string" && !IDENTIFIER.test(bolt)) {
    throw new UsageProblem("--bolt must be a kebab-case bolt id");
  }
  const allowed: Record<Subcommand, { bolt: boolean; handle: boolean }> = {
    plan: { bolt: false, handle: false },
    next: { bolt: false, handle: false },
    state: { bolt: typeof handle === "string", handle: true },
    cleanup: { bolt: true, handle: false },
  };
  const rule = allowed[command as Subcommand];
  if (bolt !== undefined && !rule.bolt) {
    throw new UsageProblem(`--bolt is not valid for ${command} here`);
  }
  if (handle !== undefined && !rule.handle) {
    throw new UsageProblem(`--set-handle is not valid for ${command}`);
  }
  if (handle !== undefined && bolt === undefined) {
    throw new UsageProblem("--set-handle requires --bolt");
  }
  return {
    command: command as Subcommand,
    intent,
    json: values["json"] === true,
    bolt: typeof bolt === "string" ? bolt : undefined,
    setHandle: typeof handle === "string" ? handle : undefined,
  };
}

// EN: Integration of the bolts of the intent and of the required bolts of other intents, from the integration port.
// RU: Интеграция болтов интента и требуемых болтов других интентов по порту проверки интеграции.
export async function integratedSet(
  root: string,
  intent: string,
  nodes: readonly BoltNode[],
  ports: SchedulerPorts,
  includeRequired: boolean,
): Promise<Set<string>> {
  const ids = new Set(nodes.map((node) => node.id));
  if (includeRequired) {
    for (const node of nodes) {
      node.requires.forEach((id) => ids.add(id));
    }
  }
  const checked = await Promise.all(
    [...ids].map(
      async (id) => [id, await ports.isIntegrated(root, intent, id)] as const,
    ),
  );
  return new Set(checked.filter(([, done]) => done).map(([id]) => id));
}

async function execute(
  parsed: Parsed,
  ctx: SchedulerContext,
): Promise<{ exitCode: number; result: unknown }> {
  const { root } = ctx;
  const { intent } = parsed;
  const ports = resolvePorts(ctx.ports);
  const clock = ctx.now === undefined ? {} : { now: ctx.now };

  if (parsed.command === "cleanup") {
    const result = await cleanupIntent(
      { root, ports, ...clock },
      parsed.bolt === undefined ? { intent } : { intent, bolt: parsed.bolt },
    );
    return {
      exitCode: result.kept.length > 0 ? EXIT_REFUSED : 0,
      result,
    };
  }
  if (parsed.command === "state" && parsed.setHandle !== undefined) {
    const recorded = await setHandle(
      root,
      intent,
      parsed.bolt ?? "",
      parsed.setHandle,
      clock,
    );
    return { exitCode: 0, result: recorded };
  }

  const nodes = await readIntentBolts(root, intent);
  // EN: A cycle is refused before any integration check. RU: Цикл отклоняется до любых проверок интеграции.
  buildPlan(nodes, new Set());
  if (parsed.command === "plan") {
    const integrated = await integratedSet(root, intent, nodes, ports, false);
    return { exitCode: 0, result: buildPlan(nodes, integrated) };
  }

  const limits = await loadExecutionLimits(root);
  const state = await readRunState(root, intent);
  const integrated = await integratedSet(root, intent, nodes, ports, true);
  const memAvailableMb =
    limits.limits.min_free_memory_mb > 0
      ? await ports.memAvailableMb()
      : undefined;
  const next = computeNext({
    nodes,
    integrated,
    state,
    limits,
    memAvailableMb,
  });
  if (parsed.command === "next") {
    return { exitCode: 0, result: next };
  }
  const runs = await classifyRuns({ root, state, nodes, ports });
  return { exitCode: 0, result: { ...next, runs } };
}

/**
 * EN: Runs `plan`, `next`, `state` or `cleanup`; an unknown subcommand or a missing `--intent` is exit 2. Without
 * EN: `--json` stdout holds the result as indented JSON and a failure is printed to stderr.
 * RU: Выполняет `plan`, `next`, `state` или `cleanup`; неизвестная подкоманда или отсутствие `--intent` - код 2. Без
 * RU: `--json` stdout содержит результат в виде JSON с отступами, а сбой печатается в stderr.
 */
export async function runSchedulerCommand(
  argv: readonly string[],
  ctx: SchedulerContext,
): Promise<SchedulerCommandResult> {
  const json = argv.includes("--json");
  const fail = (exitCode: number, message: string): SchedulerCommandResult =>
    json
      ? {
          exitCode,
          stdout: `${stableJson({ error: { exit_code: exitCode, message } })}\n`,
          stderr: "",
        }
      : { exitCode, stdout: "", stderr: `error: ${message}\n` };
  try {
    const parsed = parse(argv);
    const { exitCode, result } = await execute(parsed, ctx);
    return {
      exitCode,
      stdout: parsed.json
        ? `${stableJson({ result })}\n`
        : `${stableJson(result, 2)}\n`,
      stderr: "",
    };
  } catch (error) {
    if (error instanceof UsageProblem) {
      return fail(EXIT_USAGE, error.message);
    }
    if (error instanceof AidlcError) {
      return fail(error.exitCode, error.message);
    }
    throw error;
  }
}
