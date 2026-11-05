// EN: Tests of story verify-loop-deadlock (plan design decisions 1-4): the recorded sequence of bolt-execution-wiring
// EN: (`decide` fix or `fix-pass`, `escalate`, every finding of the extension work deferred, `resume`) no longer leaves
// EN: the loop in `extending-tests` without an open finding; `phase --set reporting` advances a stalled extension and
// EN: `status`, `phase`, `resume` and `red --findings` report the advance command.
// RU: Тесты истории verify-loop-deadlock (проектные решения 1-4 плана): записанная последовательность
// RU: bolt-execution-wiring (`decide` fix или `fix-pass`, `escalate`, отсрочка каждого замечания работы расширения,
// RU: `resume`) больше не оставляет цикл в `extending-tests` без открытого замечания; `phase --set reporting`
// RU: продвигает остановившееся расширение, а `status`, `phase`, `resume` и `red --findings` сообщают команду продвижения.
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import { extensionStalled } from "./advance.js";
import { emptyConflicts } from "./conflicts.js";
import { transitionOwner } from "./phases.js";
import {
  acFinding,
  BOLT,
  findingByTitle,
  gateOutput,
  legacyStateFixture,
  makeState,
  NOW,
  Project,
  reviewRound,
  seededLedger,
  singleRoundConfig,
  watchedFiles,
  type FindingSeed,
  type Loose,
} from "./test-helpers.js";
import type { ConflictsFile, LoopState } from "./types.js";

afterEach(cleanupTempDirs);

const SLOW = 240_000;
const TITLE = "Heading split is wrong";
const LOW_TITLE = "Weak handling of empty input";
const ADVANCE = `aidlc-gate phase --bolt ${BOLT} --set reporting`;
const CP_C = `aidlc-gate checkpoint --bolt ${BOLT} --name report --approved-by <name>`;
const RED_FINDINGS = `aidlc-gate red --bolt ${BOLT} --findings`;

type Rule = "legacy" | "single";
const RULES: readonly Rule[] = ["legacy", "single"];

// EN: Turns the snapshot of a running project into the legacy shape of the fixture (old loop, no fix pass counter).
// RU: Переводит снимок запущенного проекта в прежний вид фикстуры (старый цикл, без счетчика проходов исправлений).
function makeLegacy(project: Project): void {
  const fixture = legacyStateFixture();
  project.patchState((state) => {
    state.config = { ...state.config, loop: fixture.config.loop };
    const loose = state as unknown as Loose;
    delete loose["fix_passes_used"];
    loose["extra_rounds_used"] = 0;
  });
}

function idOf(project: Project, title: string): string {
  return findingByTitle(project, title)?.id ?? `missing ${title}`;
}

/**
 * EN: Brings a project into `extending-tests` with one OPEN confirmed load-bearing finding in the extension work: the
 * EN: legacy snapshot through `decide` fix, the single review round through `decide` done and `fix-pass`.
 * RU: Доводит проект до `extending-tests` с одним OPEN подтвержденным несущим замечанием в работе расширения: снимок
 * RU: прежнего вида через `decide` fix, единственный раунд проверки через `decide` done и `fix-pass`.
 */
async function toExtension(
  rule: Rule,
): Promise<{ project: Project; id: string }> {
  const project = new Project();
  await project.toVerifying();
  if (rule === "legacy") {
    makeLegacy(project);
  }
  await reviewRound(project, 1, { functional: [acFinding({ title: TITLE })] });
  const decided = await project.run("decide", "--bolt", BOLT);
  const id = idOf(project, TITLE);
  if (rule === "legacy") {
    expect(decided.code, gateOutput(decided)).toBe(3);
    expect(decided.json).toMatchObject({ decision: "fix" });
  } else {
    expect(decided.code, gateOutput(decided)).toBe(0);
    const pass = await project.run(
      "fix-pass",
      "--bolt",
      BOLT,
      "--finding",
      id,
      "--approved-by",
      "hana",
    );
    expect(pass.code, gateOutput(pass)).toBe(0);
  }
  expect(project.state().phase).toBe("extending-tests");
  return { project, id };
}

/**
 * EN: The recorded legs `escalate` (manual) and `finding accept --kind deferred` of every finding of the extension work.
 * RU: Записанные шаги `escalate` (вручную) и `finding accept --kind deferred` для каждого замечания работы расширения.
 */
async function escalateAndDefer(project: Project, id: string): Promise<void> {
  const escalate = await project.run(
    "escalate",
    "--bolt",
    BOLT,
    "--reason",
    "manual",
  );
  expect(escalate.code, gateOutput(escalate)).toBe(0);
  expect(project.state()).toMatchObject({
    phase: "awaiting-human",
    escalation: { resume_phase: "extending-tests" },
  });
  const accept = await project.run(
    "finding",
    "accept",
    "--bolt",
    BOLT,
    "--finding",
    id,
    "--kind",
    "deferred",
    "--rationale",
    "settled at the report checkpoint",
    "--follow-up",
    "follow-up issue in the next intent",
    "--approved-by",
    "hana",
  );
  expect(accept.code, gateOutput(accept)).toBe(0);
  expect(findingByTitle(project, TITLE)?.status).not.toBe("OPEN");
}

/**
 * EN: The dead end of the recorded sequence: `extending-tests` with no open finding of the extension work, no lock
 * EN: pending and no escalation, as the `resume` before the change left it.
 * RU: Тупик записанной последовательности: `extending-tests` без открытых замечаний работы расширения, без ожидающей
 * RU: блокировки и без эскалации, как его оставлял `resume` до изменения.
 */
async function stalled(rule: Rule): Promise<Project> {
  const { project, id } = await toExtension(rule);
  await escalateAndDefer(project, id);
  project.patchState((state) => {
    state.phase = "extending-tests";
    state.escalation = null;
  });
  return project;
}

function lastHistory(
  project: Project,
): LoopState["history"][number] | undefined {
  return project.state().history.at(-1);
}

describe("verify-loop-deadlock AC-1 the recorded sequence advances when the last finding is settled", () => {
  it(
    "verify-loop-deadlock AC-1 legacy snapshot: decide fix, escalate, defer the load-bearing finding and resume ends in reporting",
    async () => {
      const { project, id } = await toExtension("legacy");
      await escalateAndDefer(project, id);

      const resume = await project.run(
        "resume",
        "--bolt",
        BOLT,
        "--approved-by",
        "hana",
      );

      expect(resume.code, gateOutput(resume)).toBe(0);
      expect(project.state().phase).toBe("reporting");
      expect(project.state().escalation).toBeNull();
      expect(lastHistory(project)).toMatchObject({
        event: "resume",
        from: "awaiting-human",
        to: "reporting",
      });
      expect(lastHistory(project)?.detail ?? "").toMatch(/no open finding/i);
      expect(resume.json["next"]).toBe(CP_C);
    },
    SLOW,
  );

  it(
    "verify-loop-deadlock AC-1 single review round: fix-pass, escalate, defer the selected finding and resume ends in reporting",
    async () => {
      const { project, id } = await toExtension("single");
      await escalateAndDefer(project, id);

      const resume = await project.run(
        "resume",
        "--bolt",
        BOLT,
        "--approved-by",
        "hana",
      );

      expect(resume.code, gateOutput(resume)).toBe(0);
      expect(project.state()).toMatchObject({ phase: "reporting", round: 1 });
      expect((project.state() as unknown as Loose)["fix_passes_used"]).toBe(1);
      expect(lastHistory(project)).toMatchObject({
        event: "resume",
        from: "awaiting-human",
        to: "reporting",
      });
      expect(lastHistory(project)?.detail ?? "").toMatch(/no open finding/i);
      expect(resume.json["next"]).toBe(CP_C);
    },
    SLOW,
  );

  it(
    "verify-loop-deadlock AC-1 phase --set reporting leaves a stalled extending-tests of either rule",
    async () => {
      for (const rule of RULES) {
        const project = await stalled(rule);

        const run = await project.run(
          "phase",
          "--bolt",
          BOLT,
          "--set",
          "reporting",
        );

        expect(run.code, `${rule}: ${gateOutput(run)}`).toBe(0);
        expect(project.state().phase, rule).toBe("reporting");
        expect(lastHistory(project), rule).toMatchObject({
          event: "phase",
          from: "extending-tests",
          to: "reporting",
        });
        expect(run.json["next"], rule).toBe(CP_C);
      }
    },
    SLOW,
  );

  it(
    "verify-loop-deadlock AC-1 phase --set reporting is refused while a finding of the extension work is open and names it",
    async () => {
      for (const rule of RULES) {
        const { project, id } = await toExtension(rule);
        const before = watchedFiles(project);

        const run = await project.run(
          "phase",
          "--bolt",
          BOLT,
          "--set",
          "reporting",
        );

        expect(run.code, `${rule}: ${gateOutput(run)}`).toBe(2);
        expect(gateOutput(run), rule).toContain(id);
        expect(gateOutput(run), rule).not.toMatch(/invalid transition/i);
        expect(watchedFiles(project), rule).toEqual(before);
        expect(project.state().phase, rule).toBe("extending-tests");
      }
    },
    SLOW,
  );

  it("verify-loop-deadlock AC-1 the phase table gives extending-tests to reporting to the phase command", () => {
    expect(transitionOwner("extending-tests", "reporting")).toBe("phase");
    expect(transitionOwner("extending-tests", "implementing")).toBe("lock");
  });
});

describe("verify-loop-deadlock AC-2 a stalled extension is reported as advanceable", () => {
  it(
    "verify-loop-deadlock AC-2 status, phase and red --findings report the advance command in a stalled extending-tests",
    async () => {
      for (const rule of RULES) {
        const project = await stalled(rule);

        const status = await project.run("status", "--bolt", BOLT);
        expect(status.code, `${rule}: ${gateOutput(status)}`).toBe(0);
        expect(status.json["next"], `${rule} status`).toBe(ADVANCE);
        expect(status.stdout, `${rule} status`).toContain(ADVANCE);

        const same = await project.run(
          "phase",
          "--bolt",
          BOLT,
          "--set",
          "extending-tests",
        );
        expect(same.code, `${rule}: ${gateOutput(same)}`).toBe(0);
        expect(same.json["next"], `${rule} phase`).toBe(ADVANCE);

        const red = await project.run("red", "--bolt", BOLT, "--findings");
        expect(red.json["next"], `${rule} red: ${gateOutput(red)}`).toBe(
          ADVANCE,
        );
        expect(project.state().phase, rule).toBe("extending-tests");
      }
    },
    SLOW,
  );

  it(
    "verify-loop-deadlock AC-2 resume --extra-round of a legacy snapshot without extension work reports the advance command",
    async () => {
      const project = new Project();
      await project.toVerifying();
      makeLegacy(project);
      await reviewRound(project, 1, {
        "edge-case": [
          acFinding({
            title: LOW_TITLE,
            category: "robustness",
            severity: "low",
            confidence: 0.5,
          }),
        ],
      });
      const done = await project.run("decide", "--bolt", BOLT);
      expect(done.code, gateOutput(done)).toBe(0);
      expect(project.state().phase).toBe("reporting");

      const extra = await project.run(
        "resume",
        "--bolt",
        BOLT,
        "--extra-round",
        "--approved-by",
        "hana",
      );

      expect(extra.code, gateOutput(extra)).toBe(0);
      expect(project.state().phase).toBe("extending-tests");
      expect(extra.json["next"]).toBe(ADVANCE);
      const status = await project.run("status", "--bolt", BOLT);
      expect(status.json["next"]).toBe(ADVANCE);
    },
    SLOW,
  );

  it(
    "verify-loop-deadlock AC-2 the advance command is not reported while a finding is open and is reported once it is settled",
    async () => {
      for (const rule of RULES) {
        const { project, id } = await toExtension(rule);

        const open = await project.run("status", "--bolt", BOLT);
        expect(open.code, `${rule}: ${gateOutput(open)}`).toBe(0);
        expect(open.json["next"], rule).toBe(RED_FINDINGS);

        await escalateAndDefer(project, id);
        project.patchState((state) => {
          state.phase = "extending-tests";
          state.escalation = null;
        });
        const settled = await project.run("status", "--bolt", BOLT);
        expect(settled.code, `${rule}: ${gateOutput(settled)}`).toBe(0);
        expect(settled.json["next"], rule).toBe(ADVANCE);
      }
    },
    SLOW,
  );

  it("verify-loop-deadlock AC-2 extensionStalled names the reason and the advance command only when nothing is left to extend", () => {
    const settled: Partial<FindingSeed> = { status: "ACCEPTED" };
    const openBearing: Partial<FindingSeed> = {};
    const unverifiedMedium: Partial<FindingSeed> = {
      category: "robustness",
      severity: "medium",
      verification: "unverified",
    };
    const confirmedLow: Partial<FindingSeed> = {
      category: "robustness",
      severity: "low",
      confidence: 0.5,
    };
    // EN: Ids of `seededLedger`: the n-th seed (from 1) gets `f-` and n in 12 hex digits.
    // RU: Идентификаторы `seededLedger`: n-я затравка (с 1) получает `f-` и n в 12 шестнадцатеричных цифрах.
    const first = `f-${"1".padStart(12, "0")}`;
    const second = `f-${"2".padStart(12, "0")}`;
    const single = (overrides: Partial<LoopState>): LoopState =>
      makeState({
        phase: "extending-tests",
        round: 1,
        config: singleRoundConfig(),
        fix_passes_used: 1,
        selected_for_fix: [
          { round: 1, findings: [first], approved_by: "hana", at: NOW },
        ],
        ...overrides,
      });
    const legacy = (overrides: Partial<LoopState>): LoopState =>
      makeState({ phase: "extending-tests", round: 2, ...overrides });
    const amendment: ConflictsFile = {
      ...emptyConflicts(BOLT),
      conflicts: [
        {
          id: "c-000000000001",
          test: "src/x.test.ts::splits by heading",
          ref: "s#AC-1",
          reason: "the test contradicts the criterion",
          status: "resolved",
          created: NOW,
          resolution: {
            as: "test-wrong",
            approved_by: "hana",
            at: NOW,
            files: ["src/x.test.ts"],
            amendment_consumed: false,
          },
        },
      ],
    };
    const cases: {
      name: string;
      state: LoopState;
      seeds: Partial<FindingSeed>[];
      conflicts?: ConflictsFile;
      stalled: boolean;
    }[] = [
      {
        name: "single round, the selected finding is settled",
        state: single({}),
        seeds: [settled],
        stalled: true,
      },
      {
        name: "single round, the selected finding is settled and an unselected one is open",
        state: single({}),
        seeds: [settled, openBearing],
        stalled: true,
      },
      {
        name: "single round, the selected finding is open",
        state: single({}),
        seeds: [openBearing],
        stalled: false,
      },
      {
        name: "single round, a lock is pending",
        state: single({ lock_pending: true }),
        seeds: [settled],
        stalled: false,
      },
      {
        name: "single round, a test amendment is pending",
        state: single({}),
        seeds: [settled],
        conflicts: amendment,
        stalled: false,
      },
      {
        name: "single round, phase reporting",
        state: single({ phase: "reporting" }),
        seeds: [settled],
        stalled: false,
      },
      {
        name: "legacy, every finding is settled",
        state: legacy({}),
        seeds: [settled, settled],
        stalled: true,
      },
      {
        name: "legacy, only a confirmed low finding outside the work set is open",
        state: legacy({}),
        seeds: [settled, confirmedLow],
        stalled: true,
      },
      {
        name: "legacy, a load-bearing finding is open",
        state: legacy({}),
        seeds: [settled, openBearing],
        stalled: false,
      },
      {
        name: "legacy, an unverified medium finding needs a repro test",
        state: legacy({}),
        seeds: [unverifiedMedium],
        stalled: false,
      },
      {
        name: "legacy, a confirmed low finding is selected for the extra round",
        state: legacy({
          selected_for_fix: [
            { round: 2, findings: [second], approved_by: "hana", at: NOW },
          ],
        }),
        seeds: [settled, confirmedLow],
        stalled: false,
      },
      {
        name: "legacy, a lock is pending",
        state: legacy({ lock_pending: true }),
        seeds: [settled],
        stalled: false,
      },
    ];
    for (const item of cases) {
      const ledger = seededLedger(item.state.round, item.seeds);

      const result = extensionStalled(
        item.state,
        ledger,
        item.conflicts ?? emptyConflicts(BOLT),
      );

      if (item.stalled) {
        expect(result, item.name).not.toBeNull();
        expect(result?.command, item.name).toBe(ADVANCE);
        expect(result?.reason ?? "", item.name).toMatch(/no open finding/i);
      } else {
        expect(result, item.name).toBeNull();
      }
    }
  });
});
