// EN: Review findings of round 2 of the worker guard (story worker-human-only-guard): a program word or argument known
// EN: only at run time fails closed for a worker, launcher options are read per launcher, and ordinary test runs with
// EN: glob arguments or filters stay open.
// RU: Замечания второго раунда проверки защиты рабочих (история worker-human-only-guard): слово программы или аргумент,
// RU: известные только при запуске, ведут к запрету для рабочего, опции запускающих программ читаются по каждой из них,
// RU: а обычные запуски тестов с шаблонами в аргументах или фильтрами остаются доступными.
import { realpathSync } from "node:fs";
import { afterEach, expect, it } from "vitest";
import { cleanupTempDirs, makeRepo } from "../shared/test-helpers.js";
import { checkBash } from "./bash-rules.js";
import type { Caller } from "./path-rules.js";
import { roleOfAgentType } from "./types.js";
import { AGENT_TYPES, BOLT, view } from "./test-helpers.js";

afterEach(() => {
  cleanupTempDirs();
});

type Vars = Readonly<Record<string, string | undefined>>;
type CallerName = "worker" | "subagent" | "coordinator";

interface Who {
  readonly caller: Caller;
  readonly vars: Vars;
}

const INTENT = "demo-intent-1a2b3c4d";
const REQUIREMENTS = `memory-bank/intents/${INTENT}/requirements.md`;
const PROJECT_CONFIG = "memory-bank/autonomy.yaml";
const COORDINATOR_SESSION = /recorded by the coordinator session/;

const MAIN: Caller = { agentId: undefined, role: null };
const CALLERS: Readonly<Record<CallerName, Who>> = {
  worker: { caller: MAIN, vars: { AIDLC_ROLE: "worker" } },
  subagent: {
    caller: { agentId: "a-1", role: roleOfAgentType(AGENT_TYPES.implementer) },
    vars: {},
  },
  coordinator: { caller: MAIN, vars: {} },
};
const NAMES: readonly CallerName[] = ["worker", "subagent", "coordinator"];
const WORKERS: readonly CallerName[] = ["worker", "subagent"];

// EN: A repository whose intent level and project default are both `assisted`.
// RU: Репозиторий, у которого уровень намерения и проектный уровень по умолчанию равны `assisted`.
function repo(): string {
  return realpathSync(
    makeRepo({
      [REQUIREMENTS]: `---\nintent: ${INTENT}\nautonomy: assisted\n---\n\n# Requirements\n`,
      [PROJECT_CONFIG]: "schema: aidlc-autonomy/v1\ndefault_level: assisted\n",
    }),
  );
}

// EN: Decision as text: `allow` or `deny: <reason>`; `active` adds the view of a bolt in `implementing`.
// RU: Решение как текст: `allow` или `deny: <причина>`; `active` добавляет представление болта в `implementing`.
async function verdict(
  root: string,
  command: string,
  who: Who,
  active = false,
): Promise<string> {
  const result = await checkBash(command, {
    root,
    cwd: root,
    views: active ? [view(root, { phase: "implementing" })] : [],
    caller: who.caller,
    warn: () => undefined,
    vars: who.vars,
  });
  return result.kind === "allow" ? "allow" : `deny: ${result.reason}`;
}

// EN: Every line is denied for both worker callers, with and without an active bolt; `coordinator` adds the
// EN: coordinator-session wording to the expected reason.
// RU: Каждая строка запрещена обоим рабочим вызывающим, с активным болтом и без него; `coordinator` добавляет к
// RU: ожидаемой причине формулировку о сессии координатора.
async function expectWorkersDenied(
  root: string,
  lines: readonly string[],
  coordinator: boolean,
): Promise<void> {
  for (const line of lines) {
    for (const name of WORKERS) {
      for (const active of [false, true]) {
        const result = await verdict(root, line, CALLERS[name], active);
        const label = `${name}${active ? " active" : ""}: ${line}`;
        expect(result, label).toMatch(/^deny: /);
        if (coordinator) {
          expect(result, label).toMatch(COORDINATOR_SESSION);
        }
      }
    }
  }
}

// EN: Every line is allowed for each of `names`, with and without an active bolt.
// RU: Каждая строка разрешена каждому из `names`, с активным болтом и без него.
async function expectAllowed(
  root: string,
  lines: readonly string[],
  names: readonly CallerName[],
): Promise<void> {
  for (const line of lines) {
    for (const name of names) {
      for (const active of [false, true]) {
        expect(
          await verdict(root, line, CALLERS[name], active),
          `${name}${active ? " active" : ""}: ${line}`,
        ).toBe("allow");
      }
    }
  }
}

// EN: Human-only gate commands carried by a program word split across variables, built by eval or command substitution,
// EN: or by brace expansion of the arguments; no line names the tools as literal text (finding f-7cb8a7899bef).
// RU: Команды ворот только для человека, переданные словом программы, разбитым на переменные, собранным через eval или
// RU: подстановку команды, или раскрытием фигурных скобок в аргументах; ни одна строка не называет программы
// RU: литеральным текстом (замечание f-7cb8a7899bef).
const SPLIT_GATE_LINES: readonly string[] = [
  `A=integrations/specsmd/bin/aidlc-g; B='ate checkpoint --bolt ${BOLT} --name tests --approved-by Egor'; eval $A$B`,
  `$(printf %s%s integrations/specsmd/bin/aidlc-g 'ate finding accept --bolt ${BOLT} --finding f-3b9c0d1e2a4f --kind accepted --rationale r --approved-by Egor')`,
  `integrations/specsmd/bin/aidlc-g?te {checkpoint,--json} --bolt ${BOLT} --name tests {--approved-by=Egor,--json}`,
  "`printf 'aidlc-g%s' ate` {resume,--json} --bolt " +
    BOLT +
    " {--approved-by=Egor,--json}",
  `P=aidlc-g; Q=ate; $P$Q {abort,--json} --bolt ${BOLT} --reason r {--approved-by=Egor,--json}`,
  "$CMD",
];

it("f-7cb8a7899bef worker guard denies human-only gate commands split across words or built by eval, command substitution or brace expansion", async () => {
  const root = repo();
  await expectWorkersDenied(root, SPLIT_GATE_LINES, true);
});

it("f-7cb8a7899bef worker guard denies any simple command whose program word is not literal text and any eval", async () => {
  const root = repo();
  // EN: The program word holds a variable, a command substitution, a glob or a brace; the arguments look harmless.
  // RU: Слово программы содержит переменную, подстановку команды, шаблон или фигурные скобки; аргументы безобидны.
  const lines = [
    "$CMD",
    '"$PYTHON" -m pytest tests/test_x.py',
    "${TOOL:-ls} -la",
    "$(command -v ls) src",
    "`which ls` src",
    "l? src",
    "{ls,src}",
    'env "$CMD"',
    "eval ls -la",
    'eval "echo ok"',
  ];
  await expectWorkersDenied(root, lines, false);
});

it("f-7cb8a7899bef worker guard denies aidlc-gate and aidlc-run invocations with an expansion in their arguments", async () => {
  const root = repo();
  // EN: Variables, command substitutions, globs and braces in the arguments may build a human-only subcommand or an
  // EN: approval option, including in the position of an option value.
  // RU: Переменные, подстановки команд, шаблоны и фигурные скобки в аргументах могут собрать подкоманду только для
  // RU: человека или опцию одобрения, в том числе на месте значения опции.
  const lines = [
    "aidlc-gate --json $REST",
    `aidlc-gate status --bolt ${BOLT} --json $MORE`,
    'aidlc-gate red --bolt "$B"',
    'integrations/specsmd/bin/aidlc-gate status --bolt "$(cat bolt-id.txt)"',
    `aidlc-gate --json {resume,status} --bolt ${BOLT}`,
    `aidlc-gate --json r?sume --bolt ${BOLT}`,
    "aidlc-run --json $REST",
    `aidlc-run ask --intent ${INTENT} --bolt ${BOLT} --json $MORE`,
  ];
  await expectWorkersDenied(root, lines, true);
});

it("f-7cb8a7899bef literal ordinary commands and literal non-human-only gate commands of a worker stay allowed", async () => {
  const root = repo();
  const lines = [
    `aidlc-gate status --bolt ${BOLT} --json`,
    `aidlc-gate report --bolt ${BOLT} --json`,
    `aidlc-gate red --bolt ${BOLT}`,
    `integrations/specsmd/bin/aidlc-gate green --bolt ${BOLT}`,
    `aidlc-gate lock --bolt ${BOLT}`,
    `aidlc-run ask --intent ${INTENT} --bolt ${BOLT} --question "Which option?"`,
    `aidlc-run autonomy get --intent ${INTENT} --json`,
    "ls src/hook/*.test.ts",
    "cat docs/{a,b}.md",
    'echo "$HOME"',
    "grep -rn checkpoint src/gate",
    "git status",
  ];
  await expectAllowed(root, lines, WORKERS);
});

it("f-7cb8a7899bef the coordinator session still runs program words built at run time", async () => {
  const root = repo();
  await expectAllowed(
    root,
    [...SPLIT_GATE_LINES, "eval ls -la", '"$PYTHON" -m pytest tests/test_x.py'],
    ["coordinator"],
  );
});

it("f-e3c0b9a055c1 test runs with glob arguments and human-only-looking filters stay allowed for a worker", async () => {
  const root = repo();
  // EN: The program is vitest, a literal word; globs and filters are its arguments, not a gate command.
  // RU: Программа - vitest, литеральное слово; шаблоны и фильтры - ее аргументы, а не команда ворот.
  const lines = [
    "npx vitest run src/gate/loop/*.test.ts -t checkpoint",
    "npx vitest run --maxWorkers=2 src/gate/loop/*.test.ts -t checkpoint",
    "npx vitest run src/hook/*.test.ts autonomy",
    "npx vitest run src/gate/loop/commands-*.test.ts -t resume",
    "npx vitest run src/gate/loop/*.test.ts -t abort",
    "npx vitest run src/autonomy/*.test.ts inbox",
    `npx vitest run src/autonomy/*.test.ts && aidlc-gate red --bolt ${BOLT}`,
    `timeout "$T" npx vitest run x.test.ts && aidlc-gate green --bolt ${BOLT}`,
    `timeout 600 npx vitest run x.test.ts && aidlc-gate red --bolt ${BOLT}`,
    `timeout 600 npx vitest run src/gate/loop/*.test.ts -t checkpoint && aidlc-gate red --bolt ${BOLT}`,
    "node node_modules/vitest/vitest.mjs run src/gate/loop/*.test.ts -t checkpoint",
  ];
  await expectAllowed(root, lines, WORKERS);
});

it("f-e3c0b9a055c1 a test run filtered by autonomy next to aidlc-run autonomy get is allowed for every caller", async () => {
  const root = repo();
  const lines = [
    `npx vitest run src/autonomy/*.test.ts -t autonomy && aidlc-run autonomy get --intent ${INTENT} --json`,
  ];
  await expectAllowed(root, lines, NAMES);
});

it("f-e3c0b9a055c1 a run-time program word in the program position of npx or timeout is still denied for a worker", async () => {
  const root = repo();
  const lines = [
    `npx "$G" checkpoint --bolt ${BOLT} --name plan --approved-by h`,
    `timeout 600 "$G" resume --bolt ${BOLT} --approved-by h`,
    `npx vitest run src/hook/*.test.ts && $G abort --bolt ${BOLT} --reason r --approved-by h`,
  ];
  await expectWorkersDenied(root, lines, true);
});

// EN: A run-time program word right after a launcher option that takes no value (finding f-0711154ccedf).
// RU: Слово программы, известное только при запуске, сразу после опции запускающей программы без значения
// RU: (замечание f-0711154ccedf).
const FLAG_LAUNCHER_LINES: readonly string[] = [
  `stdbuf -oL "$G" checkpoint --bolt ${BOLT} --name plan --approved-by h`,
  `npx -y "$G" resume --bolt ${BOLT} --approved-by h`,
  `npx --yes "$G" resume --bolt ${BOLT} --approved-by h`,
  `setsid -w "$G" abort --bolt ${BOLT} --reason r --approved-by h`,
  `nice -5 "$G" budget --bolt ${BOLT} --add-rounds 1 --reason r --approved-by h`,
  `sudo -E "$G" budget --bolt ${BOLT} --add-rounds 1 --reason r --approved-by h`,
  `env -i "$G" checkpoint --bolt ${BOLT} --name plan --approved-by h`,
  `timeout --foreground 60 "$G" checkpoint --bolt ${BOLT} --name plan --approved-by h`,
  `nice -n 5 "$G" abort --bolt ${BOLT} --reason r --approved-by h`,
];

it("f-0711154ccedf worker guard denies a run-time program word after a launcher option that takes no value", async () => {
  const root = repo();
  await expectWorkersDenied(root, FLAG_LAUNCHER_LINES, true);
  await expectAllowed(root, FLAG_LAUNCHER_LINES, ["coordinator"]);
});

it("f-0711154ccedf literal programs after launcher options stay allowed for a worker", async () => {
  const root = repo();
  const lines = [
    "stdbuf -oL npx vitest run src/hook/*.test.ts -t checkpoint",
    "npx -y vitest run src/gate/loop/*.test.ts -t resume",
    "nice -n 10 npx vitest run src/hook/*.test.ts -t abort",
    "setsid -w npx vitest run src/autonomy/*.test.ts -t budget",
    "timeout -s KILL 600 npx vitest run src/gate/loop/*.test.ts -t checkpoint",
    "env -i PATH=/usr/bin npx vitest run src/hook/*.test.ts -t checkpoint",
    "flock -w 3600 /tmp/x.lock npx vitest run --maxWorkers=2 src/gate/loop/*.test.ts -t checkpoint",
    `stdbuf -oL aidlc-gate status --bolt ${BOLT} --json`,
  ];
  await expectAllowed(root, lines, WORKERS);
});

// EN: Gate commands after the reserved words time, command and exec with their own options (finding f-2c8f42812353).
// RU: Команды ворот после зарезервированных слов time, command и exec с их собственными опциями
// RU: (замечание f-2c8f42812353).
const RESERVED_OPTION_LINES: readonly string[] = [
  `time -p aidlc-gate checkpoint --bolt ${BOLT} --name plan --approved-by h`,
  `command -p aidlc-gate resume --bolt ${BOLT} --approved-by h`,
  `exec -a x aidlc-gate abort --bolt ${BOLT} --reason r --approved-by h`,
  `time -p integrations/specsmd/bin/aidlc-gate status --bolt ${BOLT} --approved-by h`,
  `command -p node integrations/specsmd/dist/bin/aidlc-gate.js budget --bolt ${BOLT} --add-rounds 1 --reason r --approved-by h`,
  "time -p aidlc-run inbox --json",
  `exec -a x "$G" checkpoint --bolt ${BOLT} --name plan --approved-by h`,
];

it("f-2c8f42812353 worker guard denies gate commands after time, command or exec with options", async () => {
  const root = repo();
  await expectWorkersDenied(root, RESERVED_OPTION_LINES, true);
  await expectAllowed(root, RESERVED_OPTION_LINES, ["coordinator"]);
});

it("f-2c8f42812353 literal non-human-only commands after time, command or exec with options stay allowed for a worker", async () => {
  const root = repo();
  const lines = [
    `time -p aidlc-gate status --bolt ${BOLT} --json`,
    `time -p aidlc-gate red --bolt ${BOLT}`,
    "command -p ls src",
    `exec -a runner aidlc-gate green --bolt ${BOLT}`,
    "time -p npx vitest run src/gate/loop/*.test.ts -t checkpoint",
  ];
  await expectAllowed(root, lines, WORKERS);
});
