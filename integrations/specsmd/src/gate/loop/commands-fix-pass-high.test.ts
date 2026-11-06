// EN: Tests of story fix-pass-accepts-high (AC-1, AC-2): `aidlc-gate fix-pass` accepts every open confirmed load-bearing
// EN: finding of severity high or critical whatever its category and reporters, and refuses as before a finding below
// EN: high that is not `ac-not-met`; the refusal names the finding and no longer describes the rule as limited to
// EN: security findings. CLI runs on a temporary project and properties of `fixPassRefusal` on generated ledgers.
// RU: Тесты истории fix-pass-accepts-high (AC-1, AC-2): `aidlc-gate fix-pass` принимает любое открытое подтвержденное
// RU: несущее замечание важности high или critical независимо от категории и источников и, как прежде, отклоняет
// RU: замечание ниже high, не относящееся к `ac-not-met`; отказ называет замечание и больше не описывает правило как
// RU: ограниченное замечаниями безопасности. Запуски CLI на временном проекте и свойства `fixPassRefusal` на
// RU: сгенерированных журналах.
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { assertProperty } from "../../git/test-helpers.js";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import type { FindingBody, Ledger, Reporter } from "../ledger/types.js";
import { fixPassRefusal } from "./commands-fix-pass.js";
import {
  acFinding,
  BOLT,
  findingByTitle,
  gateOutput,
  looseState,
  PROD_FILE,
  Project,
  reviewRound,
  securityFinding,
  seededLedger,
  watchedFiles,
  type Loose,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const SLOW = 240_000;

// EN: Text of the former eligibility rule, which limited high and critical findings to security findings.
// RU: Текст прежнего правила допуска, ограничивавшего замечания high и critical замечаниями безопасности.
const SECURITY_ONLY_RULE = "high/critical security finding";

const TITLES = {
  logic: "Join drops the last part",
  crash: "Empty input crashes the splitter",
  standards: "Exported name breaks the naming rule",
  robustness: "Separator is not trimmed",
  path: "Path joined from input",
};

function lineTwo(): FindingBody["location"] {
  return {
    file: PROD_FILE,
    line_start: 2,
    line_end: 2,
    symbol: "y",
    snippet: "export const y = 2;",
  };
}

// EN: A project after one review round with `findings`, all confirmed, decided into phase reporting.
// RU: Проект после одного раунда проверки с `findings`, все подтверждены, решение переводит его в фазу reporting.
async function toReporting(
  findings: Parameters<typeof reviewRound>[2],
): Promise<Project> {
  const project = new Project();
  await project.toVerifying();
  await reviewRound(project, 1, findings);
  const decided = await project.run("decide", "--bolt", BOLT);
  expect(decided.code, gateOutput(decided)).toBe(0);
  expect(decided.json).toMatchObject({ phase: "reporting" });
  return project;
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

describe("fix-pass eligibility of confirmed high findings", () => {
  it(
    "fix-pass-accepts-high#AC-1 accepts confirmed high and critical findings of categories other than security and ac-not-met",
    async () => {
      const project = await toReporting({
        functional: [
          acFinding({
            title: TITLES.logic,
            category: "logic-error",
            rule: null,
            spec_ref: null,
            severity: "high",
            confidence: 0.9,
          }),
        ],
        "edge-case": [
          acFinding({
            title: TITLES.crash,
            category: "robustness",
            rule: null,
            spec_ref: null,
            severity: "critical",
            confidence: 0.8,
            location: lineTwo(),
          }),
        ],
      });
      const logic = findingByTitle(project, TITLES.logic);
      const crash = findingByTitle(project, TITLES.crash);
      expect(logic).toMatchObject({
        status: "OPEN",
        severity: "high",
        verification: { status: "confirmed" },
      });
      expect(crash).toMatchObject({
        status: "OPEN",
        severity: "critical",
        verification: { status: "confirmed" },
      });
      expect(logic?.reporters).not.toContain("security");
      expect(crash?.reporters).not.toContain("security");
      const ids = [idOf(project, TITLES.logic), idOf(project, TITLES.crash)];

      const run = await fixPass(project, ids.join(","));

      expect(run.code, gateOutput(run)).toBe(0);
      expect(project.state().phase).toBe("extending-tests");
      const selection = (looseState(project)["selected_for_fix"] ??
        []) as Loose[];
      expect(
        [...((selection.at(-1)?.["findings"] ?? []) as string[])].sort(),
      ).toEqual([...ids].sort());
    },
    SLOW,
  );

  it(
    "fix-pass-accepts-high#AC-2 refuses medium findings that are not ac-not-met and names each refused finding",
    async () => {
      const project = await toReporting({
        functional: [
          acFinding({
            title: TITLES.standards,
            category: "standards-violation",
            rule: "S-1",
            spec_ref: null,
            severity: "medium",
            confidence: 0.9,
          }),
        ],
        "edge-case": [
          acFinding({
            title: TITLES.robustness,
            category: "robustness",
            rule: null,
            spec_ref: null,
            severity: "medium",
            confidence: 0.9,
            location: lineTwo(),
          }),
        ],
        security: [
          securityFinding({
            title: TITLES.path,
            category: "path-traversal",
            rule: "CWE-22",
            severity: "medium",
            location: lineTwo(),
          }),
        ],
      });
      for (const title of [TITLES.standards, TITLES.robustness, TITLES.path]) {
        expect(findingByTitle(project, title), title).toMatchObject({
          status: "OPEN",
          severity: "medium",
          verification: { status: "confirmed" },
        });
        const id = idOf(project, title);
        const before = watchedFiles(project);

        const run = await fixPass(project, id);

        expect(run.code, `${title}: ${gateOutput(run)}`).toBe(2);
        expect(gateOutput(run), title).toContain(id);
        expect(gateOutput(run), title).not.toContain(SECURITY_ONLY_RULE);
        expect(watchedFiles(project), title).toEqual(before);
      }
    },
    SLOW,
  );
});

// EN: Categories of the generated findings: the two of the former rule and others that reviews report.
// RU: Категории сгенерированных замечаний: две из прежнего правила и другие, которые сообщают проверки.
const CATEGORIES = [
  "ac-not-met",
  "command-injection",
  "path-traversal",
  "standards-violation",
  "robustness",
  "logic-error",
  "edge-case",
  "performance",
] as const;

const reporters = fc.subarray<Reporter>(
  ["security", "functional", "edge-case", "gate"],
  { minLength: 1 },
);

// EN: A ledger with one finding of the given seed and reporters, and the id of that finding.
// RU: Журнал с одним замечанием заданной затравки и источников и идентификатор этого замечания.
function oneFinding(
  seed: Parameters<typeof seededLedger>[1][number],
  by: readonly Reporter[],
): { ledger: Ledger; id: string } {
  const ledger = seededLedger(1, [seed]);
  const finding = ledger.findings[0];
  if (finding === undefined) {
    throw new Error("the seeded ledger has no finding");
  }
  finding.reporters = [...by];
  return { ledger, id: finding.id };
}

describe("fixPassRefusal properties", () => {
  it("fix-pass-accepts-high#AC-1 property: a confirmed load-bearing high or critical finding is accepted whatever its category and reporters", async () => {
    await assertProperty(
      fc.property(
        fc.constantFrom(...CATEGORIES),
        fc.constantFrom("high" as const, "critical" as const),
        fc.double({ min: 0.7, max: 1, noNaN: true }),
        reporters,
        fc.boolean(),
        (category, severity, confidence, by, hasRepro) => {
          const { ledger, id } = oneFinding(
            {
              category,
              severity,
              confidence,
              status: "OPEN",
              verification: "confirmed",
              origin: "introduced",
              advisory: false,
              hasRepro,
            },
            by,
          );
          expect(fixPassRefusal(ledger, id)).toBeNull();
        },
      ),
      { numRuns: 200 },
    );
  });

  it("fix-pass-accepts-high#AC-2 property: a finding below high that is not ac-not-met is refused naming the finding", async () => {
    await assertProperty(
      fc.property(
        fc.constantFrom(...CATEGORIES.filter((item) => item !== "ac-not-met")),
        fc.constantFrom("medium" as const, "low" as const, "info" as const),
        fc.double({ min: 0, max: 1, noNaN: true }),
        reporters,
        fc.boolean(),
        fc.constantFrom("OPEN" as const, "FIXED" as const),
        (category, severity, confidence, by, hasRepro, status) => {
          const { ledger, id } = oneFinding(
            {
              category,
              severity,
              confidence,
              status,
              verification: "confirmed",
              origin: "introduced",
              advisory: false,
              hasRepro,
            },
            by,
          );
          const refusal = fixPassRefusal(ledger, id);
          expect(refusal).not.toBeNull();
          expect(refusal ?? "").toContain(id);
          expect(refusal ?? "").not.toContain(SECURITY_ONLY_RULE);
        },
      ),
      { numRuns: 200 },
    );
  });
});
