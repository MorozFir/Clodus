// EN: Tests that `resume --extra-round --fix` rejects findings that never count as work (fix-round-on-selected-findings AC-1, AC-3).
// RU: Тесты отказа `resume --extra-round --fix` для замечаний, которые никогда не считаются работой (fix-round-on-selected-findings AC-1, AC-3).
import { readFileSync, writeFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import type { Ledger, LedgerFinding } from "../ledger/types.js";
import { acFinding, BOLT, Project } from "./test-helpers.js";

afterEach(cleanupTempDirs);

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

function patchFinding(
  project: Project,
  id: string,
  change: (finding: LedgerFinding) => void,
): void {
  const ledger = ledgerOf(project);
  const found = ledger.findings.find((finding) => finding.id === id);
  if (found === undefined) throw new Error(`finding ${id} is missing`);
  change(found);
  writeFileSync(
    project.paths.ledgerPath,
    `${JSON.stringify(ledger, null, 2)}\n`,
  );
}

/**
 * EN: Round 1 with one open, confirmed, low-severity finding; decide returns done and the bolt waits in `reporting`.
 * RU: Раунд 1 с одним открытым подтвержденным замечанием низкой важности; decide возвращает done, болт ждет в `reporting`.
 */
async function reporting(): Promise<{ project: Project; id: string }> {
  const project = new Project();
  await project.toVerifying();
  makeLegacy(project);
  project.writeAllRoles(1, {
    functional: [
      acFinding({
        category: "robustness",
        severity: "low",
        confidence: 0.5,
        title: "Weak handling in alpha",
        claim: "alpha does not handle the empty input",
      }),
    ],
  });
  await project.must("ingest", "--bolt", BOLT, "--round", "1");
  const id = ledgerOf(project).findings[0]?.id ?? "";
  project.writeVerdict(1, id, { verdict: "confirm" });
  await project.must("tally", "--bolt", BOLT, "--round", "1");
  const done = await project.run("decide", "--bolt", BOLT);
  expect(done.code, done.stderr).toBe(0);
  expect(project.state().phase).toBe("reporting");
  return { project, id };
}

async function rejects(
  change: (finding: LedgerFinding) => void,
  reason: RegExp,
): Promise<void> {
  const { project, id } = await reporting();
  patchFinding(project, id, change);
  const before = readFileSync(project.paths.statePath, "utf8");
  const run = await project.run(
    "resume",
    "--bolt",
    BOLT,
    "--extra-round",
    "--fix",
    id,
    "--approved-by",
    "hana",
  );
  expect(run.code, run.stderr).toBe(2);
  expect(run.stderr).toContain(id);
  expect(run.stderr).toMatch(reason);
  // EN: The rejected selection leaves state.json byte-identical.
  // RU: Отклоненный выбор оставляет state.json без изменений.
  expect(readFileSync(project.paths.statePath, "utf8")).toBe(before);
  expect(project.state().extra_rounds_used).toBe(0);
  expect(project.state().phase).toBe("reporting");
}

describe("resume --fix rejects findings outside the work set", () => {
  it("rejects a finding that predates the change", async () => {
    await rejects((finding) => {
      finding.report.origin = "predates_change";
    }, /predates|origin/i);
  });

  it("rejects an advisory finding", async () => {
    await rejects((finding) => {
      finding.advisory = true;
    }, /advisory/i);
  });

  it("rejects a finding that needs a decision", async () => {
    await rejects((finding) => {
      finding.needs_decision = true;
    }, /needs[ _-]decision|decision/i);
  });
});
