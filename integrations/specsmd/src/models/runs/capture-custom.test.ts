// EN: Test of the run capture of a custom verifier (story custom-verifier-registry AC-4): the record carries the stage
// EN: `verify.<id>` of the registered role; an unregistered agent type is not captured.
// RU: Тест захвата запуска пользовательского верификатора (история custom-verifier-registry AC-4): запись несет стадию
// RU: `verify.<id>` зарегистрированной роли; незарегистрированный тип агента не фиксируется.
import { afterEach, describe, expect, it } from "vitest";
import { captureSubagentUsage } from "./capture.js";
import { readRunRecords } from "./log.js";
import {
  boltRunsFile,
  cleanupTempDirs,
  makeRunsRoot,
  writeIn,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const BOLT = "rec-bolt";
const AGENT = "aidlc-performance-reviewer";
const now = (): string => "2026-12-15T12:00:00Z";

describe("captureSubagentUsage of a custom verifier", () => {
  it("records the stage verify.<id> of the registered role", async () => {
    const root = makeRunsRoot();
    writeIn(
      root,
      "memory-bank/verification.yaml",
      `verifiers:\n  - { id: performance, agent: ${AGENT}, description: Performance review }\n`,
    );
    const record = await captureSubagentUsage({
      root,
      bolt: BOLT,
      agentType: AGENT,
      outcome: "completed",
      now,
    });
    expect(record?.stage).toBe("verify.performance");
    expect((await readRunRecords(boltRunsFile(root, BOLT))).at(-1)?.stage).toBe(
      "verify.performance",
    );
  });

  it("does not capture an agent type absent from the registry", async () => {
    const root = makeRunsRoot();
    expect(
      await captureSubagentUsage({
        root,
        bolt: BOLT,
        agentType: AGENT,
        outcome: "completed",
        now,
      }),
    ).toBeNull();
  });
});
