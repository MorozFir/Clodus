// EN: Active bolt discovery (design 6.2): every `memory-bank/bolts/*/verification/state.json` whose phase is not final.
// RU: Поиск активных болтов (дизайн 6.2): каждый `memory-bank/bolts/*/verification/state.json`, фаза которого не финальная.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { boltPaths, type BoltPaths } from "../gate/loop/paths.js";
import { validateLoopState } from "../gate/loop/state.js";
import type { CustomVerifier } from "../gate/verifiers/registry.js";
import { roleOfAgentType, type ReadOnlyRole } from "./types.js";
import {
  FINAL_PHASES,
  type LoopState,
  type PendingOutput,
} from "../gate/loop/types.js";

// EN: What the rules need from one active bolt. `state` is `null` for a degraded view: the file exists and the bolt is not
// EN: final, but the state could not be validated, so only what could be read is guarded.
// RU: Что нужно правилам от одного активного болта. `state` равен `null` для урезанного представления: файл есть и болт
// RU: не финальный, но состояние не прошло проверку, поэтому охраняется только то, что удалось прочитать.
export interface GuardView {
  readonly bolt: string;
  readonly paths: BoltPaths;
  readonly phase: string;
  readonly round: number;
  readonly testGlobs: readonly string[];
  readonly productionGlobs: readonly string[];
  readonly stubFiles: readonly string[];
  readonly pendingOutputs: Readonly<Record<string, PendingOutput>>;
  readonly state: LoopState | null;
  readonly problem: string | null;
}

const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const strings = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];

function isFinal(phase: string): boolean {
  return (FINAL_PHASES as readonly string[]).includes(phase);
}

function degraded(
  bolt: string,
  paths: BoltPaths,
  raw: unknown,
  problem: string,
): GuardView | null {
  const record = isRecord(raw) ? raw : {};
  const phase =
    typeof record["phase"] === "string" ? record["phase"] : "unknown";
  if (isFinal(phase)) {
    return null;
  }
  const config = isRecord(record["config"]) ? record["config"] : {};
  const profile = isRecord(config["profile_config"])
    ? config["profile_config"]
    : {};
  const round = record["round"];
  return {
    bolt,
    paths,
    phase,
    round: typeof round === "number" && Number.isInteger(round) ? round : 0,
    testGlobs: strings(profile["test_globs"]),
    productionGlobs: strings(profile["production_globs"]),
    stubFiles: strings(config["stub_files"]),
    pendingOutputs: {},
    state: null,
    problem,
  };
}

/**
 * EN: Active bolts of the work tree `root`, sorted by id. A bolt whose state cannot be validated stays active as a degraded
 * EN: view and is reported through `warn`; final bolts and directories without a state file are skipped.
 * RU: Активные болты рабочего дерева `root`, отсортированные по идентификатору. Болт с непроверяемым состоянием остается
 * RU: активным как урезанное представление и сообщается через `warn`; финальные болты и каталоги без state-файла пропускаются.
 */
export function discoverActive(
  root: string,
  warn: (message: string) => void = () => undefined,
): GuardView[] {
  let names: string[];
  try {
    names = readdirSync(join(root, "memory-bank", "bolts")).sort();
  } catch {
    return [];
  }
  const views: GuardView[] = [];
  for (const bolt of names) {
    if (!KEBAB.test(bolt)) {
      continue;
    }
    const paths = boltPaths(root, bolt);
    let text: string;
    try {
      text = readFileSync(paths.statePath, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        continue;
      }
      const view = degraded(bolt, paths, null, "state.json cannot be read");
      warn(`aidlc-hook: bolt ${bolt}: ${view?.problem ?? ""}\n`);
      if (view !== null) {
        views.push(view);
      }
      continue;
    }
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      const view = degraded(bolt, paths, null, "state.json is not valid JSON");
      warn(`aidlc-hook: bolt ${bolt}: ${view?.problem ?? ""}\n`);
      if (view !== null) {
        views.push(view);
      }
      continue;
    }
    const issues = validateLoopState(raw);
    if (issues.length > 0) {
      const view = degraded(
        bolt,
        paths,
        raw,
        `state.json violates its schema: ${issues[0] ?? ""}`,
      );
      if (view !== null) {
        warn(`aidlc-hook: bolt ${bolt}: ${view.problem ?? ""}\n`);
        views.push(view);
      }
      continue;
    }
    const state = raw as LoopState;
    if (isFinal(state.phase)) {
      continue;
    }
    views.push({
      bolt,
      paths,
      phase: state.phase,
      round: state.round,
      testGlobs: state.config.profile_config.test_globs,
      productionGlobs: state.config.profile_config.production_globs,
      stubFiles: state.config.stub_files,
      pendingOutputs: state.pending_outputs,
      state,
      problem: null,
    });
  }
  return views;
}

/**
 * EN: Custom verifiers registered in the snapshots of the active bolts (a degraded view contributes none).
 * RU: Пользовательские верификаторы, зарегистрированные в снимках активных болтов (урезанное представление ничего не дает).
 */
export function customVerifiersOfViews(
  views: readonly GuardView[],
): CustomVerifier[] {
  const result = new Map<string, CustomVerifier>();
  for (const view of views) {
    for (const entry of view.state?.config.verifiers?.custom ?? []) {
      result.set(entry.id, entry);
    }
  }
  return [...result.values()];
}

/**
 * EN: Read-only role of an agent type in the work tree `root`: the built-in table first, then the custom verifiers of the
 * EN: active bolt snapshots; `null` for worker, unknown and absent types.
 * RU: Роль только для чтения для типа агента в рабочем дереве `root`: сначала встроенная таблица, затем пользовательские
 * RU: верификаторы из снимков активных болтов; `null` для рабочих, неизвестных и отсутствующих типов.
 */
export function roleOfAgentTypeAt(
  root: string | null,
  agentType: string | undefined,
): ReadOnlyRole | null {
  const builtin = roleOfAgentType(agentType);
  if (builtin !== null || root === null || agentType === undefined) {
    return builtin;
  }
  return roleOfAgentType(
    agentType,
    customVerifiersOfViews(discoverActive(root)),
  );
}
