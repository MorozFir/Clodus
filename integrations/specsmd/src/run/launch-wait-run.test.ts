// EN: Tests of the production runner of the two-step Orca launch (story readiness-timeout-reported AC-1, AC-2): the
// EN: runner executes `prepare`, the readiness wait and `argv` through an injected process runner; a wait that times
// EN: out is a refusal naming the terminal and the task is never sent; the skill names a command timeout above the
// EN: wait timeout. Orca never runs: the process runner answers it.
// RU: Тесты рабочего исполнителя двухшагового запуска Orca (история readiness-timeout-reported AC-1, AC-2): исполнитель
// RU: выполняет `prepare`, ожидание готовности и `argv` через подставленный запуск процессов; истекшее ожидание -
// RU: отказ с именем терминала, и задание никогда не отправляется; навык называет тайм-аут команды больше тайм-аута
// RU: ожидания. Orca никогда не запускается: за него отвечает запуск процессов.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ExecTimeoutError } from "../shared/errors.js";
import type { ExecOptions, ExecResult } from "../shared/exec.js";
import { REPOSITORY_ROOT } from "../shared/test-helpers.js";
import * as launchModule from "./launch.js";
import {
  TERMINAL_PLACEHOLDER,
  buildOrcaLaunch,
  type OrcaLaunch,
  type OrcaLaunchInput,
} from "./launch.js";
import { WAIT_TIMEOUT_MS, waitTimeoutMessage } from "./launch-wait.js";
import { RunRefusedError, type RunExec } from "./types.js";

// EN: Expected export of `launch.ts`: runs `prepare`, then `wait` and `argv` with the terminal handle printed by
// EN: `prepare` in place of `{terminal}`; resolves with that handle after `argv` ran.
// RU: Ожидаемый экспорт `launch.ts`: выполняет `prepare`, затем `wait` и `argv` с дескриптором терминала, напечатанным
// RU: `prepare`, вместо `{terminal}`; разрешается этим дескриптором после выполнения `argv`.
interface LaunchRunner {
  runOrcaLaunch(
    launch: OrcaLaunch,
    exec: RunExec,
  ): Promise<{ readonly terminal: string }>;
}

const runner = launchModule as unknown as Partial<LaunchRunner>;

const INPUT: OrcaLaunchInput = {
  binary: "orca-ide",
  bolt: "core-long-1a2b3c4d",
  root: "/work/topic",
  worktree: "/work/bolt-core-long-1a2b3c4d",
  brief: "/work/topic/memory-bank/bolts/core-long-1a2b3c4d/run/brief.md",
  profile:
    "/work/topic/memory-bank/bolts/core-long-1a2b3c4d/run/permissions.json",
  model: "opus",
  effort: "high",
};

const TERMINAL = "term_f068261e-b572-4eca-90c1-608d96cfa851";

function result(
  argv: readonly string[],
  status: number,
  stdout: string,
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

// EN: Output of `terminal create --json` as Orca prints it.
// RU: Вывод `terminal create --json` в том виде, в котором его печатает Orca.
const CREATED = `${JSON.stringify(
  {
    id: "d9466e52-20e1-421d-86cc-c20d2feb1468",
    ok: true,
    result: {
      terminal: {
        handle: TERMINAL,
        title: INPUT.bolt,
        surface: "visible",
      },
    },
  },
  null,
  2,
)}\n`;

// EN: Output of a satisfied `terminal wait --for tui-idle --json`.
// RU: Вывод выполненного `terminal wait --for tui-idle --json`.
const READY = `${JSON.stringify({
  id: "e8bed3e4-8e1f-4451-b523-2bb477a3b070",
  ok: true,
  result: {
    wait: {
      handle: TERMINAL,
      condition: "tui-idle",
      satisfied: true,
      status: "running",
      exitCode: null,
    },
  },
})}\n`;

// EN: How the readiness wait times out: Orca exits non-zero, Orca reports the condition unsatisfied, or the process
// EN: runner kills the wait at its own timeout.
// RU: Как истекает ожидание готовности: Orca завершается ненулевым кодом, Orca сообщает невыполненное условие, или
// RU: запуск процессов завершает ожидание по собственному тайм-ауту.
type WaitOutcome = "ready" | "orca-exit" | "unsatisfied" | "runner-timeout";

const TIMEOUTS: readonly WaitOutcome[] = [
  "orca-exit",
  "unsatisfied",
  "runner-timeout",
];

interface Call {
  readonly argv: readonly string[];
  readonly options: ExecOptions | undefined;
}

interface RecordingExec {
  readonly exec: RunExec;
  readonly calls: Call[];
}

const isStep = (argv: readonly string[], words: readonly string[]): boolean =>
  words.every((word, at) => argv[at + 1] === word);

// EN: Process runner that answers the three Orca steps; the wait answers by `outcome`.
// RU: Запуск процессов, отвечающий на три шага Orca; ожидание отвечает по `outcome`.
function orcaExec(outcome: WaitOutcome): RecordingExec {
  const calls: Call[] = [];
  const exec: RunExec = (argv, options) => {
    calls.push({ argv: [...argv], options });
    if (isStep(argv, ["terminal", "create"])) {
      return Promise.resolve(result(argv, 0, CREATED));
    }
    if (isStep(argv, ["terminal", "wait"])) {
      if (outcome === "runner-timeout") {
        return Promise.reject(
          new ExecTimeoutError(argv, options?.timeoutMs ?? 120_000),
        );
      }
      if (outcome === "orca-exit") {
        return Promise.resolve(
          result(
            argv,
            1,
            "",
            `${JSON.stringify({ id: "x", ok: false, error: { code: "timeout", message: `timed out waiting for tui-idle on ${TERMINAL}` } })}\n`,
          ),
        );
      }
      if (outcome === "unsatisfied") {
        return Promise.resolve(
          result(
            argv,
            0,
            READY.replace('"satisfied":true', '"satisfied":false'),
          ),
        );
      }
      return Promise.resolve(result(argv, 0, READY));
    }
    if (isStep(argv, ["orchestration", "worker-start"])) {
      return Promise.resolve(
        result(
          argv,
          0,
          `${JSON.stringify({ id: "y", ok: true, result: { dispatchId: "ctx_8a60eb414365" } })}\n`,
        ),
      );
    }
    return Promise.reject(new Error(`unexpected process ${argv.join(" ")}`));
  };
  return { exec, calls };
}

const workerStarts = (calls: readonly Call[]): Call[] =>
  calls.filter((call) => isStep(call.argv, ["orchestration", "worker-start"]));

const waits = (calls: readonly Call[]): Call[] =>
  calls.filter((call) => isStep(call.argv, ["terminal", "wait"]));

// EN: The error a promise rejects with, `null` when it resolves.
// RU: Ошибка, с которой отклоняется обещание, `null`, если оно выполняется.
const rejectionOf = (promise: Promise<unknown>): Promise<unknown> =>
  promise.then(
    () => null,
    (error: unknown) => error,
  );

describe("Orca launch runner", () => {
  it("readiness-timeout-reported#AC-1 timed out wait fails naming the terminal and does not run worker-start", async () => {
    for (const outcome of TIMEOUTS) {
      // EN: Arrange.
      // RU: Подготовка.
      expect(typeof runner.runOrcaLaunch, "runOrcaLaunch export").toBe(
        "function",
      );
      const launch = buildOrcaLaunch(INPUT);
      const recording = orcaExec(outcome);

      // EN: Act.
      // RU: Действие.
      const error = await rejectionOf(
        runner.runOrcaLaunch?.(launch, recording.exec) ?? Promise.resolve(),
      );

      // EN: Assert: a refusal (exit 3) with the timeout message of the terminal; the wait ran for that terminal and
      // EN: the task was never handed to it.
      // RU: Проверка: отказ (код 3) с сообщением о тайм-ауте терминала; ожидание выполнено для этого терминала, а
      // RU: задание ему не передано.
      expect(error, outcome).toBeInstanceOf(RunRefusedError);
      expect((error as { exitCode?: number }).exitCode, outcome).toBe(3);
      expect((error as Error).message, outcome).toContain(
        waitTimeoutMessage(TERMINAL),
      );
      expect(waits(recording.calls), outcome).toHaveLength(1);
      expect(waits(recording.calls)[0]?.argv, outcome).toContain(TERMINAL);
      expect(workerStarts(recording.calls), outcome).toEqual([]);
    }
  });

  it("readiness-timeout-reported#AC-1 a ready terminal gets worker-start after the wait, both with the handle printed by prepare", async () => {
    // EN: Arrange.
    // RU: Подготовка.
    expect(typeof runner.runOrcaLaunch, "runOrcaLaunch export").toBe(
      "function",
    );
    const launch = buildOrcaLaunch(INPUT);
    const recording = orcaExec("ready");

    // EN: Act.
    // RU: Действие.
    const run = await runner.runOrcaLaunch?.(launch, recording.exec);

    // EN: Assert: `prepare`, `wait`, `argv` in this order, the placeholder replaced by the handle, and a process
    // EN: timeout of the wait above the timeout Orca waits, so the runner never kills a wait that is still running.
    // RU: Проверка: `prepare`, `wait`, `argv` в этом порядке, заполнитель заменен дескриптором, а тайм-аут процесса
    // RU: ожидания больше тайм-аута, который ждет Orca, поэтому исполнитель не прерывает еще идущее ожидание.
    expect(run?.terminal).toBe(TERMINAL);
    const substitute = (argv: readonly string[]): string[] =>
      argv.map((word) => (word === TERMINAL_PLACEHOLDER ? TERMINAL : word));
    expect(recording.calls.map((call) => call.argv)).toEqual([
      launch.prepare,
      substitute(launch.wait),
      substitute(launch.argv),
    ]);
    const waitTimeout = waits(recording.calls)[0]?.options?.timeoutMs;
    expect(typeof waitTimeout).toBe("number");
    expect(waitTimeout ?? 0).toBeGreaterThan(WAIT_TIMEOUT_MS);
  });

  it("readiness-timeout-reported#AC-2 skill text names a command timeout above the wait timeout", () => {
    // EN: Arrange.
    // RU: Подготовка.
    const text = readFileSync(
      join(
        REPOSITORY_ROOT,
        ".specsmd",
        "aidlc",
        "skills",
        "construction",
        "bolt-start.md",
      ),
      "utf8",
    ).replace(/\s+/g, " ");

    // EN: Act: the milliseconds the skill names as the command timeout of the readiness wait.
    // RU: Действие: миллисекунды, которые навык называет тайм-аутом команды ожидания готовности.
    const number = (raw: string): number => Number(raw.replace(/[,_ ]/g, ""));
    const named = [
      ...text.matchAll(/command timeout\D{0,40}?(\d[\d,_]*)\s*ms\b/gi),
      ...text.matchAll(/(\d[\d,_]*)\s*ms\b[^.]{0,20}?command timeout/gi),
    ].map((match) => number(match[1] ?? ""));

    // EN: Assert: the skill names a command timeout and every one it names exceeds the wait timeout of `launch.wait`.
    // RU: Проверка: навык называет тайм-аут команды, и каждый названный больше тайм-аута ожидания `launch.wait`.
    expect(text).toContain("launch.wait");
    expect(named.length).toBeGreaterThan(0);
    for (const value of named) {
      expect(value).toBeGreaterThan(WAIT_TIMEOUT_MS);
    }
    const wait = buildOrcaLaunch(INPUT).wait;
    expect(Number(wait[wait.indexOf("--timeout-ms") + 1])).toBe(
      WAIT_TIMEOUT_MS,
    );
  });
});
