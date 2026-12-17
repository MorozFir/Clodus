// EN: Test of story diff-prefix-and-empty-parse-gate AC-3: a diff that cannot be matched with the changed files fails the green gate.
// RU: Тест AC-3 истории diff-prefix-and-empty-parse-gate: diff, не сопоставимый с измененными файлами, проваливает зеленые ворота.
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../shared/git.js", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../shared/git.js")>();
  return { ...original, diffUnified0: () => Promise.resolve("") };
});

import { GATE_EXIT } from "../../shared/exit-codes.js";
import {
  cleanupTempDirs,
  gitSync,
  makeRepo,
  writeFiles,
} from "../../shared/test-helpers.js";
import { runGreenGate } from "./green.js";
import { createLock } from "./lock.js";
import { makeEffective, makeProfile } from "./test-helpers.js";

afterEach(cleanupTempDirs);

const NOW = (): Date => new Date("2026-10-05T14:00:00.000Z");

describe("green gate with a diff that cannot be matched with the changed files", () => {
  it("fails with a problem and does not pass on 'no production lines changed'", async () => {
    const cwd = makeRepo({ "src/impl.ts": "export const a = 1;\n" });
    const base = gitSync(cwd, "rev-parse", "HEAD");
    writeFiles(cwd, { "src/impl.ts": "export const a = 2;\n" });
    const config = makeEffective({
      profile_config: makeProfile({
        commands: {
          build: null,
          typecheck: null,
          lint: null,
          test: [process.execPath, "-e", "process.exit(0)"],
          test_selected: null,
          coverage: null,
          mutation: null,
        },
      }),
    });
    const lock = await createLock({
      cwd,
      bolt: "b1",
      config,
      now: NOW,
      redReport: {
        schema: "aidlc-gate-report/v1",
        gate: "red",
        bolt: "b1",
        round: 0,
        attempt: 1,
        created: "x",
        ok: true,
        exit_code: 0,
        profile: "ts",
        steps: [],
        reviewed_tree: null,
      },
    });
    const outcome = await runGreenGate({
      cwd,
      bolt: "b1",
      round: 1,
      attempt: 1,
      config,
      lock,
      baseCommit: base,
      gatesDir: "memory-bank/bolts/b1/verification/gates",
      now: NOW,
    });
    expect(outcome.exitCode).toBe(GATE_EXIT.FAIL);
    expect(outcome.report.problems?.join(" ")).toContain("src/impl.ts");
    const coverage = outcome.report.steps.find(
      (step) => step.name === "coverage",
    );
    expect(coverage?.status).toBe("fail");
  });
});
