'use strict';
// EN: Acceptance checks for bolt verified-bolt-type-definition (bolt type file, stage templates, selection rule).
// RU: Приёмочные проверки болта verified-bolt-type-definition (файл типа болта, шаблоны стадий, правило выбора).
// EN: Run from the repository root: node --test memory-bank/bolts/verified-bolt-type-definition/checks/
// RU: Запуск из корня репозитория: node --test memory-bank/bolts/verified-bolt-type-definition/checks/

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

// EN: Repository root is four levels above this file (memory-bank/bolts/<bolt>/checks).
// RU: Корень репозитория на четыре уровня выше этого файла (memory-bank/bolts/<bolt>/checks).
const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const TYPE_ID = 'tdd-verified-construction-bolt';
const TYPES_DIR = '.specsmd/aidlc/templates/construction/bolt-types';
const TYPE_FILE = `${TYPES_DIR}/${TYPE_ID}.md`;
const TEMPLATE_DIR = `${TYPES_DIR}/${TYPE_ID}`;
const TEMPLATES = {
  plan: `${TEMPLATE_DIR}/vc-01-plan-template.md`,
  test: `${TEMPLATE_DIR}/vc-02-test-plan-template.md`,
  implement: `${TEMPLATE_DIR}/vc-03-implementation-notes-template.md`,
  report: `${TEMPLATE_DIR}/vc-04-verification-report-template.md`,
};
const DESIGN_FILE = 'memory-bank/intents/verification-agents/design.md';
const UNIT_DIR = 'memory-bank/intents/verification-agents/units/verified-bolt-type';
const BOLT_ID = 'verified-bolt-type-definition';
const TOPIC_BRANCH = process.env.BASE_REF || 'feature/add-verefication-agents';

// EN: Upstream stage heading regex used by the IDE extension parser (research R1 §5.1).
// RU: Регулярное выражение заголовков стадий из парсера расширения IDE (исследование R1 §5.1).
const STAGE_HEADING = /^###\s+Stage\s+(\d+):\s*(.+?)\s*$/gm;

const EXPECTED_STAGES = [
  { n: 1, title: 'Plan', name: 'plan' },
  { n: 2, title: 'Test', name: 'test' },
  { n: 3, title: 'Implement', name: 'implement' },
  { n: 4, title: 'Verify', name: 'verify' },
  { n: 5, title: 'Report', name: 'report' },
];

const ROLE_NAMES = [
  'aidlc-security-verifier',
  'aidlc-functional-verifier',
  'aidlc-edge-case-auditor',
  'aidlc-finding-refuter',
  'aidlc-test-author',
  'aidlc-implementer',
];

const LOOP_PHASES = [
  'planning',
  'test-authoring',
  'locking',
  'implementing',
  'verifying',
  'triaging',
  'deciding',
  'extending-tests',
  'awaiting-human',
  'reporting',
  'complete',
  'aborted',
];

// EN: Reads a repository file as UTF-8; fails the calling test with a clear message when it is missing.
// RU: Читает файл репозитория в UTF-8; при отсутствии файла роняет тест с понятным сообщением.
function read(rel) {
  const abs = path.join(ROOT, rel);
  assert.ok(fs.existsSync(abs), `missing file: ${rel}`);
  return fs.readFileSync(abs, 'utf8');
}

// EN: Parses flat `key: value` pairs of a leading YAML frontmatter block.
// RU: Разбирает плоские пары `ключ: значение` из начального блока frontmatter YAML.
function frontmatter(text) {
  const m = /^---\n([\s\S]*?)\n---\n/.exec(text);
  assert.ok(m, 'frontmatter block not found');
  const out = {};
  for (const line of m[1].split('\n')) {
    const kv = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
    if (kv) out[kv[1]] = kv[2].trim();
  }
  return out;
}

// EN: Returns the body of the first heading matching `re` up to the next heading of the same or higher level.
// RU: Возвращает тело первого заголовка, совпавшего с `re`, до следующего заголовка того же или более высокого уровня.
function section(text, re) {
  const lines = text.split('\n');
  let start = -1;
  let level = 0;
  let inFence = false;
  for (let i = 0; i < lines.length; i += 1) {
    if (/^(```|````)/.test(lines[i])) inFence = !inFence;
    if (inFence) continue;
    const h = /^(#{1,6})\s+(.*)$/.exec(lines[i]);
    if (!h) continue;
    if (start === -1) {
      if (re.test(h[2])) {
        start = i;
        level = h[1].length;
      }
    } else if (h[1].length <= level) {
      return lines.slice(start, i).join('\n');
    }
  }
  assert.ok(start !== -1, `section ${re} not found`);
  return lines.slice(start).join('\n');
}

// EN: Splits the type file into stage sections keyed by stage number.
// RU: Делит файл типа на секции стадий по номеру стадии.
function stages(text) {
  const out = new Map();
  for (const m of text.matchAll(STAGE_HEADING)) {
    out.set(Number(m[1]), section(text, new RegExp(`^Stage\\s+${m[1]}:`)));
  }
  return out;
}

// EN: Asserts that `anchors` occur in `text` in the given order (each searched after the previous match).
// RU: Проверяет, что `anchors` встречаются в `text` в заданном порядке (каждый ищется после предыдущего).
function assertOrdered(text, anchors) {
  let pos = 0;
  for (const a of anchors) {
    const idx = text.indexOf(a, pos);
    assert.ok(idx !== -1, `"${a}" not found after offset ${pos}`);
    pos = idx + a.length;
  }
}

// EN: Extracts the gate command table of design section 7.1 as a map "command" -> allowed flags.
// RU: Извлекает таблицу команд гейта из раздела 7.1 дизайна как отображение "команда" -> допустимые флаги.
function designGateCommands() {
  const body = section(read(DESIGN_FILE), /^7\.1 Commands/);
  const map = new Map();
  for (const line of body.split('\n')) {
    const m = /^aidlc-gate\s+(.*)$/.exec(line);
    if (!m) continue;
    const tokens = m[1].trim().split(/\s+/);
    const name = ['conflict', 'finding'].includes(tokens[0]) && tokens[1] && !tokens[1].startsWith('-')
      ? `${tokens[0]} ${tokens[1]}`
      : tokens[0];
    const flags = map.get(name) || new Set(['--json']);
    for (const f of m[1].matchAll(/--[a-z-]+/g)) flags.add(f[0]);
    map.set(name, flags);
  }
  return map;
}

// EN: Finds every `aidlc-gate ...` invocation in inline code spans and fenced lines of a Markdown text.
// RU: Находит каждый вызов `aidlc-gate ...` во встроенных фрагментах кода и строках блоков Markdown-текста.
function gateInvocations(text) {
  const out = [];
  for (const m of text.matchAll(/aidlc-gate\s+([a-z][a-z-]*)((?:\s+[a-z][a-z-]*)?)([^`\n]*)/g)) {
    out.push({ cmd: m[1], sub: m[2].trim(), rest: `${m[2]}${m[3]}` });
  }
  return out;
}

// EN: Reduces a YAML line to its shape: quoted strings and bare integers are replaced by tokens.
// RU: Сводит строку YAML к её форме: строки в кавычках и целые числа заменяются метками.
function shape(line) {
  return line.replace(/"[^"]*"/g, '"S"').replace(/\b\d+\b/g, 'N').trimEnd();
}

// EN: Extracts the lines of the fenced `yaml aidlc-traceability` block(s), with common indentation removed.
// RU: Извлекает строки блока(ов) `yaml aidlc-traceability` с удалённым общим отступом.
function traceabilityBlocks(text) {
  const blocks = [];
  const re = /^([ \t]*)```yaml aidlc-traceability\n([\s\S]*?)^\1```/gm;
  for (const m of text.matchAll(re)) {
    const indent = m[1].length;
    blocks.push(m[2].split('\n').filter((l) => l.trim() !== '').map((l) => l.slice(indent)));
  }
  return blocks;
}

// EN: Runs a git command in the repository root and returns trimmed stdout.
// RU: Выполняет команду git в корне репозитория и возвращает stdout без концевых пробелов.
function git(args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
}

// EN: Files changed on the work branch since the topic branch, including uncommitted and untracked ones.
// RU: Файлы, изменённые в рабочей ветке относительно тематической, включая незакоммиченные и неотслеживаемые.
function changedFiles() {
  const base = git(['merge-base', 'HEAD', TOPIC_BRANCH]);
  const files = new Set();
  for (const out of [
    git(['diff', '--name-only', base]),
    git(['ls-files', '--others', '--exclude-standard']),
  ]) {
    for (const f of out.split('\n')) if (f) files.add(f);
  }
  return { base, files: [...files] };
}

describe('bolt-type-stages-and-checkpoints', () => {
  it('AC-1: output rules, metadata and five stage headings parsable like upstream types', () => {
    const text = read(TYPE_FILE);
    assert.match(text, /^# Bolt Type: /m);
    assert.match(text, /^## Mandatory Output Rules/m);
    const meta = section(text, /^Metadata$/);
    assert.match(meta, /^bolt_type: tdd-verified-construction-bolt$/m);
    assert.match(meta, /^version: \d+\.\d+\.\d+$/m);
    assert.match(meta, /^stages_count: 5$/m);
    const found = [...text.matchAll(STAGE_HEADING)].map((m) => ({ n: Number(m[1]), title: m[2] }));
    assert.deepEqual(found, EXPECTED_STAGES.map(({ n, title }) => ({ n, title })));
  });

  it('AC-2: every stage lists objective, numbered activities, artifacts, constraints, completion criteria and a checkpoint rule', () => {
    const text = read(TYPE_FILE);
    const st = stages(text);
    for (const { n } of EXPECTED_STAGES) {
      const s = st.get(n);
      assert.ok(s, `stage ${n} missing`);
      assert.match(s, /^\*\*Objective\*\*: \S/m, `stage ${n} objective`);
      const activities = s.split(/^\*\*Activities\*\*:/m)[1];
      assert.ok(activities, `stage ${n} activities`);
      assert.match(activities, /^1 - \*\*[^*]+\*\*: \S/m, `stage ${n} numbered activities`);
      assert.match(s, /^2 - \*\*[^*]+\*\*: \S/m, `stage ${n} has more than one activity`);
      assert.match(s, /^\*\*Artifacts?\*\*: /m, `stage ${n} artifacts`);
      assert.match(s, /^\*\*Constraints\*\*:/m, `stage ${n} constraints`);
      assert.match(s, /^\*\*Completion Criteria\*\*:\n\n- \[ \] /m, `stage ${n} completion criteria`);
    }
    // EN: Template paths for stages that produce an orchestrator-written document; the templates exist.
    // RU: Пути шаблонов для стадий, порождающих документ оркестратора; шаблоны существуют.
    const templated = { 1: TEMPLATES.plan, 2: TEMPLATES.test, 3: TEMPLATES.implement, 5: TEMPLATES.report };
    for (const [n, tpl] of Object.entries(templated)) {
      assert.ok(st.get(Number(n)).includes(`**Template**: \`${tpl}\``), `stage ${n} template path ${tpl}`);
      assert.ok(fs.existsSync(path.join(ROOT, tpl)), `template file ${tpl}`);
    }
    // EN: Checkpoints per design 4.2/4.11: CP-A, CP-B, CP-C human; stages 3 and 4 automatic validation.
    // RU: Контрольные точки по дизайну 4.2/4.11: CP-A, CP-B, CP-C у человека; стадии 3 и 4 — автоматическая валидация.
    assert.match(st.get(1), /^\*\*Human checkpoint \(CP-A\)\*\*: /m);
    assert.ok(st.get(1).includes('aidlc-gate checkpoint --bolt <id> --name plan --approved-by <human>'));
    assert.match(st.get(2), /^\*\*Human checkpoint \(CP-B\)\*\*: /m);
    assert.ok(st.get(2).includes('aidlc-gate checkpoint --bolt <id> --name tests --approved-by <human>'));
    assert.match(st.get(3), /^\*\*Automatic validation\*\*: /m);
    assert.ok(st.get(3).includes('checkpoints.implement'));
    assert.match(st.get(4), /^\*\*Automatic validation\*\*: /m);
    assert.match(st.get(5), /^\*\*Human checkpoint \(CP-C\)\*\*: /m);
    assert.ok(st.get(5).includes('aidlc-gate checkpoint --bolt <id> --name report --approved-by <human>'));
  });

  it('AC-2: stage activities follow design 4.4-4.6 and 4.9 in order', () => {
    const st = stages(read(TYPE_FILE));
    assertOrdered(st.get(1), [
      'aidlc-gate init --bolt <id>',
      '#AC-<n>',
      '#EC-<n>',
      'production_globs',
      'stub_files',
      'manual',
      'For any',
      'Security surface',
      'max_rounds',
    ]);
    assertOrdered(st.get(2), [
      'aidlc-gate phase --bolt <id> --set test-authoring',
      'aidlc-test-author',
      'NotImplementedError',
      'vc-02-test-plan.md',
      'aidlc-gate red --bolt <id>',
      'max_red_attempts',
      'aidlc-gate lock --bolt <id>',
    ]);
    assertOrdered(st.get(3), [
      'aidlc-implementer',
      'aidlc-gate conflict --bolt <id> --test <test-id> --ref <criterion> --reason <text>',
      'awaiting-human',
      'aidlc-gate green --bolt <id>',
      'max_green_attempts',
      'exit 4',
      'vc-03-implementation-notes.md',
    ]);
    for (const resolution of ['test-wrong', 'spec-wrong', 'implementation-wrong']) {
      assert.ok(st.get(3).includes(resolution), `conflict resolution ${resolution}`);
    }
    assertOrdered(st.get(5), [
      'not-reproduced',
      'aidlc-gate finding accept --bolt <id>',
      'aidlc-gate render --bolt <id>',
      'aidlc-gate report --bolt <id> --json',
      'vc-04-verification-report.md',
    ]);
  });

  it('AC-3: stage 4 round procedure and escalation options match design 4.7-4.8', () => {
    const s4 = stages(read(TYPE_FILE)).get(4);
    assertOrdered(s4, [
      'one message',
      'aidlc-security-verifier',
      'aidlc-functional-verifier',
      'aidlc-edge-case-auditor',
      'verification/round-<r>/<role>.json',
      'aidlc-gate ingest --bolt <id> --round <r>',
      'aidlc-gate triage-plan --bolt <id> --json',
      'aidlc-finding-refuter',
      'max_parallel_refuters',
      'aidlc-gate tally --bolt <id> --round <r>',
      'aidlc-gate decide --bolt <id>',
      'aidlc-gate phase --bolt <id> --set extending-tests',
      'aidlc-test-author',
      'aidlc-gate red --bolt <id> --findings',
      'not-reproduced',
      'aidlc-gate lock --bolt <id>',
      'aidlc-gate green --bolt <id>',
      'base_commit..',
      'still-present',
    ]);
    // EN: Termination table rows in design order (first match wins).
    // RU: Строки таблицы завершения в порядке дизайна (срабатывает первое совпадение).
    const rows = [...s4.matchAll(/^\| (\d) \| .* \| (done|fix|escalate) \| `([a-z-]+)` \|$/gm)].map((m) => [
      Number(m[1]),
      m[2],
      m[3],
    ]);
    assert.deepEqual(rows, [
      [1, 'escalate', 'conflict'],
      [2, 'escalate', 'decision-needed'],
      [3, 'escalate', 'verifier-failure'],
      [4, 'escalate', 'oscillation'],
      [5, 'done', 'clean'],
      [6, 'escalate', 'budget'],
      [7, 'escalate', 'no-progress'],
      [8, 'escalate', 'no-progress'],
      [9, 'fix', 'open-load-bearing'],
    ]);
    const escalation = section(s4, /^Escalation/);
    assertOrdered(escalation, [
      '1 - **',
      'aidlc-gate resume --bolt <id> --extra-round --approved-by <human>',
      'max_extra_rounds',
      '2 - **',
      'aidlc-gate finding accept --bolt <id>',
      '3 - **',
      'aidlc-gate conflict resolve --bolt <id>',
      '4 - **',
      'aidlc-gate abort --bolt <id>',
      'bolt-replan',
    ]);
    for (const limit of ['max_rounds', 'max_fix_attempts']) assert.ok(s4.includes(limit), limit);
  });

  it('AC-4: final stage requires complete-check before bolt-complete.cjs', () => {
    const s5 = stages(read(TYPE_FILE)).get(5);
    assertOrdered(s5, [
      'aidlc-gate checkpoint --bolt <id> --name report',
      'aidlc-gate complete-check --bolt <id>',
      'node .specsmd/aidlc/scripts/bolt-complete.cjs <bolt-id>',
    ]);
  });

  it('AC-5: calm wording with reasons; must-never rules point to hook enforcement', () => {
    const text = read(TYPE_FILE);
    for (const marker of [/CRITICAL/, /NON-NEGOTIABLE/, /MANDATORY/, /⛔/, /\bMUST\b/, /\bNEVER\b/, /\bALWAYS\b/, /\bFORBIDDEN\b/, /\bDO NOT\b/]) {
      assert.doesNotMatch(text, marker, `stacked emphasis marker ${marker}`);
    }
    assert.ok((text.match(/\bbecause\b/g) || []).length >= 8, 'reasons are given ("because")');
    assert.ok(text.includes('aidlc-hook pre-tool-use'), 'hook enforcement referenced');
    assert.ok(text.includes('test-lock.json'), 'test lock referenced as backstop');
    assert.match(section(text, /^Mandatory Output Rules/), /`N - \*\*Option\*\*: Description`/);
  });

  it('AC-6: a planned fixture bolt resolves to this type and Stage 1 can be presented (bolt-start steps 1, 2, 5, 7)', () => {
    // EN: Fixture bolt frontmatter as written by bolt-plan for a unit defaulting to the verified type.
    // RU: Frontmatter тестового болта в том виде, как его пишет bolt-plan для юнита с проверяемым типом по умолчанию.
    const fixture = [
      '---',
      'id: sample-unit-parse',
      'unit: sample-unit',
      'intent: sample-intent',
      `type: ${TYPE_ID}`,
      'status: planned',
      'current_stage: null',
      'stages_completed: []',
      '---',
      '',
    ].join('\n');
    const fm = frontmatter(fixture);
    assert.equal(fm.status, 'planned');
    const typePath = `${TYPES_DIR}/${fm.type}.md`;
    const bolt = read('.specsmd/aidlc/skills/construction/bolt-start.md');
    assert.ok(bolt.includes('.specsmd/aidlc/templates/construction/bolt-types/{bolt_type}.md'));
    const text = read(typePath);
    const first = [...text.matchAll(STAGE_HEADING)][0];
    assert.equal(first[1], '1');
    assert.equal(first[2], 'Plan');
    const s1 = stages(text).get(1);
    assert.match(s1, /^\*\*Objective\*\*: \S/m);
    assert.match(s1, /^\*\*Artifacts?\*\*: `vc-01-plan\.md`/m);
    // EN: State tracking names the stages_completed values and `current_stage: plan` as the first stage.
    // RU: Раздел отслеживания состояния называет значения stages_completed и `current_stage: plan` как первую стадию.
    const tracking = section(text, /^State Tracking/);
    assertOrdered(tracking, EXPECTED_STAGES.map(({ name }) => `\`${name}\``));
  });

  it('design contract: gate commands and flags exist in design 7.1; role names exist in design 5.2', () => {
    const allowed = designGateCommands();
    assert.ok(allowed.size >= 20, 'design 7.1 parsed');
    const files = [TYPE_FILE, ...Object.values(TEMPLATES)];
    for (const f of files) {
      for (const inv of gateInvocations(read(f))) {
        const name = allowed.has(`${inv.cmd} ${inv.sub}`) ? `${inv.cmd} ${inv.sub}` : inv.cmd;
        assert.ok(allowed.has(name), `${f}: unknown gate command "aidlc-gate ${inv.cmd}"`);
        for (const flag of inv.rest.matchAll(/--[a-z-]+/g)) {
          assert.ok(allowed.get(name).has(flag[0]), `${f}: flag ${flag[0]} not defined for "aidlc-gate ${name}"`);
        }
      }
    }
    const design = read(DESIGN_FILE);
    const roleTable = section(design, /^5\.2 Role table/);
    for (const role of ROLE_NAMES) assert.ok(roleTable.includes(`\`${role}\``), `design role ${role}`);
    const text = read(TYPE_FILE);
    for (const role of ROLE_NAMES) assert.ok(text.includes(`\`${role}\``), `type file names role ${role}`);
    const roleLike = /aidlc-[a-z-]*(?:verifier|auditor|refuter|author|implementer)\b/g;
    for (const m of text.matchAll(roleLike)) assert.ok(ROLE_NAMES.includes(m[0]), `unknown role ${m[0]}`);
    for (const phase of LOOP_PHASES) assert.ok(text.includes(`\`${phase}\``), `loop phase ${phase}`);
  });

  it('EC-1: Stage 1 allows DDD domain-model content inside vc-01-plan.md for domain-heavy units', () => {
    const s1 = stages(read(TYPE_FILE)).get(1);
    assert.ok(s1.includes('ddd-construction-bolt/ddd-01-domain-model-template.md'));
    assert.match(s1, /domain-heavy/);
  });

  it('EC-2: a resumed bolt starts with aidlc-gate status and continues from state.json', () => {
    const resume = section(read(TYPE_FILE), /^Resuming/);
    assertOrdered(resume, ['aidlc-gate status --bolt <id> --json', 'verification/state.json']);
  });

  it('EC-3: dashboard fallback to simple-bolt stages is documented as a limitation', () => {
    const lim = section(read(TYPE_FILE), /^Known Limitations/);
    assert.match(lim, /dashboard/i);
    assert.match(lim, /simple-construction-bolt/);
  });
});

describe('stage-artifact-templates', () => {
  for (const [stage, file] of Object.entries(TEMPLATES)) {
    it(`frontmatter of ${path.basename(file)} has stage: ${stage}, bolt and created`, () => {
      const fm = frontmatter(read(file));
      assert.equal(fm.stage, stage);
      assert.equal(fm.bolt, '{bolt-id}');
      assert.equal(fm.created, '{YYYY-MM-DDTHH:MM:SSZ}');
    });
  }

  it('AC-1: vc-01-plan has criteria refs, scope globs, stub_files, traceability, properties, security surface, loop overrides', () => {
    const text = read(TEMPLATES.plan);
    const criteria = section(text, /^Criteria/);
    assert.ok(criteria.includes('#AC-1'), 'AC refs');
    assert.ok(criteria.includes('#EC-1'), 'EC refs');
    const scope = section(text, /^Scope/);
    for (const key of ['production_globs', 'test_globs', 'stub_files']) assert.ok(scope.includes(key), key);
    assert.match(section(text, /^Planned Traceability/), /manual/);
    assert.match(section(text, /^Properties/), /For any .*SHALL/);
    assert.match(section(text, /^Security Surface/), /trust boundar/i);
    assert.match(section(text, /^Loop Overrides/), /max_rounds/);
  });

  it('AC-2: vc-02-test-plan contains exactly one aidlc-traceability block shaped as design 4.5', () => {
    const text = read(TEMPLATES.test);
    const blocks = traceabilityBlocks(text);
    assert.equal(blocks.length, 1, 'exactly one aidlc-traceability block');
    const designBlocks = traceabilityBlocks(section(read(DESIGN_FILE), /^4\.5 Stage 2/));
    assert.equal(designBlocks.length, 1, 'design 4.5 block found');
    assert.deepEqual(blocks[0].map(shape), designBlocks[0].map(shape));
    assert.equal(blocks[0][0], 'schema: aidlc-traceability/v1');
    assert.ok(section(text, /^Extensions/), 'Extensions section for fix-loop links');
  });

  it('AC-2: the aidlc-traceability block parses as YAML with the expected value types (js-yaml when resolvable)', (t) => {
    let yaml;
    try {
      yaml = require('js-yaml');
    } catch {
      t.skip('js-yaml not resolvable; shape check above covers the contract');
      return;
    }
    const doc = yaml.load(traceabilityBlocks(read(TEMPLATES.test))[0].join('\n'));
    assert.equal(doc.schema, 'aidlc-traceability/v1');
    const entries = Object.entries(doc.criteria);
    assert.ok(entries.some(([, v]) => Array.isArray(v.tests)), 'criterion -> tests');
    assert.ok(entries.some(([, v]) => typeof v.manual === 'string'), 'criterion -> manual reason');
    assert.ok(Array.isArray(doc.properties) && typeof doc.properties[0].ref === 'string');
    const ext = Object.values(doc.extensions)[0];
    assert.ok(Array.isArray(ext.tests) && Number.isInteger(ext.epoch), 'extension -> tests + epoch');
  });

  it('AC-3: vc-03-implementation-notes lists files changed, decisions, deviations and contains no code', () => {
    const text = read(TEMPLATES.implement);
    section(text, /^Files Changed/);
    section(text, /^Decisions/);
    section(text, /^Deviations/);
    assert.doesNotMatch(text, /```/, 'no fenced code');
  });

  it('AC-4: vc-04-verification-report has rounds, gates, findings by status, lock epochs, risks, manual criteria, CP-C options', () => {
    const text = read(TEMPLATES.report);
    assert.match(section(text, /^Rounds/), /^\| Round \|/m);
    section(text, /^Gate Results/);
    const findings = section(text, /^Findings by Status/);
    for (const status of ['OPEN', 'FIXED', 'REFUTED', 'ACCEPTED']) assert.ok(findings.includes(status), status);
    assert.match(section(text, /^Test Lock Epochs and Amendments/), /amendment/i);
    section(text, /^Residual Risks/);
    section(text, /^Manual Criteria/);
    const cpc = section(text, /^CP-C/);
    assertOrdered(cpc, [
      '1 - **',
      '2 - **',
      'aidlc-gate resume --bolt <id> --extra-round',
      '3 - **',
      '--kind accepted',
      '4 - **',
      '--kind deferred --follow-up',
    ]);
  });

  it('EC-1: vc-01-plan states `none` for a story without edge cases', () => {
    assert.match(section(read(TEMPLATES.plan), /^Criteria/), /`none`/);
  });

  it('EC-2: vc-02-test-plan keeps a flat criteria map for any number of criteria', () => {
    assert.match(read(TEMPLATES.test), /flat map/);
  });
});

describe('bolt-type-selection-policy', () => {
  it('AC-1: CLAUDE.md contains one bolt type selection rule', () => {
    const lines = read('CLAUDE.md').split('\n').filter((l) => l.includes(TYPE_ID));
    assert.equal(lines.length, 1, 'exactly one line names the verified bolt type');
    const rule = lines[0];
    assert.ok(rule.includes(`default_bolt_type: ${TYPE_ID}`));
    assert.ok(rule.includes('unit-brief.md'));
    assert.match(rule, /source code/);
    assert.match(rule, /documentation-only/);
    assert.match(rule, /spike/);
    assert.match(rule, /upstream/);
  });

  it('AC-2: a unit brief with default_bolt_type resolves to the verified type through upstream bolt-plan step 2', () => {
    const plan = read('.specsmd/aidlc/skills/inception/bolt-plan.md');
    const step = section(plan, /^2\. Determine Bolt Type/);
    assert.ok(step.includes('default_bolt_type'), 'upstream bolt-plan reads default_bolt_type');
    // EN: Resolution order of bolt-plan step 2: explicit default first, unit type mapping second.
    // RU: Порядок выбора в шаге 2 bolt-plan: сначала явный default, затем сопоставление по типу юнита.
    const resolve = (fm) =>
      fm.default_bolt_type || ({ frontend: 'simple-construction-bolt', cli: 'simple-construction-bolt' }[fm.unit_type] || 'ddd-construction-bolt');
    const brief = frontmatter(`---\nunit: sample-unit\nunit_type: backend\ndefault_bolt_type: ${TYPE_ID}\n---\n`);
    const type = resolve(brief);
    assert.equal(type, TYPE_ID);
    assert.ok(fs.existsSync(path.join(ROOT, `${TYPES_DIR}/${type}.md`)));
  });

  it('AC-3: the Overview explains when to use the type and the per-bolt verification override', () => {
    const overview = section(read(TYPE_FILE), /^Overview$/);
    assert.match(overview, /\*\*Best For\*\*/);
    assert.match(overview, /\*\*Not For\*\*/);
    assert.match(overview, /documentation-only/);
    assert.match(overview, /spike/);
    assertOrdered(overview, ['verification:', 'profile:', 'max_rounds:', 'checkpoints:']);
  });

  it('EC-1: existing bolts are not switched to the verified type', () => {
    const boltsDir = path.join(ROOT, 'memory-bank/bolts');
    for (const id of fs.readdirSync(boltsDir)) {
      const file = path.join(boltsDir, id, 'bolt.md');
      if (!fs.existsSync(file)) continue;
      assert.notEqual(frontmatter(fs.readFileSync(file, 'utf8')).type, TYPE_ID, `${id} keeps its type`);
    }
  });

  it('EC-2: upstream skills, agents and bolt types are not patched', () => {
    const { files } = changedFiles();
    const upstream = files.filter(
      (f) => f.startsWith('.specsmd/') && !f.startsWith(`${TEMPLATE_DIR}/`) && f !== TYPE_FILE,
    );
    assert.deepEqual(upstream, []);
  });
});

describe('ownership', () => {
  it('only owned paths are changed on the work branch', () => {
    const owned = [
      (f) => f === TYPE_FILE,
      (f) => f.startsWith(`${TEMPLATE_DIR}/`),
      (f) => f === 'CLAUDE.md',
      (f) => f.startsWith(`memory-bank/bolts/${BOLT_ID}/`),
      (f) => f === `${UNIT_DIR}/construction-log.md`,
      (f) => f === `${UNIT_DIR}/unit-brief.md`,
      (f) =>
        ['bolt-type-stages-and-checkpoints', 'stage-artifact-templates', 'bolt-type-selection-policy']
          .map((s) => `${UNIT_DIR}/stories/${s}.md`)
          .includes(f),
    ];
    const { files } = changedFiles();
    const foreign = files.filter((f) => !owned.some((p) => p(f)));
    assert.deepEqual(foreign, []);
  });

  it('CLAUDE.md change is limited to the bolt type rule (additions only, at most one section heading and one rule)', () => {
    const { base } = changedFiles();
    const diff = execFileSync('git', ['diff', '-U0', base, '--', 'CLAUDE.md'], { cwd: ROOT, encoding: 'utf8' });
    const changed = diff.split('\n').filter((l) => /^[+-](?![+-]{2})/.test(l));
    assert.deepEqual(changed.filter((l) => l.startsWith('-')), [], 'no removed lines');
    const added = changed.filter((l) => l.startsWith('+') && l.trim() !== '+');
    assert.ok(added.length >= 1 && added.length <= 2, `added non-empty lines: ${added.length}`);
  });
});
