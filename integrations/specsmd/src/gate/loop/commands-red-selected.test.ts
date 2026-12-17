// EN: Tests of `red --findings` for findings selected by `resume --extra-round --fix` (fix-round-on-selected-findings).
// RU: Тесты `red --findings` для замечаний, выбранных `resume --extra-round --fix` (fix-round-on-selected-findings).
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import type { Ledger } from "../ledger/types.js";
import {
  acFinding,
  BOLT,
  failing,
  Project,
  T_ONE,
  T_TWO,
  TEST_FILE,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const REPRO_A = `${TEST_FILE}::repro for first`;

type Verdict = "confirm" | "unverified";

// EN: Loop of a snapshot written before the single review round: round limits, no rule version, no fix passes. The
// EN: extra round with `--fix` exists only for such a snapshot.
// RU: Цикл снимка, записанного до единственного раунда проверки: лимиты раундов, без версии правила и проходов
// RU: исправлений. Дополнительный раунд с `--fix` существует только для такого снимка.
const LEGACY_LOOP = {
  max_rounds: 3,
  max_extra_rounds: 1,
  max_red_attempts: 3,
  max_green_attempts: 3,
  max_fix_attempts: 2,
  max_parallel_refuters: 4,
  refuter_votes: { default: 1, security_high: 3 },
};

// EN: Turns the snapshot of a running project into the legacy loop shape.
// RU: Переводит снимок запущенного проекта в прежний вид цикла.
function makeLegacy(project: Project): void {
  project.patchState((state) => {
    state.config = { ...state.config, loop: structuredClone(LEGACY_LOOP) };
    const raw = state as unknown as Record<string, unknown>;
    delete raw["fix_passes_used"];
    raw["extra_rounds_used"] = 0;
  });
}

function ledgerOf(project: Project): Ledger {
  const parsed: unknown = JSON.parse(
    readFileSync(project.paths.ledgerPath, "utf8"),
  );
  return parsed as Ledger;
}

/**
 * EN: Round 1 with two open low-severity findings that are not load-bearing; decide returns done, then both are
 * EN: selected with `resume --extra-round --fix`. Returns the project in `extending-tests` and the sorted ids.
 * RU: Раунд 1 с двумя открытыми несущественными замечаниями низкой важности; decide возвращает done, затем оба
 * RU: выбраны через `resume --extra-round --fix`. Возвращает проект в `extending-tests` и отсортированные id.
 */
async function selected(
  verdict: Verdict,
): Promise<{ project: Project; ids: [string, string] }> {
  const project = new Project();
  await project.toVerifying();
  makeLegacy(project);
  const body = (symbol: string) =>
    acFinding({
      category: "robustness",
      severity: "low",
      confidence: 0.5,
      title: `Weak handling in ${symbol}`,
      claim: `${symbol} does not handle the empty input`,
      location: {
        file: "src/x.ts",
        line_start: 1,
        line_end: 1,
        symbol,
        snippet: "export const x = 1;",
      },
    });
  project.writeAllRoles(1, { functional: [body("alpha"), body("beta")] });
  await project.must("ingest", "--bolt", BOLT, "--round", "1");
  const ids = ledgerOf(project)
    .findings.map((finding) => finding.id)
    .sort();
  for (const id of ids) {
    project.writeVerdict(1, id, { verdict });
  }
  await project.must("tally", "--bolt", BOLT, "--round", "1");
  const done = await project.run("decide", "--bolt", BOLT);
  expect(done.code, done.stderr).toBe(0);
  expect(project.state().phase).toBe("reporting");
  const [first, second] = ids;
  if (first === undefined || second === undefined) {
    throw new Error("two findings are expected");
  }
  const resumed = await project.run(
    "resume",
    "--bolt",
    BOLT,
    "--extra-round",
    "--fix",
    ids.join(","),
    "--approved-by",
    "hana",
  );
  expect(resumed.code, resumed.stderr).toBe(0);
  expect(project.state().phase).toBe("extending-tests");
  return { project, ids: [first, second] };
}

/**
 * EN: Writes one failing repro test for the first finding only and links just that finding in the test plan.
 * RU: Пишет один падающий repro-тест только для первого замечания и связывает в плане тестов лишь его.
 */
function linkFirstOnly(project: Project, first: string): void {
  project.writeTests(["splits by heading", "joins parts", "repro for first"]);
  project.writePlan(
    `criteria:\n  "s#AC-1": { tests: ["${T_ONE}"] }\n  "s#AC-2": { tests: ["${T_TWO}"] }\n` +
      `extensions:\n  "${first}": { tests: ["${REPRO_A}"], epoch: ${String(project.state().lock_epoch + 1)} }`,
  );
  project.setTests(
    [failing("repro for first", "AssertionError: expected 1 to be 2")],
    1,
  );
}

describe("red --findings with selected findings", () => {
  it("requires a repro test for a selected confirmed finding", async () => {
    const { project, ids } = await selected("confirm");
    linkFirstOnly(project, ids[0]);
    const red = await project.run("red", "--bolt", BOLT, "--findings");
    expect(red.code).toBe(3);
    expect(red.stderr + JSON.stringify(red.json)).toContain(
      `finding ${ids[1]} has no repro test`,
    );
    expect(project.state().phase).toBe("extending-tests");
  });

  it("requires a repro test for a selected unverified finding", async () => {
    const { project, ids } = await selected("unverified");
    linkFirstOnly(project, ids[0]);
    const red = await project.run("red", "--bolt", BOLT, "--findings");
    expect(red.code).toBe(3);
    expect(red.stderr + JSON.stringify(red.json)).toContain(
      `finding ${ids[1]} has no repro test`,
    );
    expect(project.state().phase).toBe("extending-tests");
  });

  it("names every selected finding when no repro test is linked", async () => {
    const { project, ids } = await selected("confirm");
    project.writeTests(["splits by heading", "joins parts", "unrelated"]);
    project.writePlan(
      `criteria:\n  "s#AC-1": { tests: ["${T_ONE}"] }\n  "s#AC-2": { tests: ["${T_TWO}"] }\n` +
        `extensions:\n  "f-000000000000": { tests: ["${TEST_FILE}::unrelated"], epoch: ${String(project.state().lock_epoch + 1)} }`,
    );
    project.setTests([failing("unrelated", "AssertionError: x")], 1);
    const red = await project.run("red", "--bolt", BOLT, "--findings");
    expect(red.code).toBe(3);
    const text = red.stderr + JSON.stringify(red.json);
    expect(text).toContain(`finding ${ids[0]} has no repro test`);
    expect(text).toContain(`finding ${ids[1]} has no repro test`);
  });
});
