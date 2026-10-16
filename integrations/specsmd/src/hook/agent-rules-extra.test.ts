// EN: Repro tests of the verify findings on the Agent guard: the effort without a model and the cross-bolt reason.
// RU: Повторяющие тесты замечаний проверки защиты Agent: усилие без модели и причина для нескольких болтов.
import { afterEach, describe, expect, it } from "vitest";
import type { resolveForCommand } from "../models/cli/resolve.js";
import {
  assignmentOf,
  makeDelegateRepo,
} from "../models/delegate/test-helpers.js";
import { cleanupTempDirs } from "../shared/test-helpers.js";
import { discoverActive } from "./active.js";
import { checkAgentCall } from "./agent-rules.js";
import { input, view } from "./test-helpers.js";

afterEach(cleanupTempDirs);

type Resolver = typeof resolveForCommand;

const IMPLEMENTER = {
  subagent_type: "aidlc-implementer",
  description: "implement the bolt",
  prompt: "Implement the planned units.",
};

const callOf = (root: string, toolInput: Record<string, unknown>) =>
  input({ event: "PreToolUse", toolName: "Agent", toolInput, cwd: root });

describe("checkAgentCall effort without a model", () => {
  it("denies a different effort naming the expected one when the model is absent", async () => {
    const root = makeDelegateRepo();
    const resolver: Resolver = (options) =>
      Promise.resolve(
        assignmentOf({
          stage: options.stage,
          client_effort: "e-expected",
        }),
      );
    const decision = await checkAgentCall(
      callOf(root, { ...IMPLEMENTER, effort: "e-given" }),
      root,
      discoverActive(root),
      resolver,
    );
    expect(decision.kind).toBe("deny");
    const reason = decision.kind === "deny" ? decision.reason : "";
    expect(reason).toContain("e-expected");
    expect(reason).toContain("effort");
  });
});

describe("checkAgentCall active bolts that differ only in effort", () => {
  it("names the model and the effort of each bolt", async () => {
    const root = makeDelegateRepo();
    const resolver: Resolver = (options) =>
      Promise.resolve(
        assignmentOf({
          stage: options.stage,
          model: "same-model",
          client_effort: options.bolt === "bolt-one" ? "e-first" : "e-second",
        }),
      );
    const decision = await checkAgentCall(
      callOf(root, IMPLEMENTER),
      root,
      [view(root, { bolt: "bolt-one" }), view(root, { bolt: "bolt-two" })],
      resolver,
    );
    expect(decision.kind).toBe("deny");
    const reason = decision.kind === "deny" ? decision.reason : "";
    for (const part of [
      "bolt-one",
      "bolt-two",
      "same-model",
      "e-first",
      "e-second",
    ]) {
      expect(reason).toContain(part);
    }
  });
});
