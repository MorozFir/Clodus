// EN: Tests of the running-bolt snapshot (story running-bolt-snapshot, plan design decisions 1, 5, 6): a bolt whose
// EN: `state.json` holds the old loop limits finishes under them (rounds, extra round, budget) and never gets the
// EN: single-round rule, while a bolt initialised after the change carries `loop.rule_version: 2`.
// RU: Тесты снимка запущенного болта (история running-bolt-snapshot, проектные решения 1, 5, 6 плана): болт, у которого
// RU: `state.json` хранит старые лимиты цикла, завершается по ним (раунды, дополнительный раунд, бюджет) и никогда не
// RU: получает правило единственного раунда, а болт, инициализированный после изменения, несет `loop.rule_version: 2`.
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import { emptyConflicts } from "./conflicts.js";
import { buildDecideInput, decideTermination } from "./decide.js";
import { validateLoopState } from "./state.js";
import {
  acFinding,
  BOLT,
  findingByTitle,
  gateOutput,
  LEGACY_STATE_PATH,
  legacyDecision,
  legacyStateFixture,
  ledgerArbitrary,
  loopOf,
  looseState,
  makeState,
  Project,
  reviewRound,
  singleRoundConfig,
  watchedFiles,
  type Loose,
} from "./test-helpers.js";
import type { LoopState } from "./types.js";

afterEach(cleanupTempDirs);

const SLOW = 240_000;
const TITLE = "Weak handling of empty input";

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

function lowFinding() {
  return acFinding({
    title: TITLE,
    category: "robustness",
    severity: "low",
    confidence: 0.5,
  });
}

describe("running-bolt-snapshot AC-1 a legacy snapshot finishes under its own limits", () => {
  it("running-bolt-snapshot AC-1 the legacy fixture is a valid state of the old shape", () => {
    const fixture = legacyStateFixture();

    expect(LEGACY_STATE_PATH).toContain(
      "testdata/verification-gate-single-review-93c27685",
    );
    expect(validateLoopState(fixture)).toEqual([]);
    const loop = fixture.config.loop as unknown as Loose;
    expect(loop["max_rounds"]).toBe(3);
    expect(loop["max_extra_rounds"]).toBe(1);
    expect(loop).not.toHaveProperty("rule_version");
    expect(fixture as unknown as Loose).not.toHaveProperty("fix_passes_used");
    // EN: The same state with a version 2 loop is also a valid state.
    // RU: То же состояние с циклом версии 2 тоже является корректным состоянием.
    const upgraded = { ...fixture, config: singleRoundConfig() };
    expect(validateLoopState(upgraded)).toEqual([]);
    expect((upgraded.config.loop as unknown as Loose)["rule_version"]).toBe(2);
  });

  it(
    "running-bolt-snapshot AC-1 a legacy bolt keeps decide fix, the extra round and the budget, and refuses fix-pass and recommendation records naming the legacy rule",
    async () => {
      // EN: Load-bearing finding: the legacy table decides fix and opens round 2.
      // RU: Несущее замечание: прежняя таблица решает fix и открывает раунд 2.
      const fixing = new Project();
      await fixing.toVerifying();
      makeLegacy(fixing);
      await reviewRound(fixing, 1, { functional: [acFinding()] });
      const fix = await fixing.run("decide", "--bolt", BOLT);
      expect(fix.code, gateOutput(fix)).toBe(3);
      expect(fix.json).toMatchObject({
        decision: "fix",
        reasons: ["open-load-bearing"],
        phase: "extending-tests",
        next_round: 2,
      });

      // EN: Clean round: done, then the extra round of the snapshot is granted from reporting.
      // RU: Чистый раунд: done, затем дополнительный раунд снимка выдается из reporting.
      const project = new Project();
      await project.toVerifying();
      makeLegacy(project);
      await reviewRound(project, 1, { "edge-case": [lowFinding()] });
      const done = await project.run("decide", "--bolt", BOLT);
      expect(done.code, gateOutput(done)).toBe(0);
      expect(done.json).toMatchObject({ decision: "done", reasons: ["clean"] });
      expect(project.state().phase).toBe("reporting");
      const id = findingByTitle(project, TITLE)?.id ?? "f-missing";

      // EN: The single-round commands are refused for the legacy snapshot and write nothing.
      // RU: Команды единственного раунда отклоняются для снимка прежнего вида и ничего не записывают.
      const before = watchedFiles(project);
      const pass = await project.run(
        "fix-pass",
        "--bolt",
        BOLT,
        "--finding",
        id,
        "--approved-by",
        "hana",
      );
      expect(pass.code, gateOutput(pass)).toBe(2);
      expect(gateOutput(pass)).toMatch(/legacy/i);
      expect(gateOutput(pass)).not.toMatch(/unknown command/i);
      expect(watchedFiles(project)).toEqual(before);

      const budget = await project.run(
        "budget",
        "--bolt",
        BOLT,
        "--add-extra-rounds",
        "1",
        "--reason",
        "one more pass",
        "--approved-by",
        "hana",
      );
      expect(budget.code, gateOutput(budget)).toBe(0);
      expect(loopOf(project)["max_extra_rounds"]).toBe(2);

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
      expect(looseState(project)["extra_rounds_used"]).toBe(1);
      expect(loopOf(project)).not.toHaveProperty("rule_version");

      // EN: A recommendation record is refused for a legacy bolt in planning.
      // RU: Запись по рекомендации отклоняется для болта прежнего вида в planning.
      const planning = new Project();
      const init = await planning.run("init", "--bolt", BOLT);
      expect(init.code, gateOutput(init)).toBe(0);
      makeLegacy(planning);
      const planBefore = watchedFiles(planning);
      const recommended = await planning.run(
        "checkpoint",
        "--bolt",
        BOLT,
        "--name",
        "plan",
        "--recommendation",
      );
      expect(recommended.code, gateOutput(recommended)).toBe(2);
      expect(gateOutput(recommended)).toMatch(/legacy/i);
      expect(gateOutput(recommended)).not.toMatch(/unknown option/i);
      expect(watchedFiles(planning)).toEqual(planBefore);
    },
    SLOW,
  );

  it("running-bolt-snapshot AC-1 property: for any legacy snapshot decide gives the result of the old table while a version 2 snapshot of the same ledger gives single-round", () => {
    const fixture = legacyStateFixture();
    const out = fc.check(
      fc.property(
        fc
          .record({
            maxRounds: fc.integer({ min: 1, max: 5 }),
            maxExtra: fc.integer({ min: 0, max: 3 }),
          })
          .chain(({ maxRounds, maxExtra }) =>
            fc.record({
              maxRounds: fc.constant(maxRounds),
              maxExtra: fc.constant(maxExtra),
              used: fc.integer({ min: 0, max: maxExtra }),
              round: fc.integer({ min: 1, max: maxRounds + maxExtra }),
            }),
          )
          .chain((limits) =>
            fc.record({
              limits: fc.constant(limits),
              ledger: ledgerArbitrary(limits.round),
              previous: fc.option(
                fc.record({
                  load_bearing: fc.nat({ max: 4 }),
                  repro_required: fc.nat({ max: 4 }),
                }),
              ),
            }),
          ),
        ({ limits, ledger, previous }) => {
          const roundStats =
            previous === null || limits.round < 2
              ? []
              : [{ round: limits.round - 1, ...previous }];
          // EN: Built loosely: the legacy keys are not part of the loop of a new snapshot.
          // RU: Строится без строгих типов: прежних ключей нет в цикле нового снимка.
          const legacyLoop = {
            ...(fixture.config.loop as unknown as Loose),
            max_rounds: limits.maxRounds,
            max_extra_rounds: limits.maxExtra,
          } as unknown as LoopState["config"]["loop"];
          const legacy = {
            ...fixture,
            phase: "deciding",
            round: limits.round,
            extra_rounds_used: limits.used,
            round_stats: roundStats,
            config: { ...fixture.config, loop: legacyLoop },
          } as LoopState;
          const conflicts = emptyConflicts(BOLT);

          expect(
            decideTermination(buildDecideInput(ledger, legacy, conflicts)),
          ).toEqual(legacyDecision(ledger, legacy, conflicts));

          const current = makeState({
            phase: "deciding",
            round: limits.round,
            round_stats: roundStats,
            config: singleRoundConfig(),
          });
          expect(
            decideTermination(buildDecideInput(ledger, current, conflicts)),
          ).toEqual({
            decision: "done",
            reasons: ["single-round"],
            exitCode: 0,
          });
        },
      ),
      { numRuns: 200 },
    );

    expect(out.failed, fc.defaultReportMessage(out) ?? "").toBe(false);
  });
});

describe("running-bolt-snapshot AC-2 a new bolt selects the single-round rule", () => {
  it(
    "running-bolt-snapshot AC-2 init writes the single-round settings and rule_version 2 into the snapshot of state.json",
    async () => {
      const project = new Project();

      const init = await project.run("init", "--bolt", BOLT);

      expect(init.code, gateOutput(init)).toBe(0);
      const loop = loopOf(project);
      expect(loop["rule_version"]).toBe(2);
      expect(loop["max_fix_passes"]).toBe(1);
      expect(loop).not.toHaveProperty("max_rounds");
      expect(loop).not.toHaveProperty("max_extra_rounds");
      expect(validateLoopState(project.state())).toEqual([]);
      const status = await project.run("status", "--bolt", BOLT);
      expect(status.code, gateOutput(status)).toBe(0);

      // EN: Editing verification.yaml of a running bolt never changes the rule of its snapshot.
      // RU: Правка verification.yaml запущенного болта никогда не меняет правило его снимка.
      const snapshot = JSON.stringify(project.state().config);
      project.write({
        "memory-bank/verification.yaml": project
          .read("memory-bank/verification.yaml")
          .replace("loop: {}", "loop:\n  max_fix_passes: 2"),
      });
      const again = await project.run("status", "--bolt", BOLT);
      expect(again.code, gateOutput(again)).toBe(0);
      expect(JSON.stringify(project.state().config)).toBe(snapshot);
    },
    SLOW,
  );
});
