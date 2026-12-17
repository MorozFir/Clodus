// EN: Tests of the recommendation records (story checkpoint-recommendation-record, plan design decision 6): CP-A,
// EN: CP-B, procedural conflicts and gate resumes are accepted with `--recommendation` at every autonomy level and
// EN: under the worker role, recorded with the reason `review after bolt end` and without a question event; spec-wrong,
// EN: abort, CP-C and the other human decisions stay with the human; the hook and the role refusal classify the
// EN: commands the same way.
// RU: Тесты записей по рекомендации (история checkpoint-recommendation-record, проектное решение 6 плана): CP-A, CP-B,
// RU: процедурные конфликты и возобновления ворот принимаются с `--recommendation` на любом уровне автономности и под
// RU: ролью рабочего, записываются с причиной `review after bolt end` и без события вопроса; spec-wrong, abort, CP-C и
// RU: прочие решения человека остаются за человеком; хук и отказ по роли классифицируют команды одинаково.
import { realpathSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import { checkBash } from "../../hook/bash-rules.js";
import type { Caller } from "../../hook/path-rules.js";
import { makeHookRepo, view } from "../../hook/test-helpers.js";
import {
  acFinding,
  attachIntent,
  BOLT,
  CONFLICTS_FILE,
  decisionLines,
  findingByTitle,
  gateOutput,
  INTENT,
  LEVELS,
  Project,
  questionLines,
  RECOMMENDATION,
  reviewRound,
  runAs,
  T_ONE,
  watchedFiles,
  type GateRun,
  type Level,
  type Loose,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const SLOW = 300_000;
const ISO_SECONDS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const WORKER = { AIDLC_ROLE: "worker" };
const ROLES: readonly { name: string; env: Record<string, string> }[] = [
  { name: "coordinator session", env: {} },
  { name: "worker role", env: WORKER },
];
const REC = "--recommendation";

// EN: The record fields every recommendation carries in the state and in the decision line.
// RU: Поля, которые каждая рекомендация несет в состоянии и в строке решения.
function recordFields(level: Level): Loose {
  return {
    approved_by: RECOMMENDATION.approver,
    decided_by: RECOMMENDATION.decidedBy,
    level,
    rule: RECOMMENDATION.rule,
    reason: RECOMMENDATION.reason,
  };
}

function lineFields(level: Level, command: string): Loose {
  return {
    type: "decision",
    intent: INTENT,
    bolt: BOLT,
    command,
    decided_by: RECOMMENDATION.decidedBy,
    level,
    rule: RECOMMENDATION.rule,
    approver: RECOMMENDATION.approver,
    reason: RECOMMENDATION.reason,
  };
}

function lastHistory(project: Project, event: string): Loose | undefined {
  return (project.state().history as unknown as Loose[])
    .filter((entry) => entry["event"] === event)
    .at(-1);
}

async function planning(level: Level): Promise<Project> {
  const project = new Project();
  attachIntent(project, level);
  const init = await project.run("init", "--bolt", BOLT);
  expect(init.code, gateOutput(init)).toBe(0);
  return project;
}

async function locked(level: Level): Promise<Project> {
  const project = new Project();
  attachIntent(project, level);
  await project.toLocked();
  return project;
}

// EN: A bolt in `awaiting-human` with one open conflict, raised in `implementing`.
// RU: Болт в `awaiting-human` с одним открытым конфликтом, поднятым в `implementing`.
async function withConflict(
  level: Level,
): Promise<{ project: Project; id: string }> {
  const project = await locked(level);
  await project.must(
    "checkpoint",
    "--bolt",
    BOLT,
    "--name",
    "tests",
    "--approved-by",
    "hana",
  );
  await project.must(
    "conflict",
    "--bolt",
    BOLT,
    "--test",
    T_ONE,
    "--ref",
    "s#AC-1",
    "--reason",
    "the test expects 2, the story says 1",
  );
  const conflicts = project.readJson(CONFLICTS_FILE) as {
    conflicts: { id: string }[];
  };
  return { project, id: conflicts.conflicts[0]?.id ?? "c-missing" };
}

// EN: Checks a refused recommendation: exit 2, a named reason (`reason`), no parser error, no write.
// RU: Проверяет отклоненную рекомендацию: код 2, названная причина (`reason`), без ошибки разбора, без записи.
function expectRefused(
  run: GateRun,
  before: Record<string, string | null>,
  after: Record<string, string | null>,
  label: string,
  reason: RegExp = /recommendation/,
): void {
  expect(run.code, `${label}: ${gateOutput(run)}`).toBe(2);
  expect(gateOutput(run), label).toMatch(reason);
  expect(gateOutput(run), label).not.toMatch(/unknown option|unknown command/i);
  expect(after, label).toEqual(before);
}

// EN: A command that is a human decision anyway may name the recommendation, its approver or the single round.
// RU: Команда, которая в любом случае является решением человека, может назвать рекомендацию, одобряющего или раунд.
const HUMAN_ONLY_REASON = /recommendation|approved-by|single review round/;

describe("checkpoint-recommendation-record AC-1 CP-A and CP-B by recommendation", () => {
  it(
    "checkpoint-recommendation-record AC-1 CP-A and CP-B are accepted as recommendation records at every autonomy level and under the worker role",
    async () => {
      for (const level of LEVELS) {
        for (const role of ROLES) {
          const label = `${level}, ${role.name}`;
          const plan = await planning(level);

          const planRun = await runAs(
            plan,
            role.env,
            "checkpoint",
            "--bolt",
            BOLT,
            "--name",
            "plan",
            REC,
          );

          expect(planRun.code, `${label}: ${gateOutput(planRun)}`).toBe(0);
          expect(plan.state().checkpoints.plan, label).toMatchObject({
            ...recordFields(level),
            at: expect.stringMatching(ISO_SECONDS) as string,
          });
          expect(decisionLines(plan).at(-1), label).toMatchObject(
            lineFields(level, "checkpoint plan"),
          );
          expect(questionLines(plan), label).toEqual([]);

          const tests = await locked(level);
          const testsRun = await runAs(
            tests,
            role.env,
            "checkpoint",
            "--bolt",
            BOLT,
            "--name",
            "tests",
            REC,
          );

          expect(testsRun.code, `${label}: ${gateOutput(testsRun)}`).toBe(0);
          expect(tests.state().phase, label).toBe("implementing");
          expect(tests.state().checkpoints.tests, label).toMatchObject(
            recordFields(level),
          );
          expect(decisionLines(tests).at(-1), label).toMatchObject(
            lineFields(level, "checkpoint tests"),
          );
          expect(questionLines(tests), label).toEqual([]);
        }
      }
    },
    SLOW,
  );

  it(
    "checkpoint-recommendation-record AC-1 a CP-A rejection by recommendation is recorded with the same reason",
    async () => {
      const project = await planning("supervised");

      const run = await runAs(
        project,
        WORKER,
        "checkpoint",
        "--bolt",
        BOLT,
        "--name",
        "plan",
        "--reject",
        "--reason",
        "the plan misses a story",
        REC,
      );

      expect(run.code, gateOutput(run)).toBe(0);
      expect(project.state().phase).toBe("planning");
      expect(lastHistory(project, "checkpoint-rejected")).toMatchObject({
        decided_by: RECOMMENDATION.decidedBy,
        level: "supervised",
        rule: RECOMMENDATION.rule,
      });
      expect(decisionLines(project).at(-1)).toMatchObject(
        lineFields("supervised", "checkpoint plan --reject"),
      );
      expect(questionLines(project)).toEqual([]);
    },
    SLOW,
  );

  it(
    "checkpoint-recommendation-record AC-1 --recommendation together with --approved-by or --decided-by is a usage error that writes nothing",
    async () => {
      const project = await planning("autonomous");
      const extras: string[][] = [
        ["--approved-by", "hana"],
        ["--decided-by", "coordinator"],
      ];
      for (const extra of extras) {
        const before = watchedFiles(project);

        const run = await project.run(
          "checkpoint",
          "--bolt",
          BOLT,
          "--name",
          "plan",
          REC,
          ...extra,
        );

        expect(run.code, `${extra.join(" ")}: ${gateOutput(run)}`).toBe(2);
        expect(gateOutput(run)).toContain(REC);
        expect(gateOutput(run)).not.toMatch(/unknown option/i);
        expect(watchedFiles(project)).toEqual(before);
      }
    },
    SLOW,
  );
});

describe("checkpoint-recommendation-record AC-2 procedural conflicts and gate resumes", () => {
  it(
    "checkpoint-recommendation-record AC-2 a gate resume by recommendation is recorded with the reason and creates no question event",
    async () => {
      for (const role of ROLES) {
        const project = await planning("supervised");
        const escalated = await project.run(
          "escalate",
          "--bolt",
          BOLT,
          "--reason",
          "needs a look",
        );
        expect(escalated.code, gateOutput(escalated)).toBe(0);

        const run = await runAs(
          project,
          role.env,
          "resume",
          "--bolt",
          BOLT,
          REC,
        );

        expect(run.code, `${role.name}: ${gateOutput(run)}`).toBe(0);
        expect(project.state().phase, role.name).toBe("planning");
        expect(project.state().escalation, role.name).toBeNull();
        expect(lastHistory(project, "resume"), role.name).toMatchObject({
          decided_by: RECOMMENDATION.decidedBy,
          level: "supervised",
          rule: RECOMMENDATION.rule,
        });
        expect(decisionLines(project).at(-1), role.name).toMatchObject(
          lineFields("supervised", "resume"),
        );
        expect(questionLines(project), role.name).toEqual([]);
      }
    },
    SLOW,
  );

  it(
    "checkpoint-recommendation-record AC-2 procedural conflict resolutions test-wrong and implementation-wrong by recommendation create no question event",
    async () => {
      const cases: {
        as: string;
        phase: string;
        env: Record<string, string>;
      }[] = [
        { as: "test-wrong", phase: "extending-tests", env: WORKER },
        { as: "implementation-wrong", phase: "implementing", env: {} },
      ];
      for (const item of cases) {
        const { project, id } = await withConflict("supervised");

        const run = await runAs(
          project,
          item.env,
          "conflict",
          "resolve",
          "--bolt",
          BOLT,
          "--conflict",
          id,
          "--as",
          item.as,
          REC,
        );

        expect(run.code, `${item.as}: ${gateOutput(run)}`).toBe(0);
        expect(project.state().phase, item.as).toBe(item.phase);
        const conflicts = project.readJson(CONFLICTS_FILE) as {
          conflicts: Loose[];
        };
        expect(conflicts.conflicts[0], item.as).toMatchObject({
          status: "resolved",
          resolution: {
            as: item.as,
            approved_by: RECOMMENDATION.approver,
            decided_by: RECOMMENDATION.decidedBy,
            rule: RECOMMENDATION.rule,
          },
        });
        expect(decisionLines(project).at(-1), item.as).toMatchObject(
          lineFields("supervised", `conflict resolve ${item.as}`),
        );
        expect(questionLines(project), item.as).toEqual([]);
      }
    },
    SLOW,
  );
});

describe("checkpoint-recommendation-record AC-3 decisions that stay with the human", () => {
  it(
    "checkpoint-recommendation-record AC-3 spec-wrong, abort and CP-C are refused as recommendation records and stay open for the human",
    async () => {
      // EN: Spec-wrong conflict: refused, the conflict stays open; the human decision still works.
      // RU: Конфликт spec-wrong: отказ, конфликт остается открытым; решение человека по-прежнему работает.
      const { project: conflicted, id } = await withConflict("autonomous");
      const resolve = [
        "conflict",
        "resolve",
        "--bolt",
        BOLT,
        "--conflict",
        id,
        "--as",
        "spec-wrong",
      ];
      const before = watchedFiles(conflicted);
      const specWrong = await conflicted.run(...resolve, REC);
      expectRefused(specWrong, before, watchedFiles(conflicted), "spec-wrong");
      expect(gateOutput(specWrong)).toContain("spec-wrong");
      expect(conflicted.state().phase).toBe("awaiting-human");
      const human = await conflicted.run(...resolve, "--approved-by", "hana");
      expect(human.code, gateOutput(human)).toBe(0);
      expect(conflicted.state().phase).toBe("aborted");

      // EN: Abort: refused, the bolt keeps its phase.
      // RU: Остановка: отказ, болт сохраняет фазу.
      const planned = await planning("autonomous");
      const abortBefore = watchedFiles(planned);
      const abort = await planned.run(
        "abort",
        "--bolt",
        BOLT,
        "--reason",
        "stories are revised",
        REC,
      );
      expectRefused(
        abort,
        abortBefore,
        watchedFiles(planned),
        "abort",
        HUMAN_ONLY_REASON,
      );
      expect(gateOutput(abort)).toContain("abort");
      expect(planned.state().phase).toBe("planning");

      // EN: CP-C: refused in reporting.
      // RU: CP-C: отказ в reporting.
      const reporting = new Project();
      attachIntent(reporting, "autonomous");
      await reporting.toVerifying();
      await reviewRound(reporting, 1, {});
      const decided = await reporting.run("decide", "--bolt", BOLT);
      expect(decided.code, gateOutput(decided)).toBe(0);
      expect(reporting.state().phase).toBe("reporting");
      const reportBefore = watchedFiles(reporting);
      const report = await reporting.run(
        "checkpoint",
        "--bolt",
        BOLT,
        "--name",
        "report",
        REC,
      );
      expectRefused(report, reportBefore, watchedFiles(reporting), "report");
      expect(gateOutput(report)).toContain("report");
      expect(reporting.state().checkpoints.report).toBeUndefined();
    },
    SLOW,
  );

  it(
    "checkpoint-recommendation-record AC-3 finding accept, budget, fix-pass, lock --upstream and resume --extra-round refuse --recommendation",
    async () => {
      const project = new Project();
      attachIntent(project, "autonomous");
      await project.toVerifying();
      await reviewRound(project, 1, {
        functional: [acFinding({ title: "Heading split is wrong" })],
      });
      const decided = await project.run("decide", "--bolt", BOLT);
      expect(decided.code, gateOutput(decided)).toBe(0);
      const id =
        findingByTitle(project, "Heading split is wrong")?.id ?? "f-missing";
      const commands: { name: string; argv: string[] }[] = [
        {
          name: "finding accept",
          argv: [
            "finding",
            "accept",
            "--bolt",
            BOLT,
            "--finding",
            id,
            "--kind",
            "accepted",
            "--rationale",
            "tolerated",
          ],
        },
        {
          name: "budget",
          argv: [
            "budget",
            "--bolt",
            BOLT,
            "--add-rounds",
            "1",
            "--reason",
            "more",
          ],
        },
        {
          name: "fix-pass",
          argv: ["fix-pass", "--bolt", BOLT, "--finding", id],
        },
        {
          name: "lock --upstream",
          argv: ["lock", "--bolt", BOLT, "--upstream", "main"],
        },
        {
          name: "resume --extra-round",
          argv: ["resume", "--bolt", BOLT, "--extra-round"],
        },
      ];
      for (const item of commands) {
        const before = watchedFiles(project);

        const run = await project.run(...item.argv, REC);

        expectRefused(
          run,
          before,
          watchedFiles(project),
          item.name,
          HUMAN_ONLY_REASON,
        );
      }
      expect(project.state().phase).toBe("reporting");
      expect(questionLines(project)).toEqual([]);
    },
    SLOW,
  );

  it(
    "checkpoint-recommendation-record AC-3 the hook and the worker role refusal allow recommendation records and keep fix-pass and the other decisions human-only",
    async () => {
      const root = realpathSync(makeHookRepo({}, { "src/old.ts": "o\n" }));
      const main: Caller = { agentId: undefined, role: null };
      const verdict = async (
        command: string,
        vars: Readonly<Record<string, string>>,
      ): Promise<string> => {
        const result = await checkBash(command, {
          root,
          cwd: root,
          views: [view(root, { phase: "implementing" })],
          caller: main,
          warn: () => undefined,
          vars,
        });
        return result.kind === "allow" ? "allow" : `deny: ${result.reason}`;
      };
      const allowed = [
        `aidlc-gate checkpoint --bolt ${BOLT} --name plan ${REC}`,
        `aidlc-gate checkpoint --bolt ${BOLT} --name tests ${REC}`,
        `aidlc-gate checkpoint --bolt ${BOLT} --name plan --reject --reason r ${REC}`,
        `aidlc-gate resume --bolt ${BOLT} ${REC}`,
        `aidlc-gate conflict resolve --bolt ${BOLT} --conflict c-0001 --as test-wrong ${REC}`,
        `aidlc-gate conflict resolve --bolt ${BOLT} --conflict c-0001 --as implementation-wrong ${REC}`,
      ];
      const denied = [
        `aidlc-gate fix-pass --bolt ${BOLT} --finding f-0123456789ab --approved-by me`,
        `aidlc-gate checkpoint --bolt ${BOLT} --name report ${REC}`,
        `aidlc-gate abort --bolt ${BOLT} --reason r ${REC}`,
        `aidlc-gate conflict resolve --bolt ${BOLT} --conflict c-0001 --as spec-wrong ${REC}`,
        `aidlc-gate budget --bolt ${BOLT} --add-rounds 1 --reason r ${REC}`,
        `aidlc-gate finding accept --bolt ${BOLT} --finding f-0123456789ab --kind accepted --rationale r ${REC}`,
        `aidlc-gate lock --bolt ${BOLT} --upstream main ${REC}`,
        `aidlc-gate resume --bolt ${BOLT} --extra-round ${REC}`,
      ];
      for (const command of allowed) {
        expect(await verdict(command, WORKER), command).toBe("allow");
      }
      for (const command of denied) {
        expect(await verdict(command, WORKER), command).toMatch(/^deny/);
      }
      expect(
        await verdict(
          `aidlc-gate fix-pass --bolt ${BOLT} --finding f-0123456789ab --approved-by me`,
          {},
        ),
      ).toBe("allow");

      // EN: The gate itself refuses fix-pass under the worker role before reading anything.
      // RU: Сами ворота отклоняют fix-pass под ролью рабочего до любого чтения.
      const project = await planning("autonomous");
      const before = watchedFiles(project);
      const run = await runAs(
        project,
        WORKER,
        "fix-pass",
        "--bolt",
        BOLT,
        "--finding",
        "f-0123456789ab",
        "--approved-by",
        "hana",
      );
      expect(run.code, gateOutput(run)).toBe(3);
      expect(gateOutput(run)).toContain("fix-pass");
      expect(gateOutput(run)).toMatch(/worker/i);
      expect(watchedFiles(project)).toEqual(before);

      // EN: A refused recommendation under the worker role writes nothing either.
      // RU: Отклоненная рекомендация под ролью рабочего тоже ничего не записывает.
      const report = await runAs(
        project,
        WORKER,
        "checkpoint",
        "--bolt",
        BOLT,
        "--name",
        "report",
        REC,
      );
      expect(report.code, gateOutput(report)).not.toBe(0);
      expect(gateOutput(report)).not.toMatch(/unknown option/i);
      expect(watchedFiles(project)).toEqual(before);
    },
    SLOW,
  );
});
