// EN: Tests of the environment of the test processes the gates start (story green-gate-clean-environment AC-1, AC-2):
// EN: the worker marker variables and the variables of the client session are not inherited, `PATH`, `HOME` and the
// EN: variables the gate passes itself stay, so the gate gives the same result in a worker and in the coordinator.
// RU: Тесты окружения тестовых процессов, которые запускают ворота (история green-gate-clean-environment AC-1, AC-2):
// RU: переменные маркера рабочего и переменные сеанса клиента не наследуются, `PATH`, `HOME` и переменные, которые
// RU: ворота передают сами, остаются, поэтому ворота дают одинаковый результат в рабочем и в координаторе.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, makeTempDir } from "../../shared/test-helpers.js";
import { runStep } from "./run-step.js";
import { runTestCommand } from "./run-tests.js";
import { makeEffective } from "./test-helpers.js";

const NODE = process.execPath;

// EN: Environment of a worker terminal: the worker marker and the variables of the client session.
// RU: Окружение терминала рабочего: маркер рабочего и переменные сеанса клиента.
const WORKER_ENV: Readonly<Record<string, string>> = {
  AIDLC_ROLE: "worker",
  AIDLC_BACKEND: "orca",
  AIDLC_BOLT: "core-long-1a2b3c4d",
  AIDLC_COORDINATOR_ROOT: "/work/topic",
  CLAUDECODE: "1",
  CLAUDE_CODE_ENTRYPOINT: "cli",
  CLAUDE_CODE_SSE_PORT: "41234",
};

const WORKER_NAMES = Object.keys(WORKER_ENV);

// EN: Values of `process.env` before a test changed them, restored after each test.
// RU: Значения `process.env` до изменения тестом, восстанавливаемые после каждого теста.
const saved = new Map<string, string | undefined>();

function setEnv(values: Readonly<Record<string, string | undefined>>): void {
  for (const [name, value] of Object.entries(values)) {
    if (!saved.has(name)) {
      saved.set(name, process.env[name]);
    }
    if (value === undefined) {
      Reflect.deleteProperty(process.env, name);
    } else {
      process.env[name] = value;
    }
  }
}

// EN: The gate process as a worker terminal or as the coordinator (no worker variable).
// RU: Процесс ворот как терминал рабочего или как координатор (без переменных рабочего).
function asWorker(): void {
  setEnv(WORKER_ENV);
}

function asCoordinator(): void {
  setEnv(Object.fromEntries(WORKER_NAMES.map((name) => [name, undefined])));
}

afterEach(() => {
  for (const [name, value] of saved) {
    if (value === undefined) {
      Reflect.deleteProperty(process.env, name);
    } else {
      process.env[name] = value;
    }
  }
  saved.clear();
  cleanupTempDirs();
});

// EN: Script of a test process: writes the probed variables to the file of `argv[1]` and a vitest JSON report to the
// EN: file of `argv[2]` (when given) whose single test fails when it sees a worker variable; exits 1 then.
// RU: Скрипт тестового процесса: пишет проверяемые переменные в файл `argv[1]` и JSON-отчет vitest в файл `argv[2]`
// RU: (если задан), единственный тест которого падает, если видит переменную рабочего; тогда завершается с кодом 1.
const PROBE = [
  "const fs = require('fs');",
  `const names = ${JSON.stringify([...WORKER_NAMES, "PATH", "HOME", "AIDLC_PROBE"])};`,
  "const seen = {};",
  "for (const name of names) { if (process.env[name] !== undefined) seen[name] = process.env[name]; }",
  "fs.writeFileSync(process.argv[1], JSON.stringify(seen));",
  `const leaked = ${JSON.stringify(WORKER_NAMES)}.filter((name) => process.env[name] !== undefined);`,
  "const status = leaked.length === 0 ? 'passed' : 'failed';",
  "const report = { testResults: [{ name: 'probe.ts', status, assertionResults: [{ ancestorTitles: ['probe'], title: 'environment', status, failureMessages: leaked.length === 0 ? [] : ['inherited ' + leaked.join(',')] }] }] };",
  "if (process.argv[2] !== undefined) fs.writeFileSync(process.argv[2], JSON.stringify(report));",
  "console.log('leaked=' + leaked.join(','));",
  "process.exit(leaked.length === 0 ? 0 : 1);",
].join("\n");

const readSeen = (file: string): Record<string, string> =>
  JSON.parse(readFileSync(file, "utf8")) as Record<string, string>;

describe("environment of gate test processes", () => {
  it("green-gate-clean-environment#AC-1 test child does not inherit worker variables", async () => {
    // EN: Arrange: the gate runs in a worker terminal; the test command runs outside a repository (no lock domain).
    // RU: Подготовка: ворота работают в терминале рабочего; команда тестов выполняется вне репозитория (без блокировки).
    asWorker();
    const cwd = makeTempDir("aidlc-clean-env-");
    const testSeen = join(cwd, "test-seen.json");
    const stepSeen = join(cwd, "step-seen.json");

    // EN: Act: the test command of the gate and a test step (coverage) with a variable the gate passes itself.
    // RU: Действие: команда тестов ворот и тестовый шаг (покрытие) с переменной, которую ворота передают сами.
    await runTestCommand({
      cwd,
      config: makeEffective(),
      command: [NODE, "-e", PROBE, testSeen, "{out}"],
    });
    await runStep({
      cwd,
      command: [NODE, "-e", PROBE, stepSeen],
      env: { AIDLC_PROBE: "probe-value" },
      testRun: true,
    });

    // EN: Assert: no worker or client session variable reached either child; PATH, HOME and the passed variable did.
    // RU: Проверка: ни одна переменная рабочего или сеанса клиента не дошла до дочерних процессов; PATH, HOME и
    // RU: переданная переменная дошли.
    for (const [label, file] of [
      ["test command", testSeen],
      ["test step", stepSeen],
    ] as const) {
      const seen = readSeen(file);
      for (const name of WORKER_NAMES) {
        expect(seen[name], `${label}: ${name}`).toBeUndefined();
      }
      expect(seen["PATH"], label).toBe(process.env["PATH"]);
      expect(seen["HOME"], label).toBe(process.env["HOME"]);
    }
    expect(readSeen(stepSeen)["AIDLC_PROBE"]).toBe("probe-value");
  });

  it("green-gate-clean-environment#AC-2 results match with and without worker environment", async () => {
    // EN: Arrange: the same tree and command, run once from a worker and once from the coordinator.
    // RU: Подготовка: одно и то же дерево и команда, запущенные один раз из рабочего и один раз из координатора.
    const cwd = makeTempDir("aidlc-clean-env-");
    const seen = join(cwd, "seen.json");
    const config = makeEffective();
    const runBoth = async (): Promise<{
      test: Awaited<ReturnType<typeof runTestCommand>>;
      step: Awaited<ReturnType<typeof runStep>>;
    }> => ({
      test: await runTestCommand({
        cwd,
        config,
        command: [NODE, "-e", PROBE, seen, "{out}"],
      }),
      step: await runStep({
        cwd,
        command: [NODE, "-e", PROBE, seen],
        testRun: true,
      }),
    });

    // EN: Act.
    // RU: Действие.
    asWorker();
    const worker = await runBoth();
    asCoordinator();
    const coordinator = await runBoth();

    // EN: Assert: the same exit status, report and output; the coordinator run passes.
    // RU: Проверка: одинаковые код завершения, отчет и вывод; запуск координатора проходит.
    expect(coordinator.test.exitStatus).toBe(0);
    expect(coordinator.test.report?.tests.map((test) => test.status)).toEqual([
      "passed",
    ]);
    expect(worker.test.exitStatus).toBe(coordinator.test.exitStatus);
    expect(worker.test.report).toEqual(coordinator.test.report);
    expect(worker.test.problem).toBe(coordinator.test.problem);
    expect(worker.step.exitStatus).toBe(coordinator.step.exitStatus);
    expect(worker.step.output).toBe(coordinator.step.output);
  });
});
