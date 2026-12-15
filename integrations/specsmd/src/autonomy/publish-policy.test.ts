// EN: Tests of the push-mr predicate: the seven push-mr commands, delegation of the two intent commands at level
// EN: `autonomous` and the limit on the target branch of the intent.
// RU: Тесты предиката push-mr: семь команд push-mr, делегирование двух команд намерения на уровне `autonomous` и
// RU: ограничение целевой ветки намерения.
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  makeTempDir,
  writeFiles,
} from "../shared/test-helpers.js";
import { classifyCommandLine } from "./command-kind.js";
import { runDecideAllowedCommand, type CommandResult } from "./commands.js";
import {
  classifyPublishInvocation,
  decidePublish,
  type PublishCaller,
  type PublishInvocation,
  type PushMrCommand,
} from "./publish-policy.js";
import type { AutonomyLevel } from "./rules.js";

afterEach(cleanupTempDirs);

const INTENT = "demo-publish-1a2b3c4d";
const LEVELS: readonly AutonomyLevel[] = [
  "supervised",
  "assisted",
  "autonomous",
];

const PUBLISH: PublishInvocation = {
  tool: "aidlc-git",
  args: ["publish", "--intent", INTENT, "--confirm"],
};
const MERGE: PublishInvocation = {
  tool: "aidlc-git",
  args: ["pr", "merge", "--intent", INTENT, "--confirm"],
};
const INTENT_COMMANDS: readonly PublishInvocation[] = [PUBLISH, MERGE];

// EN: Requirements of the intent; `target: null` leaves out the `git:` block.
// RU: Требования намерения; `target: null` опускает блок `git:`.
function requirements(level: string | null, target: string | null): string {
  return [
    "---",
    ...(target === null
      ? []
      : [
          "git:",
          "  schema: aidlc-git-state/v2",
          "  topic_branch: feature/x",
          `  target_branch: ${target}`,
        ]),
    `intent: ${INTENT}`,
    "phase: construction",
    ...(level === null ? [] : [`autonomy: ${level}`]),
    "---",
    "",
    "# Requirements",
    "",
  ].join("\n");
}

function makeRoot(
  level: string | null,
  target: string | null,
  files: Record<string, string> = {},
): string {
  const root = makeTempDir("aidlc-publish-");
  writeFiles(root, {
    [`memory-bank/intents/${INTENT}/requirements.md`]: requirements(
      level,
      target,
    ),
    ...files,
  });
  return root;
}

const shownOf = (invocation: PublishInvocation): string =>
  [invocation.tool, ...invocation.args].join(" ");

function decideAllowed(
  root: string,
  env: Readonly<Record<string, string | undefined>>,
  ...argv: string[]
): Promise<CommandResult> {
  return runDecideAllowedCommand(argv, {
    root,
    env,
    now: () => "2026-12-15T18:00:00Z",
  });
}

function jsonOf(result: CommandResult, label: string): Record<string, unknown> {
  expect(result.exitCode, `${label} ${result.stderr}`).toBe(0);
  return JSON.parse(result.stdout) as Record<string, unknown>;
}

describe("push-mr commands (push-mr-decision-parity AC-1)", () => {
  it("push-mr-decision-parity AC-1 classifies the seven push-mr commands", () => {
    // EN: Arrange: one invocation per push-mr command and invocations that are not push-mr commands.
    // RU: Подготовка: по одному вызову на команду push-mr и вызовы, не являющиеся командами push-mr.
    const named: readonly {
      invocation: PublishInvocation;
      name: PushMrCommand;
    }[] = [
      { invocation: PUBLISH, name: "aidlc-git publish --confirm" },
      { invocation: MERGE, name: "aidlc-git pr merge --confirm" },
      {
        invocation: { tool: "git", args: ["push", "origin", "feature/x"] },
        name: "git push",
      },
      {
        invocation: { tool: "git", args: ["-C", "sub", "push"] },
        name: "git push",
      },
      {
        invocation: {
          tool: "gh",
          args: ["pr", "create", "--base", "dev", "--title", "demo"],
        },
        name: "gh pr create",
      },
      {
        invocation: { tool: "gh", args: ["pr", "merge", "12", "--merge"] },
        name: "gh pr merge",
      },
      {
        invocation: {
          tool: "glab",
          args: ["mr", "create", "--target-branch", "dev", "--title", "demo"],
        },
        name: "glab mr create",
      },
      {
        invocation: { tool: "glab", args: ["mr", "merge", "12"] },
        name: "glab mr merge",
      },
    ];
    const other: readonly PublishInvocation[] = [
      { tool: "aidlc-git", args: ["publish", "--intent", INTENT] },
      { tool: "aidlc-git", args: ["pr", "merge", "--intent", INTENT] },
      { tool: "aidlc-git", args: ["status"] },
      { tool: "git", args: ["status"] },
      { tool: "gh", args: ["pr", "view", "12"] },
      { tool: "glab", args: ["mr", "list"] },
    ];

    // EN: Act and assert: each push-mr invocation is named, the others are not push-mr commands.
    // RU: Действие и проверка: каждый вызов push-mr назван, остальные не являются командами push-mr.
    for (const { invocation, name } of named) {
      expect(classifyPublishInvocation(invocation), shownOf(invocation)).toBe(
        name,
      );
    }
    for (const invocation of other) {
      expect(
        classifyPublishInvocation(invocation),
        shownOf(invocation),
      ).toBeNull();
    }
  });

  it("push-mr-decision-parity AC-1 classifyCommandLine names the seven push-mr commands with kind push-mr", () => {
    const lines: readonly { line: string; name: PushMrCommand }[] = [
      {
        line: `aidlc-git publish --intent ${INTENT} --confirm`,
        name: "aidlc-git publish --confirm",
      },
      {
        line: `/opt/clodus/bin/aidlc-git publish --intent ${INTENT} --confirm`,
        name: "aidlc-git publish --confirm",
      },
      {
        line: `aidlc-git pr merge --intent ${INTENT} --confirm`,
        name: "aidlc-git pr merge --confirm",
      },
      { line: "git push origin feature/x", name: "git push" },
      {
        line: "gh pr create --base dev --title demo --body text",
        name: "gh pr create",
      },
      { line: "gh pr merge 12 --merge", name: "gh pr merge" },
      {
        line: "glab mr create --target-branch dev --title demo",
        name: "glab mr create",
      },
      { line: "glab mr merge 12", name: "glab mr merge" },
    ];

    for (const { line, name } of lines) {
      const result = classifyCommandLine(line);

      expect(result, line).toMatchObject({
        status: "decision",
        value: { command: name, kind: "push-mr" },
      });
    }
  });
});

describe("delegation of the intent commands (push-mr-decision-parity AC-2)", () => {
  it("push-mr-decision-parity AC-2 delegates only the two intent commands", async () => {
    // EN: Arrange: intent at level autonomous with target dev, called from the main session.
    // RU: Подготовка: намерение уровня autonomous с целью dev, вызов из основной сессии.
    const root = makeRoot("autonomous", "dev");
    const humanOnly: readonly PublishInvocation[] = [
      { tool: "git", args: ["push", "origin", "feature/x"] },
      { tool: "gh", args: ["pr", "create", "--base", "dev"] },
      { tool: "gh", args: ["pr", "merge", "12"] },
      { tool: "glab", args: ["mr", "create", "--target-branch", "dev"] },
      { tool: "glab", args: ["mr", "merge", "12"] },
      { tool: "aidlc-git", args: ["publish", "--confirm"] },
      { tool: "aidlc-git", args: ["pr", "merge", "--confirm"] },
    ];

    // EN: Act and assert: the two intent commands are allowed, every other push-mr command is not.
    // RU: Действие и проверка: две команды намерения разрешены, любая другая команда push-mr - нет.
    for (const invocation of INTENT_COMMANDS) {
      expect(
        await decidePublish({ root, caller: "main", invocation }),
        shownOf(invocation),
      ).toMatchObject({ allowed: true, rule: "autonomous.push-mr" });
    }
    for (const invocation of humanOnly) {
      expect(
        await decidePublish({ root, caller: "main", invocation }),
        shownOf(invocation),
      ).toMatchObject({ allowed: false });
    }
  });

  it("push-mr-decision-parity AC-2 the intent commands stay with the human below autonomous", async () => {
    for (const level of ["supervised", "assisted"] as const) {
      const root = makeRoot(level, "dev");
      for (const invocation of INTENT_COMMANDS) {
        expect(
          await decidePublish({ root, caller: "main", invocation }),
          `${level} ${shownOf(invocation)}`,
        ).toMatchObject({ allowed: false });
      }
    }
  });

  it("push-mr-decision-parity AC-2 decide-allowed delegates only the intent commands given by --command", async () => {
    const root = makeRoot("autonomous", "dev");
    const delegated = [
      `aidlc-git publish --intent ${INTENT} --confirm`,
      `aidlc-git pr merge --intent ${INTENT} --confirm`,
    ];
    const human = [
      "git push origin feature/x",
      "gh pr create --base dev --title demo --body text",
      "gh pr merge 12 --merge",
      "glab mr create --target-branch dev --title demo",
      "glab mr merge 12",
    ];

    for (const command of delegated) {
      const json = jsonOf(
        await decideAllowed(
          root,
          {},
          "--intent",
          INTENT,
          "--command",
          command,
          "--json",
        ),
        command,
      );
      expect(json, command).toMatchObject({
        kind: "push-mr",
        level: "autonomous",
        decision: "coordinator",
        rule: "autonomous.push-mr",
        derived_from: "command",
      });
    }
    for (const command of human) {
      const json = jsonOf(
        await decideAllowed(
          root,
          {},
          "--intent",
          INTENT,
          "--command",
          command,
          "--json",
        ),
        command,
      );
      expect(json, command).toMatchObject({
        kind: "push-mr",
        decision: "human",
        rule: "always-human.push-mr",
      });
    }
    // EN: Without a command the kind alone stays a human decision.
    // RU: Без команды один вид остается решением человека.
    expect(
      jsonOf(
        await decideAllowed(
          root,
          {},
          "--intent",
          INTENT,
          "--kind",
          "push-mr",
          "--json",
        ),
        "--kind push-mr",
      ),
    ).toMatchObject({ decision: "human", rule: "always-human.push-mr" });
    // EN: A process under a worker role gets the human answer for the delegated commands.
    // RU: Процесс под ролью рабочего получает ответ «человек» для делегируемых команд.
    for (const command of delegated) {
      const json = jsonOf(
        await decideAllowed(
          root,
          { AIDLC_ROLE: "implementer" },
          "--intent",
          INTENT,
          "--command",
          command,
          "--json",
        ),
        command,
      );
      expect(json, command).toMatchObject({
        decision: "human",
        rule: "always-human.push-mr",
      });
    }
  });
});

describe("target branch of the intent (autonomous-target-limit)", () => {
  it("autonomous-target-limit AC-1 denies a protected target other than the configured one and names it", async () => {
    // EN: Target main with the default configuration (target dev, protected main and dev), at every level.
    // RU: Цель main при конфигурации по умолчанию (цель dev, защищены main и dev), на каждом уровне.
    for (const level of LEVELS) {
      const root = makeRoot(level, "main");
      for (const invocation of INTENT_COMMANDS) {
        const decision = await decidePublish({
          root,
          caller: "main",
          invocation,
        });

        expect(decision.allowed, `${level} ${shownOf(invocation)}`).toBe(
          false,
        );
        expect(decision.reason, `${level} ${shownOf(invocation)}`).toMatch(
          /\bmain\b/,
        );
      }
    }
    // EN: A further protected branch of the project configuration is limited the same way.
    // RU: Другая защищенная ветка конфигурации проекта ограничивается так же.
    const trunk = makeRoot("autonomous", "trunk", {
      "memory-bank/git.yaml":
        "schema: aidlc-git/v1\ntarget_branch: dev\nprotected_branches: [main, dev, trunk]\n",
    });
    const onTrunk = await decidePublish({
      root: trunk,
      caller: "main",
      invocation: PUBLISH,
    });
    expect(onTrunk.allowed).toBe(false);
    expect(onTrunk.reason).toMatch(/\btrunk\b/);
    // EN: With configured target main, the protected dev differs from it and is denied.
    // RU: При настроенной цели main защищенная dev отличается от нее и запрещается.
    const configuredMain = makeRoot("autonomous", "dev", {
      "memory-bank/git.yaml":
        "schema: aidlc-git/v1\ntarget_branch: main\nprotected_branches: [main, dev]\n",
    });
    const onDev = await decidePublish({
      root: configuredMain,
      caller: "main",
      invocation: MERGE,
    });
    expect(onDev.allowed).toBe(false);
    expect(onDev.reason).toMatch(/\bdev\b/);
  });

  it("autonomous-target-limit AC-2 allows dev and non-protected targets at autonomous", async () => {
    const targets = ["dev", "feature/umbrella", "release-train"];
    for (const target of targets) {
      const root = makeRoot("autonomous", target);
      for (const invocation of INTENT_COMMANDS) {
        expect(
          await decidePublish({ root, caller: "main", invocation }),
          `${target} ${shownOf(invocation)}`,
        ).toMatchObject({ allowed: true });
      }
    }
  });

  it("autonomous-target-limit AC-3 denies an unreadable target", async () => {
    const cases: readonly { label: string; root: () => string }[] = [
      { label: "no git block", root: () => makeRoot("autonomous", null) },
      {
        label: "unknown git.yaml schema",
        root: () =>
          makeRoot("autonomous", "dev", {
            "memory-bank/git.yaml": "schema: aidlc-git/v0\n",
          }),
      },
      {
        label: "git.yaml that is not YAML",
        root: () =>
          makeRoot("autonomous", "dev", {
            "memory-bank/git.yaml":
              "schema: aidlc-git/v1\nprotected_branches: [main, dev\n",
          }),
      },
      {
        label: "git.yaml with an unknown key",
        root: () =>
          makeRoot("autonomous", "dev", {
            "memory-bank/git.yaml": "schema: aidlc-git/v1\ntarget: dev\n",
          }),
      },
    ];
    for (const { label, root } of cases) {
      const base = root();
      for (const invocation of INTENT_COMMANDS) {
        const decision = await decidePublish({
          root: base,
          caller: "main",
          invocation,
        });

        expect(decision.allowed, `${label} ${shownOf(invocation)}`).toBe(
          false,
        );
        expect(decision.reason, label).not.toBe("");
      }
    }
  });
});

describe("callers other than the main session (autonomous-publish-allowed AC-3)", () => {
  it("autonomous-publish-allowed AC-3 property: a worker or role caller is denied for any level and target", async () => {
    // EN: Control: the main session is allowed the same command at autonomous with target dev, so the denials below come
    // EN: from the caller.
    // RU: Контроль: основной сессии та же команда на autonomous с целью dev разрешена, поэтому отказы ниже вызваны
    // RU: вызывающим.
    expect(
      await decidePublish({
        root: makeRoot("autonomous", "dev"),
        caller: "main",
        invocation: PUBLISH,
      }),
    ).toMatchObject({ allowed: true });
    // EN: Generator: level, target of the intent (configured, protected, non-protected), non-main caller, command.
    // RU: Генератор: уровень, цель намерения (настроенная, защищенная, незащищенная), вызывающий не из основной сессии,
    // RU: команда.
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(...LEVELS),
        fc.constantFrom("dev", "main", "feature/umbrella"),
        fc.constantFrom<PublishCaller>("worker", "role"),
        fc.constantFrom(...INTENT_COMMANDS),
        async (level, target, caller, invocation) => {
          const root = makeRoot(level, target);

          const decision = await decidePublish({ root, caller, invocation });

          expect(decision.allowed).toBe(false);
        },
      ),
      { numRuns: 30 },
    );
  });
});
