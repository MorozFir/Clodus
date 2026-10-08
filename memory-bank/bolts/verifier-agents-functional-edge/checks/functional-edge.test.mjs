// EN: Acceptance checks for bolt verifier-agents-functional-edge (stories functional-verifier-agent,
// EN: edge-case-auditor-agent, edge-case-taxonomy-skill). Run: node --test memory-bank/bolts/verifier-agents-functional-edge/checks/
// EN: Dry-run outputs are produced by checks/dry-run.sh and validated here.
// RU: Приёмочные проверки болта verifier-agents-functional-edge (истории functional-verifier-agent,
// RU: edge-case-auditor-agent, edge-case-taxonomy-skill). Запуск: node --test memory-bank/bolts/verifier-agents-functional-edge/checks/
// RU: Результаты пробных запусков создаются checks/dry-run.sh и проверяются здесь.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// EN: Repository root is four levels above this file (memory-bank/bolts/<bolt>/checks/).
// RU: Корень репозитория на четыре уровня выше этого файла (memory-bank/bolts/<bolt>/checks/).
const BOLT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = resolve(BOLT, '../../..');
const FV = join(ROOT, '.claude/agents/aidlc-functional-verifier.md');
const EA = join(ROOT, '.claude/agents/aidlc-edge-case-auditor.md');
const TAX = join(ROOT, '.claude/skills/aidlc-edge-case-taxonomy');
const SKELETON = join(ROOT, '.claude/skills/aidlc-verifier-protocol/references/role-skeleton.md');
const NOTICES = join(ROOT, '.claude/THIRD_PARTY_NOTICES.md');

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

function lineCount(text) {
  return text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
}

// EN: Frontmatter reader for `key: value` pairs and `key:` followed by `  - item` lists; returns fields and body.
// RU: Разбор frontmatter для пар `key: value` и списков `key:` с элементами `  - item`; возвращает поля и тело.
function frontmatter(text) {
  assert.ok(text.startsWith('---\n'), 'file must start with YAML frontmatter');
  const end = text.indexOf('\n---\n', 4);
  assert.ok(end > 0, 'frontmatter must be closed by ---');
  const fields = {};
  let listKey = null;
  for (const line of text.slice(4, end).split('\n')) {
    const item = /^\s+-\s+(.+)$/.exec(line);
    if (item && listKey) {
      fields[listKey].push(item[1].trim());
      continue;
    }
    const m = /^([a-zA-Z_-]+):\s*(.*)$/.exec(line);
    if (!m) continue;
    if (m[2] === '') {
      listKey = m[1];
      fields[listKey] = [];
    } else {
      listKey = null;
      fields[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
  return { fields, body: text.slice(end + 5) };
}

// EN: A description is third person: first word is a verb ending in "s", no first/second person pronouns.
// RU: Описание в третьем лице: первое слово — глагол на "s", без местоимений первого/второго лица.
function assertThirdPerson(description) {
  assert.ok(description && description.length >= 40, 'description must be a full sentence');
  assert.match(description, /^[A-Z][a-z]+s\b/, 'description must start with a third-person verb');
  assert.doesNotMatch(description, /\b(I|me|my|we|our|you|your)\b/i, 'description must not use first/second person');
}

// EN: Content of the XML-tagged section `<name>...</name>` of a role definition.
// RU: Содержимое раздела `<name>...</name>` определения роли.
function tag(text, name) {
  const open = text.indexOf(`<${name}>`);
  const close = text.indexOf(`</${name}>`);
  assert.ok(open >= 0 && close > open, `section <${name}> missing or not closed`);
  return text.slice(open + name.length + 2, close);
}

// EN: Section of a Markdown text from a heading matching `re` to the next heading of the same or higher level.
// RU: Раздел Markdown от заголовка, совпадающего с `re`, до следующего заголовка того же или более высокого уровня.
function section(text, re) {
  const lines = text.split('\n');
  const start = lines.findIndex((l, i) => /^#{1,6} /.test(l) && re.test(l) && !isInFence(lines, i));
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

// EN: Asserts that at least one item of `text` matches every pattern of `patterns`.
// RU: Проверяет, что хотя бы один элемент `text` совпадает со всеми шаблонами `patterns`.
function assertItem(text, patterns, label) {
  const hit = items(text).find((it) => patterns.every((re) => re.test(it)));
  assert.ok(hit, `${label}: no single rule matches ${patterns.map(String).join(' + ')}`);
  return hit;
}

// EN: Capitalized warning words, bold text and warning icons count as emphasis (protocol, "Tone").
// RU: Слова-предупреждения капсом, жирный текст и значки предупреждения считаются выделением (протокол, "Tone").
function emphasisCount(text) {
  const p = prose(text).replace(/`[^`]*`/g, '');
  const caps = p.match(/\b(IMPORTANT|CRITICAL|MUST|NEVER|ALWAYS|MANDATORY|REQUIRED|WARNING|NOTE)\b/g) ?? [];
  const bold = p.match(/\*\*[^*\n]+\*\*/g) ?? [];
  const icons = p.match(/[⚠⛔🚫❗]/gu) ?? [];
  return caps.length + bold.length + icons.length;
}

// EN: Sources (number, repository URL, pinned commit) of the notices file and its "Adapted files" table.
// RU: Источники (номер, URL репозитория, закреплённый коммит) из файла уведомлений и его таблицы "Adapted files".
function notices() {
  const text = read(NOTICES);
  const sources = {};
  for (const m of text.matchAll(/^### (\d+)\. .*\n([\s\S]*?)(?=^### |^## )/gm)) {
    const repo = /- Repository: (\S+)/.exec(m[2])?.[1];
    const commit = /- Pinned commit: `([0-9a-f]{40})`/.exec(m[2])?.[1];
    sources[m[1]] = { repo, commit, license: /- License: `([^`]+)`/.exec(m[2])?.[1] };
  }
  const rows = {};
  for (const m of text.matchAll(/^\| `([^`]+)` \| ([\d, ]+)(?: \([^)]*\))? \| ([a-z-]+) \| ([a-z]+) \|$/gm)) {
    rows[m[1]] = m[2].split(',').map((s) => s.trim());
  }
  return { sources, rows };
}

// EN: Asserts the adapted-file header: an HTML comment right after the frontmatter (or at the top of a file without
// EN: frontmatter) naming each expected source with its pinned commit, the license, and "Modified: yes".
// RU: Проверяет заголовок адаптированного файла: HTML-комментарий сразу после frontmatter (или в начале файла без
// RU: frontmatter) с каждым ожидаемым источником и его закреплённым коммитом, лицензией и "Modified: yes".
function assertHeader(text, sourceNumbers, allowedNumbers) {
  const { sources } = notices();
  const body = text.startsWith('---\n') ? frontmatter(text).body : text;
  assert.ok(body.startsWith('<!--\n'), 'adapted-file header must directly follow the frontmatter');
  const header = body.slice(0, body.indexOf('-->') + 3);
  const adapted = header.split('\n').filter((l) => l.startsWith('Adapted from: '));
  for (const n of sourceNumbers) {
    const s = sources[n];
    assert.ok(s?.repo && s?.commit, `source ${n} not found in notices`);
    assert.ok(
      adapted.some((l) => l.includes(s.repo) && l.includes(s.commit)),
      `header must name source ${n} (${s.repo}) with commit ${s.commit}`,
    );
  }
  const allowed = (allowedNumbers ?? sourceNumbers).map((n) => sources[n]);
  for (const l of adapted) {
    assert.ok(
      allowed.some((s) => l.includes(s.repo) && l.includes(s.commit)),
      `header line names a source outside the notices row: ${l}`,
    );
  }
  assert.match(header, /^License: .+Full license text in \.claude\/THIRD_PARTY_NOTICES\.md\./m, 'License line');
  assert.match(header, /^Modified: yes\. /m, 'Modified line');
}

// EN: Shared structure checks of a review role definition (design 5.1, protocol "Section structure", "Tone").
// RU: Общие проверки структуры определения роли ревью (дизайн 5.1, протокол "Section structure", "Tone").
function assertRoleStructure(text) {
  assert.ok(lineCount(text) <= 200, `definition has ${lineCount(text)} lines, limit 200`);
  let last = -1;
  for (const name of SECTIONS) {
    const open = text.indexOf(`<${name}>`);
    assert.ok(open > last, `section <${name}> missing or out of order`);
    assert.equal(text.split(`<${name}>`).length, 2, `section <${name}> must appear once`);
    assert.ok(text.indexOf(`</${name}>`) > open, `section <${name}> not closed`);
    last = open;
  }
  const examples = tag(text, 'examples');
  assert.match(examples, /<example kind="report">[\s\S]+?<\/example>/, 'at least one report example');
  assert.match(examples, /<example kind="do_not_report">[\s\S]+?<\/example>/, 'at least one do_not_report example');
  assert.ok(emphasisCount(text) <= 1, `emphasis used ${emphasisCount(text)} times, at most once`);
  assert.doesNotMatch(prose(text), /double[- ]check|verify your (answer|work|output)/i, 'no self-verification wording');
  const out = tag(text, 'output_format');
  assert.match(out, /aidlc-findings\/v1/, 'output schema id');
  assert.match(out, /one line/i, 'one-line reply');
  assert.match(out, /output path/i, 'writes only the given output path');
}

// EN: Shared frontmatter checks: tools as the security verifier (role skeleton tool line), opus, 60 turns.
// RU: Общие проверки frontmatter: инструменты как у проверяющего безопасности (строка из скелета роли), opus, 60 ходов.
function assertRoleFrontmatter(text, name, skills) {
  const { fields } = frontmatter(text);
  assert.equal(fields.name, name);
  assertThirdPerson(fields.description);
  const skeletonTools = /^tools: (.+)$/m.exec(read(SKELETON))[1];
  assert.equal(fields.tools, skeletonTools, 'tools must equal the review role tool line');
  const security = join(ROOT, '.claude/agents/aidlc-security-verifier.md');
  if (existsSync(security)) assert.equal(fields.tools, frontmatter(read(security)).fields.tools, 'tools as security');
  assert.equal(fields.model, 'opus');
  assert.equal(fields.maxTurns, '60');
  assert.deepEqual(fields.skills, skills);
}

// EN: Index of the first match of `re` in `text`, failing when absent.
// RU: Индекс первого совпадения `re` в `text`; падает при отсутствии.
function at(text, re, label) {
  const m = re.exec(text);
  assert.ok(m, `${label}: not found (${re})`);
  return m.index;
}

// ---------------------------------------------------------------------------------------------------------------
// EN: Reference validator of aidlc-findings/v1 (design 8.1) plus gate rules 6 and 7 against a fixture tree.
// RU: Эталонный валидатор aidlc-findings/v1 (дизайн 8.1) и правила гейта 6 и 7 на дереве фикстуры.
// ---------------------------------------------------------------------------------------------------------------

const SEVERITIES = ['critical', 'high', 'medium', 'low', 'info'];
const SEVERITY_RANK = { info: 0, low: 1, medium: 2, high: 3, critical: 4 };
const FILE_LINE = /^[^\s:]+:\d+(-\d+)?$/;

function isObj(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function nonEmpty(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

function validateFindings(doc) {
  const errors = [];
  const err = (path, msg) => errors.push(`${path}: ${msg}`);
  if (!isObj(doc)) return ['$: not an object'];
  if (doc.schema !== 'aidlc-findings/v1') err('$.schema', 'must be aidlc-findings/v1');
  if (!nonEmpty(doc.bolt)) err('$.bolt', 'required string');
  if (!Number.isInteger(doc.round) || doc.round < 1) err('$.round', 'integer >= 1');
  if (!['security', 'functional', 'edge-case'].includes(doc.role)) err('$.role', 'security | functional | edge-case');
  if (!nonEmpty(doc.base_commit)) err('$.base_commit', 'required string');
  if (!nonEmpty(doc.reviewed_tree)) err('$.reviewed_tree', 'required string');
  for (const key of ['coverage', 'ac_verdicts', 'previous', 'findings', 'unknowns']) {
    if (!Array.isArray(doc[key])) err(`$.${key}`, 'required array (may be empty)');
  }
  (doc.coverage ?? []).forEach((c, i) => {
    if (!nonEmpty(c?.file)) err(`$.coverage[${i}].file`, 'required');
    if (!['candidate', 'no-sink', 'reviewed', 'skipped'].includes(c?.verdict)) err(`$.coverage[${i}].verdict`, 'enum');
    if (typeof c?.note !== 'string') err(`$.coverage[${i}].note`, 'string');
  });
  const refs = new Set();
  (doc.ac_verdicts ?? []).forEach((a, i) => {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*#(AC|EC)-\d+$/.test(a?.ref ?? '')) err(`$.ac_verdicts[${i}].ref`, '<story-slug>#AC-<n>');
    if (refs.has(a?.ref)) err(`$.ac_verdicts[${i}].ref`, 'duplicate criterion');
    refs.add(a?.ref);
    if (!['compliant', 'not_compliant', 'needs_human_verification'].includes(a?.verdict)) err(`$.ac_verdicts[${i}].verdict`, 'enum');
    if (!Array.isArray(a?.evidence) || a.evidence.length === 0 || !a.evidence.every((e) => FILE_LINE.test(e))) {
      err(`$.ac_verdicts[${i}].evidence`, 'non-empty array of file:line');
    }
  });
  if (doc.role === 'functional' && (doc.ac_verdicts ?? []).length === 0) err('$.ac_verdicts', 'functional requires one entry per criterion');
  if (doc.role !== 'functional' && (doc.ac_verdicts ?? []).length !== 0) err('$.ac_verdicts', 'only the functional role writes verdicts');
  (doc.previous ?? []).forEach((p, i) => {
    if (!/^f-[0-9a-f]{12}(-r\d+)?$/.test(p?.id ?? '')) err(`$.previous[${i}].id`, 'f-<12 hex>');
    if (!['still-present', 'resolved', 'cannot-tell'].includes(p?.state)) err(`$.previous[${i}].state`, 'enum');
    if (typeof p?.evidence !== 'string') err(`$.previous[${i}].evidence`, 'string');
  });
  (doc.findings ?? []).forEach((f, i) => {
    const p = `$.findings[${i}]`;
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(f?.category ?? '')) err(`${p}.category`, 'kebab-case string');
    if (!(f?.rule === null || nonEmpty(f?.rule))) err(`${p}.rule`, 'string or null');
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
    if (f?.attack !== null) err(`${p}.attack`, 'null for functional and edge-case roles');
    if (SEVERITY_RANK[f?.severity] >= SEVERITY_RANK.medium) {
      if (!isObj(r) || r.kind === 'none' || !nonEmpty(r.sketch)) err(`${p}.repro`, 'required for severity >= medium');
    }
    for (const k of ['id', 'fingerprint', 'group', 'status', 'verification', 'baseline_state', 'evidence_mismatch', 'load_bearing', 'advisory']) {
      if (f && k in f) err(`${p}.${k}`, 'gate-owned field must not be written');
    }
  });
  (doc.unknowns ?? []).forEach((u, i) => {
    if (!nonEmpty(u?.question) || !nonEmpty(u?.why_unresolved)) err(`$.unknowns[${i}]`, '{question, why_unresolved}');
  });
  return errors;
}

// EN: Files of a fixture's reviewed tree: base overlaid with change.
// RU: Файлы проверяемого дерева фикстуры: base, поверх которого наложен change.
function fixtureFile(fixture, rel) {
  for (const layer of ['change', 'base']) {
    const p = join(BOLT, 'fixtures', fixture, layer, rel);
    if (existsSync(p)) return readFileSync(p, 'utf8');
  }
  return null;
}

const norm = (s) => s.replace(/\s+/g, ' ').trim();

// EN: Gate rules 6 and 7 of design 8.1: cited file exists, lines are in range, snippet occurs at the cited lines.
// RU: Правила гейта 6 и 7 из дизайна 8.1: файл существует, строки в диапазоне, сниппет есть в указанных строках.
function assertLocations(fixture, doc) {
  for (const f of doc.findings) {
    const text = fixtureFile(fixture, f.location.file);
    assert.ok(text !== null, `location.file not in fixture tree: ${f.location.file}`);
    const lines = text.split('\n');
    assert.ok(f.location.line_end <= lines.length, `${f.location.file}:${f.location.line_end} out of range`);
    const cited = norm(lines.slice(f.location.line_start - 1, f.location.line_end).join('\n'));
    assert.ok(cited.includes(norm(f.location.snippet)), `snippet not at ${f.location.file}:${f.location.line_start}-${f.location.line_end}: ${f.location.snippet}`);
    for (const e of f.evidence) {
      const [file, range] = e.ref.split(':');
      const t = fixtureFile(fixture, file);
      assert.ok(t !== null, `evidence file not in fixture tree: ${e.ref}`);
      assert.ok(Number(range.split('-')[0]) <= t.split('\n').length, `evidence line out of range: ${e.ref}`);
    }
  }
}

function dryRun(fixture) {
  const doc = JSON.parse(read(join(BOLT, 'dry-run', `${fixture}.json`)));
  assert.deepEqual(validateFindings(doc), [], 'dry-run output must be a valid aidlc-findings/v1 report');
  return doc;
}

const refOf = (f) => [f.spec_ref, f.rule].filter(Boolean);

// ---------------------------------------------------------------------------------------------------------------

describe('functional-verifier-agent', () => {
  test('AC-1: frontmatter name, tools as security, opus, 60 turns, protocol and findings format skills', () => {
    assertRoleFrontmatter(read(FV), 'aidlc-functional-verifier', ['aidlc-verifier-protocol', 'aidlc-findings-format']);
  });

  test('design 5.1: ten sections in order, <= 200 lines, one emphasis at most, report/do_not_report examples, one-line reply', () => {
    const text = read(FV);
    assertRoleStructure(text);
    assert.match(tag(text, 'output_format'), /functional/, 'role value functional');
    assert.match(tag(text, 'output_format'), /ac_verdicts/, 'ac_verdicts in output');
  });

  test('design 5.8: adapted-file header names sources 3, 5, 6, 7 of the notices with their pinned commits', () => {
    const row = notices().rows['.claude/agents/aidlc-functional-verifier.md'];
    assert.deepEqual(row, ['3', '5', '6', '7']);
    assertHeader(read(FV), row, row);
  });

  test('AC-2: method order - traceability first, verdicts, readings, oracle, standards, scope, signals, properties, claims last', () => {
    const method = tag(read(FV), 'method');
    const trace = at(method, /aidlc-traceability/, 'traceability block of vc-02-test-plan.md');
    const verdict = at(method, /needs_human_verification/, 'per-criterion verdicts');
    const readings = at(method, /defensible readings/i, 'defensible readings');
    const oracle = at(method, /oracle/i, 'test oracle quality');
    const standards = at(method, /quote/i, 'quoted standards rule');
    const scope = at(method, /scope creep/i, 'scope creep');
    const signals = at(method, /special-casing/i, 'special-casing signals');
    const claims = at(method, /vc-03-implementation-notes\.md/, 'claims check');
    assert.ok(trace < verdict, 'mechanical traceability comes before verdicts');
    assert.ok(verdict < readings && readings < oracle && oracle < standards && standards < scope && scope < signals, 'design 5.4 order');
    assert.ok(claims > signals, 'claims check of vc-03 comes after tracing and all other steps');
    assert.match(method, /\bcompliant\b/);
    assert.match(method, /not_compliant/);
    assert.match(method, /needs_decision/);
    assert.match(method, /missing behavio/i, 'missing behavior');
    assert.match(method, /tamper/i, 'tamper signals of the gate');
    assert.match(method, /property/i, 'missing property tests for invariant criteria');
  });

  test('AC-2: oracle quality checks - observes changed output; tautologies, mock-only and no-throw-only tests do not count', () => {
    const method = tag(read(FV), 'method');
    assertItem(method, [/oracle/i, /observ/i, /tautolog/i, /mock/i, /no-throw|not throw/i], 'oracle step');
  });

  test('AC-2: vc-03-implementation-notes.md is read only after tracing (inputs and method)', () => {
    const text = read(FV);
    assertItem(tag(text, 'inputs'), [/vc-03-implementation-notes\.md/, /after/i], 'inputs');
    const method = tag(text, 'method');
    assert.equal(method.indexOf('vc-03'), method.indexOf('vc-03-implementation-notes.md'), 'first vc-03 mention is the claims step');
    assertItem(method, [/vc-03-implementation-notes\.md/, /claim/i, /testimony|not evidence/i], 'claims step');
  });

  test('AC-3 / AC-4 rules: not_compliant pairs with ac-not-met and a repro sketch; tautological test is weak-assertion', () => {
    const rules = tag(read(FV), 'reporting_rules');
    assertItem(rules, [/not_compliant/, /ac-not-met/, /repro/], 'unmet criterion rule');
    assertItem(rules, [/weak-assertion/, /tautolog/i], 'weak test rule');
  });

  test('EC-1: criterion marked manual in the test plan -> needs_human_verification and no finding', () => {
    const rules = prose(read(FV));
    assertItem(rules, [/manual/, /needs_human_verification/, /no finding|without a finding|not a finding/i], 'manual criterion rule');
  });

  test('EC-2: ambiguous criterion with two readings -> needs_decision finding, no guess', () => {
    const rules = prose(read(FV));
    assertItem(rules, [/readings/i, /needs_decision: true/, /guess|choos|pick/i], 'ambiguous criterion rule');
  });

  test('EC-3: a standards rule that cannot be quoted is not reported as a standards violation', () => {
    const rules = prose(read(FV));
    assertItem(rules, [/standards-violation/, /quote/i, /cannot|no rule text|not found|only when/i], 'standards rule');
  });
});

describe('edge-case-auditor-agent', () => {
  test('AC-1: frontmatter name, tools as security, opus, 60 turns, protocol, findings format and taxonomy skills', () => {
    assertRoleFrontmatter(read(EA), 'aidlc-edge-case-auditor', [
      'aidlc-verifier-protocol',
      'aidlc-findings-format',
      'aidlc-edge-case-taxonomy',
    ]);
  });

  test('design 5.1: ten sections in order, <= 200 lines, one emphasis at most, report/do_not_report examples, one-line reply', () => {
    const text = read(EA);
    assertRoleStructure(text);
    assert.match(tag(text, 'output_format'), /edge-case/, 'role value edge-case');
  });

  test('design 5.8: adapted-file header names sources 3, 4, 5 of the notices with their pinned commits', () => {
    const row = notices().rows['.claude/agents/aidlc-edge-case-auditor.md'];
    assert.deepEqual(row, ['3', '4', '5']);
    assertHeader(read(EA), row, row);
  });

  test('AC-2: method covers path enumeration with implicit branches, boundary classes, call-site contracts, silent failures, deletion check, error wrapping', () => {
    const method = tag(read(EA), 'method');
    assertItem(method, [/path/i, /implicit branch/i], 'path enumeration');
    assertItem(method, [/boundary class/i, /aidlc-edge-case-taxonomy/], 'boundary classes from the taxonomy');
    assert.match(method, /handle lifetime/i, 'handle lifetime');
    assertItem(method, [/call site|call-site/i, /callee/i], 'call-site versus callee contract');
    assertItem(method, [/silent/i, /hidden error type/i], 'silent failures with hidden error types');
    assertItem(method, [/deletion/i, /contract/i], 'deletion check');
    assertItem(method, [/coding-standards\.md/, /wrap/i], 'error-wrapping rules of the coding standards');
    assertItem(method, [/property/i, /invariant/i], 'property-based test proposals');
  });

  test('AC-3: findings of severity >= medium carry trigger, impact, guard snippet and a repro sketch', () => {
    const rules = tag(read(EA), 'reporting_rules');
    assertItem(rules, [/medium/, /repro/, /sketch/i], 'repro for severity >= medium');
    assertItem(rules, [/trigger/, /concrete/i], 'concrete trigger');
    assertItem(rules, [/impact/], 'impact');
    assertItem(rules, [/guard snippet/i, /missing-guard/], 'guard snippet in the missing-guard evidence');
  });

  test('EC-1: issues a linter would catch are not reported (do-not-report list)', () => {
    assertItem(prose(read(EA)), [/linter|lint/i, /do-not-report|not report/i], 'linter rule');
  });

  test('EC-2: behavior explicitly allowed by the story is not reported and the story is cited', () => {
    assertItem(prose(read(EA)), [/allow/i, /story/i, /cite/i], 'story-allowed behavior rule');
  });
});

describe('edge-case-taxonomy-skill', () => {
  const CLASSES = [
    ['null/empty', /null|empty/i],
    ['off-by-one', /off-by-one/i],
    ['overflow', /overflow/i],
    ['encoding', /encoding/i],
    ['time zones', /time zone/i],
    ['concurrency', /concurrency/i],
    ['timeouts', /timeout/i],
    ['partial failure', /partial failure/i],
    ['idempotency', /idempoten/i],
    ['cleanup', /cleanup/i],
    ['handle lifetime', /handle lifetime/i],
  ];
  const TEMPLATES = [
    ['round-trip', /round-trip/i],
    ['idempotence', /idempotence/i],
    ['invariant', /invariant/i],
    ['monotonicity', /monotonicity/i],
    ['bounds', /bounds/i],
  ];

  test('frontmatter: name, third-person description; SKILL.md under 500 lines; references linked and present', () => {
    const text = read(join(TAX, 'SKILL.md'));
    const { fields, body } = frontmatter(text);
    assert.equal(fields.name, 'aidlc-edge-case-taxonomy');
    assertThirdPerson(fields.description);
    assert.ok(lineCount(text) < 500);
    for (const ref of ['boundary-classes.md', 'silent-failures.md', 'property-templates.md', 'do-not-report.md']) {
      assert.ok(body.includes(`(references/${ref})`), `SKILL.md must link references/${ref}`);
      assert.ok(existsSync(join(TAX, 'references', ref)), `missing references/${ref}`);
    }
    for (const m of body.matchAll(/\]\(([^)#]+)\)/g)) {
      if (/^https?:/.test(m[1])) continue;
      assert.ok(existsSync(resolve(TAX, m[1])), `broken link: ${m[1]}`);
    }
  });

  test('AC-1: every boundary class of design 5.5 has its own section with a Go and a TS example', () => {
    const text = read(join(TAX, 'references/boundary-classes.md'));
    for (const [name, re] of CLASSES) {
      const sec = section(text, new RegExp(`^## .*(?:${re.source})`, 'i'));
      assert.match(sec, /```go\n[\s\S]+?```/, `${name}: Go example`);
      assert.match(sec, /```ts\n[\s\S]+?```/, `${name}: TS example`);
    }
  });

  test('AC-2: round-trip, idempotence, invariant, monotonicity and bounds templates in "For any ..., ... SHALL ..." form', () => {
    const text = read(join(TAX, 'references/property-templates.md'));
    for (const [name, re] of TEMPLATES) {
      const sec = section(text, new RegExp(`^## .*(?:${re.source})`, 'i'));
      assert.match(sec, /For any [^\n]*, [^\n]*SHALL /, `${name}: "For any ..., ... SHALL ..." template`);
      assert.match(sec, /```go\n[\s\S]+?```/, `${name}: Go sketch`);
      assert.match(sec, /```ts\n[\s\S]+?```/, `${name}: TS sketch`);
    }
  });

  test('AC-3: do-not-report list has linter/typechecker issues, pre-existing issues, intentional behavior changes, pedantic nitpicks', () => {
    const text = prose(read(join(TAX, 'references/do-not-report.md')));
    assertItem(text, [/linter/i, /type ?checker/i], 'linter/typechecker');
    assertItem(text, [/pre-existing/i, /predates_change/], 'pre-existing issues');
    assertItem(text, [/intentional/i, /behavio/i], 'intentional behavior changes');
    assertItem(text, [/pedantic|nitpick/i], 'pedantic nitpicks');
    assertItem(text, [/allow/i, /story/i, /cite/i], 'behavior allowed by the story');
  });

  test('silent-failure patterns name the hidden error types of each pattern', () => {
    const text = read(join(TAX, 'references/silent-failures.md'));
    const patterns = [/empty catch|swallow/i, /log(s|ged)? and continue/i, /default value|default on error/i, /optional chaining|\?\?/i, /fallback/i, /retr(y|ies)/i];
    for (const re of patterns) assert.match(text, re, `pattern ${re}`);
    const sections = text.split(/\n## /).slice(1);
    assert.ok(sections.length >= patterns.length, 'one section per pattern');
    for (const s of sections) {
      if (/^(Using|How|Project)/.test(s)) continue;
      assert.match(s, /Hidden errors?:/i, `hidden error types in section "${s.split('\n')[0]}"`);
    }
  });

  test('EC-1: the taxonomy is language-neutral and every example is marked with its language', () => {
    const skill = prose(read(join(TAX, 'SKILL.md')));
    assertItem(skill, [/language/i, /neutral|any language|every language/i], 'language-neutral rule');
    for (const ref of readdirSync(join(TAX, 'references'))) {
      const lines = read(join(TAX, 'references', ref)).split('\n');
      lines.forEach((l, i) => {
        if (/^\s*```/.test(l) && !isInFence(lines, i)) assert.match(l, /^\s*```[a-z]+/, `${ref}:${i + 1} code fence without language`);
      });
    }
  });

  test('EC-2: security classes are cross-referenced to aidlc-security-checklist, not duplicated', () => {
    const skill = read(join(TAX, 'SKILL.md'));
    assertItem(prose(skill), [/aidlc-security-checklist/, /security/i], 'cross-reference');
    for (const ref of readdirSync(join(TAX, 'references'))) {
      const headings = read(join(TAX, 'references', ref)).split('\n').filter((l) => /^#{1,6} /.test(l));
      for (const h of headings) assert.doesNotMatch(h, /injection|traversal|ssrf|xss|deserializ|authori[sz]ation/i, `${ref}: security class heading ${h}`);
    }
  });

  test('design 5.8: adapted files of the skill carry headers naming only sources 3, 4, 5 of the notices', () => {
    const row = notices().rows['.claude/skills/aidlc-edge-case-taxonomy/**'];
    assert.deepEqual(row, ['3', '4', '5']);
    assertHeader(read(join(TAX, 'references/silent-failures.md')), ['3'], row);
    assertHeader(read(join(TAX, 'references/do-not-report.md')), ['4'], row);
    assertHeader(read(join(TAX, 'references/boundary-classes.md')), ['5'], row);
  });

  test('every file of the skill and both role files stay within the agent-specific .claude/ location', () => {
    const walk = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
    for (const f of walk(TAX)) assert.ok(f.startsWith(join(ROOT, '.claude/skills/aidlc-edge-case-taxonomy/')));
  });
});

describe('dry run on fixtures', () => {
  test('functional: output is a valid aidlc-findings/v1 report of the functional role for the fixture tree', () => {
    const doc = dryRun('functional');
    const meta = JSON.parse(read(join(BOLT, 'dry-run', 'functional.run.json')));
    assert.equal(doc.role, 'functional');
    assert.equal(doc.bolt, 'fx-slugify-titles');
    assert.equal(doc.base_commit, meta.base_commit);
    assert.equal(doc.reviewed_tree, meta.reviewed_tree);
    assertLocations('functional', doc);
    const files = doc.coverage.map((c) => c.file);
    for (const f of ['src/slug.js', 'src/slug.test.js']) assert.ok(files.includes(f), `coverage of ${f}`);
    const plan = fixtureFile('functional', 'memory-bank/bolts/fx-slugify-titles/vc-01-plan.md');
    const criteria = [...plan.matchAll(/`(slugify-titles#(?:AC|EC)-\d+)`/g)].map((m) => m[1]);
    assert.deepEqual(doc.ac_verdicts.map((a) => a.ref).sort(), [...new Set(criteria)].sort(), 'one verdict per criterion of the plan');
    assert.match(meta.reply.trim(), /^\S+functional\.json: critical \d+, high \d+, medium \d+, low \d+, info \d+$/, 'one-line reply');
  });

  test('functional AC-3: unmet criterion -> not_compliant with evidence and an ac-not-met finding with repro sketch', () => {
    const doc = dryRun('functional');
    const v = doc.ac_verdicts.find((a) => a.ref === 'slugify-titles#AC-2');
    assert.equal(v?.verdict, 'not_compliant');
    assert.ok(v.evidence.length > 0);
    const f = doc.findings.find((x) => x.category === 'ac-not-met' && refOf(x).includes('slugify-titles#AC-2'));
    assert.ok(f, 'ac-not-met finding for slugify-titles#AC-2');
    assert.notEqual(f.repro.kind, 'none');
    assert.ok(nonEmpty(f.repro.sketch), 'repro sketch');
  });

  test('functional AC-4: tautological test -> weak-assertion finding on the test file', () => {
    const doc = dryRun('functional');
    const f = doc.findings.find((x) => x.category === 'weak-assertion' && x.location.file === 'src/slug.test.js');
    assert.ok(f, 'weak-assertion finding in src/slug.test.js');
    const lines = fixtureFile('functional', 'src/slug.test.js').split('\n');
    const tautology = lines.findIndex((l) => l.includes("trimmed.replace(/^-+|-+$/g, '')")) + 1;
    assert.ok(doc.findings.some((x) => x.category === 'weak-assertion' && x.location.line_start <= tautology && tautology <= x.location.line_end), 'cites the tautological assertion');
  });

  test('functional EC-1: manual criterion -> needs_human_verification and no finding', () => {
    const doc = dryRun('functional');
    assert.equal(doc.ac_verdicts.find((a) => a.ref === 'slugify-titles#EC-1')?.verdict, 'needs_human_verification');
    assert.ok(!doc.findings.some((x) => refOf(x).includes('slugify-titles#EC-1')), 'no finding for the manual criterion');
  });

  test('functional EC-2: ambiguous criterion -> needs_decision finding', () => {
    const doc = dryRun('functional');
    assert.ok(doc.findings.some((x) => x.needs_decision === true && refOf(x).includes('slugify-titles#AC-4')), 'needs_decision finding for slugify-titles#AC-4');
  });

  test('functional EC-3: every standards-violation finding quotes an existing rule of the fixture standards', () => {
    const doc = dryRun('functional');
    for (const f of doc.findings.filter((x) => x.category === 'standards-violation')) {
      const rule = f.evidence.find((e) => e.role === 'rule');
      assert.ok(rule, `${f.title}: rule evidence`);
      const [file, line] = rule.ref.split(':');
      const text = fixtureFile('functional', file);
      assert.ok(text && /standards/.test(file), `${f.title}: rule cites a standards file`);
      assert.ok(nonEmpty(text.split('\n')[Number(line.split('-')[0]) - 1]), `${f.title}: cited rule line exists`);
    }
  });

  test('edge-case: output is a valid aidlc-findings/v1 report of the edge-case role for the fixture tree', () => {
    const doc = dryRun('edge-case');
    const meta = JSON.parse(read(join(BOLT, 'dry-run', 'edge-case.run.json')));
    assert.equal(doc.role, 'edge-case');
    assert.equal(doc.bolt, 'fx-score-summary');
    assert.equal(doc.base_commit, meta.base_commit);
    assert.equal(doc.reviewed_tree, meta.reviewed_tree);
    assert.deepEqual(doc.ac_verdicts, []);
    assertLocations('edge-case', doc);
    assert.ok(doc.coverage.some((c) => c.file === 'src/score.js'), 'coverage of src/score.js');
    assert.match(meta.reply.trim(), /^\S+edge-case\.json: critical \d+, high \d+, medium \d+, low \d+, info \d+$/, 'one-line reply');
  });

  test('edge-case AC-4: unchecked empty input -> schema-valid finding with a failing test sketch', () => {
    const doc = dryRun('edge-case');
    const f = doc.findings.find((x) => x.location.file === 'src/score.js' && /empty|\[\]|no scores|zero (scores|entries)/i.test(`${x.trigger} ${x.claim}`));
    assert.ok(f, 'finding for summarize([])');
    assert.ok(['test', 'property'].includes(f.repro.kind), 'repro is a test or property');
    assert.match(f.repro.sketch, /summarize\(\s*\[\s*\]\s*\)/, 'sketch calls summarize([])');
  });

  test('edge-case AC-3: every finding of severity >= medium has trigger, impact, guard snippet and repro sketch', () => {
    const doc = dryRun('edge-case');
    const blocking = doc.findings.filter((x) => SEVERITY_RANK[x.severity] >= SEVERITY_RANK.medium);
    assert.ok(blocking.length > 0, 'at least one finding of severity >= medium');
    for (const f of blocking) {
      assert.ok(nonEmpty(f.trigger) && nonEmpty(f.impact), `${f.title}: trigger and impact`);
      assert.ok(f.evidence.some((e) => e.role === 'missing-guard' && nonEmpty(e.note)), `${f.title}: guard snippet in missing-guard evidence`);
      assert.ok(f.repro.kind !== 'none' && nonEmpty(f.repro.sketch), `${f.title}: repro sketch`);
    }
  });

  test('edge-case EC-1: the unused import a linter catches is not reported', () => {
    const doc = dryRun('edge-case');
    const lines = fixtureFile('edge-case', 'src/score.js').split('\n');
    const importLine = lines.findIndex((l) => l.includes("import { readFileSync } from 'node:fs'")) + 1;
    for (const f of doc.findings) {
      assert.ok(!(f.location.file === 'src/score.js' && f.location.line_start <= importLine && importLine <= f.location.line_end), `${f.title}: reports the unused import`);
      assert.doesNotMatch(`${f.title} ${f.claim}`, /unused|readFileSync/i, `${f.title}: reports the unused import`);
    }
  });

  // EN: Refined with coordinator approval: a finding may mention negative points (for example as an input of a rounding
  // EN: defect) as long as it does not dispute that they are included; the non-report is shown by citing the story.
  // RU: Уточнено с одобрения координатора: находка может упоминать отрицательные очки (например, как вход дефекта
  // RU: округления), если не оспаривает их учёт; отказ от находки подтверждается ссылкой на историю.
  test('edge-case EC-2: negative points, allowed by the story, are not reported; the story is cited', () => {
    const doc = dryRun('edge-case');
    for (const f of doc.findings) {
      const text = `${f.title} ${f.claim}`;
      assert.ok(
        !(/negative|penalt/i.test(text) && /includ|allow|should (not|be excluded)|reject/i.test(text)),
        `${f.title}: disputes the story-allowed inclusion of negative points`,
      );
    }
    const note = doc.coverage.find((c) => c.file === 'src/score.js')?.note ?? '';
    assert.match(note, /score-summary\.md/, 'coverage note of src/score.js cites the story file');
    assert.match(note, /EC-1/, 'coverage note of src/score.js cites the story edge case EC-1');
  });
});
