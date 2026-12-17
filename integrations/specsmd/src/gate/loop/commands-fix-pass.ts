// EN: The single fix pass of a CP-C `fix` decision under the single review round (story single-review-enforcement AC-3):
// EN: `aidlc-gate fix-pass` selects open confirmed load-bearing findings in phase `reporting`; the repro tests, the lock
// EN: and the green gate follow, and the green gate re-checks the selected findings only and returns to `reporting`.
// RU: Единственный проход исправлений по решению `fix` на CP-C при единственном раунде проверки (история
// RU: single-review-enforcement AC-3): `aidlc-gate fix-pass` выбирает открытые подтвержденные несущие замечания в фазе
// RU: `reporting`; далее repro-тесты, блокировка и зеленые ворота, а зеленые ворота перепроверяют только выбранные
// RU: замечания и возвращают болт в `reporting`.
import type { CommandContext, CommandOutcome } from "../../shared/cli.js";
import { UsageError } from "../../shared/errors.js";
import { loadOrCreateLedger } from "../ledger/ledger-file.js";
import {
  appendHistory,
  cloneLedger,
  evaluateLoadBearing,
} from "../ledger/ledger.js";
import { isAtLeast, type Ledger, type LedgerFinding } from "../ledger/types.js";
import { isSingleRound } from "../tests/config.js";
import type { TestLock } from "../tests/types.js";
import {
  authorizeGateDecision,
  decisionRequest,
  loadState,
  locked,
  nonBlank,
  nowOf,
  openContext,
  readRecommendation,
  recordGateDecision,
  repoPath,
  reply,
  requirePhase,
  saveState,
  type Clock,
} from "./context.js";
import { fixPassesUsed, moveTo } from "./state.js";
import type { FixSelection, LoopState } from "./types.js";

// EN: Confidence a high or critical finding needs to be fixed in the fix pass, as in the load-bearing rule of the ledger.
// RU: Уверенность, нужная замечанию важности high или critical для исправления в проходе, как в правиле несущих
// RU: замечаний журнала.
const HIGH_MIN_CONFIDENCE = 0.7;

/**
 * EN: True while a bolt of the single review round runs its fix pass: rule version 2 and the review round is done.
 * RU: True, пока болт единственного раунда проверки выполняет проход исправлений: версия правила 2 и раунд проверки прошел.
 */
export function inFixPass(state: LoopState): boolean {
  return isSingleRound(state.config.loop) && state.round >= 1;
}

/**
 * EN: Findings selected for the fix pass of the current review round (the latest selection of that round).
 * RU: Замечания, выбранные для прохода исправлений текущего раунда проверки (последняя выборка этого раунда).
 */
export function fixPassSelection(state: LoopState): string[] {
  const own = (state.selected_for_fix ?? []).filter(
    (item) => item.round === state.round,
  );
  return [...(own.at(-1)?.findings ?? [])];
}

/**
 * EN: Why a finding cannot be selected for the fix pass, or `null` when it can: it must be OPEN and load-bearing, and
 * EN: either `ac-not-met` or of severity `high`/`critical` with confidence >= 0.7, whatever its category and reporters.
 * RU: Почему замечание нельзя выбрать для прохода исправлений, либо `null`, если можно: оно должно быть OPEN и несущим,
 * RU: и либо `ac-not-met`, либо важности `high`/`critical` с уверенностью >= 0.7, независимо от категории и источников.
 */
export function fixPassRefusal(ledger: Ledger, id: string): string | null {
  const finding = ledger.findings.find((item) => item.id === id);
  if (finding === undefined) {
    return `finding ${id} is not in the ledger`;
  }
  if (finding.status !== "OPEN") {
    return `finding ${id} is ${finding.status}; only OPEN findings can be fixed`;
  }
  if (isFixable(finding)) {
    return null;
  }
  return `finding ${id} cannot be fixed in the fix pass: it is neither a confirmed load-bearing ac-not-met finding nor a confirmed load-bearing finding of severity high or critical with confidence >= ${String(HIGH_MIN_CONFIDENCE)} (category ${finding.report.category}, severity ${finding.severity}, confidence ${String(finding.confidence)}, verification ${finding.verification.status}); settle it at CP-C with aidlc-gate finding accept`;
}

// EN: The eligibility rule of the fix pass: a confirmed load-bearing finding that is `ac-not-met`, or of severity
// EN: `high`/`critical` with confidence >= 0.7 whatever its category and reporters.
// RU: Правило допуска к проходу исправлений: подтвержденное несущее замечание `ac-not-met` либо важности
// RU: `high`/`critical` с уверенностью >= 0.7 независимо от категории и источников.
function isFixable(finding: LedgerFinding): boolean {
  if (!evaluateLoadBearing(finding)) {
    return false;
  }
  if (finding.report.category === "ac-not-met") {
    return true;
  }
  return (
    isAtLeast(finding.severity, "high") &&
    finding.confidence >= HIGH_MIN_CONFIDENCE
  );
}

// EN: Parses `--finding`: comma-separated ids, trimmed and deduplicated; an empty item is a usage error.
// RU: Разбирает `--finding`: идентификаторы через запятую, с обрезкой пробелов и без повторов; пустой элемент - ошибка.
function parseFindingList(value: string): string[] {
  const items = value.split(",").map((item) => item.trim());
  if (items.some((item) => item === "")) {
    throw new UsageError(
      "--finding must be a list of finding ids without empty items",
    );
  }
  return [...new Set(items)];
}

export async function runFixPass(
  cmd: CommandContext,
  clock: Clock,
): Promise<CommandOutcome> {
  const ctx = await openContext(cmd, clock);
  readRecommendation(cmd, "fix-pass");
  const ids = parseFindingList(cmd.requireString("finding"));
  const approvedBy = nonBlank(
    cmd.requireString("approved-by"),
    "--approved-by",
  );
  const request = decisionRequest(cmd, "fix-pass", []);
  return locked(ctx, async () => {
    const state = await loadState(ctx);
    const { loop } = state.config;
    if (!isSingleRound(loop)) {
      throw new UsageError(
        `fix-pass is refused: bolt ${ctx.bolt} runs under the legacy rule of its snapshot (loop.max_rounds ${String(loop.max_rounds)}, loop.max_extra_rounds ${String(loop.max_extra_rounds)}); fix findings there with aidlc-gate resume --bolt ${ctx.bolt} --extra-round --fix <f-id>[,<f-id>...] --approved-by <name>`,
      );
    }
    requirePhase(state, ["reporting"], "fix-pass");
    const used = fixPassesUsed(state);
    if (used >= loop.max_fix_passes) {
      throw new UsageError(
        `fix pass already used: ${String(used)} of ${String(loop.max_fix_passes)} (loop.max_fix_passes); settle the remaining findings with aidlc-gate finding accept`,
      );
    }
    const ledger = await loadOrCreateLedger(ctx.paths.ledgerPath, ctx.bolt);
    for (const id of ids) {
      const refusal = fixPassRefusal(ledger, id);
      if (refusal !== null) {
        throw new UsageError(`fix-pass: ${refusal}`);
      }
    }
    const decision = await authorizeGateDecision(ctx, request);
    const now = nowOf(ctx);
    const selection: FixSelection = {
      round: state.round,
      findings: ids,
      approved_by: approvedBy,
      at: now,
    };
    const next = moveTo(
      {
        ...state,
        fix_passes_used: used + 1,
        escalation: null,
        selected_for_fix: [...(state.selected_for_fix ?? []), selection],
      },
      "extending-tests",
      now,
      "fix-pass",
      `fix pass ${String(used + 1)} on ${ids.join(", ")} approved by ${approvedBy}`,
      decision.fields,
    );
    await recordGateDecision(ctx, decision, { approver: approvedBy, at: now });
    await saveState(ctx, next);
    return reply(ctx, next, "fix-pass", {
      artifacts: [repoPath(ctx, ctx.paths.statePath)],
      result: {
        findings: ids,
        approved_by: approvedBy,
        fix_passes_used: used + 1,
        epoch: state.lock_epoch + 1,
      },
      lines: [
        `fix pass ${String(used + 1)} of ${String(loop.max_fix_passes)}: ${ids.join(", ")}`,
      ],
    });
  });
}

/**
 * EN: Re-check of the fix pass after a passing green gate: every selected OPEN finding whose repro tests are all locked
 * EN: tests (so they passed in that green gate) becomes FIXED by the gate in the review round; the other findings are
 * EN: not touched. Returns the new ledger and the fixed and not fixed ids.
 * RU: Перепроверка прохода исправлений после пройденных зеленых ворот: каждое выбранное OPEN замечание, все repro-тесты
 * RU: которого входят в блокировку (значит, прошли в этих воротах), становится FIXED воротами в раунде проверки; прочие
 * RU: замечания не затрагиваются. Возвращает новый журнал и идентификаторы исправленных и неисправленных.
 */
export function recheckFixPass(
  ledger: Ledger,
  input: {
    selected: readonly string[];
    lock: TestLock;
    round: number;
    now: string;
  },
): { ledger: Ledger; fixed: string[]; notFixed: string[] } {
  const locked = new Set(
    Object.entries(input.lock.files).flatMap(([file, entry]) =>
      entry.tests.map((name) => `${file}::${name}`),
    ),
  );
  const next = cloneLedger(ledger);
  const fixed: string[] = [];
  const notFixed: string[] = [];
  for (const id of input.selected) {
    const finding = next.findings.find((item) => item.id === id);
    if (
      finding === undefined ||
      finding.status !== "OPEN" ||
      finding.repro_tests.length === 0 ||
      !finding.repro_tests.every((test) => locked.has(test))
    ) {
      notFixed.push(id);
      continue;
    }
    finding.status = "FIXED";
    finding.resolution = {
      kind: "fixed",
      round: input.round,
      by: "gate",
      rationale: "",
      follow_up: "",
    };
    finding.load_bearing = false;
    appendHistory(
      finding,
      input.now,
      input.round,
      "fixed",
      "re-checked by the green gate of the fix pass",
    );
    fixed.push(id);
  }
  return {
    ledger: fixed.length === 0 ? ledger : next,
    fixed: fixed.sort(),
    notFixed: notFixed.sort(),
  };
}
