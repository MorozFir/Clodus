// EN: Free routing: rule validation, routing reasons, cooldown state and the CLI surface.
// RU: Бесплатная маршрутизация: проверка правил, причины маршрутизации, состояние паузы и интерфейс CLI.
import fc from "fast-check";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, makeTempDir } from "../../shared/test-helpers.js";
import {
  runIn,
  makeRoot,
  parseJson,
  patchIn,
  writeIn,
  readIn,
} from "../cli/test-helpers.js";
import { ModelConfigError } from "../config/errors.js";
import { validateProjectRules } from "../config/project.js";
import type { Complexity } from "../config/scales.js";
import type { FreeRouting, ProjectRules } from "../config/types.js";
import {
  blockFree,
  clearCooldown,
  readCooldown,
  STATE_FILE,
} from "../state/cooldown.js";
import { resolveRouted, type RoutingReason } from "./free-routing.js";
import { resolveStage } from "./resolve.js";
import {
  contextWith,
  projectWith,
  testCatalogue,
  thrown,
} from "./test-helpers.js";
import type { ResolveContext } from "./types.js";

afterEach(cleanupTempDirs);

const WORKER = "construction.worker";
const DOC = "construction.spike.document";
const REPORT = "construction.tdd.report";
const SECURITY = "verify.security-verifier";
const OTHER = "master.route";
const KNOWN = new Set([WORKER, DOC, REPORT, SECURITY, OTHER]);
const NOW = new Date("2026-12-15T10:00:00Z");

const rules = (patch: Partial<FreeRouting> = {}): FreeRouting => ({
  enabled: true,
  stages: [WORKER, DOC, REPORT],
  cooldown_minutes: 60,
  models: null,
  ...patch,
});

function validate(doc: Record<string, unknown>): ProjectRules {
  return validateProjectRules(
    { schema: "aidlc-models/v1", ...doc },
    "model-selection.yaml",
    { knownStages: KNOWN },
  );
}

function messages(doc: Record<string, unknown>): string {
  const error = thrown(() => validate(doc));
  expect(error).toBeInstanceOf(ModelConfigError);
  return (error as ModelConfigError).issues
    .map((issue) => `${issue.path}: ${issue.message}`)
    .join("\n");
}

function ctx(
  options: {
    level?: Complexity | null;
    type?: string;
    free?: Partial<FreeRouting> | null;
    models?: string[];
    catalogueOpencode?: boolean;
  } = {},
): ResolveContext {
  const catalogue = testCatalogue();
  const stages = Object.fromEntries(
    [WORKER, DOC, REPORT, SECURITY, OTHER].map((key) => [
      key,
      { tier: "standard" as const },
    ]),
  );
  const base = projectWith();
  const project: ProjectRules = {
    ...base,
    clients: {
      ...base.clients,
      opencode: {
        tiers: {
          free: {
            models: options.models ?? ["opencode/a-free", "opencode/b-free"],
          },
        },
      },
    },
    ...(options.free === null ? {} : { free_routing: rules(options.free) }),
  };
  return contextWith({
    catalogue: {
      ...catalogue,
      stages: { ...catalogue.stages, ...stages },
      clients: {
        ...catalogue.clients,
        ...(options.catalogueOpencode === false
          ? {}
          : {
              opencode: {
                executor_kinds: ["orca"],
                orca_agent: "opencode",
                list_command: null,
              },
            }),
      },
    },
    project,
    ...(options.level === null
      ? {}
      : {
          bolt: {
            complexity: {
              level: options.level ?? "low",
              source: "rubric" as const,
            },
            pin: null,
            ...(options.type === undefined ? {} : { type: options.type }),
          },
        }),
  });
}

describe("routing-rule-config", () => {
  it("AC-1: defaults apply to an empty block and types are checked", () => {
    const result = validate({ free_routing: {} }).free_routing;
    expect(result).toEqual({
      enabled: false,
      stages: [WORKER, DOC, REPORT],
      cooldown_minutes: 60,
      models: null,
    });
    expect(validate({}).free_routing).toBeUndefined();
    expect(messages({ free_routing: { enabled: "yes" } })).toContain(
      "free_routing.enabled",
    );
    expect(messages({ free_routing: { stages: "x" } })).toContain(
      "free_routing.stages",
    );
    expect(messages({ free_routing: { extra: 1 } })).toContain("extra");
  });

  it("AC-2: the security verifier and a min_tier deep stage are rejected by name", () => {
    expect(messages({ free_routing: { stages: [SECURITY] } })).toContain(
      SECURITY,
    );
    const text = messages({
      free_routing: { stages: [DOC] },
      constraints: { stages: { [DOC]: { min_tier: "deep" } } },
    });
    expect(text).toContain(DOC);
    expect(text).toContain("min_tier deep");
  });

  it("AC-3: an unknown stage key is rejected by name", () => {
    expect(messages({ free_routing: { stages: ["no.such"] } })).toContain(
      "no.such",
    );
  });

  it("AC-4: cooldown_minutes outside 1..1440 fails", () => {
    for (const bad of [0, 1441, -5, 1.5, "60"]) {
      expect(messages({ free_routing: { cooldown_minutes: bad } })).toContain(
        "cooldown_minutes",
      );
    }
    for (const good of [1, 1440]) {
      expect(
        validate({ free_routing: { cooldown_minutes: good } }).free_routing
          ?.cooldown_minutes,
      ).toBe(good);
    }
  });
});

describe("free-model-choice", () => {
  it("free_routing.models accepts distinct opencode free ids and refuses the rest", () => {
    expect(
      validate({
        free_routing: { models: ["opencode/b-free", "opencode/a-free"] },
      }).free_routing?.models,
    ).toEqual(["opencode/b-free", "opencode/a-free"]);
    for (const bad of [
      [],
      "opencode/a-free",
      ["sonnet"],
      ["opencode/a"],
      ["opencode/a-free", "opencode/a-free"],
      ["a b-free"],
    ]) {
      expect(messages({ free_routing: { models: bad } })).toContain(
        "free_routing.models",
      );
    }
  });

  it("routing takes the first chosen model that discovery reports", () => {
    const pick = (models: string[]) =>
      resolveRouted(ctx({ free: { models } }), WORKER);
    expect(pick(["opencode/b-free", "opencode/a-free"]).assignment.model).toBe(
      "opencode/b-free",
    );
    expect(pick(["opencode/x-free", "opencode/a-free"]).assignment.model).toBe(
      "opencode/a-free",
    );
    const none = pick(["opencode/x-free"]);
    expect(none.routing.reason).toBe("no-free-model");
    expect(none.assignment.client).not.toBe("opencode");
  });
});

describe("resolve-free-routing", () => {
  it("AC-1: low complexity, listed stage, free model gives opencode without effort", () => {
    const { assignment, routing } = resolveRouted(ctx(), WORKER);
    expect(routing).toEqual({
      routed: true,
      reason: "routed",
      blocked_until: null,
    });
    expect(assignment.client).toBe("opencode");
    expect(assignment.model).toBe("opencode/a-free");
    expect(assignment.client_effort).toBeNull();
  });

  it("AC-3: construction.worker of a tdd bolt is excluded", () => {
    const tdd = resolveRouted(
      ctx({ type: "tdd-verified-construction-bolt" }),
      WORKER,
    );
    expect(tdd.routing.reason).toBe("excluded");
    expect(tdd.assignment).toEqual(
      resolveStage(ctx({ type: "tdd-verified-construction-bolt" }), WORKER),
    );
    expect(
      resolveRouted(ctx({ type: "tdd-verified-construction-bolt" }), REPORT)
        .routing.routed,
    ).toBe(true);
    expect(
      resolveRouted(ctx({ type: "simple-construction-bolt" }), WORKER).routing
        .routed,
    ).toBe(true);
  });

  it("reasons: each skip carries its reason and the ordinary result", () => {
    const cases: [ResolveContext, string, RoutingReason][] = [
      [ctx({ free: { enabled: false } }), WORKER, "disabled"],
      [ctx({ free: null }), WORKER, "disabled"],
      [ctx({ level: "medium" }), WORKER, "complexity"],
      [ctx({ level: null }), WORKER, "complexity"],
      [ctx(), OTHER, "not-listed"],
      [ctx({ catalogueOpencode: false }), WORKER, "client-unavailable"],
      [ctx({ models: [] }), WORKER, "no-free-model"],
    ];
    for (const [context, stage, reason] of cases) {
      const result = resolveRouted(context, stage);
      expect(result.routing).toEqual({
        routed: false,
        reason,
        blocked_until: null,
      });
      expect(result.assignment).toEqual(resolveStage(context, stage));
    }
  });

  it("forbidden free models are skipped", () => {
    const context = ctx();
    const filtered: ResolveContext = {
      ...context,
      project: {
        ...context.project,
        constraints: {
          ...context.project.constraints,
          forbidden_models: ["opencode/a-free"],
        },
      },
    };
    expect(resolveRouted(filtered, WORKER).assignment.model).toBe(
      "opencode/b-free",
    );
  });

  it("AC-2: routed only for enabled, low, listed, not excluded; else ordinary", () => {
    fc.assert(
      fc.property(
        fc.constantFrom<Complexity | null>("low", "medium", "high", null),
        fc.constantFrom(WORKER, DOC, REPORT, OTHER),
        fc.boolean(),
        fc.constantFrom(
          "tdd-verified-construction-bolt",
          "simple-construction-bolt",
        ),
        (level, stage, enabled, type) => {
          const context = ctx({ level, type, free: { enabled } });
          const result = resolveRouted(context, stage);
          const expected =
            enabled &&
            level === "low" &&
            stage !== OTHER &&
            !(type === "tdd-verified-construction-bolt" && stage === WORKER);
          expect(result.routing.routed).toBe(expected);
          if (!expected) {
            expect(result.assignment).toEqual(resolveStage(context, stage));
          } else {
            expect(result.assignment.client).toBe("opencode");
          }
        },
      ),
    );
  });
});

describe("cooldown-state", () => {
  const rootWith = (): string => makeTempDir("free-routing-");

  it("AC-1: a future block gives the main client with reason cooldown and the time", async () => {
    const root = rootWith();
    mkdirSync(join(root, "memory-bank"));
    const state = await blockFree(root, 30, "limit", NOW);
    expect(state.blocked_until).toBe("2026-12-15T10:30:00.000Z");
    const result = resolveRouted(ctx(), WORKER, { root, now: NOW });
    expect(result.routing).toEqual({
      routed: false,
      reason: "cooldown",
      blocked_until: "2026-12-15T10:30:00.000Z",
    });
    expect(result.assignment).toEqual(resolveStage(ctx(), WORKER));
  });

  it("AC-2: past, missing and corrupt files behave as no cooldown", async () => {
    const root = rootWith();
    mkdirSync(join(root, "memory-bank"));
    expect(readCooldown(root, NOW)).toBeNull();
    await blockFree(root, 1, "limit", NOW);
    const later = new Date(NOW.getTime() + 61_000);
    expect(readCooldown(root, later)).toBeNull();
    for (const text of [
      "{{{ not yaml",
      "",
      "42",
      "blocked_until: nope\n",
      "blocked_until: 5\n",
    ]) {
      writeFileSync(join(root, STATE_FILE), text);
      expect(readCooldown(root, NOW)).toBeNull();
      expect(
        resolveRouted(ctx(), WORKER, { root, now: NOW }).routing.routed,
      ).toBe(true);
    }
  });

  it("AC-3: concurrent writers leave a valid file with now + minutes and the reason", async () => {
    const root = rootWith();
    mkdirSync(join(root, "memory-bank"));
    await Promise.all(
      Array.from({ length: 8 }, (_, index) =>
        blockFree(root, 10, `limit ${String(index)}`, NOW),
      ),
    );
    const state = readCooldown(root, NOW);
    expect(state?.blocked_until).toBe("2026-12-15T10:10:00.000Z");
    expect(state?.reason).toMatch(/^limit \d$/);
  });

  it("AC-4: clearing removes the block", async () => {
    const root = rootWith();
    mkdirSync(join(root, "memory-bank"));
    await blockFree(root, 10, "limit", NOW);
    await clearCooldown(root);
    expect(readCooldown(root, NOW)).toBeNull();
  });

  it("AC-5: the state file is git-ignored", () => {
    const ignore = readFileSync(
      join(
        dirname(new URL(import.meta.url).pathname),
        "../../../../../.gitignore",
      ),
      "utf8",
    );
    expect(ignore.split("\n")).toContain(STATE_FILE);
  });
});

describe("cli", () => {
  const FREE_YAML = `
free_routing: { enabled: true, cooldown_minutes: 15 }
`;

  it("resolve --json carries routing; free block and unblock drive the cooldown", async () => {
    const root = makeRoot();
    const argv = ["resolve", "--stage", "construction.ddd.implement", "--json"];
    const plain = parseJson((await runIn(root, argv)).stdout);
    expect(plain["routing"]).toEqual({
      routed: false,
      reason: "disabled",
      blocked_until: null,
    });
    writeIn(
      root,
      "memory-bank/model-selection.yaml",
      readIn(root, "memory-bank/model-selection.yaml") + FREE_YAML,
    );
    const enabled = await runIn(root, argv);
    expect(enabled.code).toBe(0);
    expect(parseJson(enabled.stdout)["routing"]).toMatchObject({
      reason: "complexity",
    });
    const blocked = await runIn(root, [
      "free",
      "block",
      "--reason",
      "limit",
      "--json",
    ]);
    expect(blocked.code).toBe(0);
    const until = Date.parse(
      String(parseJson(blocked.stdout)["blocked_until"]),
    );
    expect(until - Date.now()).toBeGreaterThan(14 * 60_000);
    expect(until - Date.now()).toBeLessThanOrEqual(15 * 60_000);
    expect((await runIn(root, ["free", "unblock"])).code).toBe(0);
    expect(readIn(root, STATE_FILE)).not.toContain("blocked_until");
  });

  it("an invalid block fails resolve with exit 5", async () => {
    const root = makeRoot();
    patchIn(
      root,
      "memory-bank/model-selection.yaml",
      "schema: aidlc-models/v1",
      "schema: aidlc-models/v1\nfree_routing: { cooldown_minutes: 0 }",
    );
    const run = await runIn(root, [
      "resolve",
      "--stage",
      "construction.ddd.implement",
    ]);
    expect(run.code).toBe(5);
    expect(run.stderr).toContain("cooldown_minutes");
  });
});
