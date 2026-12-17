// EN: Bolt status for the question commands, read defensively from `run-state.json` of the intent (runner and
// EN: scheduler) and from the gate state of the bolt; only the fields the commands need are read.
// RU: Статус болта для команд вопросов, защищенно читаемый из `run-state.json` намерения (исполнитель и планировщик) и
// RU: из состояния ворот болта; читаются только нужные командам поля.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { intentDir } from "../../autonomy/level.js";
import { boltPaths } from "../../gate/loop/paths.js";
import { asRecord, parseJsonText, stringField } from "./context.js";

// EN: One run record: the bolt, its status and whether it has ended.
// RU: Одна запись запуска: болт, его статус и завершен ли он.
interface RunEntry {
  readonly bolt: string;
  readonly status: string | null;
  readonly ended: boolean;
}

async function readJson(path: string): Promise<unknown> {
  const text = await readFile(path, "utf8").catch(() => null);
  return text === null ? null : parseJsonText(text);
}

async function runEntries(root: string, intent: string): Promise<RunEntry[]> {
  const document = asRecord(
    await readJson(join(intentDir(root, intent), "run-state.json")),
  );
  const runs = document?.["runs"];
  if (!Array.isArray(runs)) {
    return [];
  }
  return runs.flatMap((item: unknown): RunEntry[] => {
    const record = asRecord(item);
    const bolt = stringField(record, "bolt");
    if (record === null || bolt === null) {
      return [];
    }
    const ended = record["ended"];
    return [
      {
        bolt,
        status: stringField(record, "status"),
        ended: ended !== null && ended !== undefined,
      },
    ];
  });
}

async function gatePhase(root: string, bolt: string): Promise<string | null> {
  const state = asRecord(await readJson(boltPaths(root, bolt).statePath));
  return stringField(state, "phase");
}

// EN: Status of a bolt and whether a live run record exists for it.
// RU: Статус болта и наличие для него живой записи запуска.
export interface BoltRunState {
  // EN: `aborted`, the status of the last run record, or `null`.
  // RU: `aborted`, статус последней записи запуска либо `null`.
  readonly status: string | null;
  // EN: A run record of the bolt with `ended: null` exists.
  // RU: Существует запись запуска болта с `ended: null`.
  readonly hasLiveRun: boolean;
}

/**
 * EN: Reads the run records once and answers the bolt state of each bolt of the intent, with a cache per bolt.
 * RU: Читает записи запусков один раз и отвечает о состоянии каждого болта намерения с кешем по болту.
 */
export class BoltStates {
  private entries: Promise<RunEntry[]> | null = null;
  private readonly cache = new Map<string, Promise<BoltRunState>>();

  constructor(
    private readonly root: string,
    private readonly intent: string,
  ) {}

  of(bolt: string): Promise<BoltRunState> {
    let state = this.cache.get(bolt);
    if (state === undefined) {
      state = this.read(bolt);
      this.cache.set(bolt, state);
    }
    return state;
  }

  private async read(bolt: string): Promise<BoltRunState> {
    this.entries ??= runEntries(this.root, this.intent);
    const own = (await this.entries).filter((entry) => entry.bolt === bolt);
    const last = own[own.length - 1];
    const isAborted =
      (await gatePhase(this.root, bolt).catch(() => null)) === "aborted" ||
      last?.status === "aborted";
    return {
      status: isAborted ? "aborted" : (last?.status ?? null),
      hasLiveRun: own.some((entry) => !entry.ended),
    };
  }
}
