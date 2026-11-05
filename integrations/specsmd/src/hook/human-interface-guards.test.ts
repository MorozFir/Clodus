// EN: Bypasses of the worker read-only rule and of the worker decision guard (stories worker-read-rule-bypasses and
// EN: launcher-and-decision-guard): sed labels and branches end at `;`, a quoted `~` is not the home directory, a worker
// EN: Bash call without a working directory is still checked, and zsh groups, launcher strings, `xargs` long options,
// EN: `coproc`, `trap`, `ssh` words and shells reading their script from input do not hide a human-only gate command.
// RU: Обходы правила только чтения рабочего и защиты решений рабочего (истории worker-read-rule-bypasses и
// RU: launcher-and-decision-guard): метки и переходы sed заканчиваются на `;`, `~` в кавычках - не домашний каталог,
// RU: вызов Bash рабочего без рабочего каталога все равно проверяется, а группы zsh, строки запускающих программ,
// RU: длинные опции `xargs`, `coproc`, `trap`, слова `ssh` и оболочки, читающие скрипт со входа, не скрывают команду
// RU: ворот только для человека.
import { realpathSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { assertProperty } from "../git/test-helpers.js";
import { cleanupTempDirs, makeRepo } from "../shared/test-helpers.js";
import { checkBash } from "./bash-rules.js";
import type { Caller } from "./path-rules.js";
import { preToolUse } from "./pre-tool-use.js";
import {
  AGENT_TYPES,
  BOLT,
  bashTool,
  makeEnv,
  makeWorkerFixture,
} from "./test-helpers.js";
import { roleOfAgentType, type HookDecision } from "./types.js";
import {
  readFormProblem,
  sedReadProblem,
  sedScriptProblem,
} from "./worker-read-forms.js";

afterEach(cleanupTempDirs);

type Vars = Readonly<Record<string, string | undefined>>;

interface Who {
  readonly caller: Caller;
  readonly vars: Vars;
}

const MAIN: Caller = { agentId: undefined, role: null };
const WORKER: Who = { caller: MAIN, vars: { AIDLC_ROLE: "worker" } };
const SUBAGENT: Who = {
  caller: { agentId: "a-1", role: roleOfAgentType(AGENT_TYPES.implementer) },
  vars: {},
};
const COORDINATOR: Who = { caller: MAIN, vars: {} };
const WORKERS: readonly (readonly [string, Who])[] = [
  ["worker", WORKER],
  ["subagent", SUBAGENT],
];

// EN: Arguments of a human-only abort decision.
// RU: Аргументы решения abort только для человека.
const ABORT = `abort --bolt ${BOLT} --reason r --approved-by h`;

// EN: A plain repository; the guard of the decisions needs no bolt.
// RU: Простой репозиторий; защите решений болт не нужен.
function repo(): string {
  return realpathSync(makeRepo({ "docs/readme.md": "docs\n" }));
}

// EN: Decision of the Bash guard as text: `allow` or `deny: <reason>`.
// RU: Решение защиты Bash как текст: `allow` или `deny: <причина>`.
async function verdict(root: string, line: string, who: Who): Promise<string> {
  const result = await checkBash(line, {
    root,
    cwd: root,
    views: [],
    caller: who.caller,
    warn: () => undefined,
    vars: who.vars,
  });
  return result.kind === "allow" ? "allow" : `deny: ${result.reason}`;
}

// EN: Every line is denied for the worker and the subagent caller.
// RU: Каждая строка запрещена рабочему и вызывающему-субагенту.
async function expectWorkersDenied(
  root: string,
  lines: readonly string[],
): Promise<void> {
  for (const line of lines) {
    for (const [name, who] of WORKERS) {
      expect(await verdict(root, line, who), `${name}: ${line}`).toMatch(
        /^deny: /,
      );
    }
  }
}

// EN: Every line is allowed for `who`.
// RU: Каждая строка разрешена вызывающему `who`.
async function expectAllowed(
  root: string,
  lines: readonly string[],
  who: Who,
  name: string,
): Promise<void> {
  for (const line of lines) {
    expect(await verdict(root, line, who), `${name}: ${line}`).toBe("allow");
  }
}

function reasonOf(decision: HookDecision): string {
  return decision.kind === "deny" ? decision.reason : "";
}

// ---------------------------------------------------------------------------
// EN: sed scripts: a label or branch command ends at `;`.
// RU: Скрипты sed: команда метки или перехода заканчивается на `;`.
// ---------------------------------------------------------------------------

// EN: Scripts that write a file or run a program after a label or a branch and `;`.
// RU: Скрипты, которые пишут файл или запускают программу после метки или перехода и `;`.
const WRITING_AFTER_LABEL = [
  "t;w /tmp/x",
  "b;e",
  ":a;w f",
  "t;s/a/b/w f",
  "T;W /tmp/x",
  "b end;w f;:end",
  ":a;N;$!ba;w /tmp/x",
  "/x/b;e date",
  "t;s/a/b/e",
];

// EN: Loops of labels and branches that only print.
// RU: Циклы меток и переходов, которые только печатают.
const PRINTING_LOOPS = [
  ":a;N;$!ba;p",
  "b end;p;:end",
  ":a;N;$!ba;s/\\n/ /g;p",
  "/x/b skip;p;:skip",
];

describe("worker-read-rule-bypasses#AC-1: sed labels and branches end at a semicolon", () => {
  it("f-115e18bdad50 sedScriptProblem reports a write or run command after a label or branch and a semicolon", () => {
    for (const script of PRINTING_LOOPS) {
      expect(sedScriptProblem(script), script).toBeNull();
    }
    for (const script of WRITING_AFTER_LABEL) {
      expect(sedScriptProblem(script), script).not.toBeNull();
    }
  });

  it("f-4ab36757dfee sedReadProblem and readFormProblem deny sed -n scripts that write or run after a label or branch", () => {
    for (const script of PRINTING_LOOPS) {
      expect(sedReadProblem(["-n", script, "src/x.ts"]), script).toBeNull();
      expect(
        readFormProblem(["sed", "-n", script, "src/x.ts"]),
        script,
      ).toBeNull();
    }
    for (const script of WRITING_AFTER_LABEL) {
      expect(
        sedReadProblem(["-n", script, "src/x.ts"]),
        script,
      ).not.toBeNull();
      expect(
        sedReadProblem(["-n", "-e", script, "src/x.ts"]),
        `-e ${script}`,
      ).not.toBeNull();
      expect(
        readFormProblem(["sed", "-n", script, "src/x.ts"]),
        script,
      ).not.toBeNull();
    }
  });

  it("f-4ab36757dfee a bolt worker running sed -n with a write after a branch is denied while a printing loop is allowed", async () => {
    const fx = await makeWorkerFixture();
    const decide = (line: string): Promise<HookDecision> =>
      preToolUse(bashTool(fx.worktree, line), {
        ...makeEnv(),
        vars: fx.orcaVars,
      });

    const written = await decide('sed -n "t;w /tmp/x" src/x.ts');
    const run = await decide('sed -n "b;e" src/x.ts');
    const loop = await decide("sed -n ':a;N;$!ba;p' src/x.ts");

    expect(loop.kind, reasonOf(loop)).toBe("allow");
    expect(written.kind, "t;w /tmp/x").toBe("deny");
    expect(run.kind, "b;e").toBe("deny");
  });

  it("f-115e18bdad50 property: any label or branch followed by a semicolon and a write or run command is a problem", async () => {
    const prefix = fc.constantFrom("", "p;", "1d;", "N;", "/x/p;");
    const branch = fc.constantFrom(
      "b",
      "t",
      "T",
      ":a",
      ": a",
      "ba",
      "b end",
      "t loop",
      "T x",
      "$!ba",
      "/x/b",
      "1,3t",
      "/y/!T done",
    );
    const separator = fc.constantFrom(";", " ;", "; ");
    const writer = fc.constantFrom(
      "w /tmp/x",
      "W /tmp/x",
      "w f",
      "e",
      "e date",
      "s/a/b/w /tmp/x",
      "s/a/b/gw f",
      "s/a/b/e",
      "s|a|b|w f",
      "1w f",
      "$e",
    );
    await assertProperty(
      fc.property(
        prefix,
        branch,
        separator,
        writer,
        (before, label, between, command) => {
          const script = `${before}${label}${between}${command}`;
          expect(sedScriptProblem(script), script).not.toBeNull();
        },
      ),
      { numRuns: 200 },
    );
  });
});

// ---------------------------------------------------------------------------
// EN: Quoted `~` targets and worker calls without a working directory.
// RU: Цели с `~` в кавычках и вызовы рабочего без рабочего каталога.
// ---------------------------------------------------------------------------

describe("worker-read-rule-bypasses#AC-2: quoted tilde and calls without cwd", () => {
  it("f-c24c91f82eba a quoted ~/ redirect target is a path under the working directory, not under the home directory", async () => {
    const fx = await makeWorkerFixture();
    // EN: The home directory lies inside the owned paths, so only the home reading of `~` would make the write allowed.
    // RU: Домашний каталог лежит внутри владеемых путей, поэтому запись разрешило бы только прочтение `~` как дома.
    const vars = { ...fx.orcaVars, HOME: join(fx.worktree, "src") };
    const decide = (line: string): Promise<HookDecision> =>
      preToolUse(bashTool(fx.worktree, line), { ...makeEnv(), vars });

    const unquoted = await decide("cat src/x.ts > ~/y.ts");
    const double = await decide('cat src/x.ts > "~/y.ts"');
    const single = await decide("cat src/x.ts > '~/y.ts'");

    expect(unquoted.kind, reasonOf(unquoted)).toBe("allow");
    expect(double.kind, 'cat src/x.ts > "~/y.ts"').toBe("deny");
    expect(single.kind, "cat src/x.ts > '~/y.ts'").toBe("deny");
  });

  it("f-c24c91f82eba a ~// redirect target is a path under the home directory as the shell expands it", async () => {
    const fx = await makeWorkerFixture();
    const vars = { ...fx.orcaVars, HOME: join(fx.worktree, "src") };

    const decision = await preToolUse(
      bashTool(fx.worktree, "cat src/x.ts > ~//y.ts"),
      { ...makeEnv(), vars },
    );

    expect(decision.kind, reasonOf(decision)).toBe("allow");
  });

  it("f-4ad0e7623f09 a worker-marked Bash call without cwd running a human-only gate command is denied", async () => {
    const fx = await makeWorkerFixture();
    const line = `aidlc-gate ${ABORT}`;
    const noCwd = { cwd: undefined };

    const marked = await preToolUse(bashTool("", line, noCwd), {
      ...makeEnv(),
      vars: { AIDLC_ROLE: "worker" },
    });
    const bound = await preToolUse(bashTool("", line, noCwd), {
      ...makeEnv(),
      vars: fx.orcaVars,
    });
    const coordinator = await preToolUse(bashTool("", line, noCwd), {
      ...makeEnv(),
      vars: {},
    });

    expect(coordinator.kind, reasonOf(coordinator)).toBe("allow");
    expect(marked.kind, "AIDLC_ROLE=worker").toBe("deny");
    expect(bound.kind, "bound Orca worker").toBe("deny");
  });
});

// ---------------------------------------------------------------------------
// EN: zsh grouping in the program word.
// RU: Группировка zsh в слове программы.
// ---------------------------------------------------------------------------

describe("worker-read-rule-bypasses#AC-3: zsh grouping in the program word", () => {
  it("f-be8eb5d37d4d a zsh group or alternation spelling aidlc-gate is denied for a worker", async () => {
    const root = repo();

    await expectAllowed(
      root,
      [`aidlc-gate status --bolt ${BOLT}`],
      WORKER,
      "worker",
    );
    await expectWorkersDenied(root, [
      `aidlc-g(a)te ${ABORT}`,
      `./integrations/specsmd/bin/aidlc-g(a)te ${ABORT}`,
      `integrations/specsmd/bin/aidlc-gat(e|x) ${ABORT}`,
    ]);
  });
});

// ---------------------------------------------------------------------------
// EN: Launchers that hide a human-only gate command.
// RU: Запускающие программы, скрывающие команду ворот только для человека.
// ---------------------------------------------------------------------------

describe("launcher-and-decision-guard#AC-1: launchers hiding a human-only gate command", () => {
  it("f-03d51c139a11 a substitution of the outer double quotes inside a single-quoted gate argument of a launcher command string is denied for a worker", async () => {
    const root = repo();
    // EN: The outer shell expands `$(...)` inside its double quotes, so the inner shell receives the literal subcommand.
    // RU: Внешняя оболочка раскрывает `$(...)` внутри своих двойных кавычек, поэтому внутренняя получает литеральную
    // RU: подкоманду.
    const inner = `"aidlc-gate '$(echo abort)' --bolt ${BOLT} --reason r"`;

    await expectAllowed(
      root,
      [
        `env bash -c "aidlc-gate status --bolt ${BOLT}"`,
        `su -c "aidlc-gate status --bolt ${BOLT}"`,
        `env bash -c "aidlc-gate escalate --bolt ${BOLT} --reason 'why'"`,
      ],
      WORKER,
      "worker",
    );
    await expectWorkersDenied(root, [
      `env bash -c ${inner}`,
      `su -c ${inner}`,
      `script -qc ${inner}`,
      `sudo sh -c ${inner}`,
      `timeout 5 bash -c ${inner}`,
      `bash -c ${inner}`,
    ]);
  });

  it("f-11214ba1099d xargs with a long option and a separate value before aidlc-gate is denied for a worker", async () => {
    const root = repo();

    await expectAllowed(
      root,
      ["xargs -n1 echo", "xargs --max-args 1 echo"],
      WORKER,
      "worker",
    );
    await expectAllowed(
      root,
      [`xargs --max-args 1 aidlc-gate ${ABORT}`],
      COORDINATOR,
      "coordinator",
    );
    await expectWorkersDenied(root, [
      `xargs --max-args 1 aidlc-gate ${ABORT}`,
      `xargs --max-procs 2 aidlc-gate ${ABORT}`,
      `xargs --delimiter x --max-args 1 aidlc-gate ${ABORT}`,
      `xargs --arg-file /dev/null aidlc-gate ${ABORT}`,
    ]);
  });

  it("f-11214ba1099d property: any xargs long option with a separate value before aidlc-gate is denied for a worker", async () => {
    const root = repo();
    const option = fc.oneof(
      fc
        .constantFrom("--max-args", "--max-procs", "--max-chars")
        .chain((name) =>
          fc.integer({ min: 1, max: 4096 }).map((n) => `${name} ${String(n)}`),
        ),
      fc.constantFrom("x", ",", ":").map((value) => `--delimiter ${value}`),
      fc
        .constantFrom("/dev/null", "list.txt")
        .map((value) => `--arg-file ${value}`),
      fc
        .constantFrom("SLOT", "N")
        .map((value) => `--process-slot-var ${value}`),
    );
    const decision = fc.constantFrom(
      `abort --bolt ${BOLT} --reason r`,
      `checkpoint --bolt ${BOLT} --name plan`,
      `resume --bolt ${BOLT}`,
      `budget --bolt ${BOLT} --add-rounds 1 --reason more`,
    );
    await assertProperty(
      fc.asyncProperty(
        fc.array(option, { minLength: 1, maxLength: 3 }),
        decision,
        async (options, args) => {
          const line = `xargs ${options.join(" ")} aidlc-gate ${args}`;
          expect(await verdict(root, line, WORKER), line).toMatch(/^deny: /);
        },
      ),
      { numRuns: 50 },
    );
  });

  it("f-42ff26b7e693 coproc and trap running a human-only gate command are denied for a worker", async () => {
    const root = repo();

    await expectAllowed(
      root,
      ["trap 'rm -f out.tmp' EXIT", "coproc cat"],
      WORKER,
      "worker",
    );
    await expectAllowed(
      root,
      [`coproc aidlc-gate ${ABORT}`, `trap 'aidlc-gate ${ABORT}' EXIT`],
      COORDINATOR,
      "coordinator",
    );
    await expectWorkersDenied(root, [
      `coproc aidlc-gate ${ABORT}`,
      `trap 'aidlc-gate ${ABORT}' EXIT`,
      `trap "aidlc-gate ${ABORT}" EXIT; true`,
    ]);
  });

  it("f-fac8eb31064e ssh remote-command words with a quoted substitution naming the gate subcommand are denied for a worker", async () => {
    const root = repo();

    await expectAllowed(
      root,
      [`ssh localhost aidlc-gate status --bolt ${BOLT}`],
      WORKER,
      "worker",
    );
    await expectWorkersDenied(root, [
      `ssh localhost aidlc-gate '$(echo abort)' --bolt ${BOLT} --reason r`,
      `ssh localhost 'aidlc-gate $(echo abort)' --bolt ${BOLT} --reason r`,
    ]);
  });

  it("f-fc28115d103a a worker shell that reads its script from input is denied even when the line names no gate program", async () => {
    const root = repo();
    const lines = [
      "echo YWlkbGMtZ2F0ZQ== | base64 -d | sh",
      "sh < script.sh",
      "bash -s < run.sh",
      "cat run.sh | bash",
    ];

    await expectAllowed(root, lines, COORDINATOR, "coordinator");
    await expectAllowed(
      root,
      ["echo hi | grep h", "printf x | wc -c"],
      WORKER,
      "worker",
    );
    await expectWorkersDenied(root, lines);
  });
});
