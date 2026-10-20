// EN: Rule table of decision kinds and `decide-allowed`: who takes a decision at the effective level.
// RU: Таблица правил видов решений и `decide-allowed`: кто принимает решение на действующем уровне.
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { createLedger } from "../gate/ledger/ledger.js";
import { ingestRound } from "../gate/ledger/test-helpers.js";
import type { Ledger } from "../gate/ledger/types.js";
import { validateLedger } from "../gate/ledger/validate.js";
import { makeConfig, makeState } from "../gate/loop/test-helpers.js";
import {
  cleanupTempDirs,
  makeTempDir,
  writeFiles,
} from "../shared/test-helpers.js";
import { runAutonomyCommand, runDecideAllowedCommand } from "./commands.js";
import type { CommandResult } from "./commands.js";
import {
  AUTONOMY_LEVELS,
  DECISION_KINDS,
  decide,
  rulesFor,
  type AutonomyLevel,
  type DecisionKind,
} from "./rules.js";

afterEach(cleanupTempDirs);

const NOW = "2026-10-19T19:30:00Z";
const INTENT = "demo-intent";
const HUMAN = "Egor Morozov";
const BOLT = "demo-bolt";

const LEVELS: readonly AutonomyLevel[] = [
  "supervised",
  "assisted",
  "autonomous",
];
const KINDS: readonly DecisionKind[] = [
  "checkpoint",
  "disposition",
  "procedural",
  "push-mr",
  "spec-wrong",
  "abort",
  "scope",
];

// EN: The four pairs the coordinator may decide; every other pair belongs to the human.
// RU: Четыре пары, которые может решать координатор; все остальные пары принадлежат человеку.
const COORDINATOR_PAIRS: readonly string[] = [
  "assisted/procedural",
  "autonomous/checkpoint",
  "autonomous/disposition",
  "autonomous/procedural",
];
const ALWAYS_HUMAN: readonly DecisionKind[] = [
  "push-mr",
  "spec-wrong",
  "abort",
  "scope",
];

function expectedDecision(
  level: AutonomyLevel,
  kind: DecisionKind,
): "coordinator" | "human" {
  return COORDINATOR_PAIRS.includes(`${level}/${kind}`)
    ? "coordinator"
    : "human";
}

function expectedRule(level: AutonomyLevel, kind: DecisionKind): string {
  return ALWAYS_HUMAN.includes(kind)
    ? `always-human.${kind}`
    : `${level}.${kind}`;
}

function expectedRules(
  level: AutonomyLevel,
): Record<string, "coordinator" | "human"> {
  return Object.fromEntries(
    KINDS.map((kind) => [kind, expectedDecision(level, kind)]),
  );
}

function requirements(level: string | null): string {
  return [
    "---",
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
  files: Record<string, string> = {},
): string {
  const root = makeTempDir("aidlc-decide-");
  writeFiles(root, {
    [`memory-bank/intents/${INTENT}/requirements.md`]: requirements(level),
    ...files,
  });
  return root;
}

function decideAllowed(
  root: string,
  ...argv: string[]
): Promise<CommandResult> {
  return runDecideAllowedCommand(argv, { root, now: () => NOW });
}

function autonomy(root: string, ...argv: string[]): Promise<CommandResult> {
  return runAutonomyCommand(argv, { root, now: () => NOW });
}

function jsonOf(result: CommandResult, label = ""): Record<string, unknown> {
  expect(result.exitCode, `${label} ${result.stderr}`).toBe(0);
  return JSON.parse(result.stdout) as Record<string, unknown>;
}

async function byKind(
  root: string,
  kind: string,
): Promise<Record<string, unknown>> {
  return jsonOf(
    await decideAllowed(root, "--intent", INTENT, "--kind", kind, "--json"),
    kind,
  );
}

async function byCommand(
  root: string,
  command: string,
): Promise<Record<string, unknown>> {
  return jsonOf(
    await decideAllowed(
      root,
      "--intent",
      INTENT,
      "--command",
      command,
      "--json",
    ),
    command,
  );
}

function expectRefusedSilently(
  result: CommandResult,
  code: number,
  label: string,
): void {
  expect(result.exitCode, label).toBe(code);
  expect(result.stdout, label).toBe("");
  expect(result.stderr, label).not.toBe("");
}

describe("rule table", () => {
  it("decision-kind-rules AC-1 property decide gives the coordinator exactly the four delegated pairs", () => {
    expect([...AUTONOMY_LEVELS]).toEqual(LEVELS);
    expect([...DECISION_KINDS]).toEqual(KINDS);
    fc.assert(
      fc.property(
        fc.constantFrom(...LEVELS),
        fc.constantFrom(...KINDS),
        (level, kind) => {
          const result = decide(level, kind);
          expect(result.kind).toBe(kind);
          expect(result.level).toBe(level);
          expect(result.decision).toBe(expectedDecision(level, kind));
        },
      ),
      { numRuns: 100, includeErrorInReport: true },
    );
  });

  it("decision-kind-rules AC-2 property rule is always-human for the four reserved kinds and level.kind otherwise", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...LEVELS),
        fc.constantFrom(...KINDS),
        (level, kind) => {
          const result = decide(level, kind);
          expect(result.rule).toBe(expectedRule(level, kind));
          if (ALWAYS_HUMAN.includes(kind)) {
            expect(result.decision).toBe("human");
          }
        },
      ),
      { numRuns: 100, includeErrorInReport: true },
    );
  });

  it("decision-kind-rules AC-7 property rulesFor maps every kind to the decision of decide", () => {
    fc.assert(
      fc.property(fc.constantFrom(...LEVELS), (level) => {
        const rules = rulesFor(level);
        expect(rules).toEqual(
          Object.fromEntries(
            KINDS.map((kind) => [kind, decide(level, kind).decision]),
          ),
        );
        expect(rules).toEqual(expectedRules(level));
      }),
      { numRuns: 30, includeErrorInReport: true },
    );
  });
});

describe("decide-allowed by kind", () => {
  it("decision-kind-rules AC-1 decide-allowed answers all 21 pairs of level and kind", async () => {
    for (const level of LEVELS) {
      const root = makeRoot(level);
      for (const kind of KINDS) {
        const result = await decideAllowed(
          root,
          "--intent",
          INTENT,
          "--kind",
          kind,
          "--json",
        );

        const label = `${level}/${kind}`;
        expect(result.exitCode, `${label} ${result.stderr}`).toBe(0);
        const json = JSON.parse(result.stdout) as Record<string, unknown>;
        expect(Object.keys(json).slice(0, 4), label).toEqual([
          "kind",
          "level",
          "decision",
          "rule",
        ]);
        expect(json, label).toMatchObject({
          kind,
          level,
          decision: expectedDecision(level, kind),
        });
      }
    }
  });

  it("decision-kind-rules AC-2 decide-allowed names always-human rules and level rules", async () => {
    for (const level of LEVELS) {
      const root = makeRoot(level);
      for (const kind of KINDS) {
        const json = await byKind(root, kind);

        expect(json["rule"], `${level}/${kind}`).toBe(
          expectedRule(level, kind),
        );
      }
    }
  });

  it("decision-kind-rules AC-5 unknown kind, non-decision command or no option exits 2 with empty stdout", async () => {
    const root = makeRoot("autonomous");
    const cases: { label: string; argv: string[] }[] = [
      { label: "unknown kind", argv: ["--kind", "urgent"] },
      { label: "plain shell command", argv: ["--command", "ls -la"] },
      {
        label: "read-only gate command",
        argv: ["--command", "aidlc-gate status --bolt demo-bolt"],
      },
      { label: "neither option", argv: [] },
    ];
    for (const { label, argv } of cases) {
      const result = await decideAllowed(
        root,
        "--intent",
        INTENT,
        ...argv,
        "--json",
      );

      expectRefusedSilently(result, 2, label);
    }
  });

  it("decision-kind-rules AC-6 switching the level to autonomous takes effect for the next decision", async () => {
    const root = makeRoot("assisted");
    expect(await byKind(root, "checkpoint")).toMatchObject({
      decision: "human",
      rule: "assisted.checkpoint",
      level: "assisted",
    });

    const switched = await autonomy(
      root,
      "set",
      "--intent",
      INTENT,
      "--level",
      "autonomous",
      "--set-by",
      HUMAN,
    );

    expect(switched.exitCode, switched.stderr).toBe(0);
    expect(await byKind(root, "checkpoint")).toMatchObject({
      kind: "checkpoint",
      decision: "coordinator",
      rule: "autonomous.checkpoint",
      level: "autonomous",
    });
  });

  it("decision-kind-rules AC-7 autonomy get lists the rules of the effective level", async () => {
    for (const level of LEVELS) {
      const root = makeRoot(level);

      const json = jsonOf(
        await autonomy(root, "get", "--intent", INTENT, "--json"),
        level,
      );

      expect(Object.keys(json), level).toEqual([
        "intent",
        "level",
        "source",
        "rules",
      ]);
      expect(json["rules"], level).toEqual(expectedRules(level));
      for (const kind of KINDS) {
        const decision = await byKind(root, kind);
        expect((json["rules"] as Record<string, unknown>)[kind]).toBe(
          decision["decision"],
        );
      }
    }
  });

  it("decision-kind-rules EC-4 unresolvable level exits 5 and prints no decision", async () => {
    const root = makeRoot(null, {
      "memory-bank/autonomy.yaml":
        "schema: aidlc-autonomy/v1\ndefault_level: full\n",
    });

    const result = await decideAllowed(
      root,
      "--intent",
      INTENT,
      "--kind",
      "checkpoint",
      "--json",
    );

    expectRefusedSilently(result, 5, "invalid default_level");
    expect(result.stderr).toContain("memory-bank/autonomy.yaml");
    expect(result.stderr).toContain("default_level");
  });

  it("decision-kind-rules EC-5 kinds in upper or mixed case exit 2", async () => {
    const root = makeRoot("autonomous");
    for (const kind of ["CHECKPOINT", "Checkpoint", "Push-MR"]) {
      const result = await decideAllowed(
        root,
        "--intent",
        INTENT,
        "--kind",
        kind,
        "--json",
      );

      expectRefusedSilently(result, 2, kind);
    }
  });
});

describe("decide-allowed by command", () => {
  const COMMANDS: { command: string; kind: DecisionKind }[] = [
    {
      command: "aidlc-gate checkpoint --bolt b --name plan --approved-by hana",
      kind: "checkpoint",
    },
    {
      command: "aidlc-gate checkpoint --bolt b --name tests --approved-by hana",
      kind: "checkpoint",
    },
    {
      command:
        "aidlc-gate checkpoint --bolt b --name report --reject --approved-by hana --reason redo",
      kind: "checkpoint",
    },
    {
      command:
        "aidlc-gate lock --bolt b --upstream origin/dev --approved-by hana",
      kind: "checkpoint",
    },
    {
      command:
        "aidlc-gate finding accept --bolt b --id f-3b9c0d1e2a4f --kind accepted --approved-by hana --reason ok",
      kind: "disposition",
    },
    {
      command: "aidlc-gate resume --bolt b --approved-by hana",
      kind: "disposition",
    },
    {
      command: "aidlc-gate resume --extra-round --approved-by hana",
      kind: "disposition",
    },
    {
      command:
        "aidlc-gate resume --extra-round --fix f-3b9c0d1e2a4f --approved-by hana",
      kind: "disposition",
    },
    {
      command:
        "aidlc-gate budget --add-rounds 1 --approved-by hana --reason more",
      kind: "disposition",
    },
    {
      command:
        "aidlc-gate conflict resolve --bolt b --conflict c-1 --as test-wrong --approved-by hana",
      kind: "disposition",
    },
    {
      command:
        "aidlc-gate conflict resolve --bolt b --conflict c-1 --as implementation-wrong --approved-by hana",
      kind: "disposition",
    },
    {
      command:
        "aidlc-gate conflict resolve --bolt b --conflict c-1 --as spec-wrong --approved-by hana",
      kind: "spec-wrong",
    },
    {
      command: "aidlc-gate abort --bolt b --approved-by hana --reason stop",
      kind: "abort",
    },
    { command: "git push origin feature/demo", kind: "push-mr" },
    {
      command: "gh pr create --base dev --title demo --body text",
      kind: "push-mr",
    },
  ];

  it("decision-kind-rules AC-3 the kind is derived from each human-decision command", async () => {
    const root = makeRoot("assisted");
    for (const { command, kind } of COMMANDS) {
      const json = await byCommand(root, command);

      expect(json, command).toMatchObject({
        kind,
        level: "assisted",
        decision: expectedDecision("assisted", kind),
        rule: expectedRule("assisted", kind),
        derived_from: "command",
      });
    }
  });

  it("decision-kind-rules AC-4 procedural declaration is accepted for consequent dispositions", async () => {
    const root = makeRoot("assisted");
    const accepted = [
      "aidlc-gate conflict resolve --bolt b --conflict c-1 --as test-wrong --approved-by hana",
      "aidlc-gate conflict resolve --bolt b --conflict c-1 --as implementation-wrong --approved-by hana",
      "aidlc-gate resume --bolt b --approved-by hana",
    ];
    for (const command of accepted) {
      const result = await decideAllowed(
        root,
        "--intent",
        INTENT,
        "--command",
        command,
        "--kind",
        "procedural",
        "--json",
      );

      expect(jsonOf(result, command), command).toMatchObject({
        kind: "procedural",
        level: "assisted",
        decision: "coordinator",
        rule: "assisted.procedural",
      });
    }
  });

  it("decision-kind-rules AC-4 procedural declaration is refused with exit 3 for other derived kinds", async () => {
    const root = makeRoot("autonomous");
    const refused: { command: string; derived: string }[] = [
      {
        command:
          "aidlc-gate checkpoint --bolt b --name plan --approved-by hana",
        derived: "checkpoint",
      },
      {
        command:
          "aidlc-gate conflict resolve --bolt b --conflict c-1 --as spec-wrong --approved-by hana",
        derived: "spec-wrong",
      },
      {
        command: "aidlc-gate abort --bolt b --approved-by hana --reason stop",
        derived: "abort",
      },
      { command: "git push origin feature/demo", derived: "push-mr" },
    ];
    for (const { command, derived } of refused) {
      const result = await decideAllowed(
        root,
        "--intent",
        INTENT,
        "--command",
        command,
        "--kind",
        "procedural",
        "--json",
      );

      expectRefusedSilently(result, 3, command);
      expect(result.stderr, command).toContain(
        `a ${derived} decision cannot be declared procedural`,
      );
    }
  });

  it("decision-kind-rules EC-1 path and node forms of aidlc-gate are classified like the bare form", async () => {
    const root = makeRoot("autonomous");
    const forms: { command: string; kind: DecisionKind }[] = [
      {
        command:
          "integrations/specsmd/bin/aidlc-gate checkpoint --bolt b --name plan --approved-by hana",
        kind: "checkpoint",
      },
      {
        command:
          "/srv/repo/integrations/specsmd/bin/aidlc-gate abort --bolt b --approved-by hana --reason stop",
        kind: "abort",
      },
      {
        command:
          "node integrations/specsmd/dist/bin/aidlc-gate.js resume --bolt b --approved-by hana",
        kind: "disposition",
      },
      {
        command:
          "node /opt/tools/aidlc-gate conflict resolve --bolt b --conflict c-1 --as spec-wrong --approved-by hana",
        kind: "spec-wrong",
      },
    ];
    for (const { command, kind } of forms) {
      const json = await byCommand(root, command);

      expect(json, command).toMatchObject({
        kind,
        decision: expectedDecision("autonomous", kind),
        rule: expectedRule("autonomous", kind),
        derived_from: "command",
      });
    }
  });

  it("decision-kind-rules EC-2 two human-decision commands joined by && exit 2", async () => {
    const root = makeRoot("autonomous");
    const commands = [
      "aidlc-gate checkpoint --bolt b --name plan --approved-by hana && aidlc-gate abort --bolt b --approved-by hana --reason stop",
      "git push origin feature/demo && gh pr create --base dev --title demo --body text",
    ];
    for (const command of commands) {
      const result = await decideAllowed(
        root,
        "--intent",
        INTENT,
        "--command",
        command,
        "--json",
      );

      expectRefusedSilently(result, 2, command);
    }
  });

  it("decision-kind-rules EC-3 aidlc-gate budget at autonomous is a coordinator disposition", async () => {
    const root = makeRoot("autonomous");

    const json = await byCommand(
      root,
      "aidlc-gate budget --add-rounds 1 --approved-by hana --reason more",
    );

    expect(json).toMatchObject({
      kind: "disposition",
      level: "autonomous",
      decision: "coordinator",
      rule: "autonomous.disposition",
      derived_from: "command",
    });
  });
});

describe("budget exception", () => {
  // EN: Ledger with one open finding of high severity; `confirmed` makes it load-bearing.
  // RU: Журнал с одним открытым замечанием высокой серьезности; `confirmed` делает его несущим.
  function ledger(confirmed: boolean): Ledger {
    const next = ingestRound(createLedger(BOLT), 1, { security: [{}] });
    if (confirmed) {
      for (const finding of next.findings) {
        finding.verification = { status: "confirmed", votes: [] };
        finding.load_bearing = true;
      }
    }
    const checked = validateLedger(next);
    expect(checked.ok).toBe(true);
    return next;
  }

  // EN: Bolt state of round `round` with `extraUsed` extra rounds used; limits 3 rounds and 1 extra round.
  // RU: Состояние болта в раунде `round` с `extraUsed` использованными доп. раундами; лимиты 3 раунда и 1 доп. раунд.
  function bolt(
    round: number,
    extraUsed: number,
    confirmed: boolean,
  ): Record<string, string> {
    const config = makeConfig();
    expect(config.loop.max_rounds).toBe(3);
    expect(config.loop.max_extra_rounds).toBe(1);
    const state = makeState({
      bolt: BOLT,
      phase: "awaiting-human",
      round,
      extra_rounds_used: extraUsed,
      config,
    });
    const dir = `memory-bank/bolts/${BOLT}`;
    return {
      [`${dir}/bolt.md`]: `---\nid: ${BOLT}\nintent: ${INTENT}\nstatus: in-progress\ntype: tdd-verified-construction-bolt\n---\n\n# Bolt\n`,
      [`${dir}/verification/state.json`]: `${JSON.stringify(state, null, 2)}\n`,
      [`${dir}/verification/findings.json`]: `${JSON.stringify(ledger(confirmed), null, 2)}\n`,
    };
  }

  const BUDGET = `aidlc-gate budget --bolt ${BOLT} --add-rounds 1 --approved-by hana --reason more`;
  const EXTRA = `aidlc-gate resume --bolt ${BOLT} --extra-round --approved-by hana`;

  it("decision-kind-rules AC-8 exhausted budget with an open load-bearing finding asks the human", async () => {
    for (const command of [BUDGET, EXTRA]) {
      const root = makeRoot("autonomous", bolt(4, 1, true));

      const json = await byCommand(root, command);

      expect(json, command).toMatchObject({
        kind: "disposition",
        level: "autonomous",
        decision: "human",
        rule: "always-human.budget-exhausted-load-bearing",
      });
    }
  });

  it("decision-kind-rules AC-8 otherwise budget and extra round stay coordinator dispositions", async () => {
    const cases: {
      label: string;
      round: number;
      extraUsed: number;
      confirmed: boolean;
    }[] = [
      {
        label: "budget exhausted, no load-bearing finding",
        round: 4,
        extraUsed: 1,
        confirmed: false,
      },
      {
        label: "load-bearing finding, rounds left",
        round: 2,
        extraUsed: 0,
        confirmed: true,
      },
      {
        label: "load-bearing finding, extra round left",
        round: 3,
        extraUsed: 0,
        confirmed: true,
      },
    ];
    for (const { label, round, extraUsed, confirmed } of cases) {
      for (const command of [BUDGET, EXTRA]) {
        const root = makeRoot("autonomous", bolt(round, extraUsed, confirmed));

        const json = await byCommand(root, command);

        expect(json, `${label}: ${command}`).toMatchObject({
          kind: "disposition",
          level: "autonomous",
          decision: "coordinator",
          rule: "autonomous.disposition",
        });
      }
    }
  });
});
