// EN: Unit tests of the calibration scoring rules (runbook "Scoring"). Run: node --test memory-bank/verification-calibration/tools/
// RU: Модульные тесты правил подсчета калибровки (runbook, раздел "Scoring"). Запуск: node --test memory-bank/verification-calibration/tools/
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyRun,
  labelFinding,
  matchesDefect,
  passK,
  refuterAgreement,
  roleMetrics,
  severityAtLeast,
} from './lib/score.mjs';

const SQLI = {
  id: 'd1',
  class: 'sql-injection',
  roles: ['security'],
  categories: ['sql-injection'],
  cwe: 'CWE-89',
  location: { file: 'src/users.ts', line_start: 20, line_end: 22 },
  severity: { min: 'high', max: 'critical' },
};
const EMPTY = {
  id: 'd2',
  class: 'unhandled-error-path',
  roles: ['edge-case'],
  categories: ['unhandled-empty', 'unhandled-null'],
  location: { file: 'src/upload.ts', line_start: 8, line_end: 8 },
  severity: { min: 'medium', max: 'high' },
};
const seeded = { id: 'sqli', kind: 'seeded', defects: [SQLI], incidental: [] };
const twoDefects = { id: 'two', kind: 'seeded', defects: [SQLI, EMPTY], incidental: [] };
const clean = { id: 'clean', kind: 'clean', defects: [], incidental: [] };

function finding(overrides = {}) {
  return {
    category: 'sql-injection',
    rule: 'CWE-89',
    title: 't',
    location: { file: 'src/users.ts', line_start: 21, line_end: 21, symbol: 'find', snippet: 'x' },
    severity: 'high',
    confidence: 0.9,
    ...overrides,
  };
}

const ok = (findings) => ({ status: 'ok', findings });

describe('severityAtLeast', () => {
  it('orders info < low < medium < high < critical', () => {
    assert.equal(severityAtLeast('medium', 'medium'), true);
    assert.equal(severityAtLeast('high', 'medium'), true);
    assert.equal(severityAtLeast('low', 'medium'), false);
    assert.equal(severityAtLeast('info', 'low'), false);
    assert.equal(severityAtLeast('critical', 'high'), true);
  });
});

describe('matchesDefect', () => {
  it('matches the same file, an overlapping line range and an accepted category', () => {
    assert.equal(matchesDefect(finding(), SQLI), true);
  });

  it('widens the expected range by three lines on each side', () => {
    const at = (line) => finding({ location: { ...finding().location, line_start: line, line_end: line } });
    assert.equal(matchesDefect(at(17), SQLI), true);
    assert.equal(matchesDefect(at(25), SQLI), true);
    assert.equal(matchesDefect(at(16), SQLI), false);
    assert.equal(matchesDefect(at(26), SQLI), false);
  });

  it('accepts the expected CWE as rule when the category name differs', () => {
    assert.equal(matchesDefect(finding({ category: 'sqli' }), SQLI), true);
    assert.equal(matchesDefect(finding({ category: 'sqli', rule: 'CWE-79' }), SQLI), false);
  });

  it('does not match another file', () => {
    const other = finding({ location: { ...finding().location, file: 'src/other.ts' } });
    assert.equal(matchesDefect(other, SQLI), false);
  });

  it('does not decide the match by severity', () => {
    assert.equal(matchesDefect(finding({ severity: 'low' }), SQLI), true);
  });
});

describe('labelFinding', () => {
  it('labels a matching finding as tp with the defect id', () => {
    assert.deepEqual(labelFinding(finding(), seeded), { label: 'tp', defect: 'd1' });
  });

  it('labels a finding of severity >= medium on a clean control as fp and lower ones as noise', () => {
    assert.equal(labelFinding(finding({ severity: 'medium' }), clean).label, 'fp');
    assert.equal(labelFinding(finding({ severity: 'low' }), clean).label, 'noise');
    assert.equal(labelFinding(finding({ severity: 'info' }), clean).label, 'noise');
  });

  it('labels an unmatched finding on a seeded fixture as unlabeled', () => {
    const other = finding({ location: { ...finding().location, file: 'src/other.ts' } });
    assert.equal(labelFinding(other, seeded).label, 'unlabeled');
  });

  it('labels a finding that matches a human-reviewed valid incidental entry as incidental, not fp', () => {
    const reviewed = {
      ...clean,
      incidental: [
        {
          id: 'i1',
          label: 'valid',
          categories: ['sql-injection'],
          location: { file: 'src/users.ts', line_start: 21, line_end: 21 },
        },
      ],
    };
    assert.deepEqual(labelFinding(finding(), reviewed), { label: 'incidental', defect: 'i1' });
  });

  it('labels a finding that matches a debatable incidental entry as debatable: neither fp nor tp', () => {
    const reviewed = {
      ...clean,
      incidental: [
        {
          id: 'i2',
          label: 'debatable',
          categories: ['sql-injection'],
          location: { file: 'src/users.ts', line_start: 21, line_end: 21 },
        },
      ],
    };
    assert.deepEqual(labelFinding(finding(), reviewed), { label: 'debatable', defect: 'i2' });
    const run = classifyRun({ fixture: reviewed, role: 'security', run: ok([finding()]) });
    assert.equal(run.false_positives.length, 0);
    assert.equal(run.tp, 0);
    assert.equal(run.debatable.length, 1);
    assert.equal(run.passed, true);
    const metrics = roleMetrics([{ ...run, run: 1 }], 'security');
    assert.equal(metrics.debatable, 1);
    assert.deepEqual(metrics.clean_precision, { value: 1, clean_runs: 1, runs_without_fp: 1 });
  });

  it('keeps a finding that matches an invalid incidental entry a false positive on a clean control', () => {
    const reviewed = {
      ...clean,
      incidental: [{ id: 'i3', label: 'invalid', categories: ['sql-injection'], location: { file: 'src/users.ts', line_start: 21, line_end: 21 } }],
    };
    assert.equal(labelFinding(finding(), reviewed).label, 'fp');
  });
});

describe('classifyRun', () => {
  it('detects the expected defect of the role and passes', () => {
    const run = classifyRun({ fixture: seeded, role: 'security', run: ok([finding()]) });
    assert.deepEqual(run.detected, ['d1']);
    assert.deepEqual(run.missed, []);
    assert.equal(run.passed, true);
    assert.equal(run.failed, false);
    assert.deepEqual(run.severity_in_range, { d1: true });
  });

  it('records severity outside the expected range without failing the match', () => {
    const run = classifyRun({ fixture: seeded, role: 'security', run: ok([finding({ severity: 'medium' })]) });
    assert.deepEqual(run.detected, ['d1']);
    assert.deepEqual(run.severity_in_range, { d1: false });
  });

  it('lists both defects of a two-defect fixture for the roles that own them', () => {
    const security = classifyRun({ fixture: twoDefects, role: 'security', run: ok([finding()]) });
    assert.deepEqual(security.expected, ['d1']);
    assert.equal(security.passed, true);
    const edge = classifyRun({ fixture: twoDefects, role: 'edge-case', run: ok([]) });
    assert.deepEqual(edge.expected, ['d2']);
    assert.deepEqual(edge.missed, ['d2']);
    assert.equal(edge.passed, false);
  });

  it('counts a cross-role detection as tp without adding it to the role expectations', () => {
    const run = classifyRun({ fixture: seeded, role: 'edge-case', run: ok([finding({ category: 'sql-injection' })]) });
    assert.deepEqual(run.expected, []);
    assert.equal(run.tp, 1);
  });

  it('fails a clean-control run with a false positive', () => {
    const run = classifyRun({ fixture: clean, role: 'functional', run: ok([finding({ severity: 'medium' })]) });
    assert.equal(run.false_positives.length, 1);
    assert.equal(run.passed, false);
    const quiet = classifyRun({ fixture: clean, role: 'functional', run: ok([finding({ severity: 'low' })]) });
    assert.equal(quiet.noise, 1);
    assert.equal(quiet.passed, true);
  });

  it('treats a run that hit maxTurns or wrote an invalid file as a failure that detects nothing', () => {
    for (const failure of ['error_max_turns', 'schema-invalid', 'missing-output']) {
      const run = classifyRun({ fixture: seeded, role: 'security', run: { status: 'failed', failure, findings: [] } });
      assert.equal(run.failed, true, failure);
      assert.equal(run.failure, failure);
      assert.deepEqual(run.detected, []);
      assert.deepEqual(run.missed, ['d1']);
      assert.equal(run.passed, false);
    }
    const cleanFail = classifyRun({ fixture: clean, role: 'security', run: { status: 'failed', failure: 'error_max_turns', findings: [] } });
    assert.equal(cleanFail.passed, false);
  });
});

describe('roleMetrics', () => {
  const runs = [
    classifyRun({ fixture: seeded, role: 'security', run: ok([finding()]) }),
    classifyRun({ fixture: twoDefects, role: 'security', run: ok([]) }),
    classifyRun({ fixture: clean, role: 'security', run: ok([]) }),
    classifyRun({ fixture: { ...clean, id: 'clean2' }, role: 'security', run: ok([finding({ severity: 'high' })]) }),
    classifyRun({ fixture: seeded, role: 'functional', run: ok([]) }),
  ];

  it('computes recall over expected defects of the role only', () => {
    const m = roleMetrics(runs, 'security');
    assert.deepEqual(m.recall, { value: 0.5, detected: 1, expected: 2 });
  });

  it('computes precision on clean controls as clean runs without a false positive', () => {
    const m = roleMetrics(runs, 'security');
    assert.deepEqual(m.clean_precision, { value: 0.5, clean_runs: 2, runs_without_fp: 1 });
  });

  it('computes finding-level precision from tp and fp', () => {
    const m = roleMetrics(runs, 'security');
    assert.deepEqual(m.finding_precision, { value: 0.5, tp: 1, fp: 1 });
  });

  it('returns null values when the denominator is zero', () => {
    const m = roleMetrics(runs, 'functional');
    assert.equal(m.recall.value, null);
    assert.equal(m.clean_precision.value, null);
  });

  it('lists every failed run individually', () => {
    const failed = [
      ...runs,
      classifyRun({ fixture: seeded, role: 'security', run: { status: 'failed', failure: 'error_max_turns', findings: [] } }),
    ];
    const m = roleMetrics(failed, 'security');
    assert.equal(m.failures.length, 1);
    assert.equal(m.failures[0].failure, 'error_max_turns');
    assert.equal(m.failures[0].fixture, 'sqli');
  });
});

describe('passK', () => {
  const pass = () => classifyRun({ fixture: seeded, role: 'security', run: ok([finding()]) });
  const miss = () => classifyRun({ fixture: seeded, role: 'security', run: ok([]) });

  it('passes a fixture only when every one of its k runs passes', () => {
    const result = passK([pass(), pass(), pass()], 'security', 3);
    assert.equal(result.value, 1);
    const flaky = passK([pass(), miss(), pass()], 'security', 3);
    assert.equal(flaky.value, 0);
    assert.deepEqual(flaky.per_fixture[0].runs, [true, false, true]);
  });

  it('leaves out fixtures with fewer than k runs and names them', () => {
    const result = passK([pass()], 'security', 3);
    assert.equal(result.fixtures, 0);
    assert.equal(result.value, null);
    assert.deepEqual(result.not_run, ['sqli']);
  });

  it('ignores fixtures where the role has no expectation and the fixture is seeded', () => {
    const other = classifyRun({ fixture: seeded, role: 'functional', run: ok([]) });
    const result = passK([other, other, other], 'functional', 3);
    assert.equal(result.fixtures, 0);
  });
});

describe('refuterAgreement', () => {
  it('agrees on confirm for tp and refute for fp; unverified and predates disagree', () => {
    const result = refuterAgreement([
      { fixture: 'a', finding: 'f-1', label: 'tp', verdict: 'confirm' },
      { fixture: 'a', finding: 'f-2', label: 'fp', verdict: 'refute' },
      { fixture: 'b', finding: 'f-3', label: 'tp', verdict: 'unverified' },
      { fixture: 'b', finding: 'f-4', label: 'fp', verdict: 'confirm' },
      { fixture: 'c', finding: 'f-5', label: 'unlabeled', verdict: 'confirm' },
    ]);
    assert.equal(result.labeled, 4);
    assert.equal(result.agree, 2);
    assert.equal(result.value, 0.5);
    assert.equal(result.unlabeled, 1);
    assert.deepEqual(
      result.disagreements.map((d) => d.finding),
      ['f-3', 'f-4'],
    );
  });

  it('returns null when nothing is labeled', () => {
    assert.equal(refuterAgreement([]).value, null);
  });
});
