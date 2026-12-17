// EN: Tests of the decision records of the human-decision commands of `aidlc-gate` through the CLI (story
// EN: decision-record, gate half of decision-kind-rules AC-8): `--decided-by`, `--declared-kind`, `--question`, the record
// EN: fields `decided_by`, `level`, `rule`, the `events.jsonl` decision line and the report.
// RU: Тесты записей решений команд `aidlc-gate`, требующих решения человека, через CLI (история decision-record,
// RU: часть ворот decision-kind-rules AC-8): `--decided-by`, `--declared-kind`, `--question`, поля записей
// RU: `decided_by`, `level`, `rule`, строка решения в `events.jsonl` и отчет.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import {
  cleanupTempDirs,
  makeRepo,
  SELECTION_BLOCK,
} from "../../shared/test-helpers.js";
import type { Ledger } from "../ledger/types.js";
import type { ConflictsFile } from "./types.js";
import {
  acFinding,
  BOLT,
  NOW,
  Project,
  T_ONE,
  TEST_FILE,
  testSource,
  type GateRun,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

type Loose = Record<string, unknown>;
type Level = "supervised" | "assisted" | "autonomous";

const SLOW = 240_000;
const INTENT = "demo-intent-1a2b3c4d";
const V = `memory-bank/bolts/${BOLT}/verification`;
const STATE = `${V}/state.json`;
const LEDGER = `${V}/findings.json`;
const CONFLICTS = `${V}/conflicts.json`;
const LOCK = `${V}/test-lock.json`;
const BOLT_MD = `memory-bank/bolts/${BOLT}/bolt.md`;
const INTENT_DIR = `memory-bank/intents/${INTENT}`;
const REQUIREMENTS = `${INTENT_DIR}/requirements.md`;
const EVENTS = `${INTENT_DIR}/events.jsonl`;
const PROJECT_CONFIG = "memory-bank/autonomy.yaml";
const WATCHED = [STATE, LEDGER, CONFLICTS, LOCK, BOLT_MD, EVENTS];
const DECISION_ID = /^d-[0-9a-f]{8}$/;
const ISO_SECONDS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const LINE_KEYS = [
  "v",
  "type",
  "id",
  "intent",
  "bolt",
  "kind",
  "command",
  "decided_by",
  "level",
  "rule",
  "approver",
  "question",
  "at",
];
const COORDINATOR = ["--decided-by", "coordinator"];
const SEED_LINE = `{"v":1,"type":"autonomy-change","intent":"${INTENT}","scope":"intent","from":"supervised","to":"autonomous","set_by":"hana","reason":null,"at":"${NOW}"}`;
const UPSTREAM_REF = "base-line";
const NEW_TEST_FILE = "src/new.test.ts";

// EN: Loop of a snapshot written before the single review round: round limits, no rule version, no fix passes. The
// EN: budget and the extra round exist only for such a snapshot.
// RU: Цикл снимка, записанного до единственного раунда проверки: лимиты раундов, без версии правила и проходов
// RU: исправлений. Бюджет и дополнительный раунд существуют только для такого снимка.
const LEGACY_LOOP = {
  max_rounds: 3,
  max_extra_rounds: 1,
  max_red_attempts: 3,
  max_green_attempts: 3,
  max_fix_attempts: 2,
  max_parallel_refuters: 4,
  refuter_votes: { default: 1, security_high: 3 },
};

// EN: Turns the snapshot of a running project into the legacy loop shape.
// RU: Переводит снимок запущенного проекта в прежний вид цикла.
function useLegacyLoop(project: Project): void {
  project.patchState((state) => {
    state.config = { ...state.config, loop: structuredClone(LEGACY_LOOP) };
    const raw = state as unknown as Loose;
    delete raw["fix_passes_used"];
    raw["extra_rounds_used"] = 0;
  });
}

// ---------------------------------------------------------------------------
// EN: Fixtures.  RU: Фикстуры.
// ---------------------------------------------------------------------------

function output(run: GateRun): string {
  return `${run.stderr}\n${run.stdout}`;
}

function boltFile(intent: string | null): string {
  return `---\nid: ${BOLT}\nstatus: in-progress\ntype: tdd-verified-construction-bolt\n${intent === null ? "" : `intent: ${intent}\n`}${SELECTION_BLOCK}---\n\n# Bolt\n`;
}

function requirements(level: string | null, topic?: string): string {
  const lines = [`intent: ${INTENT}`, "status: construction"];
  if (level !== null) {
    lines.push(`autonomy: ${level}`);
  }
  if (topic !== undefined) {
    lines.push("git:", `  topic_worktree: ${topic}`);
  }
  return `---\n${lines.join("\n")}\n---\n\n# Requirements\n`;
}

// EN: Binds the bolt to the intent and sets the intent level (`null`: no `autonomy:` key).
// RU: Привязывает болт к намерению и задает уровень намерения (`null`: без ключа `autonomy:`).
function attach(project: Project, level: Level | null): void {
  project.write({
    [BOLT_MD]: boltFile(INTENT),
    [REQUIREMENTS]: requirements(level),
  });
}

function setLevel(project: Project, level: Level): void {
  project.write({ [REQUIREMENTS]: requirements(level) });
}

function snapshot(
  project: Project,
  paths: readonly string[] = WATCHED,
): Record<string, string | null> {
  return Object.fromEntries(
    paths.map((path) => [
      path,
      project.exists(path) ? project.read(path) : null,
    ]),
  );
}

function linesOf(root: string): Loose[] {
  const path = join(root, EVENTS);
  if (!existsSync(path)) {
    return [];
  }
  return readFileSync(path, "utf8")
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => JSON.parse(line) as Loose);
}

function decisionLines(root: string): Loose[] {
  return linesOf(root).filter((line) => line["type"] === "decision");
}

function loose(project: Project): Loose {
  return project.state() as unknown as Loose;
}

function lastHistory(project: Project, event: string): Loose | undefined {
  return (project.state().history as unknown as Loose[])
    .filter((entry) => entry["event"] === event)
    .at(-1);
}

function ledgerOf(project: Project): Ledger {
  return project.readJson(LEDGER) as unknown as Ledger;
}

function conflictsOf(project: Project): ConflictsFile {
  return project.readJson(CONFLICTS) as unknown as ConflictsFile;
}

function decisionEscalation(project: Project): void {
  project.patchState((state) => {
    state.phase = "awaiting-human";
    state.escalation = {
      kind: "decision",
      reasons: ["budget"],
      summary: "",
      at: NOW,
      resume_phase: "deciding",
    };
  });
}

async function planning(level: Level | null): Promise<Project> {
  const project = new Project();
  attach(project, level);
  await project.must("init", "--bolt", BOLT);
  useLegacyLoop(project);
  return project;
}

async function manualEscalation(level: Level | null): Promise<Project> {
  const project = await planning(level);
  await project.must("escalate", "--bolt", BOLT, "--reason", "needs a look");
  return project;
}

async function extraRoundReady(level: Level | null): Promise<Project> {
  const project = await planning(level);
  decisionEscalation(project);
  return project;
}

// EN: A bolt in `awaiting-human` of round 1 with one confirmed load-bearing finding.
// RU: Болт в `awaiting-human` раунда 1 с одним подтвержденным несущим замечанием.
async function withFinding(level: Level | null): Promise<Project> {
  const project = new Project();
  attach(project, level);
  await project.toVerifying();
  useLegacyLoop(project);
  project.writeAllRoles(1, { functional: [acFinding()] });
  await project.must("ingest", "--bolt", BOLT, "--round", "1");
  const id = ledgerOf(project).findings[0]?.id ?? "";
  project.writeVerdict(1, id, { verdict: "confirm" });
  await project.must("tally", "--bolt", BOLT, "--round", "1");
  decisionEscalation(project);
  return project;
}

async function withConflict(level: Level | null): Promise<Project> {
  const project = new Project();
  attach(project, level);
  await project.toLocked();
  await project.must(
    "checkpoint",
    "--bolt",
    BOLT,
    "--name",
    "tests",
    "--approved-by",
    "hana",
  );
  await project.must(
    "conflict",
    "--bolt",
    BOLT,
    "--test",
    T_ONE,
    "--ref",
    "s#AC-1",
    "--reason",
    "the test expects 2, the story says 1",
  );
  return project;
}

// EN: A locked bolt in `implementing` whose work tree holds a merge of the ref `base-line` with one new test file.
// RU: Заблокированный болт в `implementing`, рабочее дерево которого содержит слияние ссылки `base-line` с новым файлом тестов.
async function withUpstream(level: Level | null): Promise<Project> {
  const project = new Project();
  attach(project, level);
  await project.toLocked();
  project.patchState((state) => {
    state.phase = "implementing";
  });
  const added = {
    [NEW_TEST_FILE]: testSource(["fresh test"]),
    [TEST_FILE]: testSource(["splits by heading", "joins parts", "extra part"]),
  };
  const start = project.git("rev-parse", "--abbrev-ref", "HEAD");
  project.git("checkout", "-q", "-b", UPSTREAM_REF);
  project.write(added);
  project.git("add", "--", ...Object.keys(added));
  project.git("commit", "-q", "-m", "upstream");
  project.git("checkout", "-q", start);
  project.write(added);
  return project;
}

// EN: One human-decision command of the gate with its setup, its kind and its own record.
// RU: Одна команда ворот, требующая решения человека, с подготовкой, видом решения и собственной записью.
interface Scenario {
  readonly command: string;
  readonly kind: "checkpoint" | "disposition" | "abort" | "spec-wrong";
  readonly prepare: (level: Level | null) => Promise<Project>;
  readonly argv: (project: Project) => string[];
  readonly record: (project: Project) => Loose | null | undefined;
}

const conflictId = (project: Project): string =>
  conflictsOf(project).conflicts[0]?.id ?? "";

const resolveArgv =
  (as: string) =>
  (project: Project): string[] => [
    "conflict",
    "resolve",
    "--bolt",
    BOLT,
    "--conflict",
    conflictId(project),
    "--as",
    as,
    "--approved-by",
    "hana",
  ];

const resolutionOf = (project: Project): Loose | null | undefined =>
  conflictsOf(project).conflicts[0]?.resolution;

const CHECKPOINT_APPROVE: Scenario = {
  command: "checkpoint plan",
  kind: "checkpoint",
  prepare: planning,
  argv: () => [
    "checkpoint",
    "--bolt",
    BOLT,
    "--name",
    "plan",
    "--approved-by",
    "hana",
  ],
  record: (project) =>
    project.state().checkpoints.plan as unknown as Loose | undefined,
};

const CHECKPOINT_REJECT: Scenario = {
  command: "checkpoint plan --reject",
  kind: "checkpoint",
  prepare: planning,
  argv: () => [
    "checkpoint",
    "--bolt",
    BOLT,
    "--name",
    "plan",
    "--reject",
    "--reason",
    "the plan misses a story",
    "--approved-by",
    "hana",
  ],
  record: (project) => lastHistory(project, "checkpoint-rejected"),
};

const RESUME: Scenario = {
  command: "resume",
  kind: "disposition",
  prepare: manualEscalation,
  argv: () => ["resume", "--bolt", BOLT, "--approved-by", "hana"],
  record: (project) => lastHistory(project, "resume"),
};

const RESUME_EXTRA: Scenario = {
  command: "resume --extra-round",
  kind: "disposition",
  prepare: extraRoundReady,
  argv: () => [
    "resume",
    "--bolt",
    BOLT,
    "--extra-round",
    "--approved-by",
    "hana",
  ],
  record: (project) => lastHistory(project, "resume"),
};

const ABORT: Scenario = {
  command: "abort",
  kind: "abort",
  prepare: planning,
  argv: () => [
    "abort",
    "--bolt",
    BOLT,
    "--reason",
    "stories are revised",
    "--approved-by",
    "hana",
  ],
  record: (project) => project.state().abort as unknown as Loose | null,
};

const BUDGET: Scenario = {
  command: "budget",
  kind: "disposition",
  prepare: planning,
  argv: () => [
    "budget",
    "--bolt",
    BOLT,
    "--add-rounds",
    "1",
    "--reason",
    "one more pass",
    "--approved-by",
    "hana",
  ],
  record: (project) =>
    ((loose(project)["budget_history"] ?? []) as Loose[]).at(-1),
};

const FINDING_ACCEPT: Scenario = {
  command: "finding accept",
  kind: "disposition",
  prepare: withFinding,
  argv: (project) => [
    "finding",
    "accept",
    "--bolt",
    BOLT,
    "--finding",
    ledgerOf(project).findings[0]?.id ?? "",
    "--kind",
    "accepted",
    "--rationale",
    "tolerated for this release",
    "--approved-by",
    "hana",
  ],
  record: (project) =>
    ledgerOf(project).findings[0]?.resolution as unknown as
      Loose | null | undefined,
};

const RESOLVE_TEST_WRONG: Scenario = {
  command: "conflict resolve test-wrong",
  kind: "disposition",
  prepare: withConflict,
  argv: resolveArgv("test-wrong"),
  record: resolutionOf,
};

const RESOLVE_IMPLEMENTATION_WRONG: Scenario = {
  command: "conflict resolve implementation-wrong",
  kind: "disposition",
  prepare: withConflict,
  argv: resolveArgv("implementation-wrong"),
  record: resolutionOf,
};

const RESOLVE_SPEC_WRONG: Scenario = {
  command: "conflict resolve spec-wrong",
  kind: "spec-wrong",
  prepare: withConflict,
  argv: resolveArgv("spec-wrong"),
  record: resolutionOf,
};

const LOCK_UPSTREAM: Scenario = {
  command: "lock --upstream",
  kind: "checkpoint",
  prepare: withUpstream,
  argv: () => [
    "lock",
    "--bolt",
    BOLT,
    "--upstream",
    UPSTREAM_REF,
    "--approved-by",
    "hana",
  ],
  record: (project) => lastHistory(project, "lock"),
};

const ALL_SCENARIOS: readonly Scenario[] = [
  CHECKPOINT_APPROVE,
  CHECKPOINT_REJECT,
  RESUME,
  RESUME_EXTRA,
  ABORT,
  BUDGET,
  FINDING_ACCEPT,
  RESOLVE_TEST_WRONG,
  RESOLVE_IMPLEMENTATION_WRONG,
  RESOLVE_SPEC_WRONG,
  LOCK_UPSTREAM,
];

// EN: Scenarios whose kind the coordinator may decide at level `autonomous`.
// RU: Сценарии, вид решения которых координатор вправе принять на уровне `autonomous`.
const AUTONOMOUS_ALLOWED: readonly Scenario[] = ALL_SCENARIOS.filter(
  (scenario) =>
    scenario.kind === "checkpoint" || scenario.kind === "disposition",
);

function ruleOf(scenario: Scenario, level: Level): string {
  return scenario.kind === "abort" || scenario.kind === "spec-wrong"
    ? `always-human.${scenario.kind}`
    : `${level}.${scenario.kind}`;
}

// EN: Runs a refused coordinator command and checks exit 2, the rule in the message and unchanged files.
// RU: Выполняет отклоняемую команду координатора и проверяет код 2, правило в сообщении и неизмененные файлы.
async function expectRefused(
  project: Project,
  argv: readonly string[],
  rule: string,
  label: string,
): Promise<void> {
  const before = snapshot(project);
  const run = await project.run(...argv);
  expect(run.code, `${label}: ${output(run)}`).toBe(2);
  expect(output(run), label).toContain(`rule ${rule}`);
  expect(snapshot(project), label).toEqual(before);
}

// EN: Removes the decision fields from every record, giving the shape of files written before the change.
// RU: Удаляет поля решения из каждой записи, получая вид файлов, записанных до изменения.
function stripDecisionFields(value: unknown): void {
  if (value === null || typeof value !== "object") {
    return;
  }
  const record = value as Loose;
  delete record["decided_by"];
  delete record["level"];
  delete record["rule"];
}

function makeLegacy(project: Project): void {
  const state = loose(project);
  for (const approval of Object.values(state["checkpoints"] as Loose)) {
    stripDecisionFields(approval);
  }
  for (const entry of (state["budget_history"] ?? []) as Loose[]) {
    stripDecisionFields(entry);
  }
  for (const entry of state["history"] as Loose[]) {
    stripDecisionFields(entry);
  }
  stripDecisionFields(state["abort"]);
  writeFileSync(project.paths.statePath, `${JSON.stringify(state, null, 2)}\n`);
  if (project.exists(LEDGER)) {
    const ledger = project.readJson(LEDGER);
    for (const finding of ledger["findings"] as Loose[]) {
      stripDecisionFields(finding["resolution"]);
    }
    writeFileSync(
      project.paths.ledgerPath,
      `${JSON.stringify(ledger, null, 2)}\n`,
    );
  }
}

function reportDocument(run: GateRun): Loose {
  return run.json["report"] as Loose;
}

// ---------------------------------------------------------------------------
// EN: decision-record.  RU: decision-record.
// ---------------------------------------------------------------------------

it("decision-record AC-1 coordinator checkpoint at level autonomous records the decision in state.json and one events.jsonl line", async () => {
  const project = await planning("autonomous");

  const run = await project.run(
    "checkpoint",
    "--bolt",
    BOLT,
    "--name",
    "plan",
    "--approved-by",
    "hana",
    ...COORDINATOR,
  );

  expect(run.code, output(run)).toBe(0);
  expect(project.state().checkpoints.plan).toEqual({
    approved_by: "hana",
    at: expect.stringMatching(ISO_SECONDS) as string,
    decided_by: "coordinator",
    level: "autonomous",
    rule: "autonomous.checkpoint",
  });
  const text = project.read(EVENTS);
  expect(text.endsWith("\n")).toBe(true);
  const lines = linesOf(project.root);
  expect(lines).toHaveLength(1);
  expect(Object.keys(lines[0] ?? {})).toEqual(LINE_KEYS);
  expect(lines[0]).toEqual({
    v: 1,
    type: "decision",
    id: expect.stringMatching(DECISION_ID) as string,
    intent: INTENT,
    bolt: BOLT,
    kind: "checkpoint",
    command: "checkpoint plan",
    decided_by: "coordinator",
    level: "autonomous",
    rule: "autonomous.checkpoint",
    approver: "hana",
    question: null,
    at: expect.stringMatching(ISO_SECONDS) as string,
  });
});

it("decision-record AC-1 appends the decision line after existing lines and adds a missing final newline first", async () => {
  const project = await planning("autonomous");
  project.write({ [EVENTS]: SEED_LINE });

  const run = await project.run(
    "checkpoint",
    "--bolt",
    BOLT,
    "--name",
    "plan",
    "--approved-by",
    "hana",
    ...COORDINATOR,
  );

  expect(run.code, output(run)).toBe(0);
  const text = project.read(EVENTS);
  expect(text.startsWith(`${SEED_LINE}\n{`)).toBe(true);
  expect(text.endsWith("\n")).toBe(true);
  const lines = linesOf(project.root);
  expect(lines).toHaveLength(2);
  expect(lines[1]).toMatchObject({
    type: "decision",
    command: "checkpoint plan",
    decided_by: "coordinator",
  });
});

it("decision-record AC-2 coordinator checkpoint at level assisted exits 2 with the rule and leaves state.json and events.jsonl byte-identical", async () => {
  const project = await planning("assisted");
  project.write({ [EVENTS]: `${SEED_LINE}\n` });
  const before = snapshot(project);

  const run = await project.run(
    "checkpoint",
    "--bolt",
    BOLT,
    "--name",
    "plan",
    "--approved-by",
    "hana",
    ...COORDINATOR,
  );

  expect(run.code, output(run)).toBe(2);
  expect(output(run)).toContain(
    "checkpoint is a human decision at level assisted (rule assisted.checkpoint)",
  );
  expect(snapshot(project)).toEqual(before);
});

it("decision-record AC-3 checkpoint without --decided-by records decided_by human, the effective level and rule human at every level", async () => {
  const cases: {
    name: string;
    level: Level | null;
    project?: string;
    expected: Level;
  }[] = [
    { name: "no level anywhere", level: null, expected: "supervised" },
    {
      name: "project default",
      level: null,
      project: "assisted",
      expected: "assisted",
    },
    { name: "intent supervised", level: "supervised", expected: "supervised" },
    { name: "intent assisted", level: "assisted", expected: "assisted" },
    {
      name: "intent autonomous over project",
      level: "autonomous",
      project: "supervised",
      expected: "autonomous",
    },
  ];
  for (const item of cases) {
    const project = new Project();
    attach(project, item.level);
    if (item.project !== undefined) {
      project.write({
        [PROJECT_CONFIG]: `schema: aidlc-autonomy/v1\ndefault_level: ${item.project}\n`,
      });
    }
    await project.must("init", "--bolt", BOLT);

    const run = await project.run(...CHECKPOINT_APPROVE.argv(project));

    expect(run.code, `${item.name}: ${output(run)}`).toBe(0);
    expect(project.state().checkpoints.plan, item.name).toEqual({
      approved_by: "hana",
      at: expect.stringMatching(ISO_SECONDS) as string,
      decided_by: "human",
      level: item.expected,
      rule: "human",
    });
    const lines = decisionLines(project.root);
    expect(lines, item.name).toHaveLength(1);
    expect(lines[0], item.name).toMatchObject({
      kind: "checkpoint",
      command: "checkpoint plan",
      decided_by: "human",
      level: item.expected,
      rule: "human",
      approver: "hana",
      question: null,
    });
  }
});

it(
  "decision-record AC-3 every human-decision command without --decided-by is allowed at level supervised and records decided_by human",
  async () => {
    for (const scenario of ALL_SCENARIOS) {
      const label = scenario.command;
      const project = await scenario.prepare("supervised");
      const before = decisionLines(project.root).length;

      const run = await project.run(...scenario.argv(project));

      expect(run.code, `${label}: ${output(run)}`).toBe(0);
      expect(scenario.record(project), label).toMatchObject({
        decided_by: "human",
        level: "supervised",
        rule: "human",
      });
      const lines = decisionLines(project.root);
      expect(lines, label).toHaveLength(before + 1);
      expect(lines.at(-1), label).toMatchObject({
        intent: INTENT,
        bolt: BOLT,
        kind: scenario.kind,
        command: scenario.command,
        decided_by: "human",
        level: "supervised",
        rule: "human",
        approver: "hana",
      });
    }
  },
  SLOW,
);

it(
  "decision-record AC-4 coordinator decisions of checkpoint and disposition kinds at level autonomous carry decided_by, level and rule",
  async () => {
    for (const scenario of AUTONOMOUS_ALLOWED) {
      const label = scenario.command;
      const project = await scenario.prepare("autonomous");
      const before = decisionLines(project.root).length;

      const run = await project.run(...scenario.argv(project), ...COORDINATOR);

      expect(run.code, `${label}: ${output(run)}`).toBe(0);
      const rule = ruleOf(scenario, "autonomous");
      expect(scenario.record(project), label).toMatchObject({
        decided_by: "coordinator",
        level: "autonomous",
        rule,
      });
      const lines = decisionLines(project.root);
      expect(lines, label).toHaveLength(before + 1);
      expect(lines.at(-1), label).toMatchObject({
        intent: INTENT,
        bolt: BOLT,
        kind: scenario.kind,
        command: scenario.command,
        decided_by: "coordinator",
        level: "autonomous",
        rule,
        approver: "hana",
      });
      expect(String(lines.at(-1)?.["id"]), label).toMatch(DECISION_ID);
    }
  },
  SLOW,
);

it(
  "decision-record AC-4 coordinator decisions the rule assigns to the human exit 2 and write nothing",
  async () => {
    const cases: { scenario: Scenario; level: Level }[] = [
      ...ALL_SCENARIOS.map((scenario) => ({
        scenario,
        level: "supervised" as const,
      })),
      { scenario: BUDGET, level: "assisted" },
      { scenario: RESUME, level: "assisted" },
      { scenario: LOCK_UPSTREAM, level: "assisted" },
      { scenario: ABORT, level: "autonomous" },
      { scenario: RESOLVE_SPEC_WRONG, level: "autonomous" },
    ];
    for (const { scenario, level } of cases) {
      const project = await scenario.prepare(level);
      await expectRefused(
        project,
        [...scenario.argv(project), ...COORDINATOR],
        ruleOf(scenario, level),
        `${scenario.command} at ${level}`,
      );
    }
  },
  SLOW,
);

it(
  "decision-record AC-4 declared procedural kind is accepted only for resume and conflict resolve test-wrong or implementation-wrong",
  async () => {
    // EN: Accepted: the coordinator decides a procedural disposition at level assisted.
    // RU: Принимается: координатор решает процедурное распоряжение на уровне assisted.
    for (const scenario of [
      RESUME,
      RESOLVE_TEST_WRONG,
      RESOLVE_IMPLEMENTATION_WRONG,
    ]) {
      const label = scenario.command;
      const project = await scenario.prepare("assisted");
      const run = await project.run(
        ...scenario.argv(project),
        ...COORDINATOR,
        "--declared-kind",
        "procedural",
      );
      expect(run.code, `${label}: ${output(run)}`).toBe(0);
      expect(scenario.record(project), label).toMatchObject({
        decided_by: "coordinator",
        level: "assisted",
        rule: "assisted.procedural",
      });
      expect(decisionLines(project.root).at(-1), label).toMatchObject({
        command: scenario.command,
        decided_by: "coordinator",
        rule: "assisted.procedural",
      });
    }
    // EN: Refused: another command, another declared kind, or no coordinator decision.
    // RU: Отклоняется: другая команда, другой объявленный вид или решение не координатора.
    const refusals: { name: string; scenario: Scenario; extra: string[] }[] = [
      {
        name: "checkpoint",
        scenario: CHECKPOINT_APPROVE,
        extra: [...COORDINATOR, "--declared-kind", "procedural"],
      },
      {
        name: "budget",
        scenario: BUDGET,
        extra: [...COORDINATOR, "--declared-kind", "procedural"],
      },
      {
        name: "kind other than procedural",
        scenario: RESUME,
        extra: [...COORDINATOR, "--declared-kind", "disposition"],
      },
      {
        name: "without --decided-by coordinator",
        scenario: RESUME,
        extra: ["--declared-kind", "procedural"],
      },
    ];
    for (const item of refusals) {
      const project = await item.scenario.prepare("assisted");
      const before = snapshot(project);
      const run = await project.run(
        ...item.scenario.argv(project),
        ...item.extra,
      );
      expect(run.code, `${item.name}: ${output(run)}`).toBe(2);
      expect(output(run), item.name).toContain("--declared-kind");
      expect(output(run), item.name).not.toMatch(/unknown option/i);
      expect(snapshot(project), item.name).toEqual(before);
    }
  },
  SLOW,
);

it("decision-record AC-5 question id in the decision line", async () => {
  const project = await planning("autonomous");

  const run = await project.run(
    ...CHECKPOINT_APPROVE.argv(project),
    ...COORDINATOR,
    "--question",
    "q-7f3a9c21",
  );
  expect(run.code, output(run)).toBe(0);
  const human = await project.run(
    ...BUDGET.argv(project),
    "--question",
    "q-0b1c2d3e",
  );
  expect(human.code, output(human)).toBe(0);

  const lines = decisionLines(project.root);
  expect(lines).toHaveLength(2);
  expect(lines[0]).toMatchObject({
    command: "checkpoint plan",
    decided_by: "coordinator",
    question: "q-7f3a9c21",
  });
  expect(lines[1]).toMatchObject({
    command: "budget",
    decided_by: "human",
    question: "q-0b1c2d3e",
  });
});

it(
  "decision-record AC-6 files written before the change load in status, report and complete-check and show decided_by human with level unknown",
  async () => {
    const project = new Project();
    await project.toVerifying();
    useLegacyLoop(project);
    project.writeAllRoles(1, { functional: [acFinding()] });
    await project.must("ingest", "--bolt", BOLT, "--round", "1");
    const id = ledgerOf(project).findings[0]?.id ?? "";
    project.writeVerdict(1, id, { verdict: "confirm" });
    await project.must("tally", "--bolt", BOLT, "--round", "1");
    decisionEscalation(project);
    await project.must(...FINDING_ACCEPT.argv(project));
    await project.must(...BUDGET.argv(project));
    makeLegacy(project);

    const status = await project.run("status", "--bolt", BOLT);
    expect(status.code, output(status)).toBe(0);
    const check = await project.run("complete-check", "--bolt", BOLT);
    expect([0, 3], output(check)).toContain(check.code);
    expect(Array.isArray(check.json["conditions"]), output(check)).toBe(true);
    const report = await project.run("report", "--bolt", BOLT);
    expect(report.code, output(report)).toBe(0);

    const legacy = {
      decided_by: "human",
      level: "unknown",
      rule: "human",
      approver: "hana",
      at: expect.any(String) as string,
    };
    const document = reportDocument(report);
    expect(document["decisions"]).toEqual(
      expect.arrayContaining([
        { kind: "checkpoint", command: "checkpoint plan", ...legacy },
        { kind: "checkpoint", command: "checkpoint tests", ...legacy },
        { kind: "disposition", command: "finding accept", ...legacy },
        { kind: "disposition", command: "budget", ...legacy },
      ]) as Loose[],
    );
    expect(document["coordinator_decisions"]).toEqual({});
  },
  SLOW,
);

it("decision-record AC-7 report lists each decision with its fields and counts coordinator decisions per kind", async () => {
  const project = await planning("autonomous");
  const checkpoint = await project.run(
    ...CHECKPOINT_APPROVE.argv(project),
    ...COORDINATOR,
  );
  expect(checkpoint.code, output(checkpoint)).toBe(0);
  const budget = await project.run(...BUDGET.argv(project), ...COORDINATOR);
  expect(budget.code, output(budget)).toBe(0);
  await project.must(
    "budget",
    "--bolt",
    BOLT,
    "--add-extra-rounds",
    "1",
    "--reason",
    "late review",
    "--approved-by",
    "egor",
  );

  const report = await project.run("report", "--bolt", BOLT);

  expect(report.code, output(report)).toBe(0);
  const document = reportDocument(report);
  const at = expect.stringMatching(ISO_SECONDS) as string;
  expect(document["decisions"]).toEqual(
    expect.arrayContaining([
      {
        kind: "checkpoint",
        command: "checkpoint plan",
        decided_by: "coordinator",
        level: "autonomous",
        rule: "autonomous.checkpoint",
        approver: "hana",
        at,
      },
      {
        kind: "disposition",
        command: "budget",
        decided_by: "coordinator",
        level: "autonomous",
        rule: "autonomous.disposition",
        approver: "hana",
        at,
      },
      {
        kind: "disposition",
        command: "budget",
        decided_by: "human",
        level: "autonomous",
        rule: "human",
        approver: "egor",
        at,
      },
    ]) as Loose[],
  );
  expect((document["decisions"] as Loose[]).length).toBe(3);
  expect(document["coordinator_decisions"]).toEqual({
    checkpoint: 1,
    disposition: 1,
  });
});

it("decision-record AC-8 unknown --decided-by value or a coordinator decision for a bolt without intent exits 2 and writes nothing", async () => {
  const attached = await planning("autonomous");
  for (const value of ["robot", "Coordinator", ""]) {
    const before = snapshot(attached);
    const run = await attached.run(
      ...CHECKPOINT_APPROVE.argv(attached),
      "--decided-by",
      value,
    );
    expect(run.code, `"${value}": ${output(run)}`).toBe(2);
    expect(output(run), value).toContain("--decided-by");
    expect(output(run), value).not.toMatch(/unknown option/i);
    expect(snapshot(attached), value).toEqual(before);
  }

  // EN: A bolt without `intent` (all bolts written before the change): the level cannot be resolved.
  // RU: Болт без `intent` (все болты, записанные до изменения): уровень не определяется.
  const legacy = new Project();
  await legacy.must("init", "--bolt", BOLT);
  const before = snapshot(legacy);
  const refused = await legacy.run(
    ...CHECKPOINT_APPROVE.argv(legacy),
    ...COORDINATOR,
  );
  expect(refused.code, output(refused)).toBe(2);
  expect(output(refused)).not.toMatch(/unknown option/i);
  expect(snapshot(legacy)).toEqual(before);
  expect(legacy.exists("memory-bank/intents")).toBe(false);

  // EN: The same bolt still records a human decision, with level unknown and no event line.
  // RU: Тот же болт по-прежнему записывает решение человека с уровнем unknown и без строки события.
  const human = await legacy.run(
    ...CHECKPOINT_APPROVE.argv(legacy),
    "--decided-by",
    "human",
  );
  expect(human.code, output(human)).toBe(0);
  expect(legacy.state().checkpoints.plan).toEqual({
    approved_by: "hana",
    at: expect.stringMatching(ISO_SECONDS) as string,
    decided_by: "human",
    level: "unknown",
    rule: "human",
  });
  expect(legacy.exists("memory-bank/intents")).toBe(false);

  // EN: An intent id that is not a kebab-case slug is refused before any path is built from it.
  // RU: Идентификатор намерения, не являющийся kebab-case, отклоняется до построения пути из него.
  const escaping = new Project();
  escaping.write({ [BOLT_MD]: boltFile("../escape") });
  await escaping.must("init", "--bolt", BOLT);
  const escapeBefore = snapshot(escaping);
  const escaped = await escaping.run(
    ...CHECKPOINT_APPROVE.argv(escaping),
    ...COORDINATOR,
  );
  expect(escaped.code, output(escaped)).toBe(2);
  expect(output(escaped)).not.toMatch(/unknown option/i);
  expect(snapshot(escaping)).toEqual(escapeBefore);
  expect(escaping.exists("memory-bank/escape")).toBe(false);
});

it("decision-record EC-1 a failed events.jsonl append exits 1 and does not save state.json", async () => {
  for (const decidedBy of [COORDINATOR, []]) {
    const label = decidedBy.length === 0 ? "human" : "coordinator";
    const project = await planning("autonomous");
    // EN: A directory in place of the log makes every append fail.
    // RU: Каталог на месте журнала делает любую дозапись неудачной.
    mkdirSync(join(project.root, EVENTS), { recursive: true });
    const state = project.read(STATE);

    const run = await project.run(
      ...CHECKPOINT_APPROVE.argv(project),
      ...decidedBy,
    );

    expect(run.code, `${label}: ${output(run)}`).toBe(1);
    expect(project.read(STATE), label).toBe(state);
    expect(project.state().checkpoints.plan, label).toBeUndefined();
  }
});

it("decision-record EC-2 the gate resolves the level at its own call and records that level", async () => {
  const project = await planning("assisted");
  await expectRefused(
    project,
    [...CHECKPOINT_APPROVE.argv(project), ...COORDINATOR],
    "assisted.checkpoint",
    "assisted",
  );

  setLevel(project, "autonomous");
  const run = await project.run(
    ...CHECKPOINT_APPROVE.argv(project),
    ...COORDINATOR,
  );
  expect(run.code, output(run)).toBe(0);
  expect(project.state().checkpoints.plan).toMatchObject({
    decided_by: "coordinator",
    level: "autonomous",
    rule: "autonomous.checkpoint",
  });

  setLevel(project, "assisted");
  await expectRefused(
    project,
    [...BUDGET.argv(project), ...COORDINATOR],
    "assisted.disposition",
    "back to assisted",
  );
});

it("decision-record EC-3 checkpoint --reject by the coordinator at level autonomous is allowed and recorded with rule autonomous.checkpoint", async () => {
  const project = await planning("autonomous");

  const run = await project.run(
    ...CHECKPOINT_REJECT.argv(project),
    ...COORDINATOR,
  );

  expect(run.code, output(run)).toBe(0);
  expect(project.state().phase).toBe("planning");
  expect(lastHistory(project, "checkpoint-rejected")).toMatchObject({
    decided_by: "coordinator",
    level: "autonomous",
    rule: "autonomous.checkpoint",
  });
  expect(decisionLines(project.root)).toEqual([
    expect.objectContaining({
      kind: "checkpoint",
      command: "checkpoint plan --reject",
      decided_by: "coordinator",
      rule: "autonomous.checkpoint",
    }) as Loose,
  ]);
});

it(
  "decision-record EC-4 conflict resolve spec-wrong by the coordinator at level autonomous exits 2 with rule always-human.spec-wrong",
  async () => {
    const project = await withConflict("autonomous");

    await expectRefused(
      project,
      [...RESOLVE_SPEC_WRONG.argv(project), ...COORDINATOR],
      "always-human.spec-wrong",
      "spec-wrong",
    );

    expect(project.state().phase).toBe("awaiting-human");
    expect(conflictsOf(project).conflicts[0]?.status).toBe("open");
  },
  SLOW,
);

it("decision-record EC-5 decision line goes to events.jsonl of the topic worktree, never into the bolt worktree", async () => {
  const topic = makeRepo({ [REQUIREMENTS]: requirements("autonomous") });
  const project = new Project();
  project.write({
    [BOLT_MD]: boltFile(INTENT),
    [REQUIREMENTS]: requirements("assisted", topic),
  });
  await project.must("init", "--bolt", BOLT);

  const run = await project.run(
    ...CHECKPOINT_APPROVE.argv(project),
    ...COORDINATOR,
  );

  expect(run.code, output(run)).toBe(0);
  expect(project.state().checkpoints.plan).toMatchObject({
    decided_by: "coordinator",
    level: "autonomous",
    rule: "autonomous.checkpoint",
  });
  const lines = decisionLines(topic);
  expect(lines).toHaveLength(1);
  expect(lines[0]).toMatchObject({
    intent: INTENT,
    bolt: BOLT,
    command: "checkpoint plan",
    decided_by: "coordinator",
    level: "autonomous",
  });
  expect(project.exists(EVENTS)).toBe(false);
});

// ---------------------------------------------------------------------------
// EN: decision-kind-rules AC-8, gate half.  RU: decision-kind-rules AC-8, часть ворот.
// ---------------------------------------------------------------------------

// EN: Uses up every round: the current round is the last one and every extra round is used.
// RU: Исчерпывает все раунды: текущий раунд последний и все дополнительные раунды использованы.
function exhaust(project: Project): void {
  project.patchState((state) => {
    state.round = state.config.loop.max_rounds ?? LEGACY_LOOP.max_rounds;
    state.extra_rounds_used =
      state.config.loop.max_extra_rounds ?? LEGACY_LOOP.max_extra_rounds;
  });
}

const BUDGET_EXTRA = [
  "budget",
  "--bolt",
  BOLT,
  "--add-extra-rounds",
  "1",
  "--reason",
  "one more pass",
  "--approved-by",
  "hana",
];

it(
  "decision-kind-rules AC-8 gate refuses a coordinator budget or extra round with an open load-bearing finding and no round left",
  async () => {
    const project = await withFinding("autonomous");
    exhaust(project);

    await expectRefused(
      project,
      [...BUDGET_EXTRA, ...COORDINATOR],
      "always-human.budget-exhausted-load-bearing",
      "budget",
    );
    await expectRefused(
      project,
      [...RESUME_EXTRA.argv(project), ...COORDINATOR],
      "always-human.budget-exhausted-load-bearing",
      "resume --extra-round",
    );

    // EN: The human may still raise the budget.
    // RU: Человек по-прежнему может увеличить бюджет.
    const human = await project.run(...BUDGET_EXTRA);
    expect(human.code, output(human)).toBe(0);
    expect(
      ((loose(project)["budget_history"] ?? []) as Loose[]).at(-1),
    ).toMatchObject({ decided_by: "human", rule: "human" });
  },
  SLOW,
);

it(
  "decision-kind-rules AC-8 gate allows a coordinator budget or extra round otherwise with rule autonomous.disposition",
  async () => {
    // EN: Load-bearing finding open, rounds left.
    // RU: Несущее замечание открыто, раунды остались.
    const open = await withFinding("autonomous");
    const budget = await open.run(...BUDGET_EXTRA, ...COORDINATOR);
    expect(budget.code, output(budget)).toBe(0);
    expect(
      ((loose(open)["budget_history"] ?? []) as Loose[]).at(-1),
    ).toMatchObject({
      decided_by: "coordinator",
      level: "autonomous",
      rule: "autonomous.disposition",
    });
    const resume = await open.run(...RESUME_EXTRA.argv(open), ...COORDINATOR);
    expect(resume.code, output(resume)).toBe(0);
    expect(lastHistory(open, "resume")).toMatchObject({
      decided_by: "coordinator",
      rule: "autonomous.disposition",
    });

    // EN: No round left, no load-bearing finding.
    // RU: Раундов не осталось, несущих замечаний нет.
    const clean = await extraRoundReady("autonomous");
    exhaust(clean);
    const raised = await clean.run(...BUDGET_EXTRA, ...COORDINATOR);
    expect(raised.code, output(raised)).toBe(0);
    expect(
      ((loose(clean)["budget_history"] ?? []) as Loose[]).at(-1),
    ).toMatchObject({
      decided_by: "coordinator",
      rule: "autonomous.disposition",
    });
    const granted = await clean.run(
      ...RESUME_EXTRA.argv(clean),
      ...COORDINATOR,
    );
    expect(granted.code, output(granted)).toBe(0);
    expect(lastHistory(clean, "resume")).toMatchObject({
      decided_by: "coordinator",
      rule: "autonomous.disposition",
    });
  },
  SLOW,
);
