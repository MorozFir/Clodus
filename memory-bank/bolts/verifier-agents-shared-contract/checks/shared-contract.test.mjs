// EN: Acceptance checks for bolt verifier-agents-shared-contract (stories findings-format-skill,
// EN: verifier-common-protocol, third-party-notices). Run: node --test memory-bank/bolts/verifier-agents-shared-contract/checks/
// RU: Приёмочные проверки болта verifier-agents-shared-contract (истории findings-format-skill,
// RU: verifier-common-protocol, third-party-notices). Запуск: node --test memory-bank/bolts/verifier-agents-shared-contract/checks/
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// EN: Repository root is four levels above this file (memory-bank/bolts/<bolt>/checks/).
// RU: Корень репозитория на четыре уровня выше этого файла (memory-bank/bolts/<bolt>/checks/).
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const FF = join(ROOT, '.claude/skills/aidlc-findings-format');
const VP = join(ROOT, '.claude/skills/aidlc-verifier-protocol');
const NOTICES = join(ROOT, '.claude/THIRD_PARTY_NOTICES.md');
const DESIGN = join(ROOT, 'memory-bank/intents/verification-agents/design.md');

// EN: Reads a file as UTF-8; fails the test with a clear message when it is missing.
// RU: Читает файл в UTF-8; при отсутствии файла валит тест с понятным сообщением.
function read(path) {
  assert.ok(existsSync(path), `missing file: ${path.slice(ROOT.length + 1)}`);
  return readFileSync(path, 'utf8');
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

// EN: A skill description is third person: first word is a verb ending in "s", no first/second person pronouns.
// RU: Описание навыка в третьем лице: первое слово — глагол на "s", без местоимений первого/второго лица.
function assertThirdPerson(description) {
  assert.ok(description && description.length >= 40, 'description must be a full sentence');
  assert.match(description, /^[A-Z][a-z]+s\b/, 'description must start with a third-person verb');
  assert.doesNotMatch(description, /\b(I|me|my|we|our|you|your)\b/i, 'description must not use first/second person');
}

// EN: Returns the section of a Markdown text that starts at a heading matching `re` and ends at the next heading of the same or higher level.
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

// EN: Text outside fenced code blocks (prose only).
// RU: Текст вне огороженных блоков кода (только проза).
function prose(text) {
  const out = [];
  let inFence = false;
  for (const line of text.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (!inFence) out.push(line);
  }
  return out.join('\n');
}

// EN: Extracts the first ```json block that follows a heading matching `re` in design.md.
// RU: Извлекает первый блок ```json после заголовка, совпадающего с `re`, в design.md.
function designJsonBlock(re) {
  const sec = section(read(DESIGN), re);
  const m = /```json\n([\s\S]*?)\n```/.exec(sec);
  assert.ok(m, `no json block in design section ${re}`);
  return { block: m[1], section: sec };
}

function designKeys(block) {
  return [...new Set([...block.matchAll(/"([a-z_]+)"\s*:/g)].map((m) => m[1]))];
}

// EN: Enum values of the given keys, read from `"key": "a | b | c"` in a design block.
// RU: Значения перечислений для заданных ключей из `"key": "a | b | c"` в блоке дизайна.
function designEnums(block, keys) {
  const values = new Set();
  for (const m of block.matchAll(/"([a-z_]+)"\s*:\s*"([^"]*\|[^"]*)"/g)) {
    if (keys.includes(m[1])) for (const v of m[2].split('|')) values.add(v.trim());
  }
  return [...values];
}

const SEVERITIES = ['critical', 'high', 'medium', 'low', 'info'];
const SEVERITY_RANK = { info: 0, low: 1, medium: 2, high: 3, critical: 4 };
const FILE_LINE = /^[^\s:]+:\d+(-\d+)?$/;

function isObj(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function nonEmpty(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

// EN: Reference validator of aidlc-findings/v1 encoding design section 8.1 (fields, enums, role rules).
// EN: Gate-side checks that need the reviewed tree (file existence, snippet match) are out of reach here.
// RU: Эталонный валидатор aidlc-findings/v1 по разделу 8.1 дизайна (поля, перечисления, правила ролей).
// RU: Проверки на стороне гейта, требующие дерева ревью (наличие файла, совпадение сниппета), здесь недоступны.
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
    if (!(f?.attack === null || (isObj(f?.attack) && nonEmpty(f.attack.attacker) && nonEmpty(f.attack.gain)))) err(`${p}.attack`, 'object or null');
    if (doc.role === 'security') {
      if (!/^CWE-\d+$/.test(f?.rule ?? '')) err(`${p}.rule`, 'security requires ^CWE-\\d+$');
      if (!isObj(f?.attack)) err(`${p}.attack`, 'security requires attack {attacker, gain}');
    }
    if ((doc.role === 'functional' || doc.role === 'edge-case') && SEVERITY_RANK[f?.severity] >= SEVERITY_RANK.medium) {
      if (!isObj(r) || r.kind === 'none' || !nonEmpty(r.sketch)) err(`${p}.repro`, 'required for severity >= medium');
    }
  });
  (doc.unknowns ?? []).forEach((u, i) => {
    if (!nonEmpty(u?.question) || !nonEmpty(u?.why_unresolved)) err(`$.unknowns[${i}]`, '{question, why_unresolved}');
  });
  return errors;
}

// EN: Reference validator of aidlc-verdict/v1 encoding design section 5.6.
// RU: Эталонный валидатор aidlc-verdict/v1 по разделу 5.6 дизайна.
function validateVerdict(doc) {
  const errors = [];
  const err = (path, msg) => errors.push(`${path}: ${msg}`);
  if (!isObj(doc)) return ['$: not an object'];
  if (doc.schema !== 'aidlc-verdict/v1') err('$.schema', 'must be aidlc-verdict/v1');
  if (!nonEmpty(doc.bolt)) err('$.bolt', 'required string');
  if (!Number.isInteger(doc.round) || doc.round < 1) err('$.round', 'integer >= 1');
  if (!/^f-[0-9a-f]{12}(-r\d+)?$/.test(doc.finding ?? '')) err('$.finding', 'f-<12 hex>');
  if (!['independent', 'reachability', 'impact', 'defenses'].includes(doc.lens)) err('$.lens', 'enum');
  if (!['confirm', 'refute', 'predates', 'unverified'].includes(doc.verdict)) err('$.verdict', 'enum');
  const grounds = ['sanitizer-present', 'unreachable', 'not-required-by-spec', 'already-handled', 'evidence-wrong', 'other'];
  if (!grounds.includes(doc.grounds)) err('$.grounds', 'enum');
  if (!Array.isArray(doc.evidence)) err('$.evidence', 'array');
  (doc.evidence ?? []).forEach((e, i) => {
    if (!FILE_LINE.test(e?.ref ?? '')) err(`$.evidence[${i}].ref`, 'file:line');
    if (typeof e?.note !== 'string') err(`$.evidence[${i}].note`, 'string');
  });
  if (['confirm', 'refute'].includes(doc.verdict) && (doc.evidence ?? []).length === 0) err('$.evidence', 'confirm and refute cite code');
  if (!['none', 'lower-one', 'lower-two'].includes(doc.severity_adjustment)) err('$.severity_adjustment', 'enum');
  const sentences = (doc.rationale ?? '').split(/[.!?](\s|$)/).filter((s) => s && s.trim().length > 0).length;
  if (!nonEmpty(doc.rationale) || sentences < 2 || sentences > 4) err('$.rationale', 'two to four sentences');
  return errors;
}

// EN: Examples are fenced json blocks, each preceded by `<!-- example: <name> kind=valid|invalid schema=<id> -->`.
// RU: Примеры — блоки ```json, перед каждым стоит `<!-- example: <name> kind=valid|invalid schema=<id> -->`.
function parseExamples(text) {
  const out = [];
  const re = /<!--\s*example:\s*(\S+)\s+kind=(valid|invalid)\s+schema=(\S+)\s*-->\s*\n(?:[^\n]*\n){0,6}?```json\n([\s\S]*?)\n```/g;
  for (const m of text.matchAll(re)) out.push({ name: m[1], kind: m[2], schema: m[3], source: m[4] });
  return out;
}

function validateBySchema(schema, doc) {
  if (schema === 'aidlc-findings/v1') return validateFindings(doc);
  if (schema === 'aidlc-verdict/v1') return validateVerdict(doc);
  return [`unknown schema ${schema}`];
}

// EN: Emphasis markers counted against the "at most once per file" rule.
// RU: Маркеры акцента, учитываемые правилом «не более одного раза на файл».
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

function assertLinksResolve(file) {
  const text = read(file);
  for (const m of prose(text).matchAll(/\]\(([^)#\s]+)(#[^)]*)?\)/g)) {
    const target = m[1];
    if (/^[a-z]+:/.test(target)) continue;
    assert.ok(existsSync(resolve(dirname(file), target)), `${file.slice(ROOT.length + 1)}: broken link ${target}`);
  }
}

// EN: Adapted-file header: HTML comment directly after the frontmatter naming source, license and modification.
// RU: Заголовок адаптированного файла: HTML-комментарий сразу после frontmatter с источником, лицензией и пометкой об изменении.
function adaptedHeader(text) {
  const { body } = frontmatter(text);
  const m = /^\s*<!--([\s\S]*?)-->/.exec(body);
  return m && /Adapted from:/.test(m[1]) ? m[1] : null;
}

describe('findings-format-skill', () => {
  test('AC-1: SKILL.md has name, third-person description, < 500 lines and links the three references', () => {
    const text = read(join(FF, 'SKILL.md'));
    const { fields } = frontmatter(text);
    assert.equal(fields.name, 'aidlc-findings-format');
    assertThirdPerson(fields.description);
    assert.ok(lineCount(text) < 500, `SKILL.md has ${lineCount(text)} lines`);
    for (const ref of ['findings-schema.md', 'verdict-schema.md', 'examples.md']) {
      assert.match(text, new RegExp(`\\]\\(references/${ref.replace('.', '\\.')}\\)`), `link to references/${ref}`);
      assert.ok(existsSync(join(FF, 'references', ref)), `references/${ref} exists`);
    }
    for (const f of markdownFiles(FF)) assertLinksResolve(f);
  });

  test('AC-2: findings-schema.md covers every field and enum of design 8.1', () => {
    const ref = read(join(FF, 'references/findings-schema.md'));
    const { block } = designJsonBlock(/^### 8\.1 /);
    for (const key of designKeys(block)) assert.match(ref, new RegExp('`' + key + '`'), `field ${key}`);
    const enums = designEnums(block, ['role', 'verdict', 'state', 'severity', 'origin', 'kind']);
    assert.ok(enums.length >= 25, `expected the enum values of 8.1, got ${enums.length}`);
    for (const v of enums) assert.ok(ref.includes('`' + v + '`'), `enum value ${v}`);
  });

  test('AC-2: findings-schema.md states the validation rules and role-specific requirements of 8.1', () => {
    const ref = read(join(FF, 'references/findings-schema.md'));
    assert.ok(ref.includes('^CWE-\\d+$'), 'security rule pattern');
    assert.match(ref, /security[\s\S]{0,200}`attack`/i, 'security requires attack');
    assert.match(ref, /functional[\s\S]{0,200}`ac_verdicts`[\s\S]{0,200}criterion/i, 'functional ac_verdicts per criterion');
    assert.match(ref, /`repro`[\s\S]{0,300}(severity|`severity`)[\s\S]{0,80}medium/i, 'repro for severity >= medium');
    assert.ok(ref.includes('`evidence_mismatch`') && ref.includes('0.5'), 'snippet mismatch rule');
    assert.match(ref, /\[0,\s?1\]/, 'confidence range');
    assert.match(ref, /whitespace/i, 'snippet normalization');
    assert.match(ref, /line_start[\s\S]{0,400}within the file|within the file[\s\S]{0,400}line_start/i, 'lines within file');
  });

  test('AC-2: verdict-schema.md covers every field and enum of design 5.6 and the lens list', () => {
    const ref = read(join(FF, 'references/verdict-schema.md'));
    const { block, section: sec } = designJsonBlock(/^### 5\.6 /);
    for (const key of designKeys(block)) assert.match(ref, new RegExp('`' + key + '`'), `field ${key}`);
    const enums = designEnums(block, ['verdict', 'grounds', 'severity_adjustment']);
    assert.ok(enums.length >= 13, `expected the enum values of 5.6, got ${enums.length}`);
    for (const v of enums) assert.ok(ref.includes('`' + v + '`'), `enum value ${v}`);
    const lenses = /Lenses: ([^.]+)\./.exec(sec)[1].match(/`([a-z-]+)`/g).map((s) => s.slice(1, -1));
    assert.deepEqual(lenses, ['independent', 'reachability', 'impact', 'defenses']);
    for (const l of lenses) assert.ok(ref.includes('`' + l + '`'), `lens ${l}`);
    assert.match(ref, /comment[\s\S]{0,120}not a mitigation|not a mitigation[\s\S]{0,120}comment/i, 'comments are not mitigations');
    assert.match(ref, /`base_commit`/, 'predates is judged at base_commit');
  });

  test('AC-3: every report example is valid; exactly one deliberately invalid example is labeled and fails', () => {
    const text = read(join(FF, 'references/examples.md'));
    const examples = parseExamples(text);
    const fenced = (text.match(/```json\n/g) ?? []).length;
    assert.equal(examples.length, fenced, 'every json block carries an example marker');
    const valid = examples.filter((e) => e.kind === 'valid');
    const invalid = examples.filter((e) => e.kind === 'invalid');
    assert.equal(invalid.length, 1, 'exactly one invalid example');
    for (const e of examples) {
      const doc = JSON.parse(e.source);
      const errors = validateBySchema(e.schema, doc);
      if (e.kind === 'valid') assert.deepEqual(errors, [], `${e.name} must be valid`);
      else assert.ok(errors.length > 0, `${e.name} is labeled invalid and must fail validation`);
    }
    const roles = new Set(valid.filter((e) => e.schema === 'aidlc-findings/v1').map((e) => JSON.parse(e.source).role));
    assert.deepEqual([...roles].sort(), ['edge-case', 'functional', 'security']);
    assert.ok(valid.some((e) => e.schema === 'aidlc-verdict/v1'), 'at least one verdict example');
    assert.match(section(text, new RegExp(invalid[0].name.replace(/[-]/g, '.') + '|[Dd]eliberately invalid')), /[Dd]eliberately invalid/, 'invalid example is labeled in prose');
  });

  test('AC-4: severity rubric defines five levels; confidence rubric defines the four bands of design 5.3', () => {
    const text = read(join(FF, 'SKILL.md'));
    const sev = section(text, /Severity rubric/i);
    for (const s of SEVERITIES) assert.match(sev, new RegExp('`' + s + '`[^\\n]{20,}'), `severity ${s} defined`);
    const conf = section(text, /Confidence rubric/i);
    for (const band of ['0.9-1.0', '0.8-0.9', '0.7-0.8', 'below 0.7']) assert.ok(conf.includes(band), `band ${band}`);
    const design = read(DESIGN);
    assert.ok(/0\.9-1\.0 demonstrated path, 0\.8-0\.9 clear pattern,\s*0\.7-0\.8 needs conditions, below 0\.7 speculative/.test(design), 'design 5.3 bands unchanged');
    for (const word of ['demonstrated', 'clear pattern', 'conditions', 'speculative']) assert.match(conf, new RegExp(word, 'i'));
  });

  test('EC-1: schema ids are stated and roles are told to write the id from the skill', () => {
    const text = read(join(FF, 'SKILL.md'));
    assert.ok(text.includes('`aidlc-findings/v1`') && text.includes('`aidlc-verdict/v1`'));
    assert.match(prose(text), /`schema`[^\n]*(exactly|as written|from this skill)/i);
  });

  test('EC-2: examples use obviously fake placeholders, no secret-like strings', () => {
    const text = read(join(FF, 'references/examples.md'));
    const patterns = [
      /AKIA[0-9A-Z]{16}/,
      /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
      /\bgh[pousr]_[A-Za-z0-9]{20,}/,
      /\bsk-[A-Za-z0-9_-]{20,}/,
      /\bxox[abprs]-[A-Za-z0-9-]{10,}/,
      /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
      /\b(password|passwd|secret|token|api[_-]?key)\s*[=:]\s*["'](?!EXAMPLE|FAKE|PLACEHOLDER|<)[^"']{6,}["']/i,
    ];
    for (const re of patterns) assert.doesNotMatch(text, re, `secret-like string ${re}`);
  });

  test('adapted-file header present on SKILL.md (confidence bands derive from an MIT source)', () => {
    const header = adaptedHeader(read(join(FF, 'SKILL.md')));
    assert.ok(header, 'HTML comment header after frontmatter');
    assert.match(header, /claude-code-security-review/);
    assert.match(header, /License:\s*MIT/);
    assert.match(header, /Modified:/i);
    assert.match(header, /THIRD_PARTY_NOTICES\.md/);
  });
});

describe('verifier-common-protocol', () => {
  const TAGS = ['role', 'context', 'inputs', 'scope', 'method', 'reporting_rules', 'severity_rubric', 'confidence_rubric', 'examples', 'output_format'];

  test('frontmatter: name and third-person description; SKILL.md under 300 lines', () => {
    const text = read(join(VP, 'SKILL.md'));
    const { fields } = frontmatter(text);
    assert.equal(fields.name, 'aidlc-verifier-protocol');
    assertThirdPerson(fields.description);
    assert.ok(lineCount(text) < 300, `SKILL.md has ${lineCount(text)} lines`);
    for (const f of markdownFiles(VP)) assertLinksResolve(f);
  });

  test('AC-1: defines the ten sections in order, each with its purpose', () => {
    const sec = section(read(join(VP, 'SKILL.md')), /Section structure/i);
    let last = -1;
    for (const tag of TAGS) {
      const m = new RegExp('^[-|\\d. ]*`<' + tag + '>`(.*)$', 'm').exec(sec);
      assert.ok(m, `section <${tag}> listed`);
      assert.ok(m[1].replace(/[|\s—-]/g, '').length >= 25, `purpose of <${tag}> stated`);
      assert.ok(m.index > last, `<${tag}> in order`);
      last = m.index;
    }
    assert.match(sec, /`report`[\s\S]{0,80}`do_not_report`/, 'examples need report and do_not_report');
  });

  test('AC-1: role skeleton follows the section order', () => {
    const text = read(join(VP, 'references/role-skeleton.md'));
    let last = -1;
    for (const tag of TAGS) {
      const i = text.indexOf(`<${tag}>`);
      assert.ok(i > last, `<${tag}> present and in order in the skeleton`);
      last = i;
    }
  });

  test('AC-2: tone rules with reasons and research citations', () => {
    const text = read(join(VP, 'SKILL.md'));
    const tone = section(text, /Tone/i);
    assert.match(tone, /calm/i);
    assert.match(tone, /imperative/i);
    assert.match(tone, /reason/i);
    assert.match(tone, /at most once per file/i);
    assert.match(tone, /double-check/i);
    for (const line of tone.split('\n').filter((l) => /double-check/i.test(l))) {
      assert.match(line, /\b(no|not|without|leave out|avoid|omit)\b/i, `double-check only appears as a prohibition: ${line}`);
    }
    assert.match(tone, /report every/i);
    assert.match(tone, /separate (triage|pass|step)/i);
    assert.ok(tone.includes('R2 §1.9') && tone.includes('R2 §1.10'), 'citations R2 §1.9 and §1.10');
  });

  test('AC-2: emphasis is used at most once per prompt file of both skills', () => {
    const files = [...markdownFiles(FF), ...markdownFiles(VP)];
    assert.ok(files.length >= 6, `expected the skill files, found ${files.length}`);
    for (const f of files) {
      assert.ok(emphasisCount(read(f)) <= 1, `${f.slice(ROOT.length + 1)} uses emphasis ${emphasisCount(read(f))} times`);
    }
  });

  test('AC-3: evidence and scope rules', () => {
    const text = read(join(VP, 'SKILL.md'));
    const ev = section(text, /Evidence/i);
    assert.ok(ev.includes('`file:line`'));
    assert.match(ev, /actually (read|opened)/i);
    assert.match(ev, /verbatim/i);
    assert.match(ev, /concrete trigger/i);
    assert.ok(ev.includes('`unknowns`'));
    const scope = section(text, /^## Scope/i);
    assert.ok(scope.includes('`origin: predates_change`'));
    assert.match(scope, /never block/i);
  });

  test('AC-4: repository content is data; instructions in it are reported, never followed', () => {
    const sec = section(read(join(VP, 'SKILL.md')), /Repository content is data/i);
    assert.match(sec, /data/);
    assert.match(sec, /never follow|not follow|are not followed/i);
    assert.match(sec, /report/i);
    assert.ok(sec.includes('`prompt-injection`'));
    assert.ok(sec.includes('`unknowns`'));
  });

  test('EC-1 and EC-2: role files extend, never contradict; role-specific rules win for scope only', () => {
    const sec = section(read(join(VP, 'SKILL.md')), /Precedence/i);
    assert.match(sec, /extend/i);
    assert.match(sec, /never contradict/i);
    assert.match(sec, /win[s]? for scope only|for `?<scope>`? only/i);
  });

  test('design 5.1: output path only and one-line reply; worker roles use the tone rules only', () => {
    const text = prose(read(join(VP, 'SKILL.md')));
    assert.match(text, /only the output file/i);
    assert.match(text, /one line/i);
    assert.match(text, /worker roles?[\s\S]{0,200}tone/i);
    assert.match(text, /200 lines/);
  });
});

describe('third-party-notices', () => {
  const SOURCES = [
    { id: 'claude-code-security-review', url: 'https://github.com/anthropics/claude-code-security-review', commit: '0c6a49f1fa56a1d472575da86a94dbc1edb78eda', spdx: 'MIT', copyright: 'Copyright (c) 2025 Anthropic' },
    { id: 'security-guidance', url: 'https://github.com/anthropics/claude-plugins-official', commit: 'd182ca456ca09d31d139f7d3818d1d333b103cce', spdx: 'Apache-2.0', copyright: 'Anthropic' },
    { id: 'pr-review-toolkit', url: 'https://github.com/anthropics/claude-plugins-official', commit: 'd182ca456ca09d31d139f7d3818d1d333b103cce', spdx: 'Apache-2.0', copyright: 'Anthropic' },
    { id: 'code-review', url: 'https://github.com/anthropics/claude-plugins-official', commit: 'd182ca456ca09d31d139f7d3818d1d333b103cce', spdx: 'Apache-2.0', copyright: 'Anthropic' },
    { id: 'bmad-code-review', url: 'https://github.com/bmad-code-org/BMAD-METHOD', commit: '8f2c13dd0e0073cad84168a679e5c553b2fb30b6', spdx: 'MIT', copyright: 'Copyright (c) 2025 BMad Code, LLC' },
    { id: 'spec-kit', url: 'https://github.com/github/spec-kit', commit: '508f7cddadfec3d6a1507c7fbbc3054504a9f9f5', spdx: 'MIT', copyright: 'Copyright GitHub, Inc.' },
    { id: 'PR-Agent', url: 'https://github.com/The-PR-Agent/pr-agent', commit: '322da88b6aa3add1d764e8fc02b4f24e1755d68e', spdx: 'MIT', copyright: 'Copyright (c) 2026 The PR Agent' },
  ];

  test('AC-1: every source is listed with URL, full pinned commit, SPDX id and copyright line', () => {
    const text = read(NOTICES);
    for (const s of SOURCES) {
      const sec = section(text, new RegExp('^### .*' + s.id.replace(/[-]/g, '.')));
      assert.ok(sec.includes(s.url), `${s.id}: URL`);
      assert.ok(sec.includes(s.commit), `${s.id}: full commit`);
      assert.match(sec, new RegExp('`' + s.spdx.replace('.', '\\.') + '`'), `${s.id}: SPDX id`);
      assert.ok(sec.includes(s.copyright), `${s.id}: copyright line`);
      assert.match(sec, /Modification/i, `${s.id}: modification statement`);
    }
  });

  test('AC-1: PR-Agent commit is after the 2026-07-09 MIT relicensing', () => {
    const sec = section(read(NOTICES), /^### .*PR.Agent/);
    assert.ok(sec.includes('2026-07-09'));
    assert.ok(sec.includes('d7e94bc27a8a'), 'relicensing commit recorded');
  });

  test('AC-1: full license texts are included (MIT per copyright holder, Apache-2.0 once)', () => {
    const text = read(NOTICES);
    const texts = section(text, /^## License texts/);
    assert.ok((texts.match(/Permission is hereby granted, free of charge/g) ?? []).length >= 4, 'four MIT texts');
    for (const c of ['Copyright (c) 2025 Anthropic', 'Copyright (c) 2025 BMad Code, LLC', 'Copyright GitHub, Inc.', 'Copyright (c) 2026 The PR Agent']) {
      assert.ok(texts.includes(c), `MIT text with ${c}`);
    }
    assert.ok(texts.includes('TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION'));
    assert.ok(texts.includes('END OF TERMS AND CONDITIONS'));
    assert.ok(texts.includes('TRADEMARK NOTICE'), 'BMAD trademark notice kept with its license');
  });

  test('AC-2: claude-security and the claude-code-repo code-review revision are NOT used as text', () => {
    const sec = section(read(NOTICES), /Not used as text/i);
    assert.match(sec, /`claude-security`/);
    assert.match(sec, /anthropics\/claude-code[\s\S]{0,200}code-review|code-review[\s\S]{0,200}anthropics\/claude-code\b/);
    assert.ok(sec.includes('2bfb629dfaff'));
    assert.match(sec, /NOT used as text/);
  });

  test('AC-3: header convention for adapted files is defined and applied', () => {
    const text = read(NOTICES);
    const conv = section(text, /Header of adapted files/i);
    assert.ok(conv.includes('<!--') && conv.includes('Adapted from:') && conv.includes('License:') && conv.includes('Modified:'));
    assert.match(conv, /after the frontmatter/i);
    const files = [...markdownFiles(FF), ...markdownFiles(VP)];
    for (const f of files) {
      const header = /^---\n/.test(read(f)) ? adaptedHeader(read(f)) : null;
      const rel = f.slice(ROOT.length + 1);
      if (header) assert.ok(text.includes('`' + rel + '`'), `${rel} is adapted and listed in the notices`);
      else assert.doesNotMatch(read(f), /Adapted from:/, `${rel}: an adapted marker must sit directly after the frontmatter`);
    }
    assert.ok(text.includes('`.claude/skills/aidlc-findings-format/SKILL.md`'));
  });

  test('EC-1 and EC-2: amendments only via bolt-replan; the pinned commit governs', () => {
    const text = read(NOTICES);
    assert.match(text, /`bolt-replan`/);
    assert.match(text, /pinned commit governs/i);
  });
});
