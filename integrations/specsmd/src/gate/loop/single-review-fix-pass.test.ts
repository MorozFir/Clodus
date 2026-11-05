// EN: Tests of the single fix pass of a CP-C `fix` decision (single-review-enforcement AC-3, plan design decision 5):
// EN: `aidlc-gate fix-pass` selects open load-bearing findings in phase reporting, the repro tests, the lock and the
// EN: green gate follow, the green gate re-checks the selected findings only and returns to reporting without a new
// EN: review round; a second fix pass is refused.
// RU: Тесты единственного прохода исправлений по решению `fix` на CP-C (single-review-enforcement AC-3, проектное
// RU: решение 5 плана): `aidlc-gate fix-pass` выбирает открытые несущие замечания в фазе reporting, далее repro-тесты,
// RU: блокировка и зеленые ворота; зеленые ворота перепроверяют только выбранные замечания и возвращают болт в
// RU: reporting без нового раунда проверки; второй проход исправлений отклоняется.
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import type { FindingBody } from "../ledger/types.js";
import {
  acFinding,
  BASE_TESTS,
  BOLT,
  failing,
  findingByTitle,
  gateOutput,
  ledgerOf,
  LOCK_FILE,
  looseState,
  passing,
  PROD_FILE,
  Project,
  REPRO,
  reviewRound,
  securityFinding,
  watchedFiles,
  writePlanWith,
  type Loose,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const SLOW = 240_000;
const FIXED_SOURCE =
  "export const x = 1;\nexport const y = 2;\nexport const z = 3;\n";

const TITLES = {
  heading: "Heading split is wrong",
  join: "Join is wrong",
  weak: "Weak handling of empty input",
  shell: "Shell command built from input",
  path: "Path joined from input",
  unverified: "Separator is not trimmed",
};

function joinFinding(): FindingBody {
  return acFinding({
    title: TITLES.join,
    rule: "s#AC-2",
    spec_ref: "s#AC-2",
    claim: "y is not derived from the parts",
    location: {
      file: PROD_FILE,
      line_start: 2,
      line_end: 2,
      symbol: "y",
      snippet: "export const y = 2;",
    },
  });
}

function weakFinding(): FindingBody {
  return acFinding({
    title: TITLES.weak,
    category: "robustness",
    severity: "low",
    confidence: 0.5,
    location: {
      file: PROD_FILE,
      line_start: 2,
      line_end: 2,
      symbol: "y",
      snippet: "export const y = 2;",
    },
  });
}

async function decideToReporting(project: Project): Promise<void> {
  const decided = await project.run("decide", "--bolt", BOLT);
  expect(decided.code, gateOutput(decided)).toBe(0);
  expect(decided.json).toMatchObject({
    decision: "done",
    reasons: ["single-round"],
    phase: "reporting",
  });
}

function idOf(project: Project, title: string): string {
  return findingByTitle(project, title)?.id ?? `missing ${title}`;
}

function fixPass(project: Project, ids: string): ReturnType<Project["run"]> {
  return project.run(
    "fix-pass",
    "--bolt",
    BOLT,
    "--finding",
    ids,
    "--approved-by",
    "hana",
  );
}

describe("single-review-enforcement AC-3 the single fix pass", () => {
  it(
    "single-review-enforcement AC-3 a fix pass runs repro test, lock and green, re-checks only the selected finding and returns to reporting in the same round",
    async () => {
      const project = new Project();
      await project.toVerifying();
      await reviewRound(project, 1, {
        functional: [acFinding({ title: TITLES.heading }), joinFinding()],
        "edge-case": [weakFinding()],
      });
      await decideToReporting(project);
      const selected = idOf(project, TITLES.heading);
      const unselected = idOf(project, TITLES.join);

      const pass = await fixPass(project, selected);

      expect(pass.code, gateOutput(pass)).toBe(0);
      expect(project.state()).toMatchObject({
        phase: "extending-tests",
        round: 1,
      });
      expect(looseState(project)["fix_passes_used"]).toBe(1);
      expect(project.state().selected_for_fix?.at(-1)).toMatchObject({
        findings: [selected],
        approved_by: "hana",
      });
      const historyAfterPass = project.state().history.length;

      // EN: Repro test of the selected finding, failing for the right reason.
      // RU: Repro-тест выбранного замечания, падающий по правильной причине.
      project.writeTests([...BASE_TESTS, "repro for finding"]);
      writePlanWith(project, { [selected]: { tests: [REPRO], epoch: 2 } });
      project.setTests(
        [failing("repro for finding", "AssertionError: expected 1 to be 2")],
        1,
      );
      const red = await project.run("red", "--bolt", BOLT, "--findings");
      expect(red.code, gateOutput(red)).toBe(0);
      expect(findingByTitle(project, TITLES.heading)?.repro_tests).toEqual([
        REPRO,
      ]);
      const lock = await project.run("lock", "--bolt", BOLT);
      expect(lock.code, gateOutput(lock)).toBe(0);
      expect(project.readJson(LOCK_FILE)).toMatchObject({
        epoch: 2,
        amendments: [{ epoch: 2, kind: "extension", findings: [selected] }],
      });

      // EN: Implementation and the green gate of the fix pass.
      // RU: Реализация и зеленые ворота прохода исправлений.
      project.write({ [PROD_FILE]: FIXED_SOURCE });
      project.setTests(
        [...BASE_TESTS, "repro for finding"].map((name) => passing(name)),
        0,
      );
      const green = await project.run("green", "--bolt", BOLT);

      expect(green.code, gateOutput(green)).toBe(0);
      expect(project.state()).toMatchObject({ phase: "reporting", round: 1 });
      expect(findingByTitle(project, TITLES.heading)).toMatchObject({
        status: "FIXED",
        resolution: { kind: "fixed", by: "gate" },
      });
      expect(findingByTitle(project, TITLES.join)?.status).toBe("OPEN");
      expect(findingByTitle(project, TITLES.weak)?.status).toBe("OPEN");
      expect(ledgerOf(project).rounds.map((item) => item.round)).toEqual([1]);
      const later = project.state().history.slice(historyAfterPass);
      expect(
        later.filter(
          (entry) =>
            entry.to === "verifying" ||
            entry.to === "triaging" ||
            entry.to === "deciding",
        ),
      ).toEqual([]);
      expect(project.state().pending_outputs).toEqual({});

      // EN: The fix pass is used: a second one is refused and changes nothing.
      // RU: Проход исправлений израсходован: второй отклоняется и ничего не меняет.
      const before = watchedFiles(project);
      const second = await fixPass(project, unselected);
      expect(second.code, gateOutput(second)).toBe(2);
      expect(gateOutput(second)).toContain("fix pass already used");
      expect(watchedFiles(project)).toEqual(before);
    },
    SLOW,
  );

  it(
    "single-review-enforcement AC-3 fix-pass accepts only open confirmed high security or ac-not-met findings and names the finding it refuses",
    async () => {
      const project = new Project();
      await project.toVerifying();
      await reviewRound(
        project,
        1,
        {
          security: [
            securityFinding({ title: TITLES.shell }),
            securityFinding({
              title: TITLES.path,
              category: "path-traversal",
              rule: "CWE-22",
              severity: "medium",
              location: {
                file: PROD_FILE,
                line_start: 2,
                line_end: 2,
                symbol: "y",
                snippet: "export const y = 2;",
              },
            }),
          ],
          functional: [
            acFinding({ title: TITLES.heading }),
            acFinding({
              title: TITLES.unverified,
              rule: "s#AC-2",
              spec_ref: "s#AC-2",
              location: {
                file: PROD_FILE,
                line_start: 2,
                line_end: 2,
                symbol: "y",
                snippet: "export const y = 2;",
              },
            }),
          ],
          "edge-case": [weakFinding()],
        },
        (title) => (title === TITLES.unverified ? "unverified" : "confirm"),
      );

      // EN: Before decide the phase is not reporting: refused.
      // RU: До decide фаза не reporting: отказ.
      const early = watchedFiles(project);
      const tooEarly = await fixPass(project, idOf(project, TITLES.heading));
      expect(tooEarly.code, gateOutput(tooEarly)).toBe(2);
      expect(gateOutput(tooEarly)).toContain("reporting");
      expect(gateOutput(tooEarly)).not.toMatch(/unknown command/i);
      expect(watchedFiles(project)).toEqual(early);

      await decideToReporting(project);
      const unknown = "f-000000000000";
      const cases: { name: string; ids: string; named: string }[] = [
        {
          name: "low robustness finding",
          ids: idOf(project, TITLES.weak),
          named: idOf(project, TITLES.weak),
        },
        {
          name: "medium security finding",
          ids: idOf(project, TITLES.path),
          named: idOf(project, TITLES.path),
        },
        {
          name: "unverified ac-not-met finding",
          ids: idOf(project, TITLES.unverified),
          named: idOf(project, TITLES.unverified),
        },
        { name: "unknown id", ids: unknown, named: unknown },
        {
          name: "valid then invalid",
          ids: `${idOf(project, TITLES.heading)},${idOf(project, TITLES.weak)}`,
          named: idOf(project, TITLES.weak),
        },
      ];
      for (const item of cases) {
        const before = watchedFiles(project);

        const run = await fixPass(project, item.ids);

        expect(run.code, `${item.name}: ${gateOutput(run)}`).toBe(2);
        expect(gateOutput(run), item.name).toContain(item.named);
        expect(gateOutput(run), item.name).not.toMatch(/unknown command/i);
        expect(watchedFiles(project), item.name).toEqual(before);
      }

      const accepted = await fixPass(
        project,
        `${idOf(project, TITLES.shell)},${idOf(project, TITLES.heading)}`,
      );

      expect(accepted.code, gateOutput(accepted)).toBe(0);
      expect(project.state().phase).toBe("extending-tests");
      const selection = (looseState(project)["selected_for_fix"] ??
        []) as Loose[];
      expect(
        [...((selection.at(-1)?.["findings"] ?? []) as string[])].sort(),
      ).toEqual(
        [idOf(project, TITLES.shell), idOf(project, TITLES.heading)].sort(),
      );
    },
    SLOW,
  );
});
