import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import type { resolveForCommand } from "../models/cli/resolve.js";
import {
  BOLT,
  assignmentOf,
  makeDelegateRepo,
  projectYaml,
} from "../models/delegate/test-helpers.js";
import type { Assignment } from "../models/resolve/types.js";
import { cleanupTempDirs } from "../shared/test-helpers.js";
import { discoverActive } from "./active.js";
import { checkAgentCall } from "./agent-rules.js";
import { input, view } from "./test-helpers.js";
import type { HookInput } from "./types.js";

afterEach(cleanupTempDirs);

type Resolver = typeof resolveForCommand;

interface Seen {
  cwd: string;
  stage: string;
  bolt: string | undefined;
  client: string | undefined;
}

function agentCall(
  root: string,
  toolInput: Record<string, unknown>,
): HookInput {
  return input({
    event: "PreToolUse",
    toolName: "Agent",
    toolInput,
    cwd: root,
  });
}

const IMPLEMENTER = {
  subagent_type: "aidlc-implementer",
  description: "implement the bolt",
  prompt: "Implement the planned units.",
};

function fixedResolver(
  patch: Partial<Assignment>,
  seen: Seen[] = [],
): Resolver {
  return (options) => {
    seen.push({
      cwd: options.cwd,
      stage: options.stage,
      bolt: options.bolt,
      client: options.client,
    });
    return Promise.resolve(assignmentOf({ stage: options.stage, ...patch }));
  };
}

describe("checkAgentCall", () => {
  it("fills the model and effort through updatedInput", async () => {
    const root = makeDelegateRepo();
    const decision = await checkAgentCall(
      agentCall(root, IMPLEMENTER),
      root,
      discoverActive(root),
    );
    expect(decision).toEqual({
      kind: "update",
      updatedInput: { ...IMPLEMENTER, model: "mira", effort: "m" },
    });
  });

  it("resolves the stage of the role for the active bolt without a client", async () => {
    const root = makeDelegateRepo();
    const seen: Seen[] = [];
    await checkAgentCall(
      agentCall(root, IMPLEMENTER),
      root,
      discoverActive(root),
      fixedResolver({}, seen),
    );
    expect(seen).toEqual([
      {
        cwd: root,
        stage: "verify.implementer",
        bolt: BOLT,
        client: undefined,
      },
    ]);
  });

  it("leaves the effort out when the effort maps to null", async () => {
    const root = makeDelegateRepo();
    const decision = await checkAgentCall(
      agentCall(root, IMPLEMENTER),
      root,
      discoverActive(root),
      fixedResolver({ client_effort: null }),
    );
    expect(decision).toEqual({
      kind: "update",
      updatedInput: { ...IMPLEMENTER, model: "mira" },
    });
  });

  it("denies a different model naming the expected one", async () => {
    const root = makeDelegateRepo();
    const decision = await checkAgentCall(
      agentCall(root, { ...IMPLEMENTER, model: "kenta" }),
      root,
      discoverActive(root),
    );
    expect(decision).toEqual({
      kind: "deny",
      reason:
        "aidlc-implementer must run on model mira (bolt demo-bolt, stage verify.implementer); got kenta",
    });
  });

  it("adds the effort when the model already matches", async () => {
    const root = makeDelegateRepo();
    const decision = await checkAgentCall(
      agentCall(root, { ...IMPLEMENTER, model: "mira" }),
      root,
      discoverActive(root),
    );
    expect(decision).toEqual({
      kind: "update",
      updatedInput: { ...IMPLEMENTER, model: "mira", effort: "m" },
    });
  });

  it("allows unchanged when the model and the effort match", async () => {
    const root = makeDelegateRepo();
    const decision = await checkAgentCall(
      agentCall(root, { ...IMPLEMENTER, model: "mira", effort: "m" }),
      root,
      discoverActive(root),
    );
    expect(decision).toEqual({ kind: "allow" });
  });

  it("denies a different effort naming the expected one", async () => {
    const root = makeDelegateRepo();
    const decision = await checkAgentCall(
      agentCall(root, { ...IMPLEMENTER, model: "mira", effort: "e-given" }),
      root,
      discoverActive(root),
      fixedResolver({ client_effort: "e-expected" }),
    );
    expect(decision.kind).toBe("deny");
    const reason = decision.kind === "deny" ? decision.reason : "";
    expect(reason).toContain("e-expected");
    expect(reason).toContain("effort");
  });

  it("allows unchanged without an active bolt", async () => {
    const root = makeDelegateRepo({ active: false });
    const decision = await checkAgentCall(
      agentCall(root, IMPLEMENTER),
      root,
      discoverActive(root),
    );
    expect(decision).toEqual({ kind: "allow" });
  });

  it("allows unchanged for a subagent outside aidlc", async () => {
    const root = makeDelegateRepo();
    const decision = await checkAgentCall(
      agentCall(root, { subagent_type: "general-purpose", prompt: "x" }),
      root,
      discoverActive(root),
    );
    expect(decision).toEqual({ kind: "allow" });
  });

  it("allows unchanged for an aidlc role that is not a catalogue stage", async () => {
    const root = makeDelegateRepo();
    const decision = await checkAgentCall(
      agentCall(root, { subagent_type: "aidlc-unlisted-role", prompt: "x" }),
      root,
      discoverActive(root),
    );
    expect(decision).toEqual({ kind: "allow" });
  });

  it("allows unchanged when the call carries no subagent type", async () => {
    const root = makeDelegateRepo();
    const decision = await checkAgentCall(
      agentCall(root, { prompt: "x" }),
      root,
      discoverActive(root),
    );
    expect(decision).toEqual({ kind: "allow" });
  });

  it("denies with the resolver message when resolution fails", async () => {
    const root = makeDelegateRepo();
    const failing: Resolver = () => Promise.reject(new Error("tier is empty"));
    const decision = await checkAgentCall(
      agentCall(root, IMPLEMENTER),
      root,
      discoverActive(root),
      failing,
    );
    expect(decision).toEqual({
      kind: "deny",
      reason:
        "aidlc-hook: cannot resolve the model of aidlc-implementer for bolt demo-bolt: tier is empty",
    });
  });

  it("denies when the bolt file is missing", async () => {
    const root = makeDelegateRepo({ boltFile: false });
    const decision = await checkAgentCall(
      agentCall(root, IMPLEMENTER),
      root,
      discoverActive(root),
    );
    expect(decision.kind).toBe("deny");
    const reason = decision.kind === "deny" ? decision.reason : "";
    expect(
      reason.startsWith(
        "aidlc-hook: cannot resolve the model of aidlc-implementer for bolt demo-bolt: ",
      ),
    ).toBe(true);
    expect(reason).toContain("bolt file not found");
  });

  it("denies when the model needs an Orca worker", async () => {
    const root = makeDelegateRepo({
      project: projectYaml({ standard: ["vendor-x1"] }),
    });
    const decision = await checkAgentCall(
      agentCall(root, IMPLEMENTER),
      root,
      discoverActive(root),
    );
    expect(decision.kind).toBe("deny");
    const reason = decision.kind === "deny" ? decision.reason : "";
    expect(reason).toContain("vendor-x1");
    expect(reason).toContain("Orca");
  });

  it("denies when the active bolts resolve to different models", async () => {
    const root = makeDelegateRepo();
    const byBolt: Resolver = (options) =>
      Promise.resolve(
        assignmentOf({
          stage: options.stage,
          model: options.bolt === "bolt-one" ? "mira" : "zorn",
        }),
      );
    const decision = await checkAgentCall(
      agentCall(root, IMPLEMENTER),
      root,
      [view(root, { bolt: "bolt-one" }), view(root, { bolt: "bolt-two" })],
      byBolt,
    );
    expect(decision.kind).toBe("deny");
    const reason = decision.kind === "deny" ? decision.reason : "";
    for (const part of ["bolt-one", "bolt-two", "mira", "zorn"]) {
      expect(reason).toContain(part);
    }
  });

  it("completes the call when the active bolts agree", async () => {
    const root = makeDelegateRepo();
    const decision = await checkAgentCall(
      agentCall(root, IMPLEMENTER),
      root,
      [view(root, { bolt: "bolt-one" }), view(root, { bolt: "bolt-two" })],
      fixedResolver({}),
    );
    expect(decision).toEqual({
      kind: "update",
      updatedInput: { ...IMPLEMENTER, model: "mira", effort: "m" },
    });
  });

  it("keeps every field of the original input in updatedInput", async () => {
    const root = makeDelegateRepo();
    const views = discoverActive(root);
    const sample = await checkAgentCall(
      agentCall(root, { ...IMPLEMENTER, run_in_background: true }),
      root,
      views,
      fixedResolver({}),
    );
    expect(sample).toEqual({
      kind: "update",
      updatedInput: {
        ...IMPLEMENTER,
        run_in_background: true,
        model: "mira",
        effort: "m",
      },
    });
    await fc.assert(
      fc.asyncProperty(
        fc.dictionary(
          fc
            .stringMatching(/^[a-z][a-z_]{0,8}$/)
            .filter(
              (key) =>
                key !== "model" &&
                key !== "effort" &&
                key !== "subagent_type" &&
                key !== "constructor",
            ),
          fc.oneof(fc.string(), fc.integer(), fc.boolean(), fc.constant(null)),
          { maxKeys: 6 },
        ),
        async (extra) => {
          const toolInput = { ...extra, subagent_type: "aidlc-implementer" };
          const decision = await checkAgentCall(
            agentCall(root, toolInput),
            root,
            views,
            fixedResolver({}),
          );
          expect(decision.kind).toBe("update");
          if (decision.kind !== "update") {
            return;
          }
          for (const [key, value] of Object.entries(toolInput)) {
            expect(decision.updatedInput[key]).toEqual(value);
          }
          expect(decision.updatedInput["model"]).toBe("mira");
        },
      ),
      { numRuns: 25 },
    );
  });
});
