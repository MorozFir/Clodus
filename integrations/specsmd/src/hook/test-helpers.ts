// EN: Helpers shared by the tests of the hooks only; excluded from the build and from coverage.
// RU: Вспомогательные функции только для тестов хуков; исключены из сборки и покрытия.
import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { makeRepo, makeTempDir, writeFiles } from "../shared/test-helpers.js";
import { makeProfile } from "../gate/tests/test-helpers.js";
import type { ProfileConfig } from "../gate/tests/types.js";
import { boltPaths } from "../gate/loop/paths.js";
import { BOLT, makeConfig, makeState, NOW } from "../gate/loop/test-helpers.js";
import type { LoopState, PendingOutput } from "../gate/loop/types.js";
import type { GuardView } from "./active.js";
import type { HookEnv } from "./pre-tool-use.js";
import type { HookInput } from "./types.js";

export { BOLT, NOW };

export interface FakeEnv extends HookEnv {
  readonly lines: string[];
}

export function makeEnv(lockTimeoutMs = 400): FakeEnv {
  const lines: string[] = [];
  return {
    lines,
    stderr: (text) => {
      lines.push(text);
    },
    now: () => NOW,
    lockTimeoutMs,
  };
}

export interface StateOptions {
  phase?: LoopState["phase"];
  round?: number;
  profile?: Partial<ProfileConfig>;
  stubFiles?: string[];
  pending?: Record<string, PendingOutput>;
  state?: Partial<LoopState>;
}

/**
 * EN: A state for the hooks; the default profile guards `src/**` (production) and `**\/*.test.ts`, `testdata/**` (tests).
 * RU: Состояние для хуков; профиль по умолчанию охраняет `src/**` (production) и `**\/*.test.ts`, `testdata/**` (тесты).
 */
export function hookState(options: StateOptions = {}): LoopState {
  return makeState({
    phase: options.phase ?? "implementing",
    round: options.round ?? 0,
    config: makeConfig({
      profile_config: makeProfile(options.profile ?? {}),
      stub_files: options.stubFiles ?? [],
    }),
    pending_outputs: options.pending ?? {},
    ...(options.state ?? {}),
  });
}

export function writeState(
  root: string,
  state: LoopState,
  bolt = state.bolt,
): void {
  const path = boltPaths(root, bolt).statePath;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(state, null, 2)}\n`);
}

/**
 * EN: A repository with the given files and one bolt state per entry (bolt id -> options).
 * RU: Репозиторий с заданными файлами и по одному состоянию на болт (идентификатор болта -> параметры).
 */
export function makeHookRepo(
  bolts: Record<string, StateOptions> = { [BOLT]: {} },
  files: Record<string, string> = {},
): string {
  const root = makeRepo({
    "src/x.ts": "export const x = 1;\n",
    "src/x.test.ts": "it('a', () => {});\n",
    "docs/readme.md": "docs\n",
    ...files,
  });
  for (const [bolt, options] of Object.entries(bolts)) {
    writeState(root, { ...hookState(options), bolt }, bolt);
  }
  return root;
}

export function tempRoot(): string {
  return makeTempDir("aidlc-hook-");
}

export function link(root: string, from: string, to: string): void {
  mkdirSync(dirname(join(root, from)), { recursive: true });
  symlinkSync(to, join(root, from));
}

export { writeFiles };

export function view(
  root: string,
  options: StateOptions & { bolt?: string; degraded?: boolean } = {},
): GuardView {
  const bolt = options.bolt ?? BOLT;
  if (options.degraded === true) {
    return {
      bolt,
      paths: boltPaths(root, bolt),
      phase: "unknown",
      round: 0,
      testGlobs: [],
      productionGlobs: [],
      stubFiles: [],
      pendingOutputs: {},
      state: null,
      problem: "state.json is not valid JSON",
    };
  }
  const state = { ...hookState(options), bolt };
  return {
    bolt,
    paths: boltPaths(root, bolt),
    phase: state.phase,
    round: state.round,
    testGlobs: state.config.profile_config.test_globs,
    productionGlobs: state.config.profile_config.production_globs,
    stubFiles: state.config.stub_files,
    pendingOutputs: state.pending_outputs,
    state,
    problem: null,
  };
}

export interface RawInput {
  hook_event_name?: string;
  tool_name?: string;
  tool_input?: Record<string, unknown>;
  cwd?: string;
  agent_id?: string;
  agent_type?: string;
  stop_hook_active?: boolean;
  source?: string;
  session_id?: string;
}

export function raw(input: RawInput): string {
  return JSON.stringify({ session_id: "s-1", ...input });
}

const AGENT_TYPES = {
  security: "aidlc-security-verifier",
  functional: "aidlc-functional-verifier",
  "edge-case": "aidlc-edge-case-auditor",
  refuter: "aidlc-finding-refuter",
  author: "aidlc-test-author",
  implementer: "aidlc-implementer",
} as const;
export { AGENT_TYPES };

export function input(overrides: Partial<HookInput> = {}): HookInput {
  return {
    event: undefined,
    toolName: undefined,
    toolInput: {},
    cwd: undefined,
    agentId: undefined,
    agentType: undefined,
    stopHookActive: false,
    source: undefined,
    ...overrides,
  };
}

export function writeTool(
  cwd: string,
  filePath: string,
  overrides: Partial<HookInput> = {},
  tool = "Write",
): HookInput {
  return input({
    event: "PreToolUse",
    toolName: tool,
    toolInput: { file_path: filePath },
    cwd,
    ...overrides,
  });
}

export function bashTool(
  cwd: string,
  command: string,
  overrides: Partial<HookInput> = {},
): HookInput {
  return input({
    event: "PreToolUse",
    toolName: "Bash",
    toolInput: { command },
    cwd,
    ...overrides,
  });
}

export const V = `memory-bank/bolts/${BOLT}/verification`;
