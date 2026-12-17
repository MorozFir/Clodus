// EN: Review findings of the worker guard (story worker-human-only-guard): program words built at run time fail closed,
// EN: a plain `aidlc-gate lock` stays open to a worker, and the raise guard holds for every pair of levels.
// RU: Замечания проверки защиты рабочих (история worker-human-only-guard): слова программы, собираемые при запуске,
// RU: ведут к запрету, обычный `aidlc-gate lock` доступен рабочему, а защита от повышения действует для любой пары уровней.
import { realpathSync } from "node:fs";
import fc from "fast-check";
import { afterEach, expect, it } from "vitest";
import { assertProperty } from "../git/test-helpers.js";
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
const LEVELS = ["supervised", "assisted", "autonomous"] as const;
type Level = (typeof LEVELS)[number];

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

// EN: A repository whose intent level and project default are both `level`.
// RU: Репозиторий, у которого уровень намерения и проектный уровень по умолчанию равны `level`.
function repo(level: Level = "assisted"): string {
  return realpathSync(
    makeRepo({
      [REQUIREMENTS]: `---\nintent: ${INTENT}\nautonomy: ${level}\n---\n\n# Requirements\n`,
      [PROJECT_CONFIG]: `schema: aidlc-autonomy/v1\ndefault_level: ${level}\n`,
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

const RUN_FORMS: readonly ((args: string) => string)[] = [
  (args) => `aidlc-run ${args}`,
  (args) => `integrations/specsmd/bin/aidlc-run ${args}`,
  (args) => `"$CLAUDE_PROJECT_DIR"/integrations/specsmd/bin/aidlc-run ${args}`,
  (args) => `node integrations/specsmd/dist/bin/aidlc-run.js ${args}`,
];

// EN: Human-only gate commands whose program word or launcher is known only at run time (finding f-f3e20a34969a).
// RU: Команды ворот только для человека, слово программы или запускающая программа которых известны только при запуске
// RU: (замечание f-f3e20a34969a).
const RUN_TIME_GATE_LINES: readonly string[] = [
  `integrations/specsmd/bin/aidlc-g?te checkpoint --bolt ${BOLT} --name tests --approved-by "Egor Morozov"`,
  `aidlc-g?te checkpoint --bolt ${BOLT} --name plan --approved-by me`,
  `aidlc-gat[e] resume --bolt ${BOLT} --approved-by me`,
  `aidlc-gat* abort --bolt ${BOLT} --reason r --approved-by me`,
  `aidlc-ga$''te finding accept --bolt ${BOLT} --finding f-3b9c0d1e2a4f --kind accepted --rationale r --approved-by me`,
  `aidlc-ga$'\\x74'e checkpoint --bolt ${BOLT} --name plan --approved-by me`,
  `G=aidlc-gate; $G resume --bolt ${BOLT} --approved-by x`,
  `G=aidlc-gate; "$G" budget --bolt ${BOLT} --add-rounds 1 --reason r --approved-by x`,
  `\${G:-aidlc-gate} checkpoint --bolt ${BOLT} --name plan --approved-by me`,
  `$(echo aidlc-gate) checkpoint --bolt ${BOLT} --name plan --approved-by me`,
  `script -qc "aidlc-gate abort --bolt ${BOLT} --reason r --approved-by x" /dev/null`,
  `eval "aidlc-gate checkpoint --bolt ${BOLT} --name plan --approved-by me"`,
  `CMD='aidlc-gate checkpoint --bolt ${BOLT} --name plan --approved-by me'; bash -c "$CMD"`,
  `printf 'aidlc-gate budget --bolt ${BOLT} --add-rounds 1 --reason r --approved-by x\\n' > b.sh; sh b.sh`,
];

it("f-f3e20a34969a worker guard denies human-only gate commands whose program word is built at run time", async () => {
  const root = repo();
  for (const line of RUN_TIME_GATE_LINES) {
    for (const name of WORKERS) {
      for (const active of [false, true]) {
        const result = await verdict(root, line, CALLERS[name], active);
        const label = `${name}${active ? " active" : ""}: ${line}`;
        expect(result, label).toMatch(/^deny: /);
        expect(result, label).toMatch(COORDINATOR_SESSION);
      }
    }
  }
});

it("f-f3e20a34969a raise guard denies aidlc-run autonomy set whose program word is built at run time for every caller", async () => {
  const root = repo("assisted");
  const lines = [
    `integrations/specsmd/bin/aidlc-r?n autonomy set --intent ${INTENT} --level autonomous --set-by x`,
    `aidlc-ru[n] autonomy set --intent ${INTENT} --level autonomous --set-by x`,
    `aidlc-r$''un autonomy set --intent ${INTENT} --level autonomous --set-by x`,
    `R=aidlc-run; $R autonomy set --intent ${INTENT} --level autonomous --set-by x`,
    `script -qc "aidlc-run autonomy set --intent ${INTENT} --level autonomous --set-by x" /dev/null`,
  ];
  for (const line of lines) {
    for (const active of [false, true]) {
      const coordinator = await verdict(
        root,
        line,
        CALLERS.coordinator,
        active,
      );
      expect(coordinator, `coordinator: ${line}`).toMatch(/^deny: /);
      expect(coordinator, `coordinator: ${line}`).toContain("terminal");
      for (const name of WORKERS) {
        expect(
          await verdict(root, line, CALLERS[name], active),
          `${name}: ${line}`,
        ).toMatch(/^deny: /);
      }
    }
  }
});

it("f-62b76faab0fa an Orca worker may run plain aidlc-gate lock when the bolt id contains upstream", async () => {
  const root = repo();
  const lines = [
    "aidlc-gate lock --bolt upstream-relock-lock-kind",
    "integrations/specsmd/bin/aidlc-gate lock --bolt gate-upstream-relock-core-87d7fac1",
    `"$CLAUDE_PROJECT_DIR"/integrations/specsmd/bin/aidlc-gate lock --bolt upstream-relock-lock-kind`,
    "node integrations/specsmd/dist/bin/aidlc-gate.js lock --bolt gate-upstream-relock-core-87d7fac1",
  ];
  for (const line of lines) {
    for (const active of [false, true]) {
      expect(
        await verdict(root, line, CALLERS.worker, active),
        `${active ? "active" : "no bolt"}: ${line}`,
      ).toBe("allow");
    }
  }
});

it("f-62b76faab0fa an Orca worker is still denied lock with --upstream or with an expansion that may build it", async () => {
  const root = repo();
  const named = [
    "aidlc-gate lock --bolt upstream-relock-lock-kind --upstream dev",
    "aidlc-gate lock --bolt upstream-relock-lock-kind --upstream=dev",
    "aidlc-gate lock --upstream dev --bolt gate-upstream-relock-core-87d7fac1",
  ];
  for (const line of named) {
    for (const active of [false, true]) {
      const result = await verdict(root, line, CALLERS.worker, active);
      expect(result, line).toMatch(/^deny: /);
      expect(result, line).toContain("aidlc-gate lock --upstream");
      expect(result, line).toMatch(COORDINATOR_SESSION);
    }
  }
  // EN: An unquoted expansion in option position may expand to `--upstream dev`, so it fails closed.
  // RU: Неэкранированная подстановка на месте опции может раскрыться в `--upstream dev`, поэтому ведет к запрету.
  const built = [
    "aidlc-gate lock --bolt upstream-relock-lock-kind $OPTS",
    "aidlc-gate lock --bolt upstream-relock-lock-kind --$OPT dev",
  ];
  for (const line of built) {
    for (const active of [false, true]) {
      const result = await verdict(root, line, CALLERS.worker, active);
      expect(result, line).toMatch(/^deny: /);
      expect(result, line).toMatch(COORDINATOR_SESSION);
    }
  }
});

it("f-5b9405d5d97b property: aidlc-run autonomy set is denied for every raise of the level in effect and follows the caller otherwise", async () => {
  // EN: One repository per level in effect; the guard only reads them.
  // RU: Один репозиторий на каждый действующий уровень; защита их только читает.
  const roots: Readonly<Record<Level, string>> = {
    supervised: repo("supervised"),
    assisted: repo("assisted"),
    autonomous: repo("autonomous"),
  };
  const scopes = [`--intent ${INTENT}`, "--project"] as const;
  const levelOptions: readonly ((level: Level) => string)[] = [
    (level) => `--level ${level}`,
    (level) => `--level=${level}`,
  ];
  await assertProperty(
    fc.asyncProperty(
      fc.constantFrom(...NAMES),
      fc.constantFrom(...RUN_FORMS),
      fc.constantFrom(...scopes),
      fc.constantFrom(...levelOptions),
      fc.boolean(),
      async (name, form, scope, levelOption, active) => {
        for (const [currentRank, current] of LEVELS.entries()) {
          for (const [requestedRank, requested] of LEVELS.entries()) {
            const line = form(
              `autonomy set ${scope} ${levelOption(requested)} --set-by me`,
            );
            const result = await verdict(
              roots[current],
              line,
              CALLERS[name],
              active,
            );
            const label = `${name} at ${current}: ${line}`;
            if (requestedRank > currentRank) {
              expect(result, label).toMatch(/^deny: /);
              expect(result, label).toContain("terminal");
              expect(result, label).toContain("!");
            } else if (name === "coordinator") {
              expect(result, label).toBe("allow");
            } else {
              expect(result, label).toMatch(/^deny: /);
              expect(result, label).toMatch(COORDINATOR_SESSION);
            }
          }
        }
      },
    ),
    { numRuns: 40 },
  );
});
