// EN: Tests of the settlement at CP-C under the single review round (single-review-enforcement AC-4): findings that
// EN: are not fixed are settled as `accepted` or `deferred` with follow-up text, and the bolt completes only when every
// EN: finding that needs a disposition has one.
// RU: Тесты урегулирования на CP-C при единственном раунде проверки (single-review-enforcement AC-4): неисправленные
// RU: замечания урегулируются как `accepted` или `deferred` с текстом продолжения, и болт завершается, только когда у
// RU: каждого замечания, требующего решения, оно есть.
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import {
  acFinding,
  BOLT,
  findingByTitle,
  gateOutput,
  PROD_FILE,
  Project,
  reviewRound,
  watchedFiles,
  type GateRun,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const SLOW = 240_000;

const TITLES = {
  bearing: "Heading split is wrong",
  unverified: "Separator is not trimmed",
  decision: "Empty input policy is unclear",
  low: "Weak handling of empty input",
};

function lineTwo(symbol: string) {
  return {
    file: PROD_FILE,
    line_start: 2,
    line_end: 2,
    symbol,
    snippet: "export const y = 2;",
  };
}

function settle(
  project: Project,
  id: string,
  kind: "accepted" | "deferred",
  followUp?: string,
): Promise<GateRun> {
  return project.run(
    "finding",
    "accept",
    "--bolt",
    BOLT,
    "--finding",
    id,
    "--kind",
    kind,
    "--rationale",
    "settled at CP-C after the single review round",
    "--approved-by",
    "hana",
    ...(followUp === undefined ? [] : ["--follow-up", followUp]),
  );
}

describe("single-review-enforcement AC-4 settlement at CP-C", () => {
  it(
    "single-review-enforcement AC-4 every finding left after the review round is settled as accepted or deferred with follow-up and the bolt completes",
    async () => {
      const project = new Project();
      await project.toVerifying();
      await reviewRound(
        project,
        1,
        {
          functional: [
            acFinding({ title: TITLES.bearing }),
            acFinding({
              title: TITLES.unverified,
              category: "robustness",
              severity: "medium",
              location: lineTwo("y"),
            }),
          ],
          "edge-case": [
            acFinding({
              title: TITLES.decision,
              category: "edge-case",
              severity: "medium",
              needs_decision: true,
              location: lineTwo("y2"),
            }),
            acFinding({
              title: TITLES.low,
              category: "robustness",
              severity: "low",
              confidence: 0.5,
              location: lineTwo("y3"),
            }),
          ],
        },
        (title) => (title === TITLES.unverified ? "unverified" : "confirm"),
      );
      const decided = await project.run("decide", "--bolt", BOLT);
      expect(decided.code, gateOutput(decided)).toBe(0);
      expect(project.state().phase).toBe("reporting");
      const ids = {
        bearing: findingByTitle(project, TITLES.bearing)?.id ?? "missing",
        unverified: findingByTitle(project, TITLES.unverified)?.id ?? "missing",
        decision: findingByTitle(project, TITLES.decision)?.id ?? "missing",
        low: findingByTitle(project, TITLES.low)?.id ?? "missing",
      };
      const report = await project.run(
        "checkpoint",
        "--bolt",
        BOLT,
        "--name",
        "report",
        "--approved-by",
        "hana",
      );
      expect(report.code, gateOutput(report)).toBe(0);

      // EN: Before the settlement the bolt cannot complete; the open findings are named.
      // RU: До урегулирования болт не может завершиться; открытые замечания названы.
      const blocked = await project.run("complete-check", "--bolt", BOLT);
      expect(blocked.code, gateOutput(blocked)).toBe(3);
      for (const id of [ids.bearing, ids.unverified, ids.decision]) {
        expect(gateOutput(blocked)).toContain(id);
      }
      expect(project.state().phase).toBe("reporting");

      // EN: A deferral without follow-up text is refused and writes nothing.
      // RU: Отсрочка без текста продолжения отклоняется и ничего не записывает.
      const before = watchedFiles(project);
      const bare = await settle(project, ids.unverified, "deferred");
      expect(bare.code, gateOutput(bare)).toBe(2);
      expect(watchedFiles(project)).toEqual(before);

      const runs = [
        await settle(project, ids.low, "accepted"),
        await settle(
          project,
          ids.unverified,
          "deferred",
          "trim separators in the parser follow-up bolt",
        ),
        await settle(
          project,
          ids.decision,
          "deferred",
          "ask the product owner about empty input",
        ),
        await settle(
          project,
          ids.bearing,
          "deferred",
          "fix the heading split in the next bolt",
        ),
      ];
      for (const run of runs) {
        expect(run.code, gateOutput(run)).toBe(0);
      }

      const done = await project.run("complete-check", "--bolt", BOLT);

      expect(done.code, gateOutput(done)).toBe(0);
      expect(project.state().phase).toBe("complete");
      expect(findingByTitle(project, TITLES.low)).toMatchObject({
        status: "ACCEPTED",
        resolution: { kind: "accepted", by: "hana" },
      });
      expect(findingByTitle(project, TITLES.unverified)).toMatchObject({
        status: "ACCEPTED",
        resolution: {
          kind: "deferred",
          follow_up: "trim separators in the parser follow-up bolt",
        },
      });
      expect(findingByTitle(project, TITLES.decision)).toMatchObject({
        status: "ACCEPTED",
        resolution: {
          kind: "deferred",
          follow_up: "ask the product owner about empty input",
        },
      });
      expect(findingByTitle(project, TITLES.bearing)).toMatchObject({
        status: "ACCEPTED",
        resolution: {
          kind: "deferred",
          follow_up: "fix the heading split in the next bolt",
        },
      });
      expect(project.state().round).toBe(1);
    },
    SLOW,
  );
});
