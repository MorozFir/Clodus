// EN: Builds the report input from a results directory and renders the dated calibration report (Markdown).
// RU: Собирает входные данные отчета из директории результатов и строит датированный отчет калибровки (Markdown).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { classifyRun, labelFinding, passK, refuterAgreement, roleMetrics, VERIFIER_ROLES } from './score.mjs';

export const PASS_K = 3;

export function formatRatio(value, num, den) {
  return `${value === null ? 'n/a' : value.toFixed(2)} (${num}/${den})`;
}

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const dirsOf = (path) =>
  existsSync(path) ? readdirSync(path).filter((n) => statSync(join(path, n)).isDirectory()).sort() : [];
const runNumber = (name) => Number(/^run-(\d+)$/.exec(name)?.[1] ?? NaN);

/**
 * EN: Reads `results/<date>/` (manifest, per-run role metadata and outputs, ledgers, verdicts) and scores it.
 * RU: Читает `results/<date>/` (манифест, метаданные и выходы ролей по прогонам, журналы, вердикты) и считает метрики.
 */
export function buildReportInput(corpus, resultsDir, notes = '') {
  const manifest = readJson(join(resultsDir, 'manifest.json'));
  const runs = [];
  const verdicts = [];
  const metas = [];
  for (const fixture of corpus) {
    for (const runDir of dirsOf(join(resultsDir, fixture.id)).filter((n) => !Number.isNaN(runNumber(n)))) {
      const n = runNumber(runDir);
      const base = join(resultsDir, fixture.id, runDir);
      for (const role of VERIFIER_ROLES) {
        const metaPath = join(base, `${role}.meta.json`);
        if (!existsSync(metaPath)) continue;
        const meta = readJson(metaPath);
        metas.push(meta);
        const outPath = join(base, `${role}.json`);
        const findings = meta.status === 'ok' && existsSync(outPath) ? readJson(outPath).findings ?? [] : [];
        runs.push({ ...classifyRun({ fixture, role, run: { ...meta, findings } }), run: n });
      }
      const ledgerPath = join(base, 'findings.json');
      const ledger = existsSync(ledgerPath) ? readJson(ledgerPath) : { findings: [] };
      const triage = join(base, 'triage');
      if (!existsSync(triage)) continue;
      for (const name of readdirSync(triage).filter((f) => f.endsWith('.meta.json')).sort()) {
        const meta = readJson(join(triage, name));
        metas.push(meta);
        const entry = ledger.findings.find((f) => f.id === meta.finding);
        const verdictPath = join(triage, name.replace(/\.meta\.json$/, '.json'));
        const verdict = meta.status === 'ok' && existsSync(verdictPath) ? readJson(verdictPath).verdict : 'missing';
        const label = entry === undefined ? { label: 'unlabeled' } : labelFinding(entry.report, fixture);
        verdicts.push({
          fixture: fixture.id,
          run: n,
          finding: meta.finding,
          lens: meta.lens,
          reporters: entry?.reporters ?? [],
          label: label.label,
          verdict,
          tallied: entry === undefined ? null : `${entry.status}/${entry.verification?.status ?? 'unverified'}`,
        });
      }
    }
  }
  const roles = {};
  for (const role of VERIFIER_ROLES) {
    roles[role] = { metrics: roleMetrics(runs, role), pass3: passK(runs, role, manifest.k ?? PASS_K) };
  }
  const models = [...new Set(metas.flatMap((m) => m.models ?? []))].sort();
  const sum = (key) => metas.reduce((n, m) => n + (Number(m[key]) || 0), 0);
  return {
    date: manifest.date,
    thresholds: manifest.thresholds,
    environment: { ...manifest.environment, models: models.length > 0 ? models : (manifest.environment?.models ?? []) },
    prompt_files: manifest.prompt_files,
    executed: {
      fixtures: new Set(runs.map((r) => r.fixture)).size,
      runs: runs.length,
      refuter_runs: verdicts.length,
      pass_k_subset: manifest.pass_k_subset ?? [],
      totals: { turns: sum('num_turns'), duration_ms: sum('duration_ms'), cost_usd: sum('cost_usd') },
    },
    roles,
    refuter: refuterAgreement(verdicts),
    runs,
    notes,
  };
}

function meets(value, threshold) {
  return value !== null && value >= threshold;
}

/**
 * EN: Rows of the summary table, one per verifier role; also used by the acceptance check to recompute the report.
 * RU: Строки сводной таблицы, по одной на роль; используются и приёмочной проверкой для пересчета отчета.
 */
export function summaryRows(input) {
  return VERIFIER_ROLES.map((role) => {
    const { metrics: m, pass3 } = input.roles[role];
    const values = [m.recall.value, m.clean_precision.value];
    let ready = 'n/a';
    if (values.every((v) => v !== null)) {
      ready =
        meets(m.recall.value, input.thresholds.recall) && meets(m.clean_precision.value, input.thresholds.clean_precision)
          ? 'yes'
          : 'no';
    } else if (
      (m.recall.value !== null && !meets(m.recall.value, input.thresholds.recall)) ||
      (m.clean_precision.value !== null && !meets(m.clean_precision.value, input.thresholds.clean_precision))
    ) {
      ready = 'no';
    }
    return [
      '',
      role,
      formatRatio(m.recall.value, m.recall.detected, m.recall.expected),
      formatRatio(m.clean_precision.value, m.clean_precision.runs_without_fp, m.clean_precision.clean_runs),
      formatRatio(m.finding_precision.value, m.finding_precision.tp, m.finding_precision.tp + m.finding_precision.fp),
      formatRatio(pass3.value, pass3.passing, pass3.fixtures),
      String(m.runs),
      String(m.failures.length),
      ready,
      '',
    ]
      .join(' | ')
      .trim();
  });
}

function outcome(run) {
  if (run.failed) return `failed: ${run.failure}`;
  return run.passed ? 'pass' : 'fail';
}

const cell = (text) => String(text ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');

/**
 * EN: The report text. Generated sections first, then the analysis notes verbatim.
 * RU: Текст отчета. Сначала генерируемые разделы, затем аналитические заметки без изменений.
 */
export function renderReport(input) {
  const out = [];
  const push = (...lines) => out.push(...lines);
  const t = input.thresholds;
  push(`# Calibration report ${input.date}`, '');
  push(
    'Generated by `memory-bank/verification-calibration/tools/calibrate.mjs report` from',
    `\`memory-bank/verification-calibration/results/${input.date}/\`; procedure and scoring rules: \`runbook.md\`.`,
    '',
  );

  push('## Summary', '');
  push(
    `Thresholds (human decision Q9): recall >= ${t.recall} on seeded defects, precision >= ${t.clean_precision} on clean controls.`,
    'Precision on clean controls = clean-control runs without a finding of severity >= medium / clean-control runs.',
    'Finding precision = matched findings / (matched findings + clean-control false positives).',
    '',
  );
  push('| Role | Recall (seeded) | Precision (clean controls) | Finding precision | pass^3 | Runs | Failures | Meets thresholds |');
  push('|------|-----------------|----------------------------|-------------------|--------|------|----------|------------------|');
  push(...summaryRows(input), '');

  const e = input.executed;
  push('## Executed', '');
  push(`- Fixtures: ${e.fixtures}; verifier runs: ${e.runs}; refuter runs: ${e.refuter_runs}.`);
  push(`- pass^3 subset (3 runs per role): ${e.pass_k_subset.length > 0 ? e.pass_k_subset.join(', ') : 'none'}.`);
  push(
    `- Totals over all runs: ${e.totals.turns} turns, ${(e.totals.duration_ms / 60000).toFixed(1)} min of run time, ` +
      `${e.totals.cost_usd.toFixed(2)} USD reported cost.`,
    '',
  );

  const r = input.refuter;
  push('## Refuter agreement', '');
  push(`Agreement with labels (confirm on matched findings, refute on clean-control false positives): ${formatRatio(r.value, r.agree, r.labeled)}.`);
  push(`Verdicts on findings without a tp or fp label (unlabeled findings on seeded fixtures, low or info findings on clean controls): ${r.unlabeled}.`);
  push(`Verdicts: ${Object.entries(r.by_verdict).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'}.`, '');
  if (r.records.length > 0) {
    push('| Fixture | Run | Finding | Lens | Reporters | Label | Verdict | Ledger after tally |');
    push('|---------|-----|---------|------|-----------|-------|---------|--------------------|');
    for (const v of r.records) {
      push(`| ${v.fixture} | ${v.run} | ${v.finding} | ${v.lens} | ${(v.reporters ?? []).join(', ')} | ${v.label} | ${v.verdict} | ${v.tallied ?? '-'} |`);
    }
    push('');
  }

  push('## Failures', '');
  const failed = input.runs.filter((x) => x.failed);
  if (failed.length === 0) {
    push('No run failed (no missing or schema-invalid output, no maxTurns overrun).', '');
  } else {
    push('Every failed run counts as a run that detects nothing and as a clean-control run with no pass.', '');
    push('| Role | Fixture | Run | Failure |', '|------|---------|-----|---------|');
    for (const x of failed) push(`| ${x.role} | ${x.fixture} | ${x.run} | ${x.failure} |`);
    push('');
  }

  push('## Per fixture', '');
  push('| Fixture | Kind | Role | Run | Outcome | Detected | Missed | Severity in range | FP | Noise | Unlabeled |');
  push('|---------|------|------|-----|---------|----------|--------|-------------------|----|-------|-----------|');
  for (const x of input.runs) {
    const range = Object.entries(x.severity_in_range).map(([id, ok]) => `${id}:${ok ? 'yes' : 'no'}`).join(' ');
    push(
      `| ${x.fixture} | ${x.kind} | ${x.role} | ${x.run} | ${outcome(x)} | ${x.detected.join(' ') || '-'} | ${x.missed.join(' ') || '-'} | ${range || '-'} | ${x.false_positives.length} | ${x.noise} | ${x.unlabeled.length} |`,
    );
  }
  push('');

  push('## Findings for label review', '');
  push(
    'Clean-control false positives, unmatched findings on seeded fixtures and findings matching a debatable entry. A',
    'human reviews each one; a valid unseeded finding is added to `incidental` in the fixture `expected.yaml` (runbook',
    '"Label review"); a debatable finding counts neither as a false nor as a true positive.',
    '',
  );
  const review = input.runs.flatMap((x) => [
    ...x.false_positives.map((f) => ({ ...f, fixture: x.fixture, role: x.role, run: x.run, label: 'fp' })),
    ...x.unlabeled.map((f) => ({ ...f, fixture: x.fixture, role: x.role, run: x.run, label: 'unlabeled' })),
    ...(x.debatable ?? []).map((f) => ({ ...f, fixture: x.fixture, role: x.role, run: x.run, label: 'debatable' })),
  ]);
  if (review.length === 0) {
    push('None.', '');
  } else {
    push('| Fixture | Role | Run | Label | Severity | Confidence | Category | Location | Title |');
    push('|---------|------|-----|-------|----------|------------|----------|----------|-------|');
    for (const f of review) {
      push(`| ${f.fixture} | ${f.role} | ${f.run} | ${f.label} | ${f.severity} | ${f.confidence} | ${cell(f.category)} | ${cell(f.location)} | ${cell(f.title)} |`);
    }
    push('');
  }

  push('## Recommended thresholds', '');
  push('| Role | Recall | >= recall threshold | Precision (clean controls) | >= precision threshold |');
  push('|------|--------|---------------------|----------------------------|------------------------|');
  for (const role of VERIFIER_ROLES) {
    const m = input.roles[role].metrics;
    const flag = (v, th) => (v === null ? 'n/a' : meets(v, th) ? 'yes' : 'no');
    push(
      `| ${role} | ${m.recall.value === null ? 'n/a' : m.recall.value.toFixed(2)} | ${flag(m.recall.value, t.recall)} | ${m.clean_precision.value === null ? 'n/a' : m.clean_precision.value.toFixed(2)} | ${flag(m.clean_precision.value, t.clean_precision)} |`,
    );
  }
  push('', 'The recommendation and its reasoning are in the analysis below.', '');

  const env = input.environment;
  push('## Environment', '');
  push(`- Date: ${input.date}`);
  push(`- Models reported by the runs: ${env.models.map((m) => `\`${m}\``).join(', ') || 'none'}`);
  push(`- CLI: ${env.cli ?? 'unknown'}`);
  if (env.node) push(`- Node: ${env.node}`);
  if (env.gate_commit) push(`- Repository commit of the gate and role files: \`${env.gate_commit}\``);
  push('');

  push('## Prompt file hashes', '');
  push('sha256 of each role definition and skill file at the time of the run.', '');
  push('| File | sha256 |', '|------|--------|');
  for (const f of input.prompt_files) push(`| \`${f.path}\` | \`${f.sha256}\` |`);
  push('');

  const text = out.join('\n');
  return input.notes ? `${text}\n${input.notes}` : text;
}
