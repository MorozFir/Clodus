// EN: Tests of the permission profile written by `aidlc-run start` (story worker-permission-profile AC-1..AC-3, runner
// EN: side): file and settings form per bolt type, write paths inside the worktree, allowed and denied commands, and how
// EN: each backend carries the profile.
// RU: Тесты профиля разрешений, который пишет `aidlc-run start` (история worker-permission-profile AC-1..AC-3, сторона
// RU: исполнителя): файл и форма настроек для каждого типа болта, пути записи внутри worktree, разрешенные и запрещенные
// RU: команды и то, как каждый бэкенд несет профиль.
// EN: Orca messages and plain commands of a worker (stories worker-reads-orca-messages AC-1, AC-2 and
// EN: worker-profile-basics AC-1, AC-2): rules are checked with the rule matcher of the worker hook.
// RU: Сообщения Orca и простые команды рабочего (истории worker-reads-orca-messages AC-1, AC-2 и
// RU: worker-profile-basics AC-1, AC-2): правила проверяются сопоставителем правил хука рабочего.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { parse } from "yaml";
import { HUMAN_ONLY_GATE_COMMANDS } from "../hook/types.js";
import { bashRuleMatches } from "../hook/worker-profile.js";
import { REPOSITORY_ROOT, makeTempDir } from "../shared/test-helpers.js";
import { buildPermissionProfile } from "./profile.js";
import {
  B,
  BOLT_OF_TYPE,
  BOLT_TYPES,
  INTENT,
  cleanEnv,
  cleanupTempDirs,
  field,
  makeFakeExec,
  makeRunFixture,
  ownedPathOf,
  profilePath,
  resultOf,
  runRun,
  startBolt,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

interface Profile {
  readonly allow: string[];
  readonly deny: string[];
  readonly defaultMode: unknown;
}

function readProfile(path: unknown): Profile {
  expect(typeof path).toBe("string");
  expect(existsSync(String(path))).toBe(true);
  const parsed = JSON.parse(readFileSync(String(path), "utf8")) as {
    permissions?: { allow?: unknown; deny?: unknown; defaultMode?: unknown };
  };
  const permissions = parsed.permissions ?? {};
  expect(Array.isArray(permissions.allow)).toBe(true);
  expect(Array.isArray(permissions.deny)).toBe(true);
  return {
    allow: (permissions.allow ?? []) as string[],
    deny: (permissions.deny ?? []) as string[],
    defaultMode: permissions.defaultMode,
  };
}

const WRITE_RULE = /^(Edit|Write|MultiEdit|NotebookEdit)\(/;
const bash = (rules: readonly string[]): string[] =>
  rules.filter((rule) => rule.startsWith("Bash("));
const someRule = (rules: readonly string[], text: string): boolean =>
  rules.some((rule) => rule.includes(text));

describe("permission profile of a started run", () => {
  it("worker-permission-profile#AC-1 every bolt type gets run/permissions.json in the settings form with dontAsk and the result points to it", async () => {
    for (const type of BOLT_TYPES) {
      const fixture = makeRunFixture();
      const bolt = BOLT_OF_TYPE[type];
      const result = await startBolt(fixture, bolt, "subagent");
      expect(result["permission_profile"], type).toBe(
        profilePath(fixture.root, bolt),
      );
      const profile = readProfile(result["permission_profile"]);
      expect(profile.defaultMode, type).toBe("dontAsk");
      expect(profile.allow.length, type).toBeGreaterThan(0);
      expect(profile.deny.length, type).toBeGreaterThan(0);
      expect(
        [...profile.allow, ...profile.deny].every(
          (rule) => typeof rule === "string",
        ),
        type,
      ).toBe(true);
    }
  });

  it("worker-permission-profile#AC-2 write rules stay inside the worktree for the bolt directory, the owned paths and the unit directory", async () => {
    const fixture = makeRunFixture();
    const result = await startBolt(fixture, B.long, "orca");
    const worktree = String(result["worktree"]);
    const profile = readProfile(result["permission_profile"]);
    const writes = profile.allow.filter((rule) => WRITE_RULE.test(rule));
    expect(writes.length).toBeGreaterThan(0);
    for (const rule of writes) {
      expect(rule).toContain(worktree);
    }
    expect(someRule(writes, `${worktree}/memory-bank/bolts/${B.long}`)).toBe(
      true,
    );
    expect(someRule(writes, `${worktree}/${ownedPathOf(B.long)}`)).toBe(true);
    expect(
      someRule(writes, `${worktree}/memory-bank/intents/${INTENT}/units/core`),
    ).toBe(true);
    expect(
      someRule(
        writes,
        `${worktree}/memory-bank/intents/${INTENT}/requirements.md`,
      ),
    ).toBe(false);
    expect(profile.allow).not.toContain("Edit");
    expect(profile.allow).not.toContain("Write");
  });

  it("worker-permission-profile#AC-2 commands of the verification profile, the toolkit and local git are allowed; push, gh, human-only gate commands and guarded writes are denied", async () => {
    const fixture = makeRunFixture();
    const result = await startBolt(fixture, B.long, "orca");
    const profile = readProfile(result["permission_profile"]);
    const allowed = bash(profile.allow);
    for (const command of [
      "npm run build -w integrations/specsmd",
      "npm run typecheck -w integrations/specsmd",
      "npm run lint -w integrations/specsmd",
      "npx vitest run",
      "aidlc-git",
      "aidlc-gate",
      "aidlc-models",
      "aidlc-run ask",
      "git add",
      "git commit",
      "git status",
      "git diff",
      "git log",
    ]) {
      expect(someRule(allowed, command), command).toBe(true);
    }
    expect(someRule(allowed, "aidlc-run start")).toBe(false);
    expect(allowed).not.toContain("Bash(aidlc-run:*)");
    expect(allowed).not.toContain("Bash");
    expect(allowed).not.toContain("Bash(*)");
    expect(someRule(allowed, "git push")).toBe(false);
    const denied = bash(profile.deny);
    expect(denied.some((rule) => rule.startsWith("Bash(git push"))).toBe(true);
    expect(denied.some((rule) => rule.startsWith("Bash(gh"))).toBe(true);
    for (const command of [
      "checkpoint",
      "resume",
      "abort",
      "budget",
      "finding accept",
      "conflict resolve",
      "lock --upstream",
    ]) {
      expect(someRule(denied, `aidlc-gate ${command}`), command).toBe(true);
      expect(
        someRule(denied, `integrations/specsmd/bin/aidlc-gate ${command}`),
        `launcher ${command}`,
      ).toBe(true);
    }
    const guarded = profile.deny.filter((rule) => WRITE_RULE.test(rule));
    expect(someRule(guarded, "verification")).toBe(true);
    expect(someRule(guarded, ".claude")).toBe(true);
    expect(someRule(guarded, "run-state.json")).toBe(true);
  });

  it("worker-permission-profile#AC-3 an Orca start carries the profile and AIDLC_ROLE=worker in the launch of the worker", async () => {
    const fixture = makeRunFixture();
    const result = await startBolt(fixture, B.short, "orca");
    const prepare = field(result, "launch")["prepare"] as string[] | undefined;
    const command = prepare?.[prepare.indexOf("--command") + 1] ?? "";
    expect(command).toContain("AIDLC_ROLE=worker AIDLC_BACKEND=orca");
    expect(command).toContain("--permission-mode dontAsk");
    expect(command).toContain(
      `--settings '${profilePath(fixture.root, B.short)}'`,
    );
  });

  it("worker-permission-profile#AC-3 a subagent spawn carries the bolt worker agent type whose definition sets tools and permissionMode dontAsk", async () => {
    const fixture = makeRunFixture();
    const result = await startBolt(fixture, B.short, "subagent");
    const spawn = field(result, "spawn");
    expect(spawn["agent_type"]).toBe("aidlc-bolt-worker");
    const file = join(
      REPOSITORY_ROOT,
      ".claude",
      "agents",
      "aidlc-bolt-worker.md",
    );
    expect(existsSync(file)).toBe(true);
    const text = existsSync(file) ? readFileSync(file, "utf8") : "";
    const frontmatter = /^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? "";
    const definition = (parse(frontmatter) ?? {}) as Record<string, unknown>;
    expect(definition["name"]).toBe("aidlc-bolt-worker");
    expect(definition["permissionMode"]).toBe("dontAsk");
    expect(definition["tools"]).toBeDefined();
  });
});

describe("worker allow list without aidlc-run finish", () => {
  it("finish-refused-for-worker the worker allow list has no aidlc-run finish rule in any launcher form while the other allow and deny rules stay", async () => {
    const root = makeTempDir("aidlc-profile-");
    const worktree = join(root, "wt");
    const bolt = "demo-unit-runner-1a2b3c4d";
    // EN: The program forms of a toolkit launcher: bare name, repository-relative and absolute launcher paths.
    // RU: Формы программы запускающего скрипта: голое имя, путь относительно репозитория и абсолютные пути.
    const forms = (program: string): string[] => [
      program,
      `integrations/specsmd/bin/${program}`,
      `./integrations/specsmd/bin/${program}`,
      `${worktree}/integrations/specsmd/bin/${program}`,
      `${root}/integrations/specsmd/bin/${program}`,
    ];

    const profile = await buildPermissionProfile({
      root,
      bolt,
      intent: INTENT,
      unit: "demo-unit",
      type: "tdd-verified-construction-bolt",
      worktree,
      ownedPaths: ["src/**"],
    });
    const { allow, deny } = profile.permissions;

    for (const form of forms("aidlc-run")) {
      expect(allow, form).toContain(`Bash(${form} ask:*)`);
      for (const command of ["start", "answer", "autonomy set"]) {
        expect(deny, `${form} ${command}`).toContain(
          `Bash(${form} ${command}:*)`,
        );
      }
    }
    for (const program of ["aidlc-git", "aidlc-gate", "aidlc-models"]) {
      for (const form of forms(program)) {
        expect(allow, form).toContain(`Bash(${form}:*)`);
      }
    }
    for (const command of [
      "git add",
      "git commit",
      "git status",
      "git diff",
      "git log",
      "sed -n",
      "git grep",
    ]) {
      expect(allow, command).toContain(`Bash(${command}:*)`);
    }
    expect(allow).toContain(`Edit(/${worktree}/src/**)`);
    expect(allow).toContain(`Bash(cd ${worktree})`);
    expect(deny).toContain("Bash(git push:*)");
    expect(deny).toContain("Bash(gh:*)");
    for (const command of HUMAN_ONLY_GATE_COMMANDS) {
      for (const form of [
        ...forms("aidlc-gate"),
        "node integrations/specsmd/dist/bin/aidlc-gate.js",
      ]) {
        expect(deny, `${form} ${command}`).toContain(
          `Bash(${form} ${command}:*)`,
        );
      }
    }
    for (const form of forms("aidlc-run")) {
      expect(allow, form).not.toContain(`Bash(${form} finish ${bolt}:*)`);
    }
    expect(allow.filter((rule) => rule.includes("finish"))).toEqual([]);
  });
});

// EN: Bolt of the profiles built directly and the completion script the brief tells the worker to run.
// RU: Болт профилей, построенных напрямую, и скрипт завершения, который задание велит запустить рабочему.
const DIRECT_BOLT = "demo-unit-runner-1a2b3c4d";
const COMPLETE_SCRIPT = ".specsmd/aidlc/scripts/bolt-complete.cjs";

interface Rules {
  readonly allow: readonly string[];
  readonly deny: readonly string[];
}

// EN: Rules of a direct profile and the coordinator root it was built for.
// RU: Правила прямого профиля и корень координатора, для которого он построен.
interface DirectRules extends Rules {
  readonly root: string;
}

// EN: Rules of a profile of `DIRECT_BOLT` built in an empty root, with the given Orca program names.
// RU: Правила профиля `DIRECT_BOLT`, построенного в пустом корне, с заданными именами программы Orca.
async function directRules(
  orcaBinaries?: readonly string[],
): Promise<DirectRules> {
  const root = makeTempDir("aidlc-profile-");
  const profile = await buildPermissionProfile({
    root,
    bolt: DIRECT_BOLT,
    intent: INTENT,
    unit: "demo-unit",
    type: "tdd-verified-construction-bolt",
    worktree: join(root, "wt"),
    ownedPaths: ["src/**"],
    ...(orcaBinaries === undefined ? {} : { orcaBinaries }),
  });
  return { ...profile.permissions, root };
}

describe("worker profile: edit-only path rules", () => {
  it("edit-only-path-rules#AC-1 allow and deny of a generated profile contain no Write( entry", async () => {
    // EN: Arrange: a directly built profile and a profile written by a started run.
    // RU: Подготовка: напрямую построенный профиль и профиль, записанный запущенным запуском.
    const direct = await directRules();
    const fixture = makeRunFixture();
    const result = await startBolt(fixture, B.simple, "orca");
    const started = readProfile(result["permission_profile"]);

    // EN: Act and assert: every allow and deny list has no `Write(...)` path rule.
    // RU: Действие и проверка: ни в одном списке allow и deny нет правила пути `Write(...)`.
    for (const rules of [direct, started]) {
      for (const rule of [...rules.allow, ...rules.deny]) {
        expect(rule.startsWith("Write("), rule).toBe(false);
      }
      expect(
        [...rules.allow, ...rules.deny].filter((rule) =>
          rule.startsWith("Write("),
        ),
      ).toEqual([]);
    }
  });

  it("edit-only-path-rules#AC-2 every allow and deny path pattern keeps its Edit( rule", async () => {
    // EN: Arrange: the guarded path patterns of the worktree and of the coordinator root.
    // RU: Подготовка: защищённые шаблоны путей worktree и корня координатора.
    const rules = await directRules();
    const worktree = join(rules.root, "wt");
    const boltDir = `${worktree}/memory-bank/bolts/${DIRECT_BOLT}`;
    const unitDir = `memory-bank/intents/${INTENT}/units/demo-unit`;
    const verificationDir = `memory-bank/bolts/${DIRECT_BOLT}/verification`;
    const gateFiles = [
      "state.json",
      "findings.json",
      "test-lock.json",
      "conflicts.json",
      "gates/**",
    ];
    const allowPatterns = [
      boltDir,
      `${boltDir}/**`,
      `${worktree}/src/**`,
      `${worktree}/${unitDir}`,
      `${worktree}/${unitDir}/**`,
    ];
    const denyPatterns = [
      ...new Set(
        [worktree, rules.root].flatMap((base) => [
          ...gateFiles.map((file) => `${base}/${verificationDir}/${file}`),
          `${base}/.claude/**`,
          `${base}/memory-bank/intents/${INTENT}/run-state.json`,
        ]),
      ),
    ];

    // EN: Act and assert: every old Write path pattern is present as its Edit rule.
    // RU: Действие и проверка: каждый прежний шаблон пути Write присутствует как правило Edit.
    for (const pattern of allowPatterns) {
      expect(rules.allow, pattern).toContain(`Edit(/${pattern})`);
      expect(rules.allow, pattern).not.toContain(`Write(/${pattern})`);
    }
    for (const pattern of denyPatterns) {
      expect(rules.deny, pattern).toContain(`Edit(/${pattern})`);
      expect(rules.deny, pattern).not.toContain(`Write(/${pattern})`);
    }
  });
});

// EN: The completion command of the brief: `node` with the absolute completion script of the coordinator root.
// RU: Команда завершения из задания: `node` с абсолютным скриптом завершения корня координатора.
const completeCommand = (root: string, bolt: string): string =>
  `node ${root}/${COMPLETE_SCRIPT} ${bolt}`;

// EN: Some allow rule matches the command.
// RU: Какое-либо правило allow совпадает с командой.
const allowedBy = (rules: Rules, command: string): boolean =>
  rules.allow.some((rule) => bashRuleMatches(rule, command, "allow"));

// EN: The command runs without a prompt: an allow rule matches and no deny rule does.
// RU: Команда выполняется без запроса: совпадает правило allow и не совпадает ни одно правило deny.
const permitted = (rules: Rules, command: string): boolean =>
  allowedBy(rules, command) &&
  !rules.deny.some((rule) => bashRuleMatches(rule, command, "deny"));

// EN: Arguments of the `orchestration` commands Orca prints to a worker.
// RU: Аргументы команд `orchestration`, которые Orca печатает рабочему.
const ORCHESTRATION_ARGS = [
  "check --json",
  "inbox --limit 200 --json",
  'ask --question "choose a or b" --options "a,b" --timeout-ms 300000 --json',
] as const;

// EN: Resolved Orca binaries: Linux outside a worker terminal, a development build, `ORCA_CLI_COMMAND` with a path.
// RU: Разрешенные программы Orca: Linux вне терминала рабочего, сборка разработки, `ORCA_CLI_COMMAND` с путем.
const RESOLVED_BINARIES = ["orca-ide", "orca-dev", "/opt/orca/bin/orca-ide"];

describe("worker profile: Orca messages", () => {
  it("worker-reads-orca-messages#AC-1 allows orca orchestration bare and with the resolved binary", async () => {
    for (const binary of RESOLVED_BINARIES) {
      // EN: Arrange: a profile whose only resolved Orca binary is `binary`.
      // RU: Подготовка: профиль, единственная разрешенная программа Orca которого - `binary`.
      const rules = await directRules([binary]);

      for (const program of ["orca", binary]) {
        for (const args of ORCHESTRATION_ARGS) {
          // EN: Act and assert: the bare form Orca prints and the resolved form both run.
          // RU: Действие и проверка: выполняются и голая форма, которую печатает Orca, и разрешенная форма.
          const command = `${program} orchestration ${args}`;
          expect(permitted(rules, command), `${binary}: ${command}`).toBe(true);
        }
      }
    }
  });

  it("worker-reads-orca-messages#AC-1 an orca start with a development Orca writes a profile that allows orca orchestration bare and as orca-dev", async () => {
    // EN: Arrange: `ORCA_DEV_REPO_ROOT` resolves the binary to `orca-dev`.
    // RU: Подготовка: `ORCA_DEV_REPO_ROOT` разрешает программу как `orca-dev`.
    const fixture = makeRunFixture();
    const fake = makeFakeExec(fixture);

    // EN: Act.
    // RU: Действие.
    const run = await runRun(
      fixture,
      ["start", B.long, "--backend", "orca", "--json"],
      {
        exec: fake.exec,
        env: cleanEnv({ ORCA_DEV_REPO_ROOT: "/opt/orca-src" }),
      },
    );

    // EN: Assert: the written profile allows both forms.
    // RU: Проверка: записанный профиль разрешает обе формы.
    expect(run.code, run.stderr).toBe(0);
    const profile = readProfile(resultOf(run)["permission_profile"]);
    for (const program of ["orca", "orca-dev"]) {
      const command = `${program} orchestration check --json`;
      expect(permitted(profile, command), command).toBe(true);
    }
  });

  it("worker-reads-orca-messages#AC-2 orca alone and other orca commands are not allowed", async () => {
    // EN: Arrange.
    // RU: Подготовка.
    const rules = await directRules(["orca-dev"]);

    // EN: Act and assert: the boundary lies at the `orchestration` word for both program forms.
    // RU: Действие и проверка: граница проходит по слову `orchestration` для обеих форм программы.
    for (const program of ["orca", "orca-dev"]) {
      for (const command of [
        program,
        `${program} status --json`,
        `${program} terminal send --terminal t1 --text x`,
        `${program} terminal create --command sh`,
        `${program} worktree rm --worktree path:/w`,
        `${program} orchestrationx check`,
      ]) {
        expect(allowedBy(rules, command), command).toBe(false);
      }
      expect(
        permitted(rules, `${program} orchestration check --json`),
        program,
      ).toBe(true);
    }
  });

  it("worker-reads-orca-messages#AC-2 property: no allow rule matches an orca subcommand other than orchestration", async () => {
    // EN: Arrange: one profile per resolved binary.
    // RU: Подготовка: по одному профилю на разрешенную программу.
    const profiles = new Map<string, Rules>();
    for (const binary of RESOLVED_BINARIES) {
      profiles.set(binary, await directRules([binary]));
    }
    const subcommand = fc
      .oneof(
        fc.constantFrom(
          "status",
          "terminal",
          "worktree",
          "repo",
          "open",
          "agent",
          "config",
          "update",
          "orchestrate",
          "orchestrations",
        ),
        fc.stringMatching(/^[a-z][a-z-]{0,14}$/),
      )
      .filter((word) => word !== "orchestration");
    const args = fc.array(fc.stringMatching(/^[a-z0-9:_-]{1,10}$/), {
      maxLength: 3,
    });

    // EN: Act and assert: the other subcommand is never allowed, while `orchestration` with the same arguments is.
    // RU: Действие и проверка: другая подкоманда никогда не разрешена, а `orchestration` с теми же аргументами разрешена.
    fc.assert(
      fc.property(
        fc.constantFrom(...RESOLVED_BINARIES),
        fc.boolean(),
        subcommand,
        args,
        (binary, bare, word, rest) => {
          const rules = profiles.get(binary) ?? { allow: [], deny: [] };
          const program = bare ? "orca" : binary;
          const tail = rest.length === 0 ? "" : ` ${rest.join(" ")}`;
          expect(allowedBy(rules, `${program} ${word}${tail}`)).toBe(false);
          expect(permitted(rules, `${program} orchestration${tail}`)).toBe(
            true,
          );
        },
      ),
      { includeErrorInReport: true },
    );
  });
});

describe("worker profile: plain commands of the bolt type", () => {
  it("worker-profile-basics#AC-1 allows date, echo and which", async () => {
    // EN: Arrange.
    // RU: Подготовка.
    const rules = await directRules();

    // EN: Act and assert: the commands run with and without arguments.
    // RU: Действие и проверка: команды выполняются с аргументами и без них.
    for (const command of [
      "date",
      "date -u +%Y-%m-%dT%H:%M:%SZ",
      "echo",
      "echo done",
      'echo "stage complete"',
      "which node",
      "which npx git",
    ]) {
      expect(permitted(rules, command), command).toBe(true);
    }
  });

  it("worker-profile-basics#AC-2 allows the completion script of the bolt with node and no other node command", async () => {
    // EN: Arrange.
    // RU: Подготовка.
    const rules = await directRules();

    // EN: Act and assert: the command of the brief runs; other scripts, inline code and other bolts do not.
    // RU: Действие и проверка: команда задания выполняется; другие скрипты, встроенный код и другие болты - нет.
    expect(permitted(rules, completeCommand(rules.root, DIRECT_BOLT))).toBe(
      true,
    );
    for (const command of [
      "node",
      `node ${COMPLETE_SCRIPT}`,
      `node ${COMPLETE_SCRIPT} ${DIRECT_BOLT}`,
      `node ${rules.root}/${COMPLETE_SCRIPT}`,
      completeCommand(rules.root, "other-unit-runner-1a2b3c4d"),
      "node -e 'process.exit(0)'",
      "node --eval 1",
      "node -p 1",
      "node .specsmd/aidlc/scripts/artifact-validator.cjs",
      "node integrations/specsmd/dist/bin/aidlc-gate.js status",
      "node /tmp/bolt-complete.cjs",
    ]) {
      expect(allowedBy(rules, command), command).toBe(false);
    }
  });

  it("worker-profile-basics#AC-2 property: no allow rule matches a node script other than the completion script of the bolt", async () => {
    // EN: Arrange.
    // RU: Подготовка.
    const rules = await directRules();
    const allowed = completeCommand(rules.root, DIRECT_BOLT);
    const otherScript = fc
      .tuple(
        fc.array(fc.stringMatching(/^[a-z0-9._-]{1,8}$/), { maxLength: 3 }),
        fc.stringMatching(/^[a-z0-9_-]{1,10}\.(?:js|cjs|mjs|ts)$/),
        fc.array(fc.stringMatching(/^[a-z0-9-]{1,10}$/), { maxLength: 2 }),
      )
      .map(([dirs, file, rest]) =>
        [`node ${[...dirs, file].join("/")}`, ...rest].join(" "),
      );
    const otherBolt = fc
      .stringMatching(/^[a-z][a-z0-9]{0,6}(?:-[a-z0-9]{1,6}){1,3}$/)
      .filter((bolt) => bolt !== DIRECT_BOLT)
      .map((bolt) => completeCommand(rules.root, bolt));
    const command = fc
      .oneof(otherScript, otherBolt)
      .filter((text) => text !== allowed && !text.startsWith(`${allowed} `));

    // EN: Act and assert: no other node command is allowed, while the completion script of the bolt is.
    // RU: Действие и проверка: никакая другая команда node не разрешена, а скрипт завершения болта разрешен.
    fc.assert(
      fc.property(command, (text) => {
        expect(allowedBy(rules, text)).toBe(false);
        expect(permitted(rules, allowed)).toBe(true);
      }),
      { includeErrorInReport: true },
    );
  });

  it("worker-profile-basics#AC-1 worker-profile-basics#AC-2 an orca start writes a profile that allows date, echo, which and the completion script of the started bolt", async () => {
    // EN: Arrange.
    // RU: Подготовка.
    const fixture = makeRunFixture();

    // EN: Act.
    // RU: Действие.
    const result = await startBolt(fixture, B.long, "orca");

    // EN: Assert.
    // RU: Проверка.
    const profile = readProfile(result["permission_profile"]);
    for (const command of [
      "date -u",
      "echo done",
      "which node",
      completeCommand(fixture.root, B.long),
    ]) {
      expect(permitted(profile, command), command).toBe(true);
    }
    expect(allowedBy(profile, completeCommand(fixture.root, B.short))).toBe(
      false,
    );
    expect(allowedBy(profile, `node ${COMPLETE_SCRIPT} ${B.long}`)).toBe(false);
  });
});
