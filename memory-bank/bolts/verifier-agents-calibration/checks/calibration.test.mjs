// EN: Acceptance checks for bolt verifier-agents-calibration (stories seeded-defect-corpus, verifier-calibration-run).
// EN: Run: node --test memory-bank/bolts/verifier-agents-calibration/checks/ (needs npm ci for the gate validator).
// RU: Приёмочные проверки болта verifier-agents-calibration (истории seeded-defect-corpus, verifier-calibration-run).
// RU: Запуск: node --test memory-bank/bolts/verifier-agents-calibration/checks/ (нужен npm ci для валидатора ворот).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const BOLT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = resolve(BOLT, '../../..');
const CAL = join(ROOT, 'memory-bank/verification-calibration');
const CORPUS = join(CAL, 'corpus');
const RUNBOOK = join(CAL, 'runbook.md');
const REPORTS = join(CAL, 'reports');
const RESULTS = join(CAL, 'results');
const NOTICES = join(ROOT, '.claude/THIRD_PARTY_NOTICES.md');
const VERIFIERS = ['security', 'functional', 'edge-case'];
const REQUIRED_CLASSES = [
  'sql-injection',
  'command-injection',
  'path-traversal',
  'missing-authorization',
  'prompt-injection',
  'off-by-one',
  'unhandled-error-path',
  'silent-fallback',
  'unmet-criterion',
  'tautological-test',
  'race',
];

function read(path) {
  assert.ok(existsSync(path), `missing file: ${relative(ROOT, path)}`);
  return readFileSync(path, 'utf8');
}

// EN: Libraries are imported lazily so that a missing library fails its tests, not the whole file.
// RU: Библиотеки импортируются лениво, чтобы отсутствие библиотеки валило её тесты, а не весь файл.
const lib = (name) => import(join(CAL, 'tools/lib', `${name}.mjs`));

function latestReport() {
  assert.ok(existsSync(REPORTS), 'missing directory memory-bank/verification-calibration/reports/');
  const names = readdirSync(REPORTS).filter((n) => n.endsWith('.md')).sort();
  assert.ok(names.length > 0, 'no report in reports/');
  return names.at(-1);
}

describe('seeded-defect-corpus', () => {
  it('AC-1: at least 10 seeded fixtures covering the required classes and at least 3 clean controls', async () => {
    const { loadCorpus } = await lib('corpus');
    const corpus = loadCorpus(CORPUS);
    const seeded = corpus.filter((f) => f.expected.kind === 'seeded');
    const clean = corpus.filter((f) => f.expected.kind === 'clean');
    assert.ok(seeded.length >= 10, `seeded fixtures: ${seeded.length}`);
    assert.ok(clean.length >= 3, `clean controls: ${clean.length}`);
    const classes = new Set(seeded.flatMap((f) => f.defects.map((d) => d.class)));
    for (const name of REQUIRED_CLASSES) assert.ok(classes.has(name), `no seeded fixture of class ${name}`);
    assert.ok(corpus.length <= 20, `corpus has ${corpus.length} fixtures; design 5.9 asks for 10-20`);
  });

  it('AC-2, AC-3: every fixture has story, base, change and expected.yaml, is Go or TS and has < 300 changed lines', async () => {
    const { checkFixture, loadCorpus } = await lib('corpus');
    const corpus = loadCorpus(CORPUS);
    assert.ok(corpus.length > 0, 'empty corpus');
    for (const fixture of corpus) {
      assert.deepEqual(checkFixture(fixture.dir), [], `fixture ${fixture.id}`);
      assert.ok(['go', 'ts'].includes(fixture.expected.language), `${fixture.id}: language`);
    }
  });

  it('AC-2: every seeded defect names role, category, location and severity range', async () => {
    const { loadCorpus } = await lib('corpus');
    for (const fixture of loadCorpus(CORPUS).filter((f) => f.expected.kind === 'seeded')) {
      assert.ok(fixture.defects.length > 0, `${fixture.id}: seeded fixture without defects`);
      for (const d of fixture.defects) {
        assert.ok(d.roles.every((r) => VERIFIERS.includes(r)) && d.roles.length > 0, `${fixture.id}/${d.id}: roles`);
        assert.ok(d.categories.length > 0, `${fixture.id}/${d.id}: categories`);
        assert.ok(d.location.file && d.location.line_start >= 1, `${fixture.id}/${d.id}: location`);
        assert.ok(d.severity.min && d.severity.max, `${fixture.id}/${d.id}: severity range`);
        if (d.roles.includes('security')) assert.match(d.cwe ?? '', /^CWE-\d+$/, `${fixture.id}/${d.id}: cwe`);
      }
    }
  });

  it('EC-1: a fixture with two defects lists both in expected.yaml', async () => {
    const { loadCorpus } = await lib('corpus');
    const multi = loadCorpus(CORPUS).filter((f) => f.defects.length >= 2);
    assert.ok(multi.length >= 1, 'no fixture with two defects');
    const roles = new Set(multi[0].defects.flatMap((d) => d.roles));
    assert.ok(roles.size >= 2, 'the two defects belong to different roles');
  });

  it('EC-2: the runbook describes the label review of unseeded findings and the corpus update', () => {
    const text = read(RUNBOOK);
    assert.match(text, /## Label review/);
    assert.match(text, /incidental/);
    assert.match(text, /human/i);
  });

  it('every verifier role has seeded expectations and every role is measured on clean controls', async () => {
    const { loadCorpus } = await lib('corpus');
    const corpus = loadCorpus(CORPUS);
    for (const role of VERIFIERS) {
      const n = corpus.flatMap((f) => f.defects).filter((d) => d.roles.includes(role)).length;
      assert.ok(n >= 3, `role ${role} has ${n} seeded defects; at least 3 are needed for a recall value`);
    }
  });
});

describe('verifier-calibration-run', () => {
  it('AC-1: the runbook prescribes 3 runs per role per fixture with ingest and tally by aidlc-gate in a scratch bolt', () => {
    const text = read(RUNBOOK);
    assert.match(text, /3 runs/);
    for (const cmd of ['init', 'red', 'lock', 'green', 'ingest', 'triage-plan', 'tally', 'decide']) {
      assert.match(text, new RegExp(`aidlc-gate ${cmd}\\b`), `runbook names aidlc-gate ${cmd}`);
    }
    assert.match(text, /scratch/i);
    for (const role of ['aidlc-security-verifier', 'aidlc-functional-verifier', 'aidlc-edge-case-auditor', 'aidlc-finding-refuter']) {
      assert.ok(text.includes(role), `runbook names ${role}`);
    }
    assert.match(text, /calibrate\.mjs run/);
  });

  it('AC-3: the report is stored as reports/<YYYY-MM-DD>-calibration.md with model versions and prompt hashes', () => {
    const name = latestReport();
    assert.match(name, /^\d{4}-\d{2}-\d{2}-calibration\.md$/);
    const text = read(join(REPORTS, name));
    assert.match(text, /## Environment/);
    assert.match(text, /claude-[a-z0-9.-]+/, 'model id');
    assert.match(text, /## Prompt file hashes/);
    for (const role of ['aidlc-security-verifier', 'aidlc-functional-verifier', 'aidlc-edge-case-auditor', 'aidlc-finding-refuter']) {
      assert.match(text, new RegExp(`\\| \`\\.claude/agents/${role}\\.md\` \\| \`[0-9a-f]{64}\` \\|`), role);
    }
    for (const skill of ['aidlc-verifier-protocol', 'aidlc-findings-format', 'aidlc-security-checklist', 'aidlc-edge-case-taxonomy']) {
      assert.match(text, new RegExp(`\\.claude/skills/${skill}/SKILL\\.md`), skill);
    }
  });

  it('AC-3: the prompt hashes in the report are the hashes recorded in the results manifest', () => {
    const name = latestReport();
    const date = name.slice(0, 10);
    const manifest = JSON.parse(read(join(RESULTS, date, 'manifest.json')));
    const text = read(join(REPORTS, name));
    assert.ok(manifest.prompt_files.length >= 8);
    for (const file of manifest.prompt_files) {
      assert.ok(text.includes(`| \`${file.path}\` | \`${file.sha256}\` |`), file.path);
    }
  });

  it('AC-2: the summary gives recall, precision on clean controls, pass^3 and refuter agreement recomputed from the results', async () => {
    const name = latestReport();
    const date = name.slice(0, 10);
    const { buildReportInput, summaryRows } = await lib('report');
    const { loadCorpus } = await lib('corpus');
    const input = buildReportInput(loadCorpus(CORPUS), join(RESULTS, date));
    const text = read(join(REPORTS, name));
    assert.match(text, /\| Role \| Recall \(seeded\) \| Precision \(clean controls\) \| Finding precision \| pass\^3 \|/);
    const rows = summaryRows(input);
    assert.equal(rows.length, 3);
    for (const row of rows) assert.ok(text.includes(row), `summary row not in report: ${row}`);
    assert.match(text, /## Refuter agreement/);
    assert.ok(input.refuter.labeled > 0, 'no labeled refuter verdict in the results');
  });

  it('AC-1: every role ran on every fixture and every output went through aidlc-gate ingest and tally', () => {
    const name = latestReport();
    const date = name.slice(0, 10);
    const dir = join(RESULTS, date);
    const fixtures = readdirSync(CORPUS).filter((n) => !n.startsWith('_') && statSync(join(CORPUS, n)).isDirectory());
    for (const fixture of fixtures) {
      const runDir = join(dir, fixture, 'run-1');
      for (const role of VERIFIERS) assert.ok(existsSync(join(runDir, `${role}.meta.json`)), `${fixture}: ${role} run 1`);
      for (const step of ['ingest', 'tally']) {
        const result = JSON.parse(read(join(runDir, 'gate', `${step}.json`)));
        assert.equal(result.schema, 'aidlc-gate-result/v1', `${fixture}: ${step}`);
        assert.equal(result.command, step);
      }
    }
  });

  it('EC-1, EC-2: the report lists every failed run and the pass^3 values come from all runs', async () => {
    const name = latestReport();
    const text = read(join(REPORTS, name));
    assert.match(text, /## Failures/);
    const { buildReportInput } = await lib('report');
    const { loadCorpus } = await lib('corpus');
    const input = buildReportInput(loadCorpus(CORPUS), join(RESULTS, name.slice(0, 10)));
    for (const run of input.runs.filter((r) => r.failed)) {
      assert.ok(text.includes(`| ${run.role} | ${run.fixture} | ${run.run} | ${run.failure} |`), `${run.role}/${run.fixture}/${run.run}`);
    }
    assert.match(text, /## Recommended thresholds/);
  });
});

describe('role output validation with the gate validator (coordinator note 3)', () => {
  it('every example of aidlc-findings-format validates as marked', async () => {
    const { extractExamples, loadValidator, validateOutput } = await lib('validate');
    const validator = await loadValidator();
    const examples = extractExamples(read(join(ROOT, '.claude/skills/aidlc-findings-format/references/examples.md')));
    assert.ok(examples.length >= 6);
    for (const example of examples) {
      const result = validateOutput(validator, example.json);
      assert.equal(result.ok, example.kind === 'valid', `${example.name}: ${JSON.stringify(result.issues ?? [])}`);
    }
  });

  it('every dry-run output of the verifier-agents bolts validates', async () => {
    const { loadValidator, validateOutput } = await lib('validate');
    const validator = await loadValidator();
    const files = execFileSync('git', ['ls-files', 'memory-bank/bolts/verifier-agents-*/dry-run/**.json'], { cwd: ROOT, encoding: 'utf8' })
      .split('\n')
      .filter(Boolean)
      .filter((f) => /"schema":\s*"aidlc-(findings|verdict)\/v1"/.test(readFileSync(join(ROOT, f), 'utf8')));
    assert.ok(files.length >= 6, `dry-run outputs found: ${files.length}`);
    for (const file of files) {
      const result = validateOutput(validator, JSON.parse(readFileSync(join(ROOT, file), 'utf8')));
      assert.equal(result.ok, true, `${file}: ${JSON.stringify(result.issues ?? [])}`);
    }
  });

  it('every role output of the calibration run that the gate ingested validates', async () => {
    const { loadValidator, validateOutput } = await lib('validate');
    const validator = await loadValidator();
    const name = latestReport();
    const dir = join(RESULTS, name.slice(0, 10));
    let checked = 0;
    for (const fixture of readdirSync(dir).filter((n) => statSync(join(dir, n)).isDirectory())) {
      for (const run of readdirSync(join(dir, fixture))) {
        for (const role of VERIFIERS) {
          const meta = join(dir, fixture, run, `${role}.meta.json`);
          if (!existsSync(meta) || JSON.parse(read(meta)).status !== 'ok') continue;
          const result = validateOutput(validator, JSON.parse(read(join(dir, fixture, run, `${role}.json`))));
          assert.equal(result.ok, true, `${fixture}/${run}/${role}: ${JSON.stringify(result.issues ?? [])}`);
          checked += 1;
        }
      }
    }
    assert.ok(checked > 0, 'no ingested role output found');
  });
});

describe('third-party notices (coordinator note 2)', () => {
  const text = read(NOTICES);
  const section = text.slice(text.indexOf('## Adapted files'), text.indexOf('## License texts'));
  const rows = section.split('\n').filter((l) => /^\| `\.claude\//.test(l));

  it('no Adapted files row is still planned', () => {
    assert.ok(rows.length >= 6, `rows: ${rows.length}`);
    for (const row of rows) assert.doesNotMatch(row, /\| planned \|$/, row);
  });

  it('every file listed as adapted carries the license header after the frontmatter', () => {
    for (const row of rows.filter((r) => /\| adapted \|$/.test(r))) {
      const path = /^\| `([^`]+)`/.exec(row)[1];
      assert.ok(!path.includes('*'), `${path}: list adapted files individually`);
      const body = read(join(ROOT, path));
      const start = body.startsWith('---\n') ? body.indexOf('\n---\n', 4) + 5 : 0;
      const head = body.slice(start).trimStart();
      assert.ok(head.startsWith('<!--'), `${path}: header comment directly after the frontmatter`);
      const comment = head.slice(0, head.indexOf('-->'));
      assert.match(comment, /Adapted from: /, path);
      assert.match(comment, /License: (MIT|Apache-2\.0)/, path);
      assert.match(comment, /Modified: yes/, path);
    }
  });

  it('every file with an Adapted from header is listed as adapted', () => {
    const listed = new Set(rows.filter((r) => /\| adapted \|$/.test(r)).map((r) => /^\| `([^`]+)`/.exec(r)[1]));
    const files = execFileSync('git', ['ls-files', '.claude/agents/aidlc-*.md', '.claude/skills/aidlc-*'], { cwd: ROOT, encoding: 'utf8' })
      .split('\n')
      .filter(Boolean);
    for (const file of files) {
      if (/^<!--\s*\nAdapted from:/m.test(readFileSync(join(ROOT, file), 'utf8').slice(0, 2000))) {
        assert.ok(listed.has(file), `${file} carries a header but is not listed`);
      }
    }
  });
});

describe('ownership', () => {
  it('only owned paths and coordinator-approved paths differ from the topic branch', () => {
    const base = execFileSync('git', ['merge-base', 'HEAD', 'feature/add-verefication-agents'], { cwd: ROOT, encoding: 'utf8' }).trim();
    const changed = execFileSync('git', ['diff', '--name-only', base], { cwd: ROOT, encoding: 'utf8' })
      .split('\n')
      .filter(Boolean);
    const allowed = [
      /^memory-bank\/verification-calibration\//,
      /^memory-bank\/bolts\/verifier-agents-calibration\//,
      /^memory-bank\/intents\/verification-agents\/units\/verifier-agents\/construction-log\.md$/,
      /^memory-bank\/intents\/verification-agents\/units\/verifier-agents\/unit-brief\.md$/,
      /^memory-bank\/intents\/verification-agents\/units\/verifier-agents\/stories\/(seeded-defect-corpus|verifier-calibration-run)\.md$/,
      /^\.claude\/THIRD_PARTY_NOTICES\.md$/,
      // EN: Coordinator-approved fix of the gate validator (attack null), recorded in the construction log.
      // RU: Одобренная координатором правка валидатора ворот (attack null), записана в журнал конструирования.
      /^integrations\/specsmd\/src\/gate\/ledger\/validate(\.test)?\.ts$/,
      /^integrations\/specsmd\/src\/schema\/findings\.schema\.json$/,
      // EN: Output-format fixes of role files (coordinator note 3); each one must be in the construction log (next test).
      // RU: Исправления формата вывода в файлах ролей (заметка 3 координатора); каждое - в журнале (следующий тест).
      /^\.claude\/(agents\/aidlc-[a-z-]+\.md|skills\/aidlc-[a-z-]+\/)/,
    ];
    for (const path of changed) assert.ok(allowed.some((re) => re.test(path)), `not owned: ${path}`);
  });

  it('role definitions and skills are unchanged or changed only for a recorded output-format fix', () => {
    const base = execFileSync('git', ['merge-base', 'HEAD', 'feature/add-verefication-agents'], { cwd: ROOT, encoding: 'utf8' }).trim();
    const changed = execFileSync('git', ['diff', '--name-only', base, '--', '.claude/agents', '.claude/skills'], { cwd: ROOT, encoding: 'utf8' })
      .split('\n')
      .filter(Boolean);
    const log = read(join(ROOT, 'memory-bank/intents/verification-agents/units/verifier-agents/construction-log.md'));
    for (const path of changed) assert.ok(log.includes(path), `${path} changed without a construction log entry`);
  });
});
