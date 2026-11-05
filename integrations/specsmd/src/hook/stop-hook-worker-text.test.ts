// EN: Stop hook of a worker session (story stop-hook-worker-text): a worker (`AIDLC_ROLE` other than `coordinator`, or a
// EN: role run with an agent id) that stops in phase implementing is told to send the coordinator message `run green`
// EN: and wait, never to run `aidlc-gate green`; every other stop keeps the exact text it had before.
// RU: Хук остановки сессии рабочего (история stop-hook-worker-text): рабочему (`AIDLC_ROLE` не `coordinator` или запуск
// RU: роли с идентификатором агента), который останавливается в фазе implementing, предлагается отправить координатору
// RU: сообщение `run green` и ждать, а не запускать `aidlc-gate green`; все остальные остановки сохраняют прежний текст.
import { readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanupTempDirs } from "../shared/test-helpers.js";
import type { LoopState } from "../gate/loop/types.js";
import { mainStop } from "./session.js";
import type { StopDecision } from "./subagent-stop.js";
import {
  BOLT,
  hookState,
  input,
  makeEnv,
  makeHookRepo,
  NOW,
  V,
  writeState,
  type FakeEnv,
} from "./test-helpers.js";

afterEach(() => {
  vi.unstubAllEnvs();
  cleanupTempDirs();
});

// EN: Automatic phases whose next command the worker runs itself.
// RU: Автоматические фазы, следующую команду которых рабочий запускает сам.
const WORKER_RUN = [
  "verifying",
  "triaging",
  "deciding",
  "extending-tests",
] as const;

type Phase = "implementing" | (typeof WORKER_RUN)[number];

// EN: Snapshot of the hook process variables; `undefined` means no snapshot.
// RU: Снимок переменных процесса хука; `undefined` означает отсутствие снимка.
type Vars = Readonly<Record<string, string | undefined>> | undefined;

const WORKER_VARS: Vars = { AIDLC_ROLE: "worker" };

// EN: Hook environment with the given process variables.
// RU: Окружение хука с заданными переменными процесса.
function envWith(vars: Vars): FakeEnv {
  const env = makeEnv();
  return vars === undefined ? env : { ...env, vars };
}

// EN: Repository with one bolt state; the session runs in it (`CLAUDE_PROJECT_DIR`); real path.
// RU: Репозиторий с одним состоянием болта; сессия работает в нем (`CLAUDE_PROJECT_DIR`); реальный путь.
function makeSession(phase: Phase, round: number): string {
  const root = realpathSync(makeHookRepo({ [BOLT]: { phase, round } }));
  vi.stubEnv("CLAUDE_PROJECT_DIR", root);
  return root;
}

// EN: Rewrites the bolt state to a fresh entry of `phase` (no `stop-blocked` event since the entry).
// RU: Переписывает состояние болта как новый вход в `phase` (без события `stop-blocked` с момента входа).
function enterPhase(root: string, phase: Phase, round: number): void {
  writeState(root, { ...hookState({ phase, round }), bolt: BOLT });
}

function stateOf(root: string): LoopState {
  return JSON.parse(
    readFileSync(join(root, V, "state.json"), "utf8"),
  ) as LoopState;
}

function stopBlocks(root: string): number {
  const events = stateOf(root).history.filter(
    (entry) => entry.event === "stop-blocked",
  );
  return events.length;
}

function reasonOf(decision: StopDecision): string {
  return decision.kind === "block" ? decision.reason : "";
}

// EN: Next command of each automatic phase, as written in the feedback before this change (no pending lock).
// RU: Следующая команда каждой автоматической фазы в тексте обратной связи до этого изменения (без ожидающей блокировки).
function commandOf(phase: Phase, round: number): string {
  const bolt = `--bolt ${BOLT}`;
  switch (phase) {
    case "implementing":
      return `aidlc-gate green ${bolt}`;
    case "verifying":
      return `aidlc-gate ingest ${bolt} --round ${String(round)}`;
    case "triaging":
      return `aidlc-gate tally ${bolt} --round ${String(round)}`;
    case "deciding":
      return `aidlc-gate decide ${bolt}`;
    case "extending-tests":
      return `aidlc-gate red ${bolt} --findings`;
  }
}

// EN: The exact feedback text before this change.
// RU: Точный текст обратной связи до этого изменения.
function originalText(phase: Phase, round: number): string {
  const suffix = round > 0 ? ` (round ${String(round)})` : "";
  return (
    `Bolt ${BOLT} is in phase ${phase}${suffix}, which runs without a human. ` +
    `Continue with: ${commandOf(phase, round)}. ` +
    `To hand over to a human instead run: aidlc-gate escalate --bolt ${BOLT} --reason <text>.`
  );
}

// EN: Feedback addressed to a worker in phase implementing: names the message `run green`, tells it to wait, and does
// EN: not tell it to run the green gate.
// RU: Обратная связь рабочему в фазе implementing: называет сообщение `run green`, велит ждать и не предлагает запускать
// RU: ворота green.
function expectWorkerGreenText(reason: string): void {
  expect(reason).toContain("run green");
  expect(reason).toMatch(/coordinator/i);
  expect(reason).toMatch(/\bwait/i);
  expect(reason).not.toContain("Continue with");
  expect(reason).not.toContain("aidlc-gate green");
}

const stopInput = (cwd: string, agentId?: string) =>
  input({ event: "Stop", cwd, agentId });

describe("worker stop in a phase run by the coordinator (stop-hook-worker-text#AC-1)", () => {
  it("tells a worker in phase implementing to send 'run green' and wait", async () => {
    // EN: Arrange once: a worker session; every sample enters phase implementing anew with its round.
    // RU: Подготовка один раз: сессия рабочего; каждый образец заново входит в фазу implementing со своим раундом.
    const root = makeSession("implementing", 0);

    // EN: The outcome is checked with `expect`, so a counterexample is reported as an assertion failure.
    // RU: Результат проверяется через `expect`, поэтому контрпример сообщается как отказ утверждения.
    const outcome = await fc.check(
      fc.asyncProperty(fc.integer({ min: 0, max: 50 }), async (round) => {
        enterPhase(root, "implementing", round);

        const result = await mainStop(stopInput(root), envWith(WORKER_VARS));

        expect(result.kind).toBe("block");
        expectWorkerGreenText(reasonOf(result));
      }),
      { numRuns: 25 },
    );
    expect(outcome.failed, fc.defaultReportMessage(outcome)).toBe(false);
  });

  // EN: Role runs: the agent id marks a worker whatever `AIDLC_ROLE` says.
  // RU: Запуски роли: идентификатор агента обозначает рабочего независимо от `AIDLC_ROLE`.
  const ROLE_RUNS: readonly (readonly [string, Vars])[] = [
    ["no process variables", undefined],
    ["AIDLC_ROLE=coordinator", { AIDLC_ROLE: "coordinator" }],
  ];

  it("treats a role run (agent id) like a worker", async () => {
    for (const [label, vars] of ROLE_RUNS) {
      // EN: Arrange: a bolt in phase implementing, round 1.
      // RU: Подготовка: болт в фазе implementing, раунд 1.
      const root = makeSession("implementing", 1);

      // EN: Act: a role run with an agent id stops.
      // RU: Действие: останавливается запуск роли с идентификатором агента.
      const role = stopInput(root, "agent-7f3e");
      const result = await mainStop(role, envWith(vars));

      // EN: Assert: blocked with the worker text.
      // RU: Проверка: заблокировано с текстом для рабочего.
      expect(result.kind, label).toBe("block");
      expectWorkerGreenText(reasonOf(result));
    }
  });

  it("still blocks once per phase entry for a worker", async () => {
    // EN: Arrange: a worker session with a bolt in phase implementing.
    // RU: Подготовка: сессия рабочего с болтом в фазе implementing.
    const root = makeSession("implementing", 1);
    const env = (): FakeEnv => envWith(WORKER_VARS);

    // EN: Act and assert: the first stop blocks with the worker text, the second is allowed, one event is recorded.
    // RU: Действие и проверка: первая остановка блокируется с текстом для рабочего, вторая разрешена, записано одно событие.
    const first = await mainStop(stopInput(root), env());
    expect(first.kind).toBe("block");
    expectWorkerGreenText(reasonOf(first));
    expect(await mainStop(stopInput(root), env())).toEqual({ kind: "allow" });
    expect(stopBlocks(root)).toBe(1);
    expect(stateOf(root).phase).toBe("implementing");

    // EN: The loop enters phase implementing anew: one more block with the worker text, then allow.
    // RU: Цикл заново входит в фазу implementing: еще одна блокировка с текстом для рабочего, затем разрешение.
    const state = stateOf(root);
    writeState(root, {
      ...state,
      history: [
        ...state.history,
        { at: NOW, event: "decide", from: "deciding", to: "implementing" },
      ],
    });
    const again = await mainStop(stopInput(root), env());
    expect(again.kind).toBe("block");
    expectWorkerGreenText(reasonOf(again));
    expect(await mainStop(stopInput(root), env())).toEqual({ kind: "allow" });
    expect(stopBlocks(root)).toBe(2);
  });
});

describe("stop with a command the session runs itself (stop-hook-worker-text#AC-2)", () => {
  it("keeps the original text for a worker in verifying, triaging, deciding, extending-tests", async () => {
    // EN: Arrange once: one session; every sample enters its phase anew before each stop.
    // RU: Подготовка один раз: одна сессия; каждый образец заново входит в свою фазу перед каждой остановкой.
    const root = makeSession("verifying", 1);

    // EN: For any worker-run phase and round, the worker gets the original text, identical to the one of a session
    // EN: without a worker marker.
    // RU: Для любой фазы, которую запускает рабочий, и любого раунда рабочий получает исходный текст, совпадающий с
    // RU: текстом сессии без отметки рабочего.
    const outcome = await fc.check(
      fc.asyncProperty(
        fc.constantFrom(...WORKER_RUN),
        fc.integer({ min: 0, max: 50 }),
        async (phase, round) => {
          enterPhase(root, phase, round);
          const worker = await mainStop(stopInput(root), envWith(WORKER_VARS));
          enterPhase(root, phase, round);
          const plain = await mainStop(stopInput(root), envWith(undefined));

          expect(worker.kind).toBe("block");
          expect(reasonOf(worker)).toBe(originalText(phase, round));
          expect(reasonOf(worker)).toBe(reasonOf(plain));
        },
      ),
      { numRuns: 40 },
    );
    expect(outcome.failed, fc.defaultReportMessage(outcome)).toBe(false);

    // EN: Contrast: only phase implementing, whose command the coordinator runs, changes the text for the worker.
    // RU: Контраст: только фаза implementing, команду которой запускает координатор, меняет текст для рабочего.
    enterPhase(root, "implementing", 1);
    const implementing = await mainStop(stopInput(root), envWith(WORKER_VARS));
    expect(implementing.kind).toBe("block");
    expect(reasonOf(implementing)).not.toBe(originalText("implementing", 1));
    expectWorkerGreenText(reasonOf(implementing));
  });

  // EN: Sessions without a worker marker: label, process variables (`undefined`: no snapshot), round.
  // RU: Сессии без отметки рабочего: метка, переменные процесса (`undefined`: снимка нет), раунд.
  const NO_MARKER: readonly (readonly [string, Vars, number])[] = [
    ["no process variables", undefined, 0],
    ["AIDLC_ROLE unset", {}, 1],
    ["AIDLC_ROLE empty", { AIDLC_ROLE: "" }, 2],
    ["AIDLC_ROLE=coordinator", { AIDLC_ROLE: "coordinator" }, 3],
  ];

  it("keeps the original text for a session without a worker marker in phase implementing", async () => {
    for (const [label, vars, round] of NO_MARKER) {
      // EN: Arrange: a bolt in phase implementing that the session executes itself.
      // RU: Подготовка: болт в фазе implementing, который выполняет сама сессия.
      const root = makeSession("implementing", round);

      // EN: Act: the session without a worker marker stops.
      // RU: Действие: останавливается сессия без отметки рабочего.
      const result = await mainStop(stopInput(root), envWith(vars));

      // EN: Assert: blocked with the exact original text.
      // RU: Проверка: заблокировано с точным исходным текстом.
      expect(result.kind, label).toBe("block");
      expect(reasonOf(result), label).toBe(originalText("implementing", round));
      expect(stopBlocks(root), label).toBe(1);
    }

    // EN: Contrast: the same state stopped by a worker gets a different text.
    // RU: Контраст: то же состояние при остановке рабочим получает другой текст.
    const root = makeSession("implementing", 1);
    const worker = await mainStop(stopInput(root), envWith(WORKER_VARS));
    expect(worker.kind).toBe("block");
    expect(reasonOf(worker)).not.toBe(originalText("implementing", 1));
    expectWorkerGreenText(reasonOf(worker));
  });
});
