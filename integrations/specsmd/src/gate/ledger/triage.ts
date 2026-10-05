import { readFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve } from "node:path";
import { InvalidInputError } from "./errors.js";
import {
  appendHistory,
  cloneLedger,
  lastRound,
  refreshLoadBearing,
  requireOpen,
} from "./ledger.js";
import { parseJsonText, validateVerdict } from "./validate.js";
import {
  LENSES,
  SEVERITY_ADJUSTMENTS,
  isAtLeast,
  lowerSeverity,
  type Ledger,
  type Lens,
  type Verdict,
  type VerdictValue,
  type Vote,
} from "./types.js";

// EN: Triage plan (which findings need refuter verdicts) and the deterministic vote tally (design 4.7 steps 4-5, 5.6).
// RU: План триажа (каким замечаниям нужны вердикты рефьютеров) и детерминированный подсчет голосов (дизайн 4.7, 5.6).

export interface TriageItem {
  finding: string;
  lens: Lens;
  // EN: Verdict file path relative to the `verification/` directory.
  // RU: Путь к файлу вердикта относительно каталога `verification/`.
  output: string;
}

export interface TriageOptions {
  // EN: Number of lens verdicts for security findings of severity high or critical (default 3; below 3 means one).
  // RU: Число вердиктов по линзам для security-замечаний high/critical (по умолчанию 3; меньше 3 - один).
  securityHighVotes?: number;
}

export interface VerdictFile {
  ref: string;
  verdict: Verdict;
}

export interface TallyResult {
  finding: string;
  outcome: "confirmed" | "refuted" | "predates" | "unverified";
}

const SECURITY_LENSES: readonly Lens[] = ["reachability", "impact", "defenses"];

// EN: Lenses are ordered as in design 5.6, not alphabetically.
// RU: Линзы упорядочены как в дизайне 5.6, а не по алфавиту.
const lensRank = (lens: Lens): number => LENSES.indexOf(lens);

const outputPath = (round: number, finding: string, lens: Lens): string =>
  `round-${String(round)}/triage/${finding}.${lens}.json`;

/**
 * EN: Findings that need verdicts: OPEN, introduced, not advisory, unverified, severity >= medium or with a repro.
 *     Security findings of severity high or critical get three lenses, all others one independent verdict.
 * RU: Замечания, которым нужны вердикты: OPEN, внесены изменением, не справочные, непроверенные, severity >= medium
 *     либо с repro. Security-замечания high/critical получают три линзы, остальные - один независимый вердикт.
 */
export function triagePlan(
  ledger: Ledger,
  options: TriageOptions = {},
): TriageItem[] {
  const round = lastRound(ledger);
  const panelSize = options.securityHighVotes ?? 3;
  const items: TriageItem[] = [];
  for (const finding of ledger.findings) {
    const hasRepro =
      finding.report.repro !== undefined &&
      finding.report.repro.kind !== "none";
    const needsVerdict =
      finding.status === "OPEN" &&
      finding.report.origin === "introduced" &&
      !finding.advisory &&
      finding.verification.status === "unverified" &&
      (isAtLeast(finding.severity, "medium") || hasRepro);
    if (!needsVerdict) {
      continue;
    }
    const panel =
      panelSize >= SECURITY_LENSES.length &&
      finding.reporters.includes("security") &&
      isAtLeast(finding.severity, "high");
    const lenses: readonly Lens[] = panel ? SECURITY_LENSES : ["independent"];
    for (const lens of lenses) {
      items.push({
        finding: finding.id,
        lens,
        output: outputPath(round, finding.id, lens),
      });
    }
  }
  return items.sort(
    (a, b) =>
      (a.finding < b.finding ? -1 : a.finding > b.finding ? 1 : 0) ||
      lensRank(a.lens) - lensRank(b.lens),
  );
}

const keyOf = (finding: string, lens: Lens): string =>
  `${finding}\u0000${lens}`;

// EN: A refute without cited evidence cannot count as a refutation.
// RU: Опровержение без указанных доказательств не считается опровержением.
function effectiveVerdict(verdict: Verdict): VerdictValue {
  return verdict.verdict === "refute" && verdict.evidence.length === 0
    ? "unverified"
    : verdict.verdict;
}

const adjustmentSteps = (value: Verdict["severity_adjustment"]): number =>
  SEVERITY_ADJUSTMENTS.indexOf(value);

/**
 * EN: Counts verdicts per planned finding (majority = floor(N/2)+1 of the planned lenses), updates the ledger and
 *     returns the outcome per finding. A missing planned verdict raises `InvalidInputError` naming its file.
 * RU: Подсчитывает вердикты по каждому запланированному замечанию (большинство = floor(N/2)+1 запланированных линз),
 *     обновляет журнал и возвращает итог по каждому замечанию. Отсутствие вердикта вызывает `InvalidInputError`.
 */
export function tally(
  ledger: Ledger,
  plan: readonly TriageItem[],
  verdicts: readonly VerdictFile[],
  input: { now: string },
): { ledger: Ledger; results: TallyResult[] } {
  const attempts = new Map<string, VerdictFile[]>();
  for (const file of verdicts) {
    const key = keyOf(file.verdict.finding, file.verdict.lens);
    attempts.set(key, [...(attempts.get(key) ?? []), file]);
  }
  const missing = plan
    .filter((item) => !attempts.has(keyOf(item.finding, item.lens)))
    .map((item) => item.output);
  if (missing.length > 0) {
    throw new InvalidInputError(
      `missing verdict file(s): ${missing.join(", ")}`,
      missing,
    );
  }

  const next = cloneLedger(ledger);
  const round = lastRound(next);
  const findings = [...new Set(plan.map((item) => item.finding))].sort();
  const results: TallyResult[] = [];
  for (const id of findings) {
    const finding = requireOpen(next, id);
    const lenses = plan
      .filter((item) => item.finding === id)
      .map((item) => item.lens);
    const chosen: { file: VerdictFile; effective: VerdictValue }[] = [];
    for (const lens of [...lenses].sort((a, b) => lensRank(a) - lensRank(b))) {
      const history = attempts.get(keyOf(id, lens)) ?? [];
      history.slice(0, -1).forEach((old) => {
        appendHistory(
          finding,
          input.now,
          round,
          "voted",
          `superseded ${lens}: ${old.verdict.verdict} (${old.ref})`,
        );
      });
      const latest = history.at(-1);
      if (latest !== undefined) {
        chosen.push({
          file: latest,
          effective: effectiveVerdict(latest.verdict),
        });
      }
    }
    const count = (value: VerdictValue): number =>
      chosen.filter((c) => c.effective === value).length;
    const majority = Math.floor(lenses.length / 2) + 1;
    const outcome: TallyResult["outcome"] =
      count("predates") >= majority
        ? "predates"
        : count("refute") >= majority
          ? "refuted"
          : count("confirm") >= majority
            ? "confirmed"
            : "unverified";

    const votes: Vote[] = chosen.map((c) => ({
      lens: c.file.verdict.lens,
      verdict: c.effective,
      ref: c.file.ref,
    }));
    finding.verification.votes = votes;
    appendHistory(finding, input.now, round, "voted", outcome);
    switch (outcome) {
      case "confirmed": {
        finding.verification.status = "confirmed";
        const steps = Math.min(
          ...chosen
            .filter((c) => c.effective === "confirm")
            .map((c) => adjustmentSteps(c.file.verdict.severity_adjustment)),
        );
        finding.severity = lowerSeverity(finding.severity, steps);
        break;
      }
      case "refuted":
        finding.verification.status = "refuted";
        finding.status = "REFUTED";
        finding.resolution = {
          kind: "refuted",
          round,
          by: "gate",
          rationale: "",
          follow_up: "",
        };
        appendHistory(finding, input.now, round, "refuted");
        break;
      case "predates":
        finding.verification.status = "predates";
        finding.advisory = true;
        break;
      case "unverified":
        if (finding.severity === "critical") {
          finding.needs_decision = true;
        }
        break;
    }
    results.push({ finding: id, outcome });
  }
  refreshLoadBearing(next);
  return { ledger: next, results };
}

/**
 * EN: Reads and validates the verdict file of every planned item below `verificationDir`; missing, malformed or
 *     mismatching files raise `InvalidInputError` that names every offending file.
 * RU: Читает и проверяет файл вердикта каждого запланированного элемента в `verificationDir`; отсутствующие,
 *     испорченные или не соответствующие файлы вызывают `InvalidInputError` со списком всех проблемных файлов.
 */
export async function readVerdicts(
  verificationDir: string,
  plan: readonly TriageItem[],
  context: { bolt?: string; round?: number } = {},
): Promise<VerdictFile[]> {
  const files: VerdictFile[] = [];
  const missing: string[] = [];
  const invalid: string[] = [];
  const problems: string[] = [];
  for (const item of plan) {
    const path = resolve(verificationDir, item.output);
    const inside = relative(resolve(verificationDir), path);
    if (inside.startsWith("..") || isAbsolute(inside)) {
      invalid.push(item.output);
      problems.push(`${item.output}: path leaves the verification directory`);
      continue;
    }
    let text: string;
    try {
      text = await readFile(join(verificationDir, item.output), "utf8");
    } catch {
      missing.push(item.output);
      continue;
    }
    let raw: unknown;
    try {
      raw = parseJsonText(text, item.output);
    } catch (error) {
      invalid.push(item.output);
      problems.push(error instanceof Error ? error.message : String(error));
      continue;
    }
    const result = validateVerdict(raw, context);
    if (!result.ok) {
      invalid.push(item.output);
      const first = result.issues[0];
      problems.push(
        `${item.output}: ${first === undefined ? "invalid" : `${first.path || "/"} ${first.message}`}`,
      );
      continue;
    }
    if (
      result.value.finding !== item.finding ||
      result.value.lens !== item.lens
    ) {
      invalid.push(item.output);
      problems.push(
        `${item.output}: verdict is for ${result.value.finding}/${result.value.lens}, expected ${item.finding}/${item.lens}`,
      );
      continue;
    }
    files.push({ ref: item.output, verdict: result.value });
  }
  if (missing.length > 0 || invalid.length > 0) {
    const refs = plan
      .map((item) => item.output)
      .filter((ref) => missing.includes(ref) || invalid.includes(ref));
    const parts: string[] = [];
    if (missing.length > 0) {
      parts.push(`missing verdict file(s): ${missing.join(", ")}`);
    }
    if (problems.length > 0) {
      parts.push(`invalid verdict file(s): ${problems.join("; ")}`);
    }
    throw new InvalidInputError(parts.join("; "), refs);
  }
  return files;
}
