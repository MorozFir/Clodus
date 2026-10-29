// EN: Helpers shared by the tests of the hooks only; excluded from the build and from coverage.
// RU: Вспомогательные функции только для тестов хуков; исключены из сборки и покрытия.
import {
  mkdirSync,
  readFileSync,
  realpathSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import {
  REPOSITORY_ROOT,
  gitSync,
  makeRepo,
  makeTempDir,
  writeFiles,
} from "../shared/test-helpers.js";
import { buildPermissionProfile } from "../run/profile.js";
import { DEFAULT_LIMITS } from "../run/scheduler/limits.js";
import { RUN_STATE_SCHEMA } from "../run/scheduler/state.js";
import type { RunState } from "../run/scheduler/types.js";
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

// ---------------------------------------------------------------------------
// EN: Bolt worker fixture (worker-permission-profile, runner-plan PC-3, PC-4, PC-9).
// RU: Фикстура рабочего болта (worker-permission-profile, runner-plan PC-3, PC-4, PC-9).
// ---------------------------------------------------------------------------

export const WORKER_INTENT = "demo-intent-1a2b3c4d";
export const WORKER_UNIT = "demo-unit";
export const WORKER_BOLT = "demo-unit-runner-1a2b3c4d";

export interface WorkerFixtureOptions {
  readonly type?: string;
  readonly ownedPaths?: readonly string[];
  readonly backend?: "orca" | "subagent";
}

export interface WorkerFixture {
  // EN: Coordinator work tree (topic branch); holds the profile, the run state and the event log.
  // RU: Рабочее дерево координатора (тематическая ветка); содержит профиль, состояние запусков и журнал событий.
  readonly root: string;
  // EN: Bolt worktree on branch `bolt/<bolt>`.
  // RU: Рабочее дерево болта на ветке `bolt/<bolt>`.
  readonly worktree: string;
  readonly bolt: string;
  readonly intent: string;
  readonly unit: string;
  readonly type: string;
  readonly profilePath: string;
  readonly eventsPath: string;
  // EN: Hook environment of an Orca worker of the bolt.
  // RU: Окружение хука рабочего Orca этого болта.
  readonly orcaVars: Readonly<Record<string, string>>;
}

/**
 * EN: A coordinator repository with one intent, unit and bolt, a bolt worktree on `bolt/<bolt>`, the profile written by
 * EN: the profile generator to `memory-bank/bolts/<bolt>/run/permissions.json` and a running entry in `run-state.json`.
 * RU: Репозиторий координатора с одним намерением, модулем и болтом, рабочее дерево болта на `bolt/<bolt>`, профиль,
 * RU: записанный генератором профиля в `memory-bank/bolts/<bolt>/run/permissions.json`, и запущенная запись в
 * RU: `run-state.json`.
 */
export async function makeWorkerFixture(
  options: WorkerFixtureOptions = {},
): Promise<WorkerFixture> {
  const type = options.type ?? "tdd-verified-construction-bolt";
  const ownedPaths = options.ownedPaths ?? ["src/**"];
  const backend = options.backend ?? "orca";
  const bolt = WORKER_BOLT;
  const intent = WORKER_INTENT;
  const unit = WORKER_UNIT;
  const owned =
    ownedPaths.length === 0
      ? ""
      : `owned_paths:\n${ownedPaths.map((path) => `  - "${path}"`).join("\n")}\n`;
  const root = realpathSync(
    makeRepo({
      "package.json": '{"name":"fixture"}\n',
      "memory-bank/verification.yaml": readFileSync(
        join(REPOSITORY_ROOT, "memory-bank", "verification.yaml"),
        "utf8",
      ),
      [`memory-bank/intents/${intent}/requirements.md`]: `---\nintent: ${intent}\nstatus: construction\nautonomy: supervised\n---\n\n# Requirements\n`,
      [`memory-bank/intents/${intent}/units/${unit}/unit-brief.md`]: `---\nunit: ${unit}\nintent: ${intent}\n---\n\n# Unit\n`,
      [`memory-bank/bolts/${bolt}/bolt.md`]: `---\nid: ${bolt}\nunit: ${unit}\nintent: ${intent}\ntype: ${type}\nstatus: in-progress\nstories: []\n${owned}---\n\n# Bolt\n`,
      "src/x.ts": "export const x = 1;\n",
      "src/x.test.ts": "it('a', () => {});\n",
      "docs/readme.md": "docs\n",
    }),
  );
  const worktree = join(realpathSync(makeTempDir("aidlc-worker-")), "wt");
  gitSync(root, "worktree", "add", "-q", "-b", `bolt/${bolt}`, worktree);
  const profile = await buildPermissionProfile({
    root,
    bolt,
    intent,
    unit,
    type,
    worktree,
    ownedPaths,
  });
  const profilePath = join(
    root,
    "memory-bank",
    "bolts",
    bolt,
    "run",
    "permissions.json",
  );
  mkdirSync(dirname(profilePath), { recursive: true });
  writeFileSync(profilePath, `${JSON.stringify(profile, null, 2)}\n`);
  const runState: RunState = {
    schema: RUN_STATE_SCHEMA,
    intent,
    runs: [
      {
        bolt,
        backend,
        rule: "flag",
        status: "running",
        worktree,
        branch: `bolt/${bolt}`,
        model: "claude-sonnet-4-6",
        effort: null,
        started: NOW,
        ended: null,
        handle: null,
        limits: DEFAULT_LIMITS,
        notes: [],
      },
    ],
  };
  writeFileSync(
    join(root, "memory-bank", "intents", intent, "run-state.json"),
    `${JSON.stringify(runState, null, 2)}\n`,
  );
  return {
    root,
    worktree,
    bolt,
    intent,
    unit,
    type,
    profilePath,
    eventsPath: join(root, "memory-bank", "intents", intent, "events.jsonl"),
    orcaVars: {
      AIDLC_ROLE: "worker",
      AIDLC_BACKEND: "orca",
      AIDLC_BOLT: bolt,
      AIDLC_COORDINATOR_ROOT: root,
    },
  };
}
