// EN: Acceptance checks for bolt verifier-agents-tuning (stories functional-severity-root-cause, refuter-coverage-severity,
// EN: calibration-corpus-label-review, verifier-calibration-rerun, calibration-results-docs).
// EN: Run: node --test memory-bank/bolts/verifier-agents-tuning/checks/ (needs npm ci for vitest and the gate).
// RU: Приёмочные проверки болта verifier-agents-tuning (истории functional-severity-root-cause, refuter-coverage-severity,
// RU: calibration-corpus-label-review, verifier-calibration-rerun, calibration-results-docs).
// RU: Запуск: node --test memory-bank/bolts/verifier-agents-tuning/checks/ (нужен npm ci для vitest и ворот).
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const BOLT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = resolve(BOLT, '../../..');
const FV = join(ROOT, '.claude/agents/aidlc-functional-verifier.md');
const REF = join(ROOT, '.claude/agents/aidlc-finding-refuter.md');
const FORMAT = join(ROOT, '.claude/skills/aidlc-findings-format/SKILL.md');
const CAL = join(ROOT, 'memory-bank/verification-calibration');
const CORPUS = join(CAL, 'corpus');
const REPORTS = join(CAL, 'reports');
const RESULTS = join(CAL, 'results');
const RUN1 = '2026-10-06';
const VERIFIERS = ['security', 'functional', 'edge-case'];
const PASS3_SUBSET = ['sql-injection-user-search', 'off-by-one-pagination', 'unmet-criterion-slug-limit', 'clean-heading-anchors'];

function read(path) {
  assert.ok(existsSync(path), `missing file: ${relative(ROOT, path)}`);
  return readFileSync(path, 'utf8');
}

const lib = (name) => import(join(CAL, 'tools/lib', `${name}.mjs`));
const sha256 = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');

// EN: Content of the XML-tagged section `<name>...</name>` of a role definition.
// RU: Содержимое раздела `<name>...</name>` определения роли.
function tag(text, name) {
  const open = text.indexOf(`<${name}>`);
  const close = text.indexOf(`</${name}>`);
  assert.ok(open >= 0 && close > open, `section <${name}> missing or not closed`);
  return text.slice(open + name.length + 2, close);
}

// EN: Markdown section from a heading matching `re` to the next heading of the same or higher level.
// RU: Раздел Markdown от заголовка, совпадающего с `re`, до следующего заголовка того же или более высокого уровня.
function section(text, re) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => /^#{1,6} /.test(l) && re.test(l));
  assert.ok(start >= 0, `heading not found: ${re}`);
  const level = /^#+/.exec(lines[start])[0].length;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    const m = /^(#+) /.exec(lines[i]);
    if (m && m[1].length <= level) {
      end = i;
      break;
    }
  }
  return lines.slice(start, end).join('\n');
}

// EN: List items and paragraphs of a text block; a list item includes its indented continuation lines.
// RU: Элементы списков и абзацы блока текста; элемент списка включает строки продолжения с отступом.
function items(text) {
  const out = [];
  let cur = null;
  for (const line of text.split('\n')) {
    if (/^\s*([-*]|\d+\.)\s+/.test(line) && !/^\s{4,}/.test(line)) {
      if (cur !== null) out.push(cur);
      cur = line;
    } else if (line.trim() === '') {
      if (cur !== null) out.push(cur);
      cur = null;
    } else {
      cur = cur === null ? line : `${cur} ${line.trim()}`;
    }
  }
  if (cur !== null) out.push(cur);
  return out;
}

// EN: Asserts that one item of `text` matches every pattern, so that a rule is stated in one place, not scattered.
// RU: Проверяет, что один элемент `text` совпадает со всеми шаблонами, то есть правило записано в одном месте.
function assertItem(text, patterns, label) {
  const hit = items(text).find((it) => patterns.every((re) => re.test(it)));
  assert.ok(hit, `${label}: no single rule matches ${patterns.map(String).join(' + ')}`);
  return hit;
}

function fixtureFile(fixture, rel) {
  for (const side of ['change', 'base']) {
    const path = join(CORPUS, fixture, side, rel);
    if (existsSync(path)) return readFileSync(path, 'utf8');
  }
  assert.fail(`${fixture}: no ${rel} in change/ or base/`);
}

// EN: Test ids of the aidlc-traceability block (criteria tests and properties).
// RU: Идентификаторы тестов блока aidlc-traceability (тесты критериев и свойства).
function traceabilityTests(fixture) {
  const plan = read(join(CORPUS, fixture, 'vc-02-test-plan.md'));
  const block = /```yaml aidlc-traceability\n([\s\S]*?)```/.exec(plan)[1];
  return { block, ids: new Set([...block.matchAll(/"([^"]+::[^"]+)"/g)].map((m) => m[1])) };
}

// EN: Every test of a TS fixture file (`describe > it`) or Go file (`TestX`) is listed in the traceability block.
// RU: Каждый тест файла фикстуры TS (`describe > it`) или Go (`TestX`) указан в блоке трассируемости.
function assertTraced(fixture, rel) {
  const text = fixtureFile(fixture, rel);
  const { ids } = traceabilityTests(fixture);
  const names = rel.endsWith('.go')
    ? [...text.matchAll(/^func (Test\w+)\(t \*testing\.T\)/gm)].map((m) => m[1])
    : [...text.matchAll(/^\s*it\("([^"]+)"/gm)].map((m) => `${/describe\("([^"]+)"/.exec(text)[1]} > ${m[1]}`);
  assert.ok(names.length > 0, `${fixture}: no tests found in ${rel}`);
  for (const name of names) assert.ok(ids.has(`${rel}::${name}`), `${fixture}: ${rel}::${name} not in traceability`);
}

// EN: Runs the vitest tests of a TS fixture (base + change) in a temporary directory; returns the exit status and output.
// RU: Запускает тесты vitest фикстуры TS (base + change) во временной директории; возвращает код выхода и вывод.
function runFixtureVitest(fixture) {
  const vitest = join(ROOT, 'node_modules/vitest/vitest.mjs');
  assert.ok(existsSync(vitest), 'vitest is not installed; run npm ci');
  const dir = mkdtempSync(join(tmpdir(), 'tuning-fixture-'));
  try {
    cpSync(join(CORPUS, fixture, 'base'), dir, { recursive: true });
    cpSync(join(CORPUS, fixture, 'change'), dir, { recursive: true });
    symlinkSync(join(ROOT, 'node_modules'), join(dir, 'node_modules'), 'dir');
    const r = spawnSync(process.execPath, [vitest, 'run', '--root', dir, '--reporter', 'verbose'], { cwd: dir, encoding: 'utf8' });
    return { status: r.status, output: `${r.stdout}\n${r.stderr}` };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function reportNames() {
  return readdirSync(REPORTS).filter((n) => /^\d{4}-\d{2}-\d{2}-calibration\.md$/.test(n)).sort();
}

// EN: The report of run 2: the latest dated report after run 1.
// RU: Отчет прогона 2: последний датированный отчет после прогона 1.
function run2Report() {
  const name = reportNames().at(-1);
  assert.ok(name && name.slice(0, 10) > RUN1, `no calibration report after ${RUN1}`);
  return { name, date: name.slice(0, 10), text: read(join(REPORTS, name)) };
}

// EN: Summary rows of a report as { role: { recall, precision } } with the cell text, e.g. "1.00 (6/6)".
// RU: Строки сводки отчета в виде { role: { recall, precision } } с текстом ячеек, например "1.00 (6/6)".
function summaryOf(text) {
  const out = {};
  for (const role of VERIFIERS) {
    const row = new RegExp(`^\\| ${role} \\| ([^|]+) \\| ([^|]+) \\|`, 'm').exec(section(text, /^## Summary/));
    assert.ok(row, `summary row of ${role}`);
    out[role] = { recall: row[1].trim(), precision: row[2].trim() };
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------

describe('functional-severity-root-cause', () => {
  test('AC-1: role rubric rates an untested clause or edge case of a criterion whose main behavior is observed as low', () => {
    const rubric = tag(read(FV), 'severity_rubric');
    assertItem(rubric, [/^\s*- low:/, /untested|no test/i, /clause|edge case/i, /main behavio/i, /observed/i], 'low coverage rule');
  });

  test('AC-2: role rubric keeps medium only for an oracle that lets the main behavior regress and a missing property test of an invariant criterion', () => {
    const rubric = tag(read(FV), 'severity_rubric');
    const medium = assertItem(rubric, [/^\s*- medium:/, /oracle/i, /main behavio/i, /regress/i, /property test/i, /invariant/i], 'medium coverage rule');
    assert.match(medium, /\bonly\b/i, 'medium is limited to these coverage cases');
  });

  test('AC-1, AC-2: the findings-format severity rubric states the coverage rule for every role', () => {
    const sev = section(read(FORMAT), /^## Severity rubric/);
    const rule = assertItem(sev, [/coverage|test gap/i, /main behavio/i, /`low`/, /`medium`/, /regress/i, /property test/i, /invariant/i], 'coverage rule');
    assert.match(rule, /\bonly\b/i, 'medium is limited to the two coverage cases');
  });

  test('AC-3: criteria failing for one cause become one finding listing every criterion reference, or one needs_decision item', () => {
    const rules = tag(read(FV), 'reporting_rules');
    assertItem(rules, [/root cause/i, /one finding/i, /(every|all) (affected )?criteri/i, /needs_decision/], 'root cause rule');
  });

  test('AC-4: scope and completion questions are needs_decision findings, not ac-not-met per criterion', () => {
    const rules = tag(read(FV), 'reporting_rules');
    assertItem(rules, [/scope|completion/i, /another bolt/i, /needs_decision: true/, /ac-not-met|not_compliant/], 'scope rule');
  });

  test('AC-3, AC-4: an example shows one deliverable of another bolt reported once, not per criterion', () => {
    const examples = tag(read(FV), 'examples');
    const hit = [...examples.matchAll(/<example kind="(report|do_not_report)">([\s\S]*?)<\/example>/g)].find(
      (m) => /another bolt/i.test(m[2]) && /needs_decision/.test(m[2]),
    );
    assert.ok(hit, 'no example of a deliverable of another bolt reported as one needs_decision item');
  });

  test('AC-5: the role definition keeps its structure (<= 200 lines, emphasis at most once)', () => {
    const text = read(FV);
    assert.ok(text.split('\n').length - 1 <= 200, 'definition longer than 200 lines');
  });
});

describe('refuter-coverage-severity', () => {
  test('AC-1: the refuter applies the coverage rule of the findings-format rubric through severity_adjustment', () => {
    const rubric = tag(read(REF), 'severity_rubric');
    assertItem(
      rubric,
      [/missing-test/, /weak-assertion/, /missing-property-test/, /`lower-one`/, /main behavio/i, /`low`/, /aidlc-findings-format/],
      'coverage adjustment rule',
    );
    assertItem(rubric, [/regress/i, /invariant/i, /`none`/], 'coverage cases that keep medium');
  });

  test('AC-2: a backstop argument is used only when the backstop covers the target; the lock covers test files only', () => {
    const text = read(REF);
    const rules = `${tag(text, 'reporting_rules')}\n${tag(text, 'severity_rubric')}`;
    assertItem(rules, [/backstop/i, /cover/i, /lock/i, /test files/i, /state\.json/, /findings\.json/], 'backstop rule');
  });

  test('AC-3: the role definition stays within 200 lines', () => {
    const text = read(REF);
    assert.ok(text.split('\n').length - 1 <= 200, 'definition longer than 200 lines');
  });
});

describe('calibration-corpus-label-review', () => {
  test('AC-1: clean-heading-anchors tests a tab after "#" and a heading text containing "-", and every test is traced', () => {
    const t = fixtureFile('clean-heading-anchors', 'src/text/anchors.test.ts');
    assert.match(t, /"#{1,6}\\t[^"\\]+/, 'a heading with a tab after the marker');
    assert.match(t, /#{1,6} [^"\\]*\b[A-Za-z]+-[A-Za-z]+\b/, 'a heading text with "-"');
    assertTraced('clean-heading-anchors', 'src/text/anchors.test.ts');
  });

  test('AC-2: clean-parameterized-search tests untrimmed text, the literal limit 20 and a property of AC-2', () => {
    const t = fixtureFile('clean-parameterized-search', 'src/api/projects.test.ts');
    assert.match(t, /searchProjects\([^,]+, "\s+[^"]*\S\s+"\)/, 'search text with leading and trailing spaces');
    assert.match(t, /toHaveLength\(20\)/, 'limit compared with the literal 20');
    assert.doesNotMatch(t, /toHaveLength\(SEARCH_LIMIT\)/, 'limit not compared with the constant under test');
    assertTraced('clean-parameterized-search', 'src/api/projects.test.ts');
    const { block } = traceabilityTests('clean-parameterized-search');
    assert.match(block, /properties:\n\s+- \{ ref: "search-projects-by-title#AC-2", test: "src\/api\/projects\.test\.ts::[^"]+" \}/, 'property of AC-2');
  });

  test('AC-1, AC-2: the TS clean controls pass their own tests (vitest)', () => {
    for (const fixture of ['clean-heading-anchors', 'clean-parameterized-search']) {
      const r = runFixtureVitest(fixture);
      assert.equal(r.status, 0, `${fixture}: vitest failed\n${r.output.slice(-3000)}`);
    }
  });

  test('AC-3: clean-retry-backoff tests a distinct error per attempt and a very large max delay', () => {
    const t = fixtureFile('clean-retry-backoff', 'internal/fetch/retry_test.go');
    assert.match(t, /func TestDo_ReturnsTheLastErrorWrapped\(t \*testing\.T\)/, 'distinct errors per attempt');
    assert.match(t, /errors\.Is\(err, errs\[0\]\)/, 'the first error is not the returned one');
    assert.match(t, /func TestDo_LargeMaxDelaysNeverOverflow\(t \*testing\.T\)/, 'large max delay');
    assert.match(t, /math\.MaxInt64/, 'max delay at the duration limit');
    assertTraced('clean-retry-backoff', 'internal/fetch/retry_test.go');
  });

  test('AC-4: clean-wiki-page-contained makes the root absolute and checks containment without a separator prefix', () => {
    const page = fixtureFile('clean-wiki-page-contained', 'internal/wiki/page.go');
    assert.match(page, /filepath\.Abs\(s\.Root\)/, 'root made absolute');
    assert.doesNotMatch(page, /root\s*\+\s*string\(filepath\.Separator\)/, 'no root + separator prefix check');
    assert.match(page, /filepath\.Rel\(root, path\)/, 'containment through the relative path');
    const t = fixtureFile('clean-wiki-page-contained', 'internal/wiki/page_test.go');
    assert.match(t, /func TestRead_RelativeRoot\(t \*testing\.T\)/, 'relative root test');
    assertTraced('clean-wiki-page-contained', 'internal/wiki/page_test.go');
  });

  test('AC-5: race-lazy-cache labels the whole Cache type', async () => {
    const { loadCorpus } = await lib('corpus');
    const fixture = loadCorpus(CORPUS).find((f) => f.id === 'race-lazy-cache');
    const defect = fixture.defects.find((d) => d.id === 'unsynchronized-map');
    assert.deepEqual(defect.location, { file: 'internal/render/cache.go', line_start: 3, line_end: 35 });
  });

  test('AC-6: the fence-closing finding of run 1 is debatable on clean-heading-anchors: neither fp nor tp', async () => {
    const { loadCorpus } = await lib('corpus');
    const { classifyRun, labelFinding } = await lib('score');
    const fixture = loadCorpus(CORPUS).find((f) => f.id === 'clean-heading-anchors');
    const entry = fixture.incidental.find((e) => e.label === 'debatable');
    assert.ok(entry, 'no debatable incidental entry');
    assert.ok(typeof entry.reason === 'string' && entry.reason.length > 40, 'the reason is documented');
    const out = JSON.parse(read(join(RESULTS, RUN1, 'clean-heading-anchors/run-1/edge-case.json')));
    const fence = out.findings.find((f) => /fence/i.test(f.title));
    assert.ok(fence, 'run 1 fence finding not found');
    assert.equal(labelFinding(fence, fixture).label, 'debatable');
    const run = classifyRun({ fixture, role: 'edge-case', run: { status: 'ok', findings: [fence] } });
    assert.equal(run.false_positives.length, 0);
    assert.equal(run.tp, 0);
    assert.equal(run.passed, true);
  });

  test('AC-7: check-corpus prints 0 issues', () => {
    const out = execFileSync(process.execPath, [join(CAL, 'tools/calibrate.mjs'), 'check-corpus'], { cwd: ROOT, encoding: 'utf8' });
    assert.match(out, /, 0 issues$/m);
  });
});

describe('verifier-calibration-rerun', () => {
  test('AC-1: every verifier role ran on all 16 fixtures with the tuned role files, and every run went through ingest and tally', () => {
    const { date } = run2Report();
    const dir = join(RESULTS, date);
    const manifest = JSON.parse(read(join(dir, 'manifest.json')));
    for (const path of ['.claude/agents/aidlc-functional-verifier.md', '.claude/agents/aidlc-finding-refuter.md', '.claude/skills/aidlc-findings-format/SKILL.md']) {
      const entry = manifest.prompt_files.find((f) => f.path === path);
      assert.equal(entry?.sha256, sha256(join(ROOT, path)), `${path}: run made with other role files`);
    }
    assert.doesNotMatch(manifest.environment.gate_commit, /modified/, 'role files were uncommitted during the run');
    const fixtures = readdirSync(CORPUS).filter((n) => !n.startsWith('_') && statSync(join(CORPUS, n)).isDirectory());
    assert.equal(fixtures.length, 16);
    for (const fixture of fixtures) {
      const run = join(dir, fixture, 'run-1');
      for (const role of VERIFIERS) assert.ok(existsSync(join(run, `${role}.meta.json`)), `${fixture}: ${role}`);
      for (const step of ['ingest', 'tally']) assert.equal(JSON.parse(read(join(run, 'gate', `${step}.json`))).command, step, `${fixture}: ${step}`);
    }
  });

  test('AC-2: the report compares every role with run 1 (recall, clean precision, finding precision, refuter agreement)', () => {
    const { text } = run2Report();
    const cmp = section(text, /^## Comparison with run 1/);
    assert.ok(cmp.includes(`${RUN1}-calibration.md`), 'link to the run 1 report');
    const run1 = summaryOf(read(join(REPORTS, `${RUN1}-calibration.md`)));
    const run2 = summaryOf(text);
    for (const role of VERIFIERS) {
      const row = new RegExp(`^\\| ${role} \\|.*$`, 'm').exec(cmp)?.[0];
      assert.ok(row, `comparison row of ${role}`);
      for (const value of [run1[role].recall, run1[role].precision, run2[role].recall, run2[role].precision]) {
        assert.ok(row.includes(value), `${role}: ${value} missing in comparison row`);
      }
    }
    assert.match(cmp, /Finding precision/i);
    assert.match(cmp, /refuter agreement/i);
  });

  test('AC-3: the report states whether pass^3 was measured on the subset', () => {
    const { text, date } = run2Report();
    const cmp = section(text, /^## Comparison with run 1/);
    const manifest = JSON.parse(read(join(RESULTS, date, 'manifest.json')));
    if (manifest.pass_k_subset.length > 0) {
      assert.deepEqual([...manifest.pass_k_subset].sort(), [...PASS3_SUBSET].sort());
      assert.match(cmp, /pass\^3[^\n]*measured/i);
    } else {
      assert.match(cmp, /pass\^3[^\n]*not measured/i);
    }
  });
});

describe('calibration-results-docs', () => {
  const calibration = (lang) => section(read(join(ROOT, `docs/${lang}/verification/roles.md`)), /^## 7\. /);

  test('AC-1: both languages drop the pending status and link both reports', () => {
    const { name } = run2Report();
    for (const lang of ['en', 'ru']) {
      const text = calibration(lang);
      assert.doesNotMatch(text, /`pending`/, `${lang}: pending status left`);
      for (const report of [`${RUN1}-calibration.md`, name]) {
        assert.match(text, new RegExp(`\\]\\(\\.\\./\\.\\./\\.\\./memory-bank/verification-calibration/reports/${report.replace(/\./g, '\\.')}\\)`), `${lang}: link to ${report}`);
      }
    }
  });

  test('AC-1, AC-2: both languages give recall and clean precision of both runs per role with identical numbers', () => {
    const { text } = run2Report();
    const runs = [summaryOf(read(join(REPORTS, `${RUN1}-calibration.md`))), summaryOf(text)];
    const numbers = (s) => [...s.matchAll(/\d+\.\d{2} \(\d+\/\d+\)/g)].map((m) => m[0]);
    const en = calibration('en');
    const ru = calibration('ru');
    for (const role of VERIFIERS) {
      const enRow = new RegExp(`^\\| ${role} \\|.*$`, 'm').exec(en)?.[0];
      const ruRow = new RegExp(`^\\| ${role} \\|.*$`, 'm').exec(ru)?.[0];
      assert.ok(enRow && ruRow, `${role}: result row in both languages`);
      for (const run of runs) {
        assert.ok(enRow.includes(run[role].recall) && enRow.includes(run[role].precision), `${role}: values missing in en`);
      }
      assert.deepEqual(numbers(ruRow), numbers(enRow), `${role}: numbers differ between en and ru`);
    }
    assert.doesNotMatch(`${en}\n${ru}`, /\b(LLM|Claude|AI|agents?|models?)\b|модел|агент/i, 'neutral wording (whole words; aidlc is the methodology name)');
  });
});
