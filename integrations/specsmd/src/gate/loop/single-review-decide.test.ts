// EN: Tests of `decide` under the single review round (single-review-enforcement AC-1, plan design decision 3): a
// EN: bolt initialised with the new loop goes to the report phase after its first review round, whatever the open
// EN: findings are; only an open conflict and a failed verifier escalate.
// RU: Тесты `decide` при единственном раунде проверки (single-review-enforcement AC-1, проектное решение 3 плана):
// RU: болт, инициализированный с новым циклом, после первого раунда проверки переходит к отчету при любых открытых
// RU: замечаниях; эскалируют только открытый конфликт и сбой верификатора.
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import type { Ledger } from "../ledger/types.js";
import { addConflict, emptyConflicts } from "./conflicts.js";
import { buildDecideInput, decideTermination } from "./decide.js";
import {
  acFinding,
  BOLT,
  gateOutput,
  ledgerArbitrary,
  ledgerOf,
  makeState,
  NOW,
  Project,
  reviewRound,
  seededLedger,
  singleRoundConfig,
  T_ONE,
} from "./test-helpers.js";
import type { LoopState } from "./types.js";

afterEach(cleanupTempDirs);

const SLOW = 120_000;
const SINGLE_ROUND = {
  decision: "done",
  reasons: ["single-round"],
  exitCode: 0,
};

// EN: A state of a bolt initialised with the new loop, in the given round.
// RU: Состояние болта, инициализированного с новым циклом, в заданном раунде.
function singleRoundState(round: number): LoopState {
  return makeState({ round, phase: "deciding", config: singleRoundConfig() });
}

// EN: A ledger of round 1 with an open load-bearing finding at its fix-attempt limit, an unverified medium finding, a
// EN: needs-decision finding and a regression.
// RU: Журнал раунда 1 с открытым несущим замечанием на пределе попыток исправления, непроверенным medium, требующим
// RU: решения замечанием и регрессией.
function busyLedger(): Ledger {
  return seededLedger(1, [
    { fixAttempts: 2 },
    { category: "robustness", verification: "unverified" },
    { category: "robustness", needsDecision: true },
    { category: "command-injection", severity: "high", regression: true },
  ]);
}

describe("single-review-enforcement AC-1 decide after the review round", () => {
  it(
    "single-review-enforcement AC-1 decide goes to reporting after the first review round with open load-bearing, unverified and needs-decision findings",
    async () => {
      const project = new Project();
      await project.toVerifying();
      const titles = {
        bearing: "Heading split is wrong",
        unverified: "Join is wrong",
        decision: "Empty input policy is unclear",
      };
      await reviewRound(
        project,
        1,
        {
          functional: [
            acFinding({ title: titles.bearing }),
            acFinding({
              title: titles.unverified,
              category: "robustness",
              rule: "s#AC-2",
              spec_ref: "s#AC-2",
              location: {
                file: "src/x.ts",
                line_start: 2,
                line_end: 2,
                symbol: "y",
                snippet: "export const y = 2;",
              },
            }),
          ],
          "edge-case": [
            acFinding({
              title: titles.decision,
              category: "edge-case",
              severity: "medium",
              needs_decision: true,
              location: {
                file: "src/x.ts",
                line_start: 2,
                line_end: 2,
                symbol: "y2",
                snippet: "export const y = 2;",
              },
            }),
          ],
        },
        (title) => (title === titles.unverified ? "unverified" : "confirm"),
      );

      const run = await project.run("decide", "--bolt", BOLT);

      expect(run.code, gateOutput(run)).toBe(0);
      expect(run.json).toMatchObject({
        decision: "done",
        reasons: ["single-round"],
        phase: "reporting",
        round: 1,
      });
      expect(project.state().phase).toBe("reporting");
      expect(project.state().round).toBe(1);
      expect(project.state().round_stats.at(-1)).toMatchObject({
        round: 1,
        decision: "done",
        reasons: ["single-round"],
      });
      expect(ledgerOf(project).rounds.at(-1)).toMatchObject({
        round: 1,
        decision: "done",
      });
      const open = ledgerOf(project).findings.filter(
        (finding) => finding.status === "OPEN",
      );
      expect(open.length).toBe(3);
    },
    SLOW,
  );

  it("single-review-enforcement AC-1 decideTermination of a version 2 snapshot escalates only a conflict or a failed verifier", () => {
    const conflicts = addConflict(emptyConflicts(BOLT), {
      test: T_ONE,
      ref: "s#AC-1",
      reason: "the test expects 2, the story says 1",
      now: NOW,
    }).file;
    const failed = busyLedger();
    failed.rounds = [
      {
        round: 1,
        roles: { security: "ok", functional: "failed", "edge-case": "ok" },
      },
    ];
    const cases: {
      name: string;
      ledger: Ledger;
      round: number;
      withConflict: boolean;
      expected: { decision: string; reasons: string[]; exitCode: number };
    }[] = [
      {
        name: "open conflict",
        ledger: busyLedger(),
        round: 1,
        withConflict: true,
        expected: { decision: "escalate", reasons: ["conflict"], exitCode: 6 },
      },
      {
        name: "failed verifier",
        ledger: failed,
        round: 1,
        withConflict: false,
        expected: {
          decision: "escalate",
          reasons: ["verifier-failure"],
          exitCode: 6,
        },
      },
      {
        name: "open findings and an oscillation in round 1",
        ledger: busyLedger(),
        round: 1,
        withConflict: false,
        expected: SINGLE_ROUND,
      },
      {
        name: "open findings in a late round",
        ledger: { ...busyLedger(), rounds: [{ round: 5, roles: {} }] },
        round: 5,
        withConflict: false,
        expected: SINGLE_ROUND,
      },
    ];
    for (const item of cases) {
      const state = singleRoundState(item.round);
      const input = buildDecideInput(
        item.ledger,
        state,
        item.withConflict ? conflicts : emptyConflicts(BOLT),
      );
      expect(decideTermination(input), item.name).toEqual(item.expected);
    }
  });

  it("single-review-enforcement AC-1 property: for any ledger and round of a version 2 snapshot without conflict and failed verifier decide is done", () => {
    const out = fc.check(
      fc.property(
        fc.integer({ min: 1, max: 6 }).chain((round) =>
          fc.record({
            round: fc.constant(round),
            ledger: ledgerArbitrary(round),
            previous: fc.option(
              fc.record({
                load_bearing: fc.nat({ max: 4 }),
                repro_required: fc.nat({ max: 4 }),
              }),
            ),
          }),
        ),
        ({ round, ledger, previous }) => {
          const state: LoopState = {
            ...singleRoundState(round),
            round_stats:
              previous === null || round < 2
                ? []
                : [{ round: round - 1, ...previous }],
          };
          const result = decideTermination(
            buildDecideInput(ledger, state, emptyConflicts(BOLT)),
          );
          expect(result).toEqual(SINGLE_ROUND);
        },
      ),
      { numRuns: 200 },
    );

    expect(out.failed, fc.defaultReportMessage(out) ?? "").toBe(false);
  });
});
