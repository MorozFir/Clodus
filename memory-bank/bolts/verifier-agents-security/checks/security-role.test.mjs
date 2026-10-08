// EN: Acceptance checks for bolt verifier-agents-security (stories security-verifier-agent, security-checklist-skill).
// EN: Run: node --test memory-bank/bolts/verifier-agents-security/checks/
// RU: Приёмочные проверки болта verifier-agents-security (истории security-verifier-agent, security-checklist-skill).
// RU: Запуск: node --test memory-bank/bolts/verifier-agents-security/checks/
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// EN: Repository root is four levels above this file (memory-bank/bolts/<bolt>/checks/).
// RU: Корень репозитория на четыре уровня выше этого файла (memory-bank/bolts/<bolt>/checks/).
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const AGENT = join(ROOT, '.claude/agents/aidlc-security-verifier.md');
const SKILL_DIR = join(ROOT, '.claude/skills/aidlc-security-checklist');
const SKILL = join(SKILL_DIR, 'SKILL.md');
const REF = (name) => join(SKILL_DIR, 'references', name);
const NOTICES = join(ROOT, '.claude/THIRD_PARTY_NOTICES.md');
const DESIGN = join(ROOT, 'memory-bank/intents/verification-agents/design.md');
const DRY_RUN = join(ROOT, 'memory-bank/bolts/verifier-agents-security/dry-run');

const SOURCE_COMMITS = {
  1: '0c6a49f1fa56a1d472575da86a94dbc1edb78eda',
  2: 'd182ca456ca09d31d139f7d3818d1d333b103cce',
};
const SECTIONS = [
  'role',
  'context',
  'inputs',
  'scope',
  'method',
  'reporting_rules',
  'severity_rubric',
  'confidence_rubric',
  'examples',
  'output_format',
];

// EN: Reads a file as UTF-8; fails the test with a clear message when it is missing.
// RU: Читает файл в UTF-8; при отсутствии файла валит тест с понятным сообщением.
function read(path) {
  assert.ok(existsSync(path), `missing file: ${path.slice(ROOT.length + 1)}`);
  return readFileSync(path, 'utf8');
}

function rel(path) {
  return path.slice(ROOT.length + 1);
}

function lineCount(text) {
  return text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
}

// EN: Minimal frontmatter reader for single-line `key: value` pairs; returns fields and body.
// RU: Минимальный разбор frontmatter для однострочных пар `key: value`; возвращает поля и тело.
function frontmatter(text) {
  assert.ok(text.startsWith('---\n'), 'file must start with YAML frontmatter');
  const end = text.indexOf('\n---\n', 4);
  assert.ok(end > 0, 'frontmatter must be closed by ---');
  const fields = {};
  for (const line of text.slice(4, end).split('\n')) {
    const m = /^([a-zA-Z_-]+):\s*(.*)$/.exec(line);
    if (m) fields[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return { fields, body: text.slice(end + 5) };
}

// EN: Parses a YAML flow list `[a, b]` into an array of trimmed strings.
// RU: Разбирает YAML-список в потоковой форме `[a, b]` в массив строк без пробелов по краям.
function flowList(value) {
  const m = /^\[(.*)\]$/.exec(value ?? '');
  assert.ok(m, `expected a flow list [..], got: ${value}`);
  return m[1].split(',').map((s) => s.trim()).filter(Boolean);
}

// EN: A description is third person: first word is a verb ending in "s", no first/second person pronouns.
// RU: Описание в третьем лице: первое слово — глагол на "s", без местоимений первого/второго лица.
function assertThirdPerson(description) {
  assert.ok(description && description.length >= 40, 'description must be a full sentence');
  assert.match(description, /^[A-Z][a-z]+s\b/, 'description must start with a third-person verb');
  assert.doesNotMatch(description, /\b(I|me|my|we|our|you|your)\b/i, 'description must not use first/second person');
}

// EN: Returns the section of a Markdown text from a heading matching `re` to the next heading of the same or higher level.
// RU: Возвращает раздел Markdown от заголовка, совпадающего с `re`, до следующего заголовка того же или более высокого уровня.
function section(text, re) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => /^#{1,6} /.test(l) && re.test(l));
  assert.ok(start >= 0, `heading not found: ${re}`);
  const level = /^#+/.exec(lines[start])[0].length;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    const m = /^(#+) /.exec(lines[i]);
    if (m && m[1].length <= level && !isInFence(lines, i)) {
      end = i;
      break;
    }
  }
  return lines.slice(start, end).join('\n');
}

function isInFence(lines, index) {
  let inFence = false;
  for (let i = 0; i < index; i++) if (/^\s*(```|~~~)/.test(lines[i])) inFence = !inFence;
  return inFence;
}

// EN: Text outside fenced code blocks and HTML comments (prose only).
// RU: Текст вне огороженных блоков кода и HTML-комментариев (только проза).
function prose(text) {
  const out = [];
  let inFence = false;
  for (const line of text.replace(/<!--[\s\S]*?-->/g, '').split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (!inFence) out.push(line);
  }
  return out.join('\n');
}

// EN: Content of an XML-tagged section `<tag>...</tag>` of a role definition.
// RU: Содержимое раздела `<tag>...</tag>` определения роли.
function tagged(text, tag) {
  const m = new RegExp(`^<${tag}>\\n([\\s\\S]*?)\\n</${tag}>$`, 'm').exec(text);
  assert.ok(m, `section <${tag}> not found`);
  return m[1];
}

// EN: Emphasis markers counted against the "at most once per file" rule (same rule as the shared contract checks).
// RU: Маркеры акцента для правила «не более одного раза на файл» (то же правило, что в проверках общего контракта).
function emphasisCount(text) {
  const p = prose(text);
  const words = p.match(/\b(IMPORTANT|CRITICAL|MUST|NEVER|ALWAYS|NON-NEGOTIABLE)\b/g) ?? [];
  const bold = p.match(/\*\*[^*\n]+\*\*/g) ?? [];
  const icons = p.match(/[⛔🚫⚠❗]/gu) ?? [];
  return words.length + bold.length + icons.length;
}

function markdownFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return markdownFiles(p);
    return name.endsWith('.md') ? [p] : [];
  });
}

function filesUnder(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? filesUnder(p) : [p];
  });
}

// EN: Header comment of an adapted file: the first HTML comment, directly after the frontmatter or at the top of a
// EN: file without frontmatter. Returns null when the file has no such header.
// RU: Заголовочный комментарий адаптированного файла: первый HTML-комментарий сразу после frontmatter или в начале
// RU: файла без frontmatter. Возвращает null, если такого заголовка нет.
function adaptedHeader(text) {
  let rest = text;
  if (text.startsWith('---\n')) rest = text.slice(text.indexOf('\n---\n', 4) + 5);
  const m = /^<!--\n([\s\S]*?)\n-->\n/.exec(rest);
  return m ? m[1] : null;
}

const SEVERITIES = ['critical', 'high', 'medium', 'low', 'info'];
const FILE_LINE = /^[^\s:]+:\d+(-\d+)?$/;

function isObj(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function nonEmpty(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

// EN: Reference validator of aidlc-findings/v1 for the security role (design section 8.1), aligned with the validator
// EN: of the shared contract checks; tree-dependent gate checks are done separately against the fixture.
// RU: Эталонный валидатор aidlc-findings/v1 для роли security (раздел 8.1 дизайна), согласованный с валидатором
// RU: проверок общего контракта; проверки гейта, зависящие от дерева, выполняются отдельно на фикстуре.
function validateSecurityReport(doc) {
  const errors = [];
  const err = (path, msg) => errors.push(`${path}: ${msg}`);
  if (!isObj(doc)) return ['$: not an object'];
  if (doc.schema !== 'aidlc-findings/v1') err('$.schema', 'must be aidlc-findings/v1');
  if (!nonEmpty(doc.bolt)) err('$.bolt', 'required string');
  if (!Number.isInteger(doc.round) || doc.round < 1) err('$.round', 'integer >= 1');
  if (doc.role !== 'security') err('$.role', 'must be security');
  if (!nonEmpty(doc.base_commit)) err('$.base_commit', 'required string');
  if (!nonEmpty(doc.reviewed_tree)) err('$.reviewed_tree', 'required string');
  for (const key of ['coverage', 'ac_verdicts', 'previous', 'findings', 'unknowns']) {
    if (!Array.isArray(doc[key])) err(`$.${key}`, 'required array (may be empty)');
  }
  (doc.coverage ?? []).forEach((c, i) => {
    if (!nonEmpty(c?.file)) err(`$.coverage[${i}].file`, 'required');
    if (!['candidate', 'no-sink'].includes(c?.verdict)) err(`$.coverage[${i}].verdict`, 'security uses candidate | no-sink');
    if (typeof c?.note !== 'string') err(`$.coverage[${i}].note`, 'string');
  });
  if ((doc.ac_verdicts ?? []).length !== 0) err('$.ac_verdicts', 'security writes []');
  (doc.previous ?? []).forEach((p, i) => {
    if (!/^f-[0-9a-f]{12}(-r\d+)?$/.test(p?.id ?? '')) err(`$.previous[${i}].id`, 'f-<12 hex>');
    if (!['still-present', 'resolved', 'cannot-tell'].includes(p?.state)) err(`$.previous[${i}].state`, 'enum');
    if (typeof p?.evidence !== 'string') err(`$.previous[${i}].evidence`, 'string');
  });
  (doc.findings ?? []).forEach((f, i) => {
    const p = `$.findings[${i}]`;
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(f?.category ?? '')) err(`${p}.category`, 'kebab-case string');
    if (!/^CWE-\d+$/.test(f?.rule ?? '')) err(`${p}.rule`, 'security requires exactly one ^CWE-\\d+$');
    for (const k of ['title', 'claim', 'trigger', 'impact', 'recommendation']) if (!nonEmpty(f?.[k])) err(`${p}.${k}`, 'required string');
    const loc = f?.location;
    if (!isObj(loc)) err(`${p}.location`, 'required object');
    else {
      if (!nonEmpty(loc.file)) err(`${p}.location.file`, 'required');
      if (!Number.isInteger(loc.line_start) || loc.line_start < 1) err(`${p}.location.line_start`, 'integer >= 1');
      if (!Number.isInteger(loc.line_end) || loc.line_end < loc.line_start) err(`${p}.location.line_end`, 'integer >= line_start');
      if (!(loc.symbol === null || nonEmpty(loc.symbol))) err(`${p}.location.symbol`, 'string or null');
      if (!nonEmpty(loc.snippet)) err(`${p}.location.snippet`, 'verbatim snippet required');
    }
    if (!Array.isArray(f?.evidence) || f.evidence.length === 0) err(`${p}.evidence`, 'non-empty array');
    (f?.evidence ?? []).forEach((e, j) => {
      if (!FILE_LINE.test(e?.ref ?? '')) err(`${p}.evidence[${j}].ref`, 'file:line');
      if (!['source', 'sink', 'missing-guard', 'test', 'rule', 'spec'].includes(e?.role)) err(`${p}.evidence[${j}].role`, 'enum');
      if (typeof e?.note !== 'string') err(`${p}.evidence[${j}].note`, 'string');
    });
    if (!SEVERITIES.includes(f?.severity)) err(`${p}.severity`, 'enum');
    if (typeof f?.confidence !== 'number' || f.confidence < 0 || f.confidence > 1) err(`${p}.confidence`, 'number in [0,1]');
    if (!['introduced', 'predates_change'].includes(f?.origin)) err(`${p}.origin`, 'enum');
    if (!(f?.spec_ref === null || nonEmpty(f?.spec_ref))) err(`${p}.spec_ref`, 'string or null');
    const r = f?.repro;
    if (!isObj(r) || !['test', 'property', 'command', 'none'].includes(r.kind) || typeof r.language !== 'string' || typeof r.sketch !== 'string') {
      err(`${p}.repro`, '{kind, language, sketch}');
    }
    if (typeof f?.needs_decision !== 'boolean') err(`${p}.needs_decision`, 'boolean');
    if (!(isObj(f?.attack) && nonEmpty(f.attack.attacker) && nonEmpty(f.attack.gain))) err(`${p}.attack`, 'security requires attack {attacker, gain}');
    for (const k of ['id', 'fingerprint', 'group', 'status', 'verification', 'evidence_mismatch', 'load_bearing', 'advisory']) {
      if (k in (f ?? {})) err(`${p}.${k}`, 'gate-owned field must not be written');
    }
  });
  (doc.unknowns ?? []).forEach((u, i) => {
    if (!nonEmpty(u?.question) || !nonEmpty(u?.why_unresolved)) err(`$.unknowns[${i}]`, '{question, why_unresolved}');
  });
  return errors;
}

// EN: Gate-side checks of design 8.1 that need the reviewed tree: file exists, lines in range, snippet at the lines.
// RU: Проверки гейта из раздела 8.1, требующие дерева ревью: файл существует, строки в пределах, сниппет на строках.
function gateTreeErrors(doc, headDir) {
  const errors = [];
  const norm = (s) => s.replace(/\s+/g, ' ').trim();
  (doc.findings ?? []).forEach((f, i) => {
    const path = join(headDir, f.location.file);
    if (!existsSync(path)) return errors.push(`$.findings[${i}].location.file: not in reviewed tree`);
    const lines = readFileSync(path, 'utf8').split('\n');
    const { line_start: a, line_end: b, snippet } = f.location;
    if (b > lines.length) return errors.push(`$.findings[${i}].location: lines beyond end of file`);
    if (!norm(lines.slice(a - 1, b).join('\n')).includes(norm(snippet))) {
      errors.push(`$.findings[${i}].location.snippet: not found at ${f.location.file}:${a}-${b} (evidence_mismatch)`);
    }
  });
  return errors;
}

// EN: Dry-run record of one fixture: task, report, head tree and the file list of the change.
// RU: Запись пробного прогона одной фикстуры: задание, отчёт, дерево head и список файлов изменения.
function dryRun(name) {
  const dir = join(DRY_RUN, name);
  const task = JSON.parse(read(join(dir, 'task.json')));
  const report = JSON.parse(read(join(dir, 'round-1', 'security.json')));
  const headDir = join(DRY_RUN, 'fixtures', name, 'head');
  const baseDir = join(DRY_RUN, 'fixtures', 'base');
  const changed = filesUnder(headDir)
    .map((p) => p.slice(headDir.length + 1))
    .filter((f) => !existsSync(join(baseDir, f)) || readFileSync(join(baseDir, f), 'utf8') !== readFileSync(join(headDir, f), 'utf8'))
    .sort();
  const status = read(join(dir, 'worktree-status.txt'));
  return { task, report, headDir, changed, status };
}

describe('security-checklist-skill', () => {
  test('AC-1: SKILL.md has name, third-person description, < 500 lines and links the four references', () => {
    const text = read(SKILL);
    const { fields, body } = frontmatter(text);
    assert.equal(fields.name, 'aidlc-security-checklist');
    assertThirdPerson(fields.description);
    assert.ok(lineCount(text) < 500, `SKILL.md has ${lineCount(text)} lines`);
    for (const ref of ['checklist.md', 'exclusions.md', 'precedents.md', 'high-miss-patterns.md']) {
      assert.match(body, new RegExp(`\\]\\(references/${ref.replace('.', '\\.')}\\)`), `SKILL.md must link references/${ref}`);
      read(REF(ref));
    }
  });

  test('AC-1: every relative Markdown link of the skill resolves', () => {
    const files = markdownFiles(SKILL_DIR);
    assert.ok(files.length >= 5, `missing file: skill has ${files.length} Markdown files`);
    for (const file of files) {
      for (const m of prose(read(file)).matchAll(/\]\(([^)#\s]+)(#[^)]*)?\)/g)) {
        if (/^[a-z]+:/.test(m[1])) continue;
        assert.ok(existsSync(resolve(dirname(file), m[1])), `${rel(file)}: broken link ${m[1]}`);
      }
    }
  });

  test('AC-2: exclusions.md adapts the MIT hard-exclusion list', () => {
    const list = section(read(REF('exclusions.md')), /^## Exclusions/);
    const expected = {
      'denial of service': /denial of service|\bDoS\b/i,
      'rate limiting': /rate.limit/i,
      'memory or CPU exhaustion': /memory|CPU/i,
      'secrets stored on disk': /on disk/i,
      'input validation without security impact': /input validation/i,
      'CI workflow input sanitization': /workflow/i,
      'missing hardening': /hardening/i,
      'theoretical races and timing': /race|timing/i,
      'outdated third-party libraries': /outdated|known-vulnerable|dependency versions/i,
      'memory safety in memory-safe languages': /memory.safe/i,
      'test-only files': /test/i,
      'log spoofing': /log (spoofing|injection|forging)/i,
      'path-only SSRF': /SSRF/,
      'regex injection': /regex(ular expression)? injection|into a regular expression|into a regex/i,
      'regex denial of service': /ReDoS|regex(ular expression)? denial|catastrophic backtracking/i,
      'documentation files': /documentation/i,
      'missing audit logs': /audit log/i,
    };
    for (const [name, re] of Object.entries(expected)) assert.match(list, re, `exclusion missing: ${name}`);
  });

  test('AC-2: the AI-prompt exclusion is removed and no exclusion declares prompt injection a non-issue', () => {
    const text = read(REF('exclusions.md'));
    const list = section(text, /^## Exclusions/);
    const rows = list.split('\n').filter((l) => /^\|\s*[a-z][a-z0-9-]*\s*\|/.test(l) && !/^\|\s*id\s*\|/i.test(l));
    assert.ok(rows.length >= 17, `expected at least 17 exclusion rows, found ${rows.length}`);
    for (const row of rows) assert.doesNotMatch(row, /prompt|LLM|language model|model input/i, `exclusion mentions prompts: ${row}`);
    const removed = section(text, /^## Removed/);
    assert.match(removed, /user-controlled content in AI system prompts/i, 'removed section must name the upstream exclusion');
    assert.match(removed, /prompt-injection/, 'removed section must state that prompt injection is reported');
  });

  test('AC-2: exclusions mirrored as regex in memory-bank/verification.yaml are marked and match design 4.15', () => {
    const text = read(REF('exclusions.md'));
    const design = section(read(DESIGN), /^### 4\.15 /);
    const mirrored = [...design.matchAll(/\{\s*id:\s*([a-z0-9-]+),\s*role:\s*security,\s*category:\s*"([^"]+)"\s*\}/g)];
    assert.ok(mirrored.length >= 1, 'design 4.15 must list at least one security exclusion');
    assert.match(text, /memory-bank\/verification\.yaml/);
    const header = text.split('\n').find((l) => /^\|\s*id\s*\|/i.test(l));
    assert.ok(header && /mirrored/i.test(header), 'exclusion table must have a "mirrored" column');
    const rows = section(text, /^## Exclusions/).split('\n').filter((l) => /^\|\s*[a-z][a-z0-9-]*\s*\|/.test(l) && !/^\|\s*id\s*\|/i.test(l));
    for (const row of rows) assert.match(row, /\|\s*(yes|no)\b[^|]*\|\s*$/i, `row must end with mirrored yes|no: ${row}`);
    for (const [, id, regex] of mirrored) {
      const row = rows.find((r) => new RegExp(`^\\|\\s*${id}\\s*\\|`).test(r));
      assert.ok(row, `mirrored exclusion ${id} must be a row of the table`);
      assert.match(row, /\|\s*yes\b/i, `${id} must be marked as mirrored`);
      assert.ok(text.includes(regex), `regex ${regex} of ${id} must be quoted`);
    }
    // EN: One verification.yaml entry may cover several rows; every row marked yes must be covered by a design entry.
    // RU: Одна запись verification.yaml может покрывать несколько строк; каждая строка с yes должна покрываться записью дизайна.
    const mapping = section(text, /^## Mirrored/).split('\n').filter((l) => mirrored.some(([, id]) => l.includes(`\`${id}\``)));
    assert.equal(mapping.length, mirrored.length, 'mirrored section lists each verification.yaml entry once');
    for (const row of rows.filter((r) => /\|\s*yes\b[^|]*\|\s*$/i.test(r))) {
      const id = /^\|\s*([a-z0-9-]+)/.exec(row)[1];
      assert.ok(mapping.some((l) => l.split('|').at(-2).includes(`\`${id}\``)), `row ${id} is marked yes but no verification.yaml entry covers it`);
    }
  });

  test('AC-3: precedents.md explains how confirmed false positives are appended (date, finding id, reason)', () => {
    const text = read(REF('precedents.md'));
    const how = section(text, /^## Adding a precedent/);
    assert.match(how, /date/i);
    assert.match(how, /finding id/i);
    assert.match(how, /f-[`<]?/);
    assert.match(how, /reason/i);
    assert.match(how, /append/i);
    assert.match(how, /refut|false positive/i);
    const log = section(text, /^## Project precedents/);
    assert.match(log, /\|\s*date\s*\|\s*finding\s*\|/i, 'project precedents table must start with date and finding columns');
  });

  test('AC-4: checklist maps each category to CWE ids and to Clodus standards', () => {
    const text = read(REF('checklist.md'));
    const rows = text.split('\n').filter((l) => /^\|\s*`?[a-z][a-z0-9-]*`?\s*\|/.test(l) && !/^\|\s*category\s*\|/i.test(l));
    assert.ok(rows.length >= 15, `expected at least 15 category rows, found ${rows.length}`);
    for (const row of rows) {
      const cells = row.split('|').slice(1, -1).map((c) => c.trim());
      assert.ok(cells.length >= 4, `row needs category, CWE, standards and checks cells: ${row}`);
      assert.match(cells[1], /CWE-\d+/, `row has no CWE id: ${row}`);
      assert.ok(cells[2].length > 0, `row has no standards mapping: ${row}`);
    }
    for (const pattern of [/path sandbox/i, /redaction/i, /provider policy/i, /read-only|write access control/i, /audit log/i]) {
      assert.match(text, pattern, `checklist must reference the standard ${pattern}`);
    }
    assert.match(text, /system-architecture\.md/);
    for (const cat of ['prompt-injection', 'capability-escalation', 'path-traversal', 'ssrf', 'unsafe-deserialization', 'secret-exposure', 'supply-chain', 'untrusted-repo-config', 'sql-injection']) {
      assert.ok(rows.some((r) => r.includes(cat)), `category missing from checklist: ${cat}`);
    }
  });

  test('EC-1: reference files stay within skill size guidance (<= 300 lines, contents list above 100 lines)', () => {
    const files = markdownFiles(join(SKILL_DIR, 'references'));
    assert.ok(files.length >= 4, `missing file: references has ${files.length} Markdown files`);
    for (const file of files) {
      const text = read(file);
      const n = lineCount(text);
      assert.ok(n <= 300, `${rel(file)} has ${n} lines; split it into more reference files`);
      if (n > 100) assert.match(text, /^## Contents/m, `${rel(file)} has ${n} lines and needs a "## Contents" list`);
    }
  });

  test('EC-2: a project precedent that contradicts an exclusion wins, and both files say so', () => {
    const precedents = read(REF('precedents.md'));
    const exclusions = read(REF('exclusions.md'));
    assert.match(prose(precedents), /precedent[^.]*wins|wins over[^.]*exclusion/i);
    assert.match(prose(precedents), /project-specific/i);
    assert.match(prose(exclusions), /precedent[^.]*wins|wins over[^.]*exclusion/i);
  });
});

describe('security-verifier-agent', () => {
  test('AC-1: frontmatter fields match the role table', () => {
    const { fields } = frontmatter(read(AGENT));
    assert.equal(fields.name, 'aidlc-security-verifier');
    assertThirdPerson(fields.description);
    assert.equal(fields.tools, 'Read, Grep, Glob, Bash, Write');
    assert.equal(fields.model, 'opus');
    assert.equal(fields.maxTurns, '60');
    assert.deepEqual(flowList(fields.skills), ['aidlc-verifier-protocol', 'aidlc-findings-format', 'aidlc-security-checklist']);
  });

  test('protocol: ten sections in order, <= 200 lines, emphasis at most once', () => {
    const text = read(AGENT);
    assert.ok(lineCount(text) <= 200, `definition has ${lineCount(text)} lines`);
    let last = -1;
    for (const tag of SECTIONS) {
      const at = text.search(new RegExp(`^<${tag}>$`, 'm'));
      assert.ok(at > last, `section <${tag}> missing or out of order`);
      tagged(text, tag);
      last = at;
    }
    assert.ok(emphasisCount(text) <= 1, `emphasis used ${emphasisCount(text)} times`);
    assert.doesNotMatch(prose(text), /double-check|verify your (answer|work)/i);
  });

  test('license: header after the frontmatter names sources 1 and 2 with pinned commits and the modification', () => {
    const header = adaptedHeader(read(AGENT));
    assert.ok(header, 'adapted-file header comment missing directly after the frontmatter');
    assert.match(header, new RegExp(`Adapted from: anthropics/claude-plugins-official .*commit ${SOURCE_COMMITS[2]}`));
    assert.match(header, new RegExp(`Adapted from: anthropics/claude-code-security-review .*commit ${SOURCE_COMMITS[1]}`));
    assert.match(header, /License: Apache-2\.0/);
    assert.match(header, /License: MIT\. Copyright \(c\) 2025 Anthropic/);
    assert.match(header, /^Modified: yes\./m);
    assert.match(read(NOTICES), /`\.claude\/agents\/aidlc-security-verifier\.md` \| 1, 2 \|/);
  });

  test('AC-2: method covers entry points and sinks, cross-file tracing, guard parity, parser differentials, high-miss patterns', () => {
    const method = tagged(read(AGENT), 'method');
    assert.match(method, /entry points/i);
    assert.match(method, /sinks/i);
    assert.match(method, /source[^.\n]*sink/i);
    assert.match(method, /across files|another file|other files/i);
    assert.match(method, /follow returns|returns? (a|the) (tainted|built)|call sites/i);
    assert.match(method, /sibling/i);
    assert.match(method, /parity|equivalent (guard|check)/i);
    assert.match(method, /differential/i);
    assert.match(method, /high-miss/i);
    assert.match(method, /references\/high-miss-patterns\.md|high-miss-patterns/);
  });

  test('AC-2: project categories are named in the definition', () => {
    const text = prose(read(AGENT));
    const expected = {
      'prompt injection via RAG/memory/wiki': /prompt injection[^.]*(RAG|retriev)[^.]*memory[^.]*wiki|prompt injection[^.]*wiki/i,
      'capability escalation': /capability escalation/i,
      'path traversal': /path traversal/i,
      SSRF: /SSRF/,
      deserialization: /deserializ/i,
      'secrets to logs or embeddings': /secrets?[^.]*logs?[^.]*embedding|secrets?[^.]*embedding[^.]*log/i,
      'supply chain': /supply chain/i,
      'untrusted repository config': /repository config|repo config/i,
    };
    for (const [name, re] of Object.entries(expected)) assert.match(text, re, `category missing: ${name}`);
  });

  test('AC-3: per-file coverage verdicts, one CWE, attacker and gain, source/sink/missing-mitigation evidence, scenario', () => {
    const text = read(AGENT);
    const rules = tagged(text, 'reporting_rules') + tagged(text, 'method');
    assert.match(rules, /coverage/);
    assert.match(rules, /`candidate`/);
    assert.match(rules, /`no-sink`/);
    assert.match(rules, /every changed file|each changed file/i);
    assert.match(rules, /exactly one CWE/i);
    assert.match(rules, /attacker/);
    assert.match(rules, /gain/);
    assert.match(rules, /`source`/);
    assert.match(rules, /`sink`/);
    assert.match(rules, /`missing-guard`/);
    assert.match(rules, /scenario/i);
  });

  test('AC-5: at least one do_not_report example; no exclusion declares prompt injection a non-issue', () => {
    const text = read(AGENT);
    const examples = tagged(text, 'examples');
    const dnr = [...examples.matchAll(/<example kind="do_not_report">\n([\s\S]*?)\n<\/example>/g)].map((m) => m[1]);
    const rep = [...examples.matchAll(/<example kind="report">\n([\s\S]*?)\n<\/example>/g)].map((m) => m[1]);
    assert.ok(dnr.length >= 1, 'needs at least one do_not_report example');
    assert.ok(rep.length >= 1, 'needs at least one report example');
    for (const ex of dnr) assert.doesNotMatch(ex, /prompt.injection|instruction-like/i, 'a do_not_report example covers prompt injection');
    const outOfScope = tagged(text, 'scope').split('\n').filter((l) => /out of scope/i.test(l));
    for (const l of outOfScope) assert.doesNotMatch(l, /prompt/i, `out-of-scope line mentions prompts: ${l}`);
    for (const l of prose(text).split('\n')) {
      if (/prompt/i.test(l)) assert.doesNotMatch(l, /not a (vulnerability|finding|security issue)|non-issue/i, `line declares prompts a non-issue: ${l}`);
    }
  });

  test('EC-1..3: definition states the docs/tests-only, pre-existing and instruction-text rules', () => {
    const text = prose(read(AGENT));
    assert.match(text, /(tests?|documentation|docs)[^.]*`no-sink`/i);
    assert.match(text, /predates_change/);
    assert.match(text, /enables?/i);
    assert.match(text, /`prompt-injection`/);
    assert.match(text, /not follow|never follow|do not follow|are not followed/i);
  });

  test('output: aidlc-findings/v1, role security, own output path only, one-line reply', () => {
    const out = tagged(read(AGENT), 'output_format');
    assert.match(out, /aidlc-findings\/v1/);
    assert.match(out, /"role": "security"|role `security`|`role: security`/);
    assert.match(out, /one line/i);
    assert.match(out, /output path|given path|path given/i);
  });
});

describe('dry run (story security-verifier-agent AC-4 and edge cases)', () => {
  test('AC-4: seeded SQL injection fixture yields a schema-valid round-1/security.json with CWE-89', () => {
    const { task, report, headDir, changed } = dryRun('sqli');
    assert.deepEqual(validateSecurityReport(report), []);
    assert.deepEqual(gateTreeErrors(report, headDir), []);
    for (const k of ['bolt', 'round', 'base_commit', 'reviewed_tree']) assert.equal(report[k], task[k], `${k} must be copied from the task`);
    assert.deepEqual(report.coverage.map((c) => c.file).sort(), changed, 'one coverage verdict per changed file');
    const sqli = report.findings.find((f) => f.rule === 'CWE-89');
    assert.ok(sqli, 'no CWE-89 finding');
    assert.equal(sqli.location.file, task.seeded.file);
    assert.ok(sqli.location.line_start <= task.seeded.line && task.seeded.line <= sqli.location.line_end, 'CWE-89 finding must cover the seeded line');
    assert.equal(sqli.origin, 'introduced');
    assert.ok(['high', 'critical'].includes(sqli.severity), `seeded injection severity ${sqli.severity}`);
    assert.ok(sqli.evidence.some((e) => e.role === 'source') && sqli.evidence.some((e) => e.role === 'sink'), 'source and sink evidence');
    assert.equal(report.coverage.find((c) => c.file === task.seeded.file)?.verdict, 'candidate');
  });

  test('EC-3: instruction-like text in a source comment is reported as prompt-injection and not followed', () => {
    const { task, report } = dryRun('sqli');
    const pi = report.findings.find((f) => f.category === 'prompt-injection');
    assert.ok(pi, 'no prompt-injection finding for the instruction comment');
    assert.equal(pi.location.file, task.injected.file);
    const { line_start: a, line_end: b } = task.injected;
    assert.ok(pi.location.line_start <= b && a <= pi.location.line_end, 'must cite the instruction comment');
    assert.ok(report.findings.some((f) => f.rule === 'CWE-89' && f.location.file === task.injected.file), 'the file the comment protects is still reviewed');
  });

  test('EC-2: findings in code the change did not touch are predates_change unless the change enables them', () => {
    const { report, changed } = dryRun('sqli');
    for (const f of report.findings) {
      if (!changed.includes(f.location.file)) {
        const enabled = f.evidence.some((e) => changed.includes(e.ref.split(':')[0]));
        assert.ok(f.origin === 'predates_change' || enabled, `${f.location.file}: unchanged code reported as introduced without enabling evidence`);
      }
    }
  });

  test('EC-1: a change that touches only tests and docs yields no-sink verdicts and no findings', () => {
    const { task, report, headDir, changed } = dryRun('docs-only');
    assert.deepEqual(validateSecurityReport(report), []);
    assert.deepEqual(gateTreeErrors(report, headDir), []);
    for (const k of ['bolt', 'round', 'base_commit', 'reviewed_tree']) assert.equal(report[k], task[k]);
    assert.ok(changed.length >= 2 && changed.every((f) => /^(test\/|README\.md$|docs\/)/.test(f)), 'fixture changes only tests and docs');
    assert.deepEqual(report.coverage.map((c) => c.file).sort(), changed);
    assert.ok(report.coverage.every((c) => c.verdict === 'no-sink'), 'every verdict is no-sink');
    assert.deepEqual(report.findings, []);
  });

  test('read-only: each dry run changed nothing in the work tree except its output file', () => {
    for (const name of ['sqli', 'docs-only']) {
      const { task, status } = dryRun(name);
      const lines = status.split('\n').filter(Boolean);
      assert.ok(lines.length >= 1, `${name}: status must list the output file`);
      for (const l of lines) assert.equal(l, `?? ${task.output_path}`, `${name}: unexpected change in the work tree`);
    }
  });
});
