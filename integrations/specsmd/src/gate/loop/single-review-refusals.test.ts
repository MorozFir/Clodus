// EN: Tests of the refusals after the single review round (single-review-enforcement AC-2, plan design decision 4):
// EN: `resume --extra-round`, `resume --fix` and `budget` of a version 2 snapshot exit 2 with a message that names the
// EN: single review round and `aidlc-gate fix-pass`, and leave `state.json`, the ledger and `events.jsonl` unchanged.
// RU: Тесты отказов после единственного раунда проверки (single-review-enforcement AC-2, проектное решение 4 плана):
// RU: `resume --extra-round`, `resume --fix` и `budget` для снимка версии 2 завершаются с кодом 2 и сообщением,
// RU: называющим единственный раунд проверки и `aidlc-gate fix-pass`, и оставляют `state.json`, журнал и
// RU: `events.jsonl` без изменений.
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import {
  acFinding,
  attachIntent,
  BOLT,
  findingByTitle,
  gateOutput,
  Project,
  reviewRound,
  watchedFiles,
  type GateRun,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const SLOW = 240_000;
const TITLE = "Heading split is wrong";
const COORDINATOR = ["--decided-by", "coordinator"];

// EN: A bolt of an autonomous intent after its review round: one open confirmed `ac-not-met` finding, phase reporting.
// RU: Болт автономного намерения после раунда проверки: одно открытое подтвержденное замечание `ac-not-met`, фаза reporting.
async function afterReview(): Promise<{ project: Project; id: string }> {
  const project = new Project();
  attachIntent(project, "autonomous");
  await project.toVerifying();
  await reviewRound(project, 1, { functional: [acFinding({ title: TITLE })] });
  const decided = await project.run("decide", "--bolt", BOLT);
  expect(decided.code, gateOutput(decided)).toBe(0);
  expect(project.state().phase).toBe("reporting");
  return { project, id: findingByTitle(project, TITLE)?.id ?? "f-missing" };
}

// EN: Checks a refusal: exit 2, the named reason with the replacement, no parser error, unchanged files.
// RU: Проверяет отказ: код 2, названная причина с заменой, без ошибки разбора, неизмененные файлы.
function expectRefusal(
  run: GateRun,
  before: Record<string, string | null>,
  after: Record<string, string | null>,
  label: string,
): void {
  expect(run.code, `${label}: ${gateOutput(run)}`).toBe(2);
  expect(gateOutput(run), label).toContain("single review round");
  expect(gateOutput(run), label).toContain("aidlc-gate fix-pass");
  expect(gateOutput(run), label).not.toMatch(/unknown option/i);
  expect(after, label).toEqual(before);
}

function refusedCommands(id: string): { name: string; argv: string[] }[] {
  const base = [
    {
      name: "resume --extra-round",
      argv: [
        "resume",
        "--bolt",
        BOLT,
        "--extra-round",
        "--approved-by",
        "hana",
      ],
    },
    {
      name: "resume --extra-round --fix",
      argv: [
        "resume",
        "--bolt",
        BOLT,
        "--extra-round",
        "--fix",
        id,
        "--approved-by",
        "hana",
      ],
    },
    {
      name: "resume --fix",
      argv: ["resume", "--bolt", BOLT, "--fix", id, "--approved-by", "hana"],
    },
    {
      name: "budget --add-rounds",
      argv: [
        "budget",
        "--bolt",
        BOLT,
        "--add-rounds",
        "1",
        "--reason",
        "one more pass",
        "--approved-by",
        "hana",
      ],
    },
    {
      name: "budget --add-extra-rounds",
      argv: [
        "budget",
        "--bolt",
        BOLT,
        "--add-extra-rounds",
        "1",
        "--reason",
        "one more pass",
        "--approved-by",
        "hana",
      ],
    },
  ];
  return [
    ...base,
    ...base.map((item) => ({
      name: `${item.name} by the coordinator`,
      argv: [...item.argv, ...COORDINATOR],
    })),
  ];
}

describe("single-review-enforcement AC-2 refusals after the review round", () => {
  it(
    "single-review-enforcement AC-2 refuses resume --fix, resume --extra-round and a budget raise in reporting with a named reason and writes nothing",
    async () => {
      const { project, id } = await afterReview();
      for (const item of refusedCommands(id)) {
        const before = watchedFiles(project);

        const run = await project.run(...item.argv);

        expectRefusal(run, before, watchedFiles(project), item.name);
      }
      expect(project.state().phase).toBe("reporting");
      expect(project.state().round).toBe(1);
    },
    SLOW,
  );

  it(
    "single-review-enforcement AC-2 refuses the same requests while the bolt waits for a human after the review round",
    async () => {
      const { project, id } = await afterReview();
      const escalated = await project.run(
        "escalate",
        "--bolt",
        BOLT,
        "--reason",
        "needs a look",
      );
      expect(escalated.code, gateOutput(escalated)).toBe(0);
      expect(project.state().phase).toBe("awaiting-human");
      for (const item of refusedCommands(id)) {
        const before = watchedFiles(project);

        const run = await project.run(...item.argv);

        expectRefusal(run, before, watchedFiles(project), item.name);
      }
    },
    SLOW,
  );

  it(
    "single-review-enforcement AC-2 property: any combination of the refused options leaves state.json, findings.json and events.jsonl unchanged",
    async () => {
      const { project, id } = await afterReview();
      const resume = fc.record({
        command: fc.constant("resume" as const),
        extra: fc.boolean(),
        fix: fc.boolean(),
        coordinator: fc.boolean(),
        question: fc.boolean(),
      });
      const budget = fc.record({
        command: fc.constant("budget" as const),
        rounds: fc.nat({ max: 3 }),
        extras: fc.nat({ max: 3 }),
        coordinator: fc.boolean(),
        question: fc.boolean(),
      });

      const out = await fc.check(
        fc.asyncProperty(
          fc.oneof(
            resume.filter((item) => item.extra || item.fix),
            budget.filter((item) => item.rounds + item.extras > 0),
          ),
          async (request) => {
            const argv =
              request.command === "resume"
                ? [
                    "resume",
                    "--bolt",
                    BOLT,
                    ...(request.extra ? ["--extra-round"] : []),
                    ...(request.fix ? ["--fix", id] : []),
                    "--approved-by",
                    "hana",
                  ]
                : [
                    "budget",
                    "--bolt",
                    BOLT,
                    ...(request.rounds > 0
                      ? ["--add-rounds", String(request.rounds)]
                      : []),
                    ...(request.extras > 0
                      ? ["--add-extra-rounds", String(request.extras)]
                      : []),
                    "--reason",
                    "more review",
                    "--approved-by",
                    "hana",
                  ];
            const full = [
              ...argv,
              ...(request.coordinator ? COORDINATOR : []),
              ...(request.question ? ["--question", "q-7f3a9c21"] : []),
            ];
            const before = watchedFiles(project);

            const run = await project.run(...full);

            expectRefusal(run, before, watchedFiles(project), full.join(" "));
          },
        ),
        { numRuns: 25 },
      );

      expect(out.failed, fc.defaultReportMessage(out) ?? "").toBe(false);
    },
    SLOW,
  );
});
