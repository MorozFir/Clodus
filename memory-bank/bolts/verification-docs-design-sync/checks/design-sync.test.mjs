// EN: Acceptance checks for bolt verification-docs-design-sync (stories design-construction-sync, intent-status-closure,
// EN: inception-construction-closure). Run: node --test memory-bank/bolts/verification-docs-design-sync/checks/
// EN: (needs npm ci: the status scripts require fs-extra and js-yaml).
// RU: Приёмочные проверки болта verification-docs-design-sync (истории design-construction-sync, intent-status-closure,
// RU: inception-construction-closure). Запуск: node --test memory-bank/bolts/verification-docs-design-sync/checks/
// RU: (нужен npm ci: скриптам статусов нужны fs-extra и js-yaml).
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const BOLT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = resolve(BOLT_DIR, '../../..');
const BOLT = 'verification-docs-design-sync';
const INTENT = join(ROOT, 'memory-bank/intents/verification-agents');
const DESIGN_PATH = 'memory-bank/intents/verification-agents/design.md';
const DESIGN = join(ROOT, DESIGN_PATH);
const LOG = join(INTENT, 'inception-log.md');
const BOLTS = join(ROOT, 'memory-bank/bolts');

function read(path) {
  assert.ok(existsSync(path), `missing file: ${relative(ROOT, path)}`);
  return readFileSync(path, 'utf8');
}

function git(...args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' });
}

// EN: Commit before the bolt was appended: the baseline of the design and of the ownership check.
// RU: Коммит до добавления болта: база для дизайна и для проверки владения.
function baseCommit() {
  const added = git('log', '--format=%H', '--diff-filter=A', '--', `memory-bank/bolts/${BOLT}/bolt.md`).trim().split('\n').pop();
  assert.ok(added, 'commit that added the bolt not found');
  return git('rev-parse', `${added}^`).trim();
}

// EN: Markdown section from a heading matching `re` to the next heading of the same or higher level.
// RU: Раздел Markdown от заголовка, совпадающего с `re`, до следующего заголовка того же или более высокого уровня.
function section(text, re) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => /^#{1,6} /.test(l) && re.test(l));
  assert.ok(start >= 0, `section ${re} not found`);
  const level = /^(#+)/.exec(lines[start])[1].length;
  const out = [lines[start]];
  for (const line of lines.slice(start + 1)) {
    const m = /^(#+) /.exec(line);
    if (m && m[1].length <= level) break;
    out.push(line);
  }
  return out.join('\n');
}

function frontmatter(text) {
  const m = /^---\n([\s\S]*?)\n---/.exec(text);
  assert.ok(m, 'frontmatter missing');
  return m[1];
}

function fmField(text, key) {
  const m = new RegExp(`^${key}:\\s*(.*)$`, 'm').exec(frontmatter(text));
  return m ? m[1].trim().replace(/^["']|["']$/g, '') : undefined;
}

function jsonBlock(sec) {
  const m = /```json\n([\s\S]*?)\n```/.exec(sec);
  assert.ok(m, 'json block missing');
  return m[1];
}

function boltIds() {
  return readdirSync(BOLTS).filter((d) => existsSync(join(BOLTS, d, 'bolt.md')));
}

function intentBolts() {
  return boltIds().filter((id) => fmField(read(join(BOLTS, id, 'bolt.md')), 'intent') === 'verification-agents');
}

function stories() {
  const out = [];
  for (const unit of readdirSync(join(INTENT, 'units'))) {
    const dir = join(INTENT, 'units', unit, 'stories');
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.md'))) out.push({ unit, slug: f.replace(/\.md$/, ''), path: join(dir, f) });
  }
  return out;
}

const stripAnsi = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');
const NOTE = /Changed in construction \(`([a-z0-9-]+)`/g;

// EN: Each changed design section must carry a note that names an existing bolt.
// RU: Каждый измененный раздел дизайна должен содержать пометку с именем существующего болта.
function assertNote(sec, label) {
  const ids = [...sec.matchAll(NOTE)].map((m) => m[1]);
  assert.ok(ids.length > 0, `${label}: no "Changed in construction (\`<bolt>\`" note`);
  const known = new Set(boltIds());
  for (const id of ids) assert.ok(known.has(id), `${label}: note names unknown bolt ${id}`);
}

describe('design-construction-sync', () => {
  const design = () => read(DESIGN);
  const sec = (re) => section(design(), re);

  test('AC-1: the 10 items of design-deviations.md are stated in the sections they name', () => {
    const s43 = sec(/^### 4\.3 /);
    assert.match(s43, /`aidlc-hook` is the second writer of `state\.json`/);
    assert.match(s43, /`decide`[^.]*sets[^.]*`extending-tests`/, '4.3: decide sets extending-tests');
    const s64 = sec(/^### 6\.4 /);
    assert.match(s64, /verification\/\.lock/, '6.4: hook writes under the lock');
    assert.match(s64, /4\.3/, '6.4: refers to the accepted deviation of 4.3');
    const s414 = sec(/^### 4\.14 /);
    assert.match(s414, /whole work tree/, '4.14: reviewed tree of the whole work tree');
    assert.match(s414, /`gate_advisory`/, '4.14: surviving mutants under gate_advisory');
    const s48 = sec(/^### 4\.8 /);
    for (const t of ['`W(r)`', '`RR(r)`', '`repro-required`']) assert.ok(s48.includes(t), `4.8: ${t}`);
    assert.match(sec(/^### 4\.7 /), /`decide`[^.]*sets[^.]*`extending-tests`/, '4.7: decide sets extending-tests');
    assert.match(sec(/^### 7\.2 /), /`decide`[^.]*sets[^.]*`extending-tests`/, '7.2: decide sets extending-tests');
    const s71 = sec(/^### 7\.1 /);
    for (const t of ['--reinit', '--failed-role', '--force-critical', '--role refuter']) assert.ok(s71.includes(t), `7.1: ${t}`);
    const s63 = sec(/^### 6\.3 /);
    for (const t of ['`git clean`', '`find -delete`', '`xargs rm`']) assert.ok(s63.includes(t), `6.3: ${t}`);
    assert.match(s63, /every phase/, '6.3: tree-wide commands in every phase');
    assert.match(sec(/^### 6\.5 /), /every write tool/, '6.5: internal error denies every write tool call');
    const s415 = sec(/^### 4\.15 /);
    for (const t of ['`assertion_patterns`', '`skip_patterns`', '`mutation_format`']) assert.ok(s415.includes(t), `4.15: ${t}`);
    assert.match(s415, /shorthand/i, '4.15: flat override shorthands');
    const s59 = sec(/^### 5\.9 /);
    assert.match(s59, /recall >= 0\.7/);
    assert.match(s59, /precision >= 0\.8/);
  });

  test('AC-2: the fixes of verification-gates-review-fixes are stated', () => {
    const s61 = sec(/^### 6\.1 /);
    assert.match(s61, /`CLAUDE_PROJECT_DIR`[^.]*upper bound/, '6.1: CLAUDE_PROJECT_DIR as upper bound');
    assert.match(s61, /outermost/, '6.1: outermost ancestor with a bolt state');
    assert.match(sec(/^### 2\.2 /), /outermost/, '2.2: launcher uses the same rule');
    const s63 = sec(/^### 6\.3 /);
    for (const t of ['`>&`', '`<>`', '`-P`', '--noprofile', 'opaque']) assert.ok(s63.includes(t), `6.3: ${t}`);
    assert.match(s63, /whole argument list|full argument list/, '6.3: full-argument match of profile test commands');
    assert.match(s63, /unknown/, '6.3: unknown working directory after a non-static cd');
    const s414 = sec(/^### 4\.14 /);
    assert.ok(s414.includes('--src-prefix=a/') && s414.includes('--dst-prefix=b/'), '4.14: fixed diff prefixes');
    assert.match(s414, /--name-only/, '4.14: parsed diff compared with the file list');
    const red = sec(/^### 4\.5 /) + sec(/^### 4\.12 /);
    assert.match(red, /`vc-01-plan\.md`[\s\S]{0,300}`## Criteria`|`## Criteria`[\s\S]{0,300}`vc-01-plan\.md`/, '4.5/4.12: expected criteria of vc-01-plan.md');
    assert.match(sec(/^### 4\.7 /), /idempotent/i, '4.7: ingest idempotent');
    const sync = sec(/^### 3\.5 /) + sec(/^### 3\.8 /);
    assert.match(sync, /symbolic link/i, '3.5/3.8: link refusal');
    assert.match(sync, /`\.git`/, '3.5/3.8: .git excluded from a directory source');
    assert.match(sync, /`\.aidlc-sync\/state\.json`[\s\S]{0,400}validat/, '3.5/3.8: upgrade state validated');
    const s415 = sec(/^### 4\.15 /);
    assert.match(s415, /rights of the user/, '4.15: trust model');
    const yaml = read(join(ROOT, 'memory-bank/verification.yaml'));
    const ts = yaml.slice(yaml.indexOf('\n  ts:'));
    const tsGlobs = [...ts.slice(0, ts.indexOf('    commands:')).matchAll(/- "([^"]+)"/g)].map((m) => m[1]);
    assert.ok(tsGlobs.length >= 5, 'ts test_globs of verification.yaml');
    const block = /```yaml\n([\s\S]*?)\n```/.exec(s415)[1];
    for (const g of tsGlobs) assert.ok(block.includes(`"${g}"`), `4.15 example lists test glob ${g}`);
    for (const g of ['**/testutil/**', '**/testhelpers/**']) assert.ok(block.includes(`"${g}"`), `4.15 go test glob ${g}`);
  });

  test('AC-3: calibration and tuning results and decisions are stated', () => {
    assert.match(sec(/^### 8\.1 /), /`attack: null`/, '8.1: attack nullable');
    const s54 = sec(/^### 5\.4 /);
    assert.match(s54, /root cause/, '5.4: one finding per root cause');
    assert.match(s54, /`low`/, '5.4: coverage severity rule');
    assert.match(s54, /`needs_decision`/, '5.4: scope questions');
    const s56 = sec(/^### 5\.6 /);
    assert.match(s56, /backstop/, '5.6: backstop rule');
    assert.match(s56, /`lower-one`/, '5.6: coverage severity adjustment');
    const s59 = sec(/^### 5\.9 /);
    for (const t of ['2026-10-06-calibration.md', '2026-10-08-calibration.md', 'runbook.md']) assert.ok(s59.includes(t), `5.9: ${t}`);
    for (const t of ['0.25', '0.50', '0.83', '0.94']) assert.ok(s59.includes(t), `5.9: value ${t}`);
    assert.match(s59, /`tdd-verified-construction-bolt`[^.]*default/, '5.9: default bolt type decision');
    assert.match(s59, /edge-case/, '5.9: edge-case precision status');
  });

  test('AC-4: section 10 lists the follow-ups', () => {
    const s10 = sec(/^## 10\. /);
    const follow = section(s10, /^### 10\.3 /);
    for (const t of ['N3', '`state.json`', '`findings.json`', 'pass^3', 'proposed labels', '2026-10-08', 'seeded set', '`maxTurns`', '`sonnet`', 'assertion value', '`ACCEPTED`', '`convergence-low`']) {
      assert.ok(follow.includes(t), `10.3: ${t}`);
    }
  });

  test('AC-5: changed sections carry a note; decisions and questions are kept', () => {
    const changed = ['## 0\\. ', '## 1\\. ', '### 2\\.2 ', '### 3\\.5 ', '### 3\\.8 ', '### 4\\.3 ', '### 4\\.5 ', '### 4\\.7 ', '### 4\\.8 ',
      '### 4\\.12 ', '### 4\\.14 ', '### 4\\.15 ', '### 5\\.2 ', '### 5\\.4 ', '### 5\\.6 ', '### 5\\.9 ', '### 6\\.1 ', '### 6\\.3 ', '### 6\\.4 ',
      '### 6\\.5 ', '### 7\\.1 ', '### 7\\.2 ', '### 8\\.1 ', '### 8\\.3 ', '### 10\\.1 ', '### 10\\.2 '];
    const text = design();
    for (const h of changed) {
      const re = new RegExp('^' + h);
      // EN: A level-2 section is checked up to its first subsection only. RU: Раздел уровня 2 проверяется до первого подраздела.
      const body = h.startsWith('## ') ? section(text, re).split(/\n### /)[0] : section(text, re);
      assertNote(body, h.replace(/\\/g, '').trim());
    }
    const base = git('show', `${baseCommit()}:${DESIGN_PATH}`);
    const rows = section(base, /^## 0\. /).split('\n').filter((l) => /^\| D\d+ \|/.test(l));
    assert.equal(rows.length, 10);
    for (const r of rows) assert.ok(text.includes(r), `decision row kept: ${r.slice(0, 40)}`);
    const questions = section(base, /^### 10\.2 /).split('\n').filter((l) => /^\d+\. /.test(l));
    assert.equal(questions.length, 10);
    for (const q of questions) assert.ok(text.includes(q), `question kept: ${q.slice(0, 40)}`);
    assert.match(section(text, /^### 10\.2 /), /Outcome/i, '10.2: outcome of the questions added');
  });

  test('EC: JSON contract blocks of 5.6 and 8.1 are unchanged', () => {
    const base = git('show', `${baseCommit()}:${DESIGN_PATH}`);
    for (const h of [/^### 5\.6 /, /^### 8\.1 /]) assert.equal(jsonBlock(section(design(), h)), jsonBlock(section(base, h)), `${h} json block`);
  });

  test('AC-6: checks of earlier bolts that read design.md still pass', () => {
    for (const b of ['verifier-agents-shared-contract', 'verifier-agents-security']) {
      const r = spawnSync(process.execPath, ['--test', join(BOLTS, b, 'checks') + '/'], { cwd: ROOT, encoding: 'utf8' });
      assert.equal(r.status, 0, `${b} checks failed:\n${r.stdout.slice(-2000)}`);
    }
  });
});

describe('intent-status-closure', () => {
  test('AC-1: status-integrity reports 0 inconsistencies and every level is complete', () => {
    const r = spawnSync(process.execPath, ['.specsmd/aidlc/scripts/status-integrity.cjs'], { cwd: ROOT, encoding: 'utf8' });
    const out = stripAnsi(r.stdout + r.stderr);
    assert.match(out, /Inconsistencies: 0\b/, out.slice(-1500));
    for (const id of intentBolts()) assert.equal(fmField(read(join(BOLTS, id, 'bolt.md')), 'status'), 'complete', `bolt ${id}`);
    for (const s of stories()) assert.equal(fmField(read(s.path), 'status'), 'complete', `story ${s.slug}`);
    for (const unit of readdirSync(join(INTENT, 'units'))) assert.equal(fmField(read(join(INTENT, 'units', unit, 'unit-brief.md')), 'status'), 'complete', `unit ${unit}`);
    assert.equal(fmField(read(join(INTENT, 'requirements.md')), 'status'), 'complete');
  });

  test('AC-2: artifact-validator reports 0 issues', () => {
    const r = spawnSync(process.execPath, ['.specsmd/aidlc/scripts/artifact-validator.cjs'], { cwd: ROOT, encoding: 'utf8' });
    assert.match(stripAnsi(r.stdout + r.stderr), /Total issues: 0\b/);
  });

  test('AC-3: every bolt ticks "Code reviewed" with the review record', () => {
    const bolts = intentBolts();
    assert.ok(bolts.length >= 20, `bolts of the intent: ${bolts.length}`);
    for (const id of bolts) {
      const line = read(join(BOLTS, id, 'bolt.md')).split('\n').find((l) => /Code reviewed/.test(l));
      assert.ok(line, `${id}: no Code reviewed criterion`);
      assert.match(line, /^- \[x\] Code reviewed/, `${id}: not ticked`);
      assert.match(line, /final review[^.]*round 1/i, `${id}: review record`);
    }
  });

  test('AC-4: unit briefs, story index and units.md list every story and bolt as complete', () => {
    const index = read(join(ROOT, 'memory-bank/story-index.md'));
    for (const s of stories()) {
      const brief = read(join(INTENT, 'units', s.unit, 'unit-brief.md'));
      const row = brief.split('\n').find((l) => l.startsWith(`| ${s.slug} |`));
      assert.ok(row, `${s.unit}/unit-brief.md: no row for ${s.slug}`);
      assert.match(row, /\| Complete \|\s*$/, `${s.slug}: status in unit brief`);
      assert.ok(index.includes(`- [x] **${s.slug}.md**`), `story-index: ${s.slug}`);
    }
    const n = stories().length;
    assert.match(index, new RegExp(`\\*\\*Total stories\\*\\*: ${n}\\b`));
    assert.match(index, new RegExp(`\\*\\*Completed\\*\\*: ${n}\\b`));
    const units = read(join(INTENT, 'units.md'));
    for (const id of intentBolts()) assert.ok(units.includes(id), `units.md: bolt ${id}`);
  });

  test('AC-5: maintenance-log lists the status changes of this bolt', () => {
    const log = read(join(ROOT, 'memory-bank/maintenance-log.md'));
    const entry = log.slice(log.indexOf(BOLT) - 200);
    assert.ok(log.includes(BOLT), 'entry names the bolt');
    assert.match(entry, /\| Artifact \| Old Status \| New Status \| Reason \|/);
    assert.match(entry, /verification-agents\/requirements\.md \| units-defined \| complete \|/);
    assert.match(entry, /Code reviewed/);
  });

  test('ownership: only owned paths changed since the bolt was appended', () => {
    const base = baseCommit();
    const changed = new Set(git('diff', '--name-only', base).split('\n').filter(Boolean));
    for (const f of git('ls-files', '--others', '--exclude-standard').split('\n').filter(Boolean)) changed.add(f);
    const own = [
      /^memory-bank\/intents\/verification-agents\/(design|requirements|units|inception-log|system-context)\.md$/,
      /^memory-bank\/intents\/verification-agents\/units\/[^/]+\/unit-brief\.md$/,
      /^memory-bank\/intents\/verification-agents\/units\/verification-docs\/construction-log\.md$/,
      /^memory-bank\/intents\/verification-agents\/units\/[^/]+\/stories\/[^/]+\.md$/,
      /^memory-bank\/(story-index|maintenance-log)\.md$/,
      new RegExp(`^memory-bank/bolts/${BOLT}/`),
      /^memory-bank\/bolts\/[^/]+\/bolt\.md$/,
    ];
    for (const f of changed) assert.ok(own.some((re) => re.test(f)), `not owned: ${f}`);
    // EN: Files of other bolts and stories: only status and success-criteria lines may change.
    // RU: Файлы других болтов и историй: меняться могут только строки статуса и критериев успеха.
    const ownStory = /\/stories\/(design-construction-sync|intent-status-closure|inception-construction-closure)\.md$/;
    for (const f of changed) {
      const otherBolt = /^memory-bank\/bolts\/[^/]+\/bolt\.md$/.test(f) && !f.includes(`/${BOLT}/`);
      const otherStory = /\/stories\//.test(f) && !ownStory.test(f);
      if (!otherBolt && !otherStory) continue;
      const lines = git('diff', '-U0', base, '--', f).split('\n').filter((l) => /^[-+]/.test(l) && !/^(---|\+\+\+) /.test(l));
      for (const l of lines) assert.match(l, /^[-+](status:|implemented:|- \[[ x]\] Code reviewed)/, `${f}: changed line outside status fields: ${l}`);
    }
  });
});

describe('inception-construction-closure', () => {
  const closure = () => {
    const text = read(LOG);
    const heads = text.split('\n').filter((l) => /^## /.test(l));
    assert.equal(heads.at(-1), '## Construction closure (2026-10-08)', 'last section of the log');
    return section(text, /^## Construction closure/);
  };

  test('AC-1: date, bolts and stories', () => {
    const c = closure();
    assert.match(c, /17 bolts planned at inception/);
    assert.match(c, new RegExp(`${intentBolts().length} bolts executed`));
    assert.match(c, new RegExp(`${stories().length} stories`));
  });

  test('AC-2: final review summary', () => {
    const c = closure();
    for (const t of ['round 1', '`sonnet`', '25 candidates', '20 triaged', '12 confirmed', '8 refuted', 'verifier-agents-calibration', 'verification-gates-review-fixes']) {
      assert.ok(c.includes(t), `closure: ${t}`);
    }
    assert.match(c, /5 high[^.]*3 medium[^.]*4 low/);
  });

  test('AC-3: calibration results of runs 1 and 2 and the default bolt type decision', () => {
    const c = closure();
    const rows = {
      security: ['1.00', '1.00', '0.83', '1.00'],
      functional: ['1.00', '0.25', '1.00', '1.00'],
      'edge-case': ['0.80', '0.50', '1.00', '0.50'],
    };
    for (const [role, vals] of Object.entries(rows)) {
      const row = c.split('\n').find((l) => l.startsWith(`| ${role} |`));
      assert.ok(row, `calibration row ${role}`);
      const cells = row.split('|').map((x) => x.trim()).filter(Boolean);
      assert.deepEqual(cells.slice(1, 5), vals, `${role} values`);
    }
    assert.match(c, /recall >= 0\.7/);
    assert.match(c, /precision >= 0\.8/);
    assert.match(c, /`tdd-verified-construction-bolt`[^.]*default/);
  });

  test('AC-4: follow-ups refer to design section 10.3', () => {
    const c = closure();
    assert.match(c, /design\.md`? section 10\.3/);
    for (const t of ['N3', 'pass^3', 'seeded set']) assert.ok(c.includes(t), `follow-up ${t}`);
  });

  test('AC-5: checkpoints approved and the log complete', () => {
    const text = read(LOG);
    assert.equal(fmField(text, 'status'), 'complete');
    assert.match(fmField(text, 'completed') ?? '', /^2026-10-08T\d{2}:\d{2}:\d{2}Z$/);
    for (const cp of ['CP3', 'CP4']) {
      const row = text.split('\n').find((l) => l.startsWith(`| ${cp} `));
      assert.match(row, /\| ✅ \|[^|]*2026-10-05/, `${cp} approved`);
    }
  });
});
