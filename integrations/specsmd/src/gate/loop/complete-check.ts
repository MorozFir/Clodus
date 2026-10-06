// EN: Completion gate: conditions of design 4.9 and 8.4.
// RU: Ворота завершения: условия разделов 4.9 и 8.4 дизайна.
import { existsSync } from "node:fs";
import { GATE_EXIT } from "../../shared/exit-codes.js";
import { writeTreeOfPaths } from "../../shared/git.js";
import { loadOrCreateLedger } from "../ledger/ledger-file.js";
import { loadBearingSet } from "../ledger/ledger.js";
import { isAtLeast, type Ledger } from "../ledger/types.js";
import { checkTamper, readLock } from "../tests/lock.js";
import type { TamperResult } from "../tests/types.js";
import { listWorktreeFiles } from "../tests/worktree.js";
import { openConflicts, readConflicts } from "./conflicts.js";
import type { BoltPaths } from "./paths.js";
import { readLoopState } from "./state.js";
import type { ConflictsFile, LoopState } from "./types.js";

export interface Condition {
  name: string;
  ok: boolean;
  detail: string;
}

export interface CompletionInput {
  state: LoopState | null;
  ledger: Ledger | null;
  conflicts: ConflictsFile | null;
  // EN: `null` when no lock could be read; then `lockProblem` says why.
  // RU: `null`, если блокировку не удалось прочитать; тогда `lockProblem` объясняет причину.
  tamper: TamperResult | null;
  lockProblem?: string;
  // EN: Tree id of the work tree for production and test globs now; `null` when it could not be computed.
  // RU: Идентификатор дерева рабочего каталога для production- и test-шаблонов сейчас; `null`, если вычислить нельзя.
  currentTree: string | null;
}

export interface CompletionResult {
  ok: boolean;
  exitCode: number;
  conditions: Condition[];
}

const list = (ids: readonly string[]): string => ids.join(", ");

// EN: Open findings that a human must settle at CP-C: introduced, medium or higher (or not reproduced), not
// EN: load-bearing (those are a separate condition), not pre-existing.
// RU: Открытые замечания, которые человек должен решить на CP-C: внесены изменением, medium и выше (или не
// RU: воспроизведены), не несущие (это отдельное условие), не относящиеся к прежнему коду.
function needingDisposition(ledger: Ledger): string[] {
  const loadBearing = new Set(loadBearingSet(ledger).map((f) => f.id));
  return ledger.findings
    .filter(
      (finding) =>
        finding.status === "OPEN" &&
        finding.report.origin === "introduced" &&
        finding.verification.status !== "predates" &&
        !finding.needs_decision &&
        !loadBearing.has(finding.id) &&
        (isAtLeast(finding.severity, "medium") ||
          finding.verification.status === "not-reproduced"),
    )
    .map((finding) => finding.id)
    .sort();
}

export function evaluateCompletion(input: CompletionInput): CompletionResult {
  const { state } = input;
  if (state === null) {
    return {
      ok: false,
      exitCode: GATE_EXIT.FAIL,
      conditions: [
        {
          name: "state-present",
          ok: false,
          detail: "verification/state.json does not exist; run aidlc-gate init",
        },
      ],
    };
  }
  const ledger = input.ledger;
  const conditions: Condition[] = [
    { name: "state-present", ok: true, detail: "state.json is valid" },
  ];
  const add = (name: string, ok: boolean, detail: string): void => {
    conditions.push({ name, ok, detail });
  };
  add(
    "phase",
    state.phase === "reporting" || state.phase === "complete",
    `phase is ${state.phase}; reporting is required`,
  );
  const report = state.checkpoints.report;
  add(
    "checkpoint-report",
    report !== undefined,
    report === undefined
      ? "CP-C is not recorded; run aidlc-gate checkpoint --name report"
      : `approved by ${report.approved_by} at ${report.at}`,
  );
  const lastRound = ledger?.rounds.at(-1);
  add(
    "last-decision-done",
    lastRound?.decision === "done",
    lastRound === undefined
      ? "no verify round has run"
      : `round ${String(lastRound.round)} decision is ${lastRound.decision ?? "missing"}`,
  );
  const green = state.last_green;
  add(
    "green-passed",
    green?.ok === true && green.reviewed_tree !== null,
    green === null
      ? "no green gate has run"
      : green.ok
        ? `green gate round ${String(green.round)} attempt ${String(green.attempt)} passed`
        : "the last green gate failed",
  );
  const expected = green?.ok === true ? green.reviewed_tree : null;
  add(
    "green-tree-current",
    expected !== null && input.currentTree === expected,
    expected === null
      ? "there is no reviewed tree to compare with"
      : input.currentTree === null
        ? "the current tree could not be computed"
        : input.currentTree === expected
          ? `tree ${expected} is the reviewed tree`
          : `tree mismatch: reviewed ${expected}, current ${input.currentTree}; files changed after the last green gate`,
  );
  const loadBearing =
    ledger === null ? [] : loadBearingSet(ledger).map((f) => f.id);
  add(
    "no-open-load-bearing",
    loadBearing.length === 0,
    loadBearing.length === 0
      ? "no open load-bearing finding"
      : `open load-bearing: ${list(loadBearing)}`,
  );
  const decisions =
    ledger?.findings
      .filter((f) => f.status === "OPEN" && f.needs_decision)
      .map((f) => f.id)
      .sort() ?? [];
  add(
    "no-open-needs-decision",
    decisions.length === 0,
    decisions.length === 0
      ? "no open needs_decision finding"
      : `open needs_decision: ${list(decisions)}`,
  );
  const dispositions = ledger === null ? [] : needingDisposition(ledger);
  add(
    "dispositions-complete",
    dispositions.length === 0,
    dispositions.length === 0
      ? "every medium or not-reproduced finding has a disposition"
      : `needs a human disposition (finding accept or fix): ${list(dispositions)}`,
  );
  const conflicts =
    input.conflicts === null ? [] : openConflicts(input.conflicts);
  add(
    "no-open-conflict",
    conflicts.length === 0,
    conflicts.length === 0
      ? "no open conflict"
      : `open conflict: ${list(conflicts.map((c) => c.id))}`,
  );
  const tamper = input.tamper;
  const lockOk = tamper?.ok === true;
  add(
    "lock-intact",
    lockOk,
    tamper === null
      ? (input.lockProblem ?? "the test lock cannot be read")
      : lockOk
        ? "locked tests are unchanged"
        : `locked tests changed: modified ${list(tamper.modified)}; added ${list(tamper.added)}; removed ${list(tamper.removed)}`,
  );
  const ok = conditions.every((condition) => condition.ok);
  return {
    ok,
    exitCode: ok ? GATE_EXIT.PASS : lockOk ? GATE_EXIT.FAIL : GATE_EXIT.TAMPER,
    conditions,
  };
}

async function currentTreeOf(
  paths: BoltPaths,
  profile: LoopState["config"]["profile_config"],
): Promise<string | null> {
  try {
    const files = await listWorktreeFiles(paths.root, [
      ...profile.production_globs,
      ...profile.test_globs,
    ]);
    return await writeTreeOfPaths(paths.root, files);
  } catch {
    return null;
  }
}

export async function gatherCompletionInput(
  paths: BoltPaths,
): Promise<CompletionInput> {
  if (!existsSync(paths.statePath)) {
    return {
      state: null,
      ledger: null,
      conflicts: null,
      tamper: null,
      currentTree: null,
    };
  }
  const state = await readLoopState(paths.statePath);
  const ledger = await loadOrCreateLedger(paths.ledgerPath, paths.bolt);
  const conflicts = await readConflicts(paths.conflictsPath, paths.bolt);
  let tamper: TamperResult | null = null;
  let lockProblem: string | undefined;
  try {
    tamper = await checkTamper(paths.root, await readLock(paths.lockPath));
  } catch (error) {
    lockProblem = error instanceof Error ? error.message : String(error);
  }
  const profile = state.config.profile_config;
  const currentTree = await currentTreeOf(paths, profile);
  return {
    state,
    ledger,
    conflicts,
    tamper,
    ...(lockProblem === undefined ? {} : { lockProblem }),
    currentTree,
  };
}
