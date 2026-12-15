import { lstat, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { assertIdentifier } from "../../git/ids/ids.js";
import { readRunRecords, runsFileFor } from "../../models/runs/log.js";
import { AidlcError } from "../../shared/errors.js";
import { exec } from "../../shared/exec.js";
import { withLock, writeAtomic } from "../../shared/fs-atomic.js";
import { readFrontmatter } from "../../shared/frontmatter.js";
import { resolveOrcaBinary } from "../orca-binary.js";
import { loadExecutionConfig } from "../execution-config.js";
import { readRunState } from "../scheduler/state.js";
import { findRunOfWorktree } from "../run-state.js";
import type { RunExec } from "../types.js";

export interface CostWarning {
  readonly bolt: string;
  readonly known_total_usd: number;
  readonly unknown_count: number;
  readonly threshold_usd: number;
  readonly warning: boolean;
  readonly delivery: "sent" | "undelivered" | "unknown";
}

export interface EvaluateBoltCostOptions {
  readonly root: string;
  readonly bolt: string;
  readonly env?: NodeJS.ProcessEnv;
  readonly now?: () => string;
  readonly notify?: (warning: CostWarning) => Promise<void>;
}

// EN: Reject symbolic links in every repository-relative component before accessing warning files.
// RU: Отклоняет символические ссылки в каждом компоненте пути перед доступом к файлам предупреждений.
async function safePath(root: string, bolt: string): Promise<string> {
  assertIdentifier(bolt, "bolt id");
  let path = resolve(root);
  for (const part of ["memory-bank", "bolts", bolt]) {
    path = join(path, part);
    const info = await lstat(path);
    if (info.isSymbolicLink() || !info.isDirectory()) {
      throw new AidlcError(
        "cost-path",
        "cost warning directory must be a real directory",
      );
    }
  }
  for (const name of ["cost-warning.json", "cost-warning.lock"]) {
    const info = await lstat(join(path, name)).catch((error: unknown) => {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    });
    if (info?.isSymbolicLink() === true)
      throw new AidlcError(
        "cost-path",
        "cost warning target must not be a symbolic link",
      );
  }
  return path;
}

async function readEvent(
  file: string,
  bolt: string,
): Promise<CostWarning | null> {
  const text = await readFile(file, "utf8").catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  });
  if (text === null) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (cause) {
    throw new AidlcError("cost-event", "invalid cost warning event", { cause });
  }
  if (
    typeof raw !== "object" ||
    raw === null ||
    !("bolt" in raw) ||
    raw.bolt !== bolt ||
    !("delivery" in raw) ||
    !["sent", "undelivered", "unknown"].includes(String(raw.delivery))
  )
    throw new AidlcError("cost-event", "invalid cost warning event metadata");
  const event = raw as Partial<CostWarning>;
  for (const key of [
    "known_total_usd",
    "threshold_usd",
    "unknown_count",
  ] as const) {
    const value = event[key];
    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < 0 ||
      (key === "unknown_count" && !Number.isInteger(value))
    )
      throw new AidlcError("cost-event", "invalid cost warning event counts");
  }
  if (event.warning !== true)
    throw new AidlcError("cost-event", "invalid cost warning event state");
  return event as CostWarning;
}

export async function readBoltCost(
  root: string,
  bolt: string,
): Promise<CostWarning> {
  const directory = await safePath(root, bolt);
  const event = await readEvent(join(directory, "cost-warning.json"), bolt);
  const threshold = (await loadExecutionConfig(root)).cost.warn_usd_per_bolt;
  const records = await readRunRecords(runsFileFor(root, { bolt }));
  const total = records.reduce(
    (sum, record) => sum + (record.cost_usd ?? 0),
    0,
  );
  return {
    bolt,
    known_total_usd: total,
    unknown_count: records.filter((record) => record.cost_usd === null).length,
    threshold_usd: threshold,
    warning: total > threshold,
    delivery: event?.delivery ?? "unknown",
  };
}

async function storedDispatch(
  root: string,
  bolt: string,
): Promise<string | undefined> {
  const intent = (
    await readFrontmatter(join(root, "memory-bank/bolts", bolt, "bolt.md"))
  ).get("intent");
  if (typeof intent !== "string") return undefined;
  assertIdentifier(intent, "intent id");
  const state = await readRunState(root, intent);
  const run = [...state.runs]
    .reverse()
    .find((entry) => entry.bolt === bolt && entry.ended === null);
  if (run?.backend === "orca" && run.handle !== null) return run.handle;
  const discovered = await findRunOfWorktree(root);
  return discovered?.intent === intent &&
    discovered.run.bolt === bolt &&
    discovered.run.backend === "orca"
    ? (discovered.run.handle ?? undefined)
    : undefined;
}

export async function evaluateBoltCost(
  options: EvaluateBoltCostOptions,
): Promise<CostWarning> {
  const { root, bolt } = options;
  const directory = await safePath(root, bolt);
  const current = await readBoltCost(root, bolt);
  if (!current.warning) return current;
  return withLock(join(directory, "cost-warning.lock"), async () => {
    await safePath(root, bolt);
    const file = join(directory, "cost-warning.json");
    const event = await readEvent(file, bolt);
    if (event !== null) return { ...current, delivery: event.delivery };
    const ts = (options.now ?? (() => new Date().toISOString()))();
    await writeAtomic(file, `${JSON.stringify({ ...current, ts })}\n`);
    let delivery: CostWarning["delivery"];
    try {
      if (options.notify !== undefined) {
        await options.notify(current);
        delivery = "sent";
      } else {
        const dispatch = await storedDispatch(root, bolt).catch(
          () => undefined,
        );
        delivery = await sendCostWarning({
          root,
          env: options.env ?? process.env,
          owningRun: null,
          ...(dispatch === undefined ? {} : { dispatch }),
          warning: current,
          exec,
        });
      }
    } catch {
      delivery = "undelivered";
    }
    const result = { ...current, delivery };
    await writeAtomic(file, `${JSON.stringify({ ...result, ts })}\n`);
    return result;
  });
}

// EN: Usage persistence is authoritative; warning errors cannot undo a successful capture.
// RU: Сохраненный расход первичен; ошибки предупреждения не отменяют успешную запись.
export async function evaluateCapturedCost(
  options: EvaluateBoltCostOptions,
): Promise<void> {
  try {
    await evaluateBoltCost(options);
  } catch {
    /* EN: The lifecycle continues. RU: Жизненный цикл продолжается. */
  }
}

export async function sendCostWarning(options: {
  readonly root: string;
  readonly owningRun: string | null;
  readonly env?: NodeJS.ProcessEnv;
  readonly dispatch?: string;
  readonly warning: CostWarning;
  readonly exec: RunExec;
}): Promise<CostWarning["delivery"]> {
  let owner = options.owningRun;
  const env = options.env ?? process.env;
  const binary = resolveOrcaBinary(env);
  const processOptions = {
    cwd: options.root,
    env,
    timeoutMs: 10_000,
    maxBufferBytes: 64 * 1024,
  };
  try {
    if (owner === null && options.dispatch !== undefined) {
      const shown = await options.exec(
        [
          binary,
          "orchestration",
          "worker-show",
          "--dispatch",
          options.dispatch,
          "--json",
        ],
        processOptions,
      );
      if (shown.status !== 0) return "undelivered";
      const parsed: unknown = JSON.parse(shown.stdout);
      if (typeof parsed === "object" && parsed !== null && "result" in parsed) {
        const result = parsed.result;
        if (
          typeof result === "object" &&
          result !== null &&
          "runId" in result &&
          typeof result.runId === "string"
        )
          owner = result.runId;
      }
    }
    if (owner === null || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,199}$/.test(owner))
      return "unknown";
    const warning = options.warning;
    assertIdentifier(warning.bolt, "bolt id");
    const body = `Bolt ${warning.bolt}: known cost subtotal USD ${String(warning.known_total_usd)} exceeds threshold USD ${String(warning.threshold_usd)}; unknown prices ${String(warning.unknown_count)}. Subscription amounts are notional. Execution continues.`;
    const sent = await options.exec(
      [
        binary,
        "orchestration",
        "send",
        "--type",
        "status",
        "--to",
        `run:${owner}`,
        "--subject",
        `Cost warning: ${warning.bolt}`,
        "--body",
        body,
      ],
      processOptions,
    );
    return sent.status === 0 ? "sent" : "undelivered";
  } catch {
    return "undelivered";
  }
}
