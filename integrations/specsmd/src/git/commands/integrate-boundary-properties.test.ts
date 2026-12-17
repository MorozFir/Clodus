import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, gitSync } from "../../shared/test-helpers.js";
import {
  BOLT_ID,
  INTENT_ID,
  WORK_BRANCH,
  hasBranch,
  headOf,
  makeWorkEnv,
  runGitCli,
} from "../test-helpers.js";
import {
  TERMINAL_ENV,
  makeSuiteProbe,
  resultFileOf,
  suiteConfigLines,
} from "../suite/test-helpers.js";

afterEach(cleanupTempDirs);
describe("integration evidence identity properties", () => {
  it("requires exact passed evidence or a new exact pass before recovered cleanup", async () => {
    const checked = await fc.check(
      fc.asyncProperty(
        fc.constantFrom("missing", "passed", "failed", "skipped"),
        fc.boolean(),
        fc.boolean(),
        fc.boolean(),
        fc.integer({ min: 1, max: 999999 }),
        async (status, exact, passes, skip, nonce) => {
          const probe = makeSuiteProbe();
          const commands = [
            probe.command(`recovery-${String(nonce)}`, passes ? 0 : 1),
          ];
          const env = makeWorkEnv({ configExtra: suiteConfigLines(commands) });
          gitSync(
            env.topicDir,
            "merge",
            "--no-ff",
            "-m",
            `feat(core): integrate changes\n\nIntent: ${INTENT_ID}\nBolt: ${BOLT_ID}`,
            WORK_BRANCH,
          );
          const tip = headOf(env.topicDir);
          const file = resultFileOf(env.topicDir, tip);
          if (status !== "missing") {
            mkdirSync(dirname(file), { recursive: true });
            writeFileSync(
              file,
              JSON.stringify({
                commit: exact ? tip : env.preMerge,
                commands,
                status,
                finished_at: "2026-11-07T00:00:00Z",
                duration_ms: 1,
                reason: "historical evidence",
              }),
            );
          }
          const run = await runGitCli(
            env.topicDir,
            [
              "integrate",
              "--intent",
              INTENT_ID,
              "--bolt",
              BOLT_ID,
              ...(skip
                ? ["--skip-suite", "--reason", "explicit fixture decision"]
                : []),
            ],
            TERMINAL_ENV,
            env.deps,
          );
          const reused = status === "passed" && exact;
          const cleaned = reused || passes || skip;
          expect(run.code, run.err).toBe(cleaned ? 0 : 3);
          expect(hasBranch(env.repo, WORK_BRANCH)).toBe(!cleaned);
          expect(existsSync(env.workDir)).toBe(!cleaned);
          expect(probe.calls().map((call) => call.head)).toEqual(
            reused || skip ? [] : [tip],
          );
          expect(JSON.parse(readFileSync(file, "utf8"))).toMatchObject({
            commit: tip,
            status: skip
              ? "skipped"
              : reused
                ? "passed"
                : passes
                  ? "passed"
                  : "failed",
          });
        },
      ),
      { seed: 60174, numRuns: 24, endOnFailure: true },
    );
    if (
      checked.failed &&
      (!(checked.errorInstance instanceof Error) ||
        checked.errorInstance.name !== "AssertionError")
    )
      throw checked.errorInstance;
    expect(
      checked.failed,
      JSON.stringify({
        seed: checked.seed,
        counterexample: checked.counterexample,
        cause: String(checked.errorInstance),
      }),
    ).toBe(false);
  }, 120_000);
});
