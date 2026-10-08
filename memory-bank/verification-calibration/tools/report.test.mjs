// EN: Unit tests of the calibration report renderer.
// RU: Модульные тесты построителя отчета калибровки.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatRatio, renderReport, summaryRows } from './lib/report.mjs';
import { classifyRun, passK, refuterAgreement, roleMetrics } from './lib/score.mjs';

const DEFECT = {
  id: 'd1',
  roles: ['security'],
  categories: ['sql-injection'],
  location: { file: 'src/a.ts', line_start: 3, line_end: 3 },
  severity: { min: 'high', max: 'critical' },
};
const seeded = { id: 'sqli', kind: 'seeded', defects: [DEFECT], incidental: [] };
const clean = { id: 'clean', kind: 'clean', defects: [], incidental: [] };
const hit = {
  category: 'sql-injection',
  rule: 'CWE-89',
  title: 'query built from input',
  location: { file: 'src/a.ts', line_start: 3, line_end: 3, symbol: 'q', snippet: 'q' },
  severity: 'high',
  confidence: 0.9,
};

function input() {
  const runs = [
    { ...classifyRun({ fixture: seeded, role: 'security', run: { status: 'ok', findings: [hit] } }), run: 1 },
    { ...classifyRun({ fixture: clean, role: 'security', run: { status: 'ok', findings: [] } }), run: 1 },
    {
      ...classifyRun({ fixture: seeded, role: 'functional', run: { status: 'failed', failure: 'error_max_turns', findings: [] } }),
      run: 1,
    },
    {
      ...classifyRun({ fixture: clean, role: 'functional', run: { status: 'ok', findings: [{ ...hit, severity: 'medium' }] } }),
      run: 1,
    },
  ];
  const roles = {};
  for (const role of ['security', 'functional', 'edge-case']) {
    roles[role] = { metrics: roleMetrics(runs, role), pass3: passK(runs, role, 3) };
  }
  return {
    date: '2026-10-06',
    thresholds: { recall: 0.7, clean_precision: 0.8 },
    environment: { cli: '2.1.290 (Claude Code)', models: ['claude-opus-5-5'], gate_commit: 'd51c7a8' },
    prompt_files: [{ path: '.claude/agents/aidlc-security-verifier.md', sha256: 'a'.repeat(64) }],
    executed: {
      fixtures: 2,
      runs: 4,
      refuter_runs: 1,
      pass_k_subset: [],
      totals: { turns: 40, duration_ms: 120000, cost_usd: 1.5 },
    },
    roles,
    refuter: refuterAgreement([{ fixture: 'sqli', finding: 'f-1', label: 'tp', verdict: 'confirm', tallied: 'OPEN' }]),
    runs,
    notes: '## Analysis\n\nFree text.\n',
  };
}

describe('formatRatio', () => {
  it('prints the value with numerator and denominator, or n/a', () => {
    assert.equal(formatRatio(0.75, 3, 4), '0.75 (3/4)');
    assert.equal(formatRatio(1, 2, 2), '1.00 (2/2)');
    assert.equal(formatRatio(null, 0, 0), 'n/a (0/0)');
  });
});

describe('summaryRows', () => {
  it('has one row per verifier role with recall, precision on clean controls, pass^3 and readiness', () => {
    const rows = summaryRows(input());
    assert.equal(rows.length, 3);
    assert.match(rows[0], /^\| security \| 1\.00 \(1\/1\) \| 1\.00 \(1\/1\) \|/);
    // EN: The functional role has no expectation on the seeded fixture (recall n/a) and a false positive on the clean one.
    // RU: У функциональной роли нет ожиданий на фикстуре с дефектом (recall n/a) и есть ложное срабатывание на чистой.
    assert.match(rows[1], /^\| functional \| n\/a \(0\/0\) \| 0\.00 \(0\/1\) \|/);
    assert.match(rows[1], /\| no \|$/);
  });
});

describe('renderReport', () => {
  const text = renderReport(input());

  it('starts with the dated title', () => {
    assert.match(text, /^# Calibration report 2026-10-06\n/);
  });

  it('contains the summary table with the threshold columns', () => {
    assert.match(text, /\| Role \| Recall \(seeded\) \| Precision \(clean controls\) \| Finding precision \| pass\^3 \|/);
    for (const row of summaryRows(input())) assert.ok(text.includes(row), row);
  });

  it('lists every failed run with its reason', () => {
    assert.match(text, /## Failures/);
    assert.match(text, /\| functional \| sqli \| 1 \| error_max_turns \|/);
  });

  it('lists clean-control false positives for label review', () => {
    assert.match(text, /## Findings for label review/);
    assert.match(text, /\| clean \| functional \| 1 \| fp \|/);
  });

  it('lists debatable findings for label review with their label', () => {
    const debatable = { ...clean, id: 'arguable', incidental: [{ id: 'i1', label: 'debatable', categories: ['sql-injection'], location: { file: 'src/a.ts', line_start: 3, line_end: 3 } }] };
    const base = input();
    const run = { ...classifyRun({ fixture: debatable, role: 'edge-case', run: { status: 'ok', findings: [{ ...hit, severity: 'medium' }] } }), run: 1 };
    const out = renderReport({ ...base, runs: [...base.runs, run] });
    assert.match(out, /\| arguable \| edge-case \| 1 \| debatable \| medium \|/);
  });

  it('records refuter agreement, model versions and prompt file hashes', () => {
    assert.match(text, /## Refuter agreement/);
    assert.match(text, /1\.00 \(1\/1\)/);
    assert.match(text, /claude-opus-5-5/);
    assert.match(text, /2\.1\.290/);
    assert.match(text, new RegExp(`\\| \`.claude/agents/aidlc-security-verifier.md\` \\| \`${'a'.repeat(64)}\` \\|`));
  });

  it('appends the analysis notes verbatim', () => {
    assert.ok(text.includes('## Analysis\n\nFree text.\n'));
  });
});
