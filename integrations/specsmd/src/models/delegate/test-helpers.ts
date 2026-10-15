// EN: Helpers of the delegation tests: a fixture repository, a stub `orca` executable and probe fakes.
// RU: Помощники тестов делегирования: репозиторий-фикстура, исполняемый заглушка `orca` и подделки проверки.
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ExecResult } from "../../shared/exec.js";
import { makeRepo, makeTempDir } from "../../shared/test-helpers.js";
import { makeHookRepo, BOLT } from "../../hook/test-helpers.js";
import type { ClientDescriptor } from "../config/types.js";
import type { Assignment } from "../resolve/types.js";

export { BOLT };

export const VERIFY_IMPLEMENTER = "verify.implementer";
export const VERIFY_SECURITY = "verify.security-verifier";
export const ROUTE = "master.route";

// EN: Descriptors of the fixture clients (the same as in the fixture catalogue).
// RU: Описания клиентов-фикстур (те же, что в каталоге-фикстуре).
export const WITH_ORCA: ClientDescriptor = {
  executor_kinds: ["subagent", "orca"],
  orca_agent: "worker-a",
  native_model_kind: "alias",
  list_command: null,
};
export const SUBAGENT_ONLY: ClientDescriptor = {
  executor_kinds: ["subagent"],
  list_command: null,
};
export const ORCA_ONLY: ClientDescriptor = {
  executor_kinds: ["orca"],
  orca_agent: "worker-c",
  list_command: null,
};
export const SUBAGENT_NO_KIND: ClientDescriptor = {
  executor_kinds: ["subagent", "orca"],
  orca_agent: "worker-a",
  list_command: null,
};

// EN: An assignment of `verify.implementer` on tier `standard`.
// RU: Назначение `verify.implementer` на уровне `standard`.
export function assignmentOf(patch: Partial<Assignment> = {}): Assignment {
  return {
    stage: VERIFY_IMPLEMENTER,
    client: "client-a",
    tier: "standard",
    model: "mira",
    effort: "medium",
    client_effort: "m",
    complexity: { level: "medium", source: "override" },
    provenance: { tier: "catalogue", effort: "tier_effort", model: "profile" },
    notes: [],
    source: "resolved",
    ...patch,
  };
}

export const CATALOGUE_YAML = `schema: aidlc-models-catalog/v1
tier_effort: { fast: low, standard: medium, deep: high }
clients:
  client-a:
    executor_kinds: [subagent, orca]
    orca_agent: worker-a
    native_model_kind: alias
    list_command: null
  client-b:
    executor_kinds: [subagent, orca]
    orca_agent: worker-b
    list_command: null
  client-c:
    executor_kinds: [orca]
    orca_agent: worker-c
    list_command: null
stages:
  master.route: { tier: fast, effort: low, interactive: true }
  construction.ddd.implement: { by_complexity: { low: fast, medium: standard, high: deep } }
  verify.implementer: { by_complexity: { low: fast, medium: standard, high: deep } }
  verify.security-verifier: { tier: deep, effort: high }
`;

type TierModels = Partial<Record<"fast" | "standard" | "deep", string[]>>;

// EN: Project rules of the fixture clients; `models` replaces the tiers of `client-a` and `client-b`.
// RU: Правила проекта для клиентов-фикстур; `models` заменяет уровни `client-a` и `client-b`.
export function projectYaml(models: TierModels = {}): string {
  const list = (items: string[]): string => `[${items.join(", ")}]`;
  const fast = models.fast ?? ["kenta"];
  const standard = models.standard ?? ["mira"];
  const deep = models.deep ?? ["zorn"];
  const tiers = `      fast: { models: ${list(fast)} }
      standard: { models: ${list(standard)} }
      deep: { models: ${list(deep)} }`;
  return `schema: aidlc-models/v1
default_client: client-a
on_unavailable: nearest-higher
discovery:
  max_age_days: 30
clients:
  client-a:
    tiers:
${tiers}
    effort: { low: l, medium: m, high: h, max: x }
  client-b:
    tiers:
${tiers}
    effort: { low: l, medium: m, high: h, max: x }
  client-c:
    tiers:
      fast: { models: [vendor-f1] }
      standard: { models: [vendor-s1] }
      deep: { models: [vendor-d1] }
    effort: { low: l, medium: m }
`;
}

export const PERSONAL_AUTO = `schema: aidlc-models-local/v1
executor: auto
`;

export function boltMarkdown(level: "low" | "medium" | "high"): string {
  return `---
id: ${BOLT}
unit: demo-unit
intent: demo-intent
type: tdd-verified-construction-bolt
status: in-progress
stories:
  - demo-story
created: 2026-01-01T00:00:00Z
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 2
  testing_scope: 2
models:
  complexity:
    level: ${level}
    source: override
    score: 7
    risk: []
    rationale: fixture override
    override_reason: fixture
  pin: null
---

## Bolt: ${BOLT}
`;
}

export interface FixtureOptions {
  readonly project?: string;
  readonly personal?: string;
  readonly catalogue?: string;
  readonly level?: "low" | "medium" | "high";
  // EN: `false` leaves the bolt without a loop state (no active bolt).
  // RU: `false` оставляет болт без состояния цикла (активного болта нет).
  readonly active?: boolean;
  // EN: `false` leaves out `bolt.md`.
  // RU: `false` пропускает `bolt.md`.
  readonly boltFile?: boolean;
}

// EN: A git repository with the fixture catalogue, project rules, personal settings and one bolt.
// RU: Git-репозиторий с каталогом-фикстурой, правилами проекта, персональными настройками и одним болтом.
export function makeDelegateRepo(options: FixtureOptions = {}): string {
  const files: Record<string, string> = {
    ".specsmd/aidlc/model-catalog.yaml": options.catalogue ?? CATALOGUE_YAML,
    "memory-bank/model-selection.yaml": options.project ?? projectYaml(),
    "memory-bank/model-selection.local.yaml": options.personal ?? PERSONAL_AUTO,
  };
  if (options.boltFile !== false) {
    files[`memory-bank/bolts/${BOLT}/bolt.md`] = boltMarkdown(
      options.level ?? "medium",
    );
  }
  return options.active === false
    ? makeRepo(files)
    : makeHookRepo({ [BOLT]: { phase: "implementing" } }, files);
}

export type StubMode =
  | "reachable"
  | "unreachable"
  | "fail-start"
  | "fail-start-blank";

const STUB_SOURCE = `#!/usr/bin/env node
const fs = require("node:fs");
const argv = process.argv.slice(2);
fs.appendFileSync(process.env.AIDLC_STUB_ORCA_LOG, JSON.stringify(["orca", ...argv]) + "\\n");
const mode = process.env.AIDLC_STUB_ORCA_MODE || "reachable";
const out = (value) => process.stdout.write(JSON.stringify(value) + "\\n");
if (argv[0] === "status") {
  out({ ok: true, result: { runtime: { reachable: mode !== "unreachable" } } });
  process.exit(0);
}
if (argv[0] === "worktree" && argv[1] === "current") {
  out({ ok: true, result: { worktree: { path: process.cwd() } } });
  process.exit(0);
}
if (argv[0] === "orchestration" && argv[1] === "worker-start") {
  if (mode === "fail-start-blank") {
    process.stderr.write("\\n  \\nerror: worktree not registered\\n");
    process.exit(1);
  }
  if (mode === "fail-start") {
    process.stderr.write("worker refused: no capacity\\nsecond line\\n");
    process.exit(1);
  }
  out({ ok: true, result: { started: true } });
  process.exit(0);
}
process.stderr.write("unknown command\\n");
process.exit(64);
`;

export interface StubOrca {
  // EN: Environment for a command run: the stub first on `PATH`, the log file and the mode.
  // RU: Окружение запуска команды: заглушка первой в `PATH`, файл журнала и режим.
  readonly env: Record<string, string>;
  // EN: Recorded argument arrays (the executable name first), in call order.
  // RU: Записанные массивы аргументов (имя исполняемого файла первым) в порядке вызовов.
  calls(): string[][];
  // EN: Recorded `worker-start` arrays.
  // RU: Записанные массивы `worker-start`.
  starts(): string[][];
}

// EN: A stub `orca` (mode 0755) in a temporary directory placed first on `PATH`.
// RU: Заглушка `orca` (режим 0755) во временном каталоге, поставленная первой в `PATH`.
export function makeStubOrca(mode: StubMode): StubOrca {
  const dir = makeTempDir("aidlc-orca-stub-");
  const script = join(dir, "orca");
  writeFileSync(script, STUB_SOURCE);
  chmodSync(script, 0o755);
  const log = join(dir, "calls.jsonl");
  const calls = (): string[][] =>
    existsSync(log)
      ? readFileSync(log, "utf8")
          .split("\n")
          .filter((line) => line !== "")
          .map((line) => JSON.parse(line) as string[])
      : [];
  return {
    env: {
      PATH: `${dir}:${process.env["PATH"] ?? ""}`,
      AIDLC_STUB_ORCA_LOG: log,
      AIDLC_STUB_ORCA_MODE: mode,
    },
    calls,
    starts: () => calls().filter((call) => call[2] === "worker-start"),
  };
}

// EN: An environment whose `PATH` holds no `orca`.
// RU: Окружение, в `PATH` которого нет `orca`.
export function envWithoutOrca(): Record<string, string> {
  return { PATH: makeTempDir("aidlc-no-orca-") };
}

// EN: A process result for the fake runner of the probe.
// RU: Результат процесса для подставного запуска проверки.
export function execResult(
  argv: readonly string[],
  status: number | null,
  stdout = "",
  stderr = "",
): ExecResult {
  return {
    argv,
    status,
    signal: null,
    stdout,
    stderr,
    stdoutBytes: Buffer.from(stdout),
    durationMs: 1,
  };
}

// EN: The fixture catalogue where `client-a` has the `subagent` kind only (no `orca`).
// RU: Каталог-фикстура, где у `client-a` только вид `subagent` (без `orca`).
export const CATALOGUE_CLIENT_A_SUBAGENT_ONLY = CATALOGUE_YAML.replace(
  "executor_kinds: [subagent, orca]\n    orca_agent: worker-a\n    native_model_kind: alias",
  "executor_kinds: [subagent]\n    native_model_kind: alias",
);
