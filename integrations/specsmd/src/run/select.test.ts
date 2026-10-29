// EN: Tests of the backend selection by the ordered decision table (story backend-selection; stage-delegation-reconcile
// EN: AC-7; runner-plan PC-11). The probe is a counting callback; no process is started.
// RU: Тесты выбора бэкенда по упорядоченной таблице решений (история backend-selection; stage-delegation-reconcile
// RU: AC-7; runner-plan PC-11). Проверка - считающий обратный вызов; процессы не запускаются.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  selectBackend,
  type Selection,
  type SelectionInputs,
} from "./select.js";
import type {
  Backend,
  BackendSetting,
  OrcaProbeResult,
  OrcaRequirement,
  RuleId,
} from "./types.js";

const REACHABLE: OrcaProbeResult = {
  binary: "orca-ide",
  reachable: true,
  callerIsWorker: false,
  notes: [],
};
const UNREACHABLE: OrcaProbeResult = {
  binary: "orca-ide",
  reachable: false,
  callerIsWorker: false,
  notes: ["orca unreachable: orca-ide not found"],
};
const WORKER: OrcaProbeResult = {
  binary: "orca",
  reachable: false,
  callerIsWorker: true,
  notes: ["orca unavailable: caller is an Orca worker"],
};

const SHORT_BOLT = {
  id: "core-short-1a2b3c4d",
  type: "tdd-verified-construction-bolt",
  avgComplexity: 1,
  storiesCount: 1,
};
const LONG_BOLT = { ...SHORT_BOLT, id: "core-long-1a2b3c4d", avgComplexity: 3 };
const MANY_BOLT = {
  ...SHORT_BOLT,
  id: "core-many-1a2b3c4d",
  storiesCount: 4,
};
const SIMPLE_BOLT = {
  id: "core-simple-1a2b3c4d",
  type: "simple-construction-bolt",
  avgComplexity: 3,
  storiesCount: 5,
};

function inputs(patch: Partial<SelectionInputs> = {}): SelectionInputs {
  return {
    flag: null,
    intentSetting: null,
    personal: null,
    projectSetting: "auto",
    client: "claude-code",
    bolt: SHORT_BOLT,
    orcaRequired: [],
    coordinatorMode: null,
    acceptCoordinatorPrompts: false,
    ...patch,
  };
}

interface Probe {
  readonly probe: () => Promise<OrcaProbeResult>;
  count(): number;
}

function probeOf(result: OrcaProbeResult): Probe {
  let count = 0;
  return {
    probe: () => {
      count += 1;
      return Promise.resolve(result);
    },
    count: () => count,
  };
}

async function select(
  patch: Partial<SelectionInputs>,
  result: OrcaProbeResult = REACHABLE,
): Promise<{ selection: Selection; probes: number }> {
  const probe = probeOf(result);
  const selection = await selectBackend(inputs(patch), probe.probe);
  return { selection, probes: probe.count() };
}

async function refusal(
  patch: Partial<SelectionInputs>,
  result: OrcaProbeResult = REACHABLE,
): Promise<{ exitCode: unknown; message: string }> {
  const probe = probeOf(result);
  let caught: unknown = null;
  try {
    await selectBackend(inputs(patch), probe.probe);
  } catch (error) {
    caught = error;
  }
  expect(caught, "the selection must be refused").not.toBeNull();
  expect(probe.count()).toBeLessThanOrEqual(1);
  const error = caught as { exitCode?: unknown; message?: unknown };
  return {
    exitCode: error.exitCode,
    message: typeof error.message === "string" ? error.message : "",
  };
}

describe("selectBackend rows", () => {
  it("backend-selection#AC-1 the first match wins in the order flag, intent setting, personal override, project setting, table, fallback", async () => {
    const cases: [Partial<SelectionInputs>, Backend, RuleId][] = [
      [
        {
          flag: "subagent",
          intentSetting: "orca",
          personal: "orca",
          projectSetting: "orca",
          bolt: LONG_BOLT,
        },
        "subagent",
        "flag",
      ],
      [
        { intentSetting: "subagent", personal: "orca", projectSetting: "orca" },
        "subagent",
        "intent-setting",
      ],
      [
        { personal: "orca", projectSetting: "subagent" },
        "orca",
        "personal-override",
      ],
      [{ projectSetting: "orca" }, "orca", "project-setting"],
      [{ bolt: LONG_BOLT }, "orca", "long-bolt"],
      [{ bolt: SHORT_BOLT }, "subagent", "short-bolt"],
    ];
    for (const [patch, backend, rule] of cases) {
      const { selection } = await select(patch);
      expect(selection.backend, rule).toBe(backend);
      expect(selection.rule, rule).toBe(rule);
    }
  });

  it("backend-selection#AC-2 a flag selects its backend with rule flag; session needs no probe", async () => {
    for (const flag of ["orca", "subagent", "session"] as const) {
      const { selection } = await select({ flag, bolt: LONG_BOLT });
      expect(selection.backend).toBe(flag);
      expect(selection.rule).toBe("flag");
    }
    const session = await select({ flag: "session" }, UNREACHABLE);
    expect(session.selection.backend).toBe("session");
    expect(session.probes).toBe(0);
  });

  it("backend-selection#AC-2 session comes only from the flag or an explicit setting, never from the table or the fallback", async () => {
    expect(
      (await select({ intentSetting: "session" })).selection,
    ).toMatchObject({ backend: "session", rule: "intent-setting" });
    expect(
      (await select({ projectSetting: "session" })).selection,
    ).toMatchObject({ backend: "session", rule: "project-setting" });
    for (const bolt of [SHORT_BOLT, LONG_BOLT, MANY_BOLT, SIMPLE_BOLT]) {
      for (const probe of [REACHABLE, UNREACHABLE]) {
        const { selection } = await select({ bolt }, probe);
        expect(selection.backend).not.toBe("session");
      }
    }
  });

  it("backend-selection#AC-3 a forced orca with a failed probe exits 3 with the probe notes", async () => {
    const forced: Partial<SelectionInputs>[] = [
      { flag: "orca" },
      { intentSetting: "orca" },
      { personal: "orca" },
      { projectSetting: "orca" },
    ];
    for (const patch of forced) {
      const refused = await refusal(patch, UNREACHABLE);
      expect(refused.exitCode).toBe(3);
      expect(refused.message).toContain("orca unreachable: orca-ide not found");
    }
  });

  it("backend-selection#AC-3 without a forced backend a failed probe falls back to subagent with the probe notes", async () => {
    for (const bolt of [LONG_BOLT, MANY_BOLT]) {
      const { selection, probes } = await select({ bolt }, UNREACHABLE);
      expect(selection.backend).toBe("subagent");
      expect(selection.rule).toBe("subagent-fallback");
      expect(selection.notes).toContain("orca unreachable: orca-ide not found");
      expect(probes).toBe(1);
    }
  });

  it("backend-selection#AC-4 a forced subagent for a client that is not claude-code exits 3 naming the client", async () => {
    for (const patch of [
      { flag: "subagent" as const },
      { intentSetting: "subagent" as const },
      { personal: "subagent" as const },
      { projectSetting: "subagent" as const },
    ]) {
      const refused = await refusal({ ...patch, client: "codex" });
      expect(refused.exitCode).toBe(3);
      expect(refused.message).toContain("codex");
    }
  });

  it("backend-selection#AC-4 the rule non-claude-client selects orca for a client that is not claude-code", async () => {
    for (const bolt of [SHORT_BOLT, LONG_BOLT]) {
      const { selection } = await select({ client: "codex", bolt });
      expect(selection).toMatchObject({
        backend: "orca",
        rule: "non-claude-client",
      });
    }
  });

  it("backend-selection#EC-1 intent auto with project orca applies the table rules", async () => {
    const short = await select({
      intentSetting: "auto",
      projectSetting: "orca",
    });
    expect(short.selection).toMatchObject({
      backend: "subagent",
      rule: "short-bolt",
    });
    const long = await select({
      intentSetting: "auto",
      projectSetting: "subagent",
      bolt: LONG_BOLT,
    });
    expect(long.selection).toMatchObject({
      backend: "orca",
      rule: "long-bolt",
    });
  });

  it("backend-selection#EC-4 a client other than claude-code with Orca unreachable exits 3 naming the rule non-claude-client", async () => {
    const refused = await refusal({ client: "codex" }, UNREACHABLE);
    expect(refused.exitCode).toBe(3);
    expect(refused.message).toContain("non-claude-client");
  });

  it("stage-delegation-reconcile#AC-7 the personal executor overrides between the intent setting and the project setting with rule personal-override", async () => {
    expect(
      (
        await select({
          personal: "subagent",
          projectSetting: "orca",
          bolt: LONG_BOLT,
        })
      ).selection,
    ).toMatchObject({ backend: "subagent", rule: "personal-override" });
    expect(
      (await select({ personal: "orca", projectSetting: "session" })).selection,
    ).toMatchObject({ backend: "orca", rule: "personal-override" });
    expect(
      (await select({ personal: "orca", intentSetting: "subagent" })).selection,
    ).toMatchObject({ backend: "subagent", rule: "intent-setting" });
    expect(
      (await select({ personal: "orca", flag: "session" })).selection,
    ).toMatchObject({ backend: "session", rule: "flag" });
    const refused = await refusal({ personal: "orca" }, UNREACHABLE);
    expect(refused.exitCode).toBe(3);
  });

  it("backend-selection#AC-1 the orca_required rows select orca and refuse without Orca", async () => {
    const rows: [OrcaRequirement, RuleId][] = [
      ["survive-restart", "survive-restart"],
      ["visible-terminal", "visible-terminal"],
    ];
    for (const [required, rule] of rows) {
      const { selection } = await select({
        orcaRequired: [required],
        bolt: SIMPLE_BOLT,
      });
      expect(selection).toMatchObject({ backend: "orca", rule });
      const refused = await refusal(
        { orcaRequired: [required], bolt: SIMPLE_BOLT },
        UNREACHABLE,
      );
      expect(refused.exitCode).toBe(3);
      expect(refused.message).toContain(rule);
    }
  });

  it("backend-selection#AC-1 long-bolt needs a tdd bolt with avg_complexity >= 2 or at least four stories", async () => {
    expect((await select({ bolt: LONG_BOLT })).selection.rule).toBe(
      "long-bolt",
    );
    expect((await select({ bolt: MANY_BOLT })).selection.rule).toBe(
      "long-bolt",
    );
    expect((await select({ bolt: SHORT_BOLT })).selection.rule).toBe(
      "short-bolt",
    );
    expect((await select({ bolt: SIMPLE_BOLT })).selection).toMatchObject({
      backend: "subagent",
      rule: "short-bolt",
    });
  });

  it("backend-selection#AC-1 a short bolt with subagent unavailable in acceptEdits mode refuses without Orca and names backend session", async () => {
    const refused = await refusal(
      { coordinatorMode: "acceptEdits" },
      UNREACHABLE,
    );
    expect(refused.exitCode).toBe(3);
    expect(refused.message).toContain("backend: session");
    const accepted = await select(
      { coordinatorMode: "acceptEdits", acceptCoordinatorPrompts: true },
      UNREACHABLE,
    );
    expect(accepted.selection.backend).toBe("subagent");
    const orca = await select({ coordinatorMode: "auto" }, REACHABLE);
    expect(orca.selection.backend).toBe("orca");
  });

  it("runner-plan#PC-11 for an Orca worker caller rows that require orca refuse and long-bolt falls back to subagent", async () => {
    for (const patch of [
      { flag: "orca" as const },
      { projectSetting: "orca" as const },
      { client: "codex" },
      { orcaRequired: ["visible-terminal" as const] },
    ]) {
      const refused = await refusal(patch, WORKER);
      expect(refused.exitCode).toBe(3);
      expect(refused.message).toContain(
        "orca unavailable: caller is an Orca worker",
      );
    }
    const { selection } = await select({ bolt: LONG_BOLT }, WORKER);
    expect(selection.backend).toBe("subagent");
    expect(selection.rule).toBe("subagent-fallback");
    expect(selection.notes).toContain(
      "orca unavailable: caller is an Orca worker",
    );
  });

  it("backend-selection#AC-7 the probe runs at most once per selection", async () => {
    const patches: Partial<SelectionInputs>[] = [
      { flag: "orca" },
      { bolt: LONG_BOLT },
      { bolt: SHORT_BOLT },
      { client: "codex" },
      { orcaRequired: ["survive-restart", "visible-terminal"] },
      { coordinatorMode: "acceptEdits" },
    ];
    for (const patch of patches) {
      for (const result of [REACHABLE, UNREACHABLE, WORKER]) {
        const probe = probeOf(result);
        await selectBackend(inputs(patch), probe.probe).catch(() => undefined);
        expect(probe.count()).toBeLessThanOrEqual(1);
      }
    }
    expect((await select({ bolt: LONG_BOLT })).probes).toBe(1);
  });
});

// EN: Oracle of the decision table (rows 1-5, 10-14 and section 2): the expected backend and rule, or `refuse`.
// RU: Эталон таблицы решений (строки 1-5, 10-14 и раздел 2): ожидаемый бэкенд и правило либо `refuse`.
function oracle(
  input: SelectionInputs,
  probe: OrcaProbeResult,
): { backend: Backend; rule: RuleId | null } | "refuse" {
  const orcaOk = probe.reachable && !probe.callerIsWorker;
  const subagentOk =
    input.client === "claude-code" &&
    (!["acceptEdits", "auto"].includes(input.coordinatorMode ?? "") ||
      input.acceptCoordinatorPrompts);
  const forced = (
    backend: Backend,
    rule: RuleId,
  ): { backend: Backend; rule: RuleId } | "refuse" =>
    backend === "session"
      ? { backend, rule }
      : (backend === "orca" ? orcaOk : subagentOk)
        ? { backend, rule }
        : "refuse";
  const explicit = (value: BackendSetting | null): value is Backend =>
    value === "orca" || value === "subagent" || value === "session";
  if (input.flag !== null) {
    return forced(input.flag, "flag");
  }
  if (explicit(input.intentSetting)) {
    return forced(input.intentSetting, "intent-setting");
  }
  if (input.personal !== null) {
    return forced(input.personal, "personal-override");
  }
  if (input.intentSetting === null && explicit(input.projectSetting)) {
    return forced(input.projectSetting, "project-setting");
  }
  if (input.client !== "claude-code") {
    return orcaOk ? { backend: "orca", rule: "non-claude-client" } : "refuse";
  }
  for (const required of ["survive-restart", "visible-terminal"] as const) {
    if (input.orcaRequired.includes(required)) {
      return orcaOk ? { backend: "orca", rule: required } : "refuse";
    }
  }
  const long =
    input.bolt.type === "tdd-verified-construction-bolt" &&
    ((input.bolt.avgComplexity ?? 0) >= 2 || input.bolt.storiesCount >= 4);
  if (long) {
    return orcaOk
      ? { backend: "orca", rule: "long-bolt" }
      : subagentOk
        ? { backend: "subagent", rule: "subagent-fallback" }
        : "refuse";
  }
  return subagentOk
    ? { backend: "subagent", rule: "short-bolt" }
    : orcaOk
      ? { backend: "orca", rule: null }
      : "refuse";
}

describe("selectBackend property", () => {
  it("backend-selection#AC-1 property: the first matching row with its rule, never session from the table, never orca for an Orca worker", async () => {
    const setting = fc.constantFrom<BackendSetting | null>(
      null,
      "auto",
      "orca",
      "subagent",
      "session",
    );
    const arbitrary = fc.record({
      flag: fc.constantFrom<Backend | null>(
        null,
        null,
        null,
        "orca",
        "subagent",
        "session",
      ),
      intentSetting: setting,
      personal: fc.constantFrom<"orca" | "subagent" | null>(
        null,
        null,
        "orca",
        "subagent",
      ),
      projectSetting: fc.constantFrom<BackendSetting>(
        "auto",
        "orca",
        "subagent",
        "session",
      ),
      client: fc.constantFrom("claude-code", "claude-code", "codex"),
      bolt: fc.record({
        id: fc.constant("core-x-1a2b3c4d"),
        type: fc.constantFrom(
          "tdd-verified-construction-bolt",
          "simple-construction-bolt",
          "spike-bolt",
          "ddd-construction-bolt",
        ),
        avgComplexity: fc.option(fc.integer({ min: 0, max: 5 }), { nil: null }),
        storiesCount: fc.integer({ min: 0, max: 6 }),
      }),
      orcaRequired: fc.subarray<OrcaRequirement>([
        "visible-terminal",
        "survive-restart",
      ]),
      coordinatorMode: fc.constantFrom<string | null>(
        null,
        "default",
        "dontAsk",
        "acceptEdits",
        "auto",
        "bypassPermissions",
      ),
      acceptCoordinatorPrompts: fc.boolean(),
    });
    const probeArbitrary = fc.constantFrom(REACHABLE, UNREACHABLE, WORKER);
    await fc.assert(
      fc.asyncProperty(arbitrary, probeArbitrary, async (input, result) => {
        const expected = oracle(input, result);
        const probe = probeOf(result);
        let selection: Selection | null = null;
        let error: unknown = null;
        try {
          selection = await selectBackend(input, probe.probe);
        } catch (caught) {
          error = caught;
        }
        expect(probe.count()).toBeLessThanOrEqual(1);
        if (expected === "refuse") {
          expect(selection).toBeNull();
          expect((error as { exitCode?: unknown } | null)?.exitCode).toBe(3);
          return;
        }
        expect(error).toBeNull();
        expect(selection?.backend).toBe(expected.backend);
        if (expected.rule !== null) {
          expect(selection?.rule).toBe(expected.rule);
        }
        if (selection?.backend === "session") {
          expect(["flag", "intent-setting", "project-setting"]).toContain(
            selection.rule,
          );
        }
        if (result.callerIsWorker) {
          expect(selection?.backend).not.toBe("orca");
        }
      }),
      { includeErrorInReport: true, numRuns: 300 },
    );
  });
});
