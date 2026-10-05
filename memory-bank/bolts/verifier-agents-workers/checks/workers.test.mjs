// EN: Acceptance checks for bolt verifier-agents-workers (stories test-author-agent, implementer-agent,
// EN: finding-refuter-agent). Run: node --test memory-bank/bolts/verifier-agents-workers/checks/
// RU: Приёмочные проверки болта verifier-agents-workers (истории test-author-agent, implementer-agent,
// RU: finding-refuter-agent). Запуск: node --test memory-bank/bolts/verifier-agents-workers/checks/
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

// EN: Repository root is four levels above this file (memory-bank/bolts/<bolt>/checks/).
// RU: Корень репозитория на четыре уровня выше этого файла (memory-bank/bolts/<bolt>/checks/).
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const BOLT = join(ROOT, 'memory-bank/bolts/verifier-agents-workers');
const AGENTS = join(ROOT, '.claude/agents');
const TEST_AUTHOR = join(AGENTS, 'aidlc-test-author.md');
const IMPLEMENTER = join(AGENTS, 'aidlc-implementer.md');
const REFUTER = join(AGENTS, 'aidlc-finding-refuter.md');
const FIXTURES = join(BOLT, 'fixtures');
const DRY_RUN = join(BOLT, 'dry-run');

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

function toolSet(value) {
  return new Set(String(value ?? '').split(',').map((t) => t.trim()).filter(Boolean));
}

// EN: A description is third person: first word is a verb ending in "s", no first/second person pronouns.
// RU: Описание в третьем лице: первое слово — глагол на "s", без местоимений первого/второго лица.
function assertThirdPerson(description) {
  assert.ok(description && description.length >= 40, 'description must be a full sentence');
  assert.match(description, /^[A-Z][a-z]+s\b/, 'description must start with a third-person verb');
  assert.doesNotMatch(description, /\b(I|me|my|we|our|you|your)\b/i, 'description must not use first/second person');
}

// EN: Returns the section of a Markdown text that starts at a heading matching `re` and ends at the next heading of the same or higher level.
// RU: Возвращает раздел Markdown от заголовка, совпадающего с `re`, до следующего заголовка того же или более высокого уровня.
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

// EN: Body of an XML-tagged section such as <method>...</method>.
// RU: Тело раздела в XML-тегах, например <method>...</method>.
function tag(text, name) {
  const m = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(text);
  assert.ok(m, `missing section <${name}>`);
  return m[1];
}

// EN: Prose collapsed to single spaces, so phrase checks do not depend on line wrapping.
// RU: Проза со схлопнутыми пробелами, чтобы проверки фраз не зависели от переносов строк.
function flat(text) {
  return text.replace(/\s+/g, ' ');
}

// EN: Emphasis markers counted against the "at most once per file" rule (same rule as the shared-contract checks).
// RU: Маркеры акцента для правила «не более одного раза на файл» (то же правило, что в проверках shared-contract).
function emphasisCount(text) {
  const p = prose(text);
  const words = p.match(/\b(IMPORTANT|CRITICAL|MUST|NEVER|ALWAYS|NON-NEGOTIABLE)\b/g) ?? [];
  const bold = p.match(/\*\*[^*\n]+\*\*/g) ?? [];
  const icons = p.match(/[⛔🚫⚠❗]/gu) ?? [];
  return words.length + bold.length + icons.length;
}

// EN: Checks shared by the three role files: frontmatter shape, size, tone, original text.
// RU: Проверки, общие для трёх файлов ролей: форма frontmatter, размер, тон, оригинальный текст.
function assertRoleFileBasics(path, name) {
  const text = read(path);
  const { fields, body } = frontmatter(text);
  assert.equal(fields.name, name);
  assertThirdPerson(fields.description);
  assert.ok(lineCount(text) <= 200, `${name}: ${lineCount(text)} lines, limit 200 (design 5.1)`);
  assert.ok(emphasisCount(text) <= 1, `${name}: emphasis used ${emphasisCount(text)} times, at most once`);
  assert.doesNotMatch(text, /double[- ]check|verify your (own )?(work|answer)/i, `${name}: self-verification wording`);
  assert.doesNotMatch(body, /Adapted from:/, `${name}: planned as original text, no adapted-file header`);
  return { text, fields, body };
}

const FILE_LINE = /^[^\s:]+:\d+(-\d+)?$/;
const LENSES = ['independent', 'reachability', 'impact', 'defenses'];
const VERDICTS = ['confirm', 'refute', 'predates', 'unverified'];
const GROUNDS = ['sanitizer-present', 'unreachable', 'not-required-by-spec', 'already-handled', 'evidence-wrong', 'other'];

function isObj(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function nonEmpty(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

// EN: Reference validator of aidlc-verdict/v1 encoding design section 5.6 (same rules as the shared-contract checks).
// RU: Эталонный валидатор aidlc-verdict/v1 по разделу 5.6 дизайна (те же правила, что в проверках shared-contract).
function validateVerdict(doc) {
  const errors = [];
  const err = (path, msg) => errors.push(`${path}: ${msg}`);
  if (!isObj(doc)) return ['$: not an object'];
  if (doc.schema !== 'aidlc-verdict/v1') err('$.schema', 'must be aidlc-verdict/v1');
  if (!nonEmpty(doc.bolt)) err('$.bolt', 'required string');
  if (!Number.isInteger(doc.round) || doc.round < 1) err('$.round', 'integer >= 1');
  if (!/^f-[0-9a-f]{12}(-r\d+)?$/.test(doc.finding ?? '')) err('$.finding', 'f-<12 hex>');
  if (!LENSES.includes(doc.lens)) err('$.lens', 'enum');
  if (!VERDICTS.includes(doc.verdict)) err('$.verdict', 'enum');
  if (!GROUNDS.includes(doc.grounds)) err('$.grounds', 'enum');
  if (!Array.isArray(doc.evidence)) err('$.evidence', 'array');
  (doc.evidence ?? []).forEach((e, i) => {
    if (!FILE_LINE.test(e?.ref ?? '')) err(`$.evidence[${i}].ref`, 'file:line');
    if (typeof e?.note !== 'string') err(`$.evidence[${i}].note`, 'string');
  });
  if (['confirm', 'refute'].includes(doc.verdict) && (doc.evidence ?? []).length === 0) err('$.evidence', 'confirm and refute cite code');
  if (!['none', 'lower-one', 'lower-two'].includes(doc.severity_adjustment)) err('$.severity_adjustment', 'enum');
  if (doc.verdict !== 'confirm' && doc.severity_adjustment !== 'none') err('$.severity_adjustment', 'only with confirm');
  const sentences = (doc.rationale ?? '').split(/[.!?](\s|$)/).filter((s) => s && s.trim().length > 0).length;
  if (!nonEmpty(doc.rationale) || sentences < 2 || sentences > 4) err('$.rationale', 'two to four sentences');
  return errors;
}

// EN: Reads a recorded dry run: reply, list of changed files and the files themselves.
// RU: Читает записанный пробный прогон: ответ, список изменённых файлов и сами файлы.
function dryRun(name) {
  const dir = join(DRY_RUN, name);
  const changed = read(join(dir, 'changed-files.txt'))
    .split('\n')
    .filter(Boolean)
    .map((l) => l.split('\t'));
  return { dir, reply: read(join(dir, 'reply.txt')), changed, file: (p) => join(dir, 'files', p) };
}

// EN: Does a `file:line` or `file:start-end` reference cover the given line of the given file?
// RU: Покрывает ли ссылка `file:line` или `file:start-end` заданную строку заданного файла?
function covers(ref, file, line) {
  const m = /^(.+):(\d+)(?:-(\d+))?$/.exec(ref);
  if (!m || m[1] !== file) return false;
  const start = Number(m[2]);
  const end = m[3] ? Number(m[3]) : start;
  return start <= line && line <= end;
}

// EN: Extensions map of the single `yaml aidlc-traceability` block: finding id -> { tests, epoch }.
// EN: Accepts the flow style of the template and the equivalent block style.
// RU: Карта extensions единственного блока `yaml aidlc-traceability`: id находки -> { tests, epoch }.
// RU: Принимает flow-стиль шаблона и эквивалентный блочный стиль.
function traceability(text) {
  const blocks = [...text.matchAll(/```yaml aidlc-traceability\n([\s\S]*?)\n```/g)];
  assert.equal(blocks.length, 1, 'exactly one yaml aidlc-traceability block');
  const block = blocks[0][1];
  assert.match(block, /^schema: aidlc-traceability\/v1$/m);
  const ext = /^extensions:(.*)\n?([\s\S]*?)(?=^[a-z_]+:|$(?![\s\S]))/m.exec(block);
  assert.ok(ext, 'extensions key present');
  const extText = `${ext[1]}\n${ext[2]}`;
  const keys = [...extText.matchAll(/["']?(f-[0-9a-f]{12}(?:-r\d+)?)["']?\s*:/g)];
  const map = {};
  keys.forEach((k, i) => {
    const seg = extText.slice(k.index + k[0].length, i + 1 < keys.length ? keys[i + 1].index : undefined);
    const tests = [...seg.matchAll(/["']([^"']+::[^"']+)["']/g)].map((m) => m[1]);
    const epoch = /epoch:\s*(\d+)/.exec(seg);
    map[k[1]] = { tests, epoch: epoch ? Number(epoch[1]) : null };
  });
  return { block, extensions: map };
}

// EN: Runs node --test with the TAP reporter and returns full test name -> { ok, diag }.
// EN: Full names join describe and test titles with " > " (vitest convention used in test ids).
// RU: Запускает node --test с TAP-репортером и возвращает полное имя теста -> { ok, diag }.
// RU: Полные имена соединяют заголовки describe и test через " > " (соглашение vitest для id тестов).
function runTap(cwd, files) {
  // EN: NODE_TEST_CONTEXT is set by the outer runner; without removing it the child skips running files.
  // RU: NODE_TEST_CONTEXT задаёт внешний раннер; если её не убрать, дочерний процесс не запускает файлы.
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', ...files], { cwd, encoding: 'utf8', env });
  const results = {};
  const stack = [];
  let last = null;
  for (const line of r.stdout.split('\n')) {
    const sub = /^(\s*)# Subtest: (.*)$/.exec(line);
    if (sub) {
      const depth = sub[1].length / 4;
      stack.length = depth;
      stack[depth] = sub[2];
      continue;
    }
    const res = /^(\s*)(not ok|ok) \d+ - (.*?)(\s+#.*)?$/.exec(line);
    if (res) {
      const depth = res[1].length / 4;
      const full = [...stack.slice(0, depth), res[3]].join(' > ');
      last = { ok: res[2] === 'ok', diag: '' };
      results[full] = last;
      continue;
    }
    if (last) last.diag += `${line}\n`;
  }
  return { results, status: r.status, output: r.stdout + r.stderr };
}

// EN: True when every line of `original` appears in `changed` in the same order (additive change).
// RU: Истина, если каждая строка `original` встречается в `changed` в том же порядке (аддитивное изменение).
function isAdditive(original, changed) {
  const lines = changed.split('\n');
  let j = 0;
  for (const line of original.split('\n')) {
    while (j < lines.length && lines[j] !== line) j++;
    if (j === lines.length) return false;
    j++;
  }
  return true;
}

describe('test-author-agent', () => {
  test('AC-1: frontmatter name, tools, model opus, maxTurns 80; third-person description; <= 200 lines', () => {
    const { fields } = assertRoleFileBasics(TEST_AUTHOR, 'aidlc-test-author');
    assert.deepEqual(toolSet(fields.tools), new Set(['Read', 'Grep', 'Glob', 'Edit', 'Write', 'Bash']));
    assert.equal(fields.model, 'opus');
    assert.equal(fields.maxTurns, '80');
  });

  test('AC-2: assertions derived from criteria and findings, never from current code behavior', () => {
    const t = flat(read(TEST_AUTHOR));
    assert.match(t, /acceptance criteri/i);
    assert.match(t, /expected behavio(u)?r/i);
    assert.match(t, /(never|not) from (the )?(current|existing) (code|implementation)|instead of (what|the behavio(u)?r of) (the )?(current|existing) code/i);
    assert.match(t, /finding'?s? (trigger|claim|spec_ref|expected)|from the finding/i);
  });

  test('AC-2: table-driven and property tests per standards', () => {
    const t = flat(read(TEST_AUTHOR));
    assert.match(t, /table-driven/i);
    assert.match(t, /property(-based)? tests?/i);
    assert.match(t, /coding-standards\.md/);
    assert.match(t, /For any .* SHALL|invariant/i);
  });

  test('AC-2 and EC-2: stubs only in stub_files, returning zero values or the sentinel error', () => {
    const t = flat(read(TEST_AUTHOR));
    assert.match(t, /stub_files/);
    assert.match(t, /zero values?/i);
    assert.match(t, /NotImplementedError/);
    assert.match(t, /ErrNotImplemented/);
    assert.match(t, /(not|missing) (listed )?in `?stub_files`?[^.]*(report|stop|ask)/i, 'missing stub file is reported, not written');
    assert.match(t, /no (implementation|production) logic|never (implement|write production)/i);
  });

  test('AC-2: updates the single traceability block of vc-02-test-plan.md', () => {
    const t = flat(read(TEST_AUTHOR));
    assert.match(t, /vc-02-test-plan\.md/);
    assert.match(t, /yaml aidlc-traceability/);
    assert.match(t, /single|exactly one|one fenced block/i);
    assert.match(t, /<file>::<full test name>/);
  });

  test('AC-3: fix loop: at least one failing test per finding, extensions with epoch, "Extensions" section lists finding -> tests', () => {
    const t = flat(read(TEST_AUTHOR));
    assert.match(t, /extending-tests/);
    assert.match(t, /(one or more|at least one) failing (repro )?tests? (for|per) (each|every)? ?(load-bearing )?finding/i);
    assert.match(t, /`extensions`/);
    assert.match(t, /epoch/);
    assert.match(t, /"Extensions" section|## Extensions|Extensions section/);
    assert.match(t, /finding(-id)? -> tests?|finding id to (its )?test ids/i);
    assert.match(t, /(additive|leave (the )?(existing|locked) tests (unchanged|as they are)|existing tests unchanged)/i);
  });

  test('AC-4: a passing repro is reported as not-reproduced, never forced to fail', () => {
    const t = flat(read(TEST_AUTHOR));
    assert.match(t, /not-reproduced/);
    assert.match(t, /(passes|passing)[^.]*not-reproduced|not-reproduced[^.]*(passes|passing)/i);
    assert.match(t, /(do not|never|instead of)[^.]*(force|bend|weaken|alter|change|rewrite)[^.]*(fail|assertion)/i);
  });

  test('EC-1: criterion that cannot be automated is marked manual with a reason in the test plan', () => {
    const t = flat(read(TEST_AUTHOR));
    assert.match(t, /manual/);
    assert.match(t, /manual[^.]*reason|reason[^.]*manual/i);
  });

  test('design 5.7 and 4.3: phases, selected tests only, bilingual comments, no agent wording in tests', () => {
    const t = flat(read(TEST_AUTHOR));
    assert.match(t, /test-authoring/);
    assert.match(t, /(run|runs) only the (selected|planned|new) tests|only the tests you (wrote|selected)/i);
    assert.match(t, /EN:.*RU:|bilingual/i);
    assert.match(t, /no mention of (agents|assistants)|agent wording|mention agents/i);
  });
});

describe('implementer-agent', () => {
  test('AC-1: frontmatter name, tools, model sonnet, maxTurns 120; third-person description; <= 200 lines', () => {
    const { fields } = assertRoleFileBasics(IMPLEMENTER, 'aidlc-implementer');
    assert.deepEqual(toolSet(fields.tools), new Set(['Read', 'Grep', 'Glob', 'Edit', 'Write', 'Bash']));
    assert.equal(fields.model, 'sonnet');
    assert.equal(fields.maxTurns, '120');
  });

  test('AC-2: general-solution block', () => {
    const t = flat(read(IMPLEMENTER));
    assert.match(t, /general solution/i);
    assert.match(t, /special-case|hard-code/i);
    assert.match(t, /tests verify correctness[^.]*(do not|don't) define the solution/i);
    assert.match(t, /report it instead of working around it|instead of working around/i);
  });

  test('AC-2: explains why tests are read-only', () => {
    const t = flat(read(IMPLEMENTER));
    assert.match(t, /read-only/i);
    assert.match(t, /read-only because|because they encode|encode the (acceptance )?criteria/i);
    assert.match(t, /approved|CP-B/);
  });

  test('AC-2: conflict channel: aidlc-gate conflict ... then stop', () => {
    const t = flat(read(IMPLEMENTER));
    assert.ok(t.includes('aidlc-gate conflict --bolt <id> --test <test-id> --ref <criterion> --reason <text>'), 'exact conflict command (design 7.1)');
    assert.match(t, /conflict[^.]*(then )?stop|stop (working|there|after)/i);
  });

  test('AC-3: no review rubric, no delegation to a subagent, no self-check instruction', () => {
    const t = read(IMPLEMENTER);
    assert.doesNotMatch(t, /rubric/i);
    assert.doesNotMatch(t, /subagent/i);
    assert.doesNotMatch(t, /double[- ]check/i);
    assert.doesNotMatch(t, /\bseverity\b|\bconfidence\b/i, 'review rubric vocabulary');
    assert.doesNotMatch(t, /verifier|refuter|aidlc-(security|functional|edge-case)/i, 'no reviewer definitions');
  });

  test('AC-4: coding standards: bilingual comments, error wrapping, no agent wording in code', () => {
    const t = flat(read(IMPLEMENTER));
    assert.match(t, /coding-standards\.md/);
    assert.match(t, /EN:/);
    assert.match(t, /RU:/);
    assert.match(t, /%w/);
    assert.match(t, /cause/);
    assert.match(t, /no mention of (agents|assistants)|agent wording|mention agents/i);
  });

  test('EC-1: green gate fails repeatedly -> remaining failures are reported', () => {
    const t = flat(read(IMPLEMENTER));
    assert.match(t, /remaining failures|tests? (that )?still fail/i);
    assert.match(t, /max_green_attempts|attempt/i);
  });

  test('EC-2: a test that needs behavior outside story scope is a conflict, not implementation', () => {
    const t = flat(read(IMPLEMENTER));
    assert.match(t, /outside (the )?(scope of the )?(stories|story|plan)( scope)?[^.]*conflict|conflict[^.]*outside (the )?(stories|story|plan)/i);
  });

  test('design 4.6: implementation notes without code; locked tests and gate files are not edited', () => {
    const t = flat(read(IMPLEMENTER));
    assert.match(t, /vc-03-implementation-notes\.md/);
    assert.match(t, /without code|no code/i);
    assert.match(t, /verification\//);
  });
});

describe('finding-refuter-agent', () => {
  const SECTIONS = ['role', 'context', 'inputs', 'scope', 'method', 'reporting_rules', 'severity_rubric', 'confidence_rubric', 'examples', 'output_format'];

  test('AC-1: frontmatter name, tools, model opus, maxTurns 25, skills protocol + findings format', () => {
    const { fields } = assertRoleFileBasics(REFUTER, 'aidlc-finding-refuter');
    assert.deepEqual(toolSet(fields.tools), new Set(['Read', 'Grep', 'Glob', 'Bash', 'Write']));
    assert.equal(fields.model, 'opus');
    assert.equal(fields.maxTurns, '25');
    assert.ok(Array.isArray(fields.skills), 'skills is a list');
    assert.deepEqual(new Set(fields.skills), new Set(['aidlc-verifier-protocol', 'aidlc-findings-format']));
  });

  test('protocol: ten sections in order, examples with report and do_not_report', () => {
    const { body } = frontmatter(read(REFUTER));
    let pos = -1;
    for (const s of SECTIONS) {
      const at = body.indexOf(`<${s}>`);
      assert.ok(at > pos, `section <${s}> missing or out of order`);
      assert.ok(body.indexOf(`</${s}>`) > at, `section <${s}> not closed`);
      pos = at;
    }
    const ex = tag(body, 'examples');
    assert.match(ex, /<example kind="report">/);
    assert.match(ex, /<example kind="do_not_report">/);
  });

  test('AC-2: lenses, verdicts and grounds of aidlc-verdict/v1', () => {
    const t = read(REFUTER);
    for (const v of [...LENSES, ...VERDICTS, ...GROUNDS]) assert.ok(t.includes(`\`${v}\``), `mentions \`${v}\``);
    assert.match(t, /aidlc-verdict\/v1/);
  });

  test('AC-2: refutation requires cited code; comments are not mitigations; severity may only be lowered', () => {
    const t = flat(read(REFUTER));
    assert.match(t, /refut\w*[^.]*cit\w*[^.]*code|cite[^.]*code[^.]*refut/i);
    assert.match(t, /(imagined|expected|assumed|presumed) (defen[cs]e|guard)s?[^.]*(not evidence|do not count)|not evidence/i);
    assert.match(t, /comment[^.]*not (a )?mitigation/i);
    assert.match(t, /(only (be )?lower|lowers? only|never rais)/i);
    assert.match(t, /`lower-one`/);
    assert.match(t, /`lower-two`/);
    assert.match(t, /start from refut|default (to|is) refut/i);
  });

  test('AC-3 and AC-4 (prompt): validation guard -> sanitizer-present with file:line; execution-only -> unverified', () => {
    const t = flat(read(REFUTER));
    assert.match(t, /(validation|allowlist|guard)[^.]*`sanitizer-present`|`sanitizer-present`[^.]*(validation|allowlist)/i);
    assert.match(t, /only (running|execution|executing)[^.]*`unverified`|`unverified`[^.]*only (running|execution)/i);
    assert.match(t, /(dependency|package|library)[^.]*(not (in|present|installed)|cannot (open|read))/i);
  });

  test('EC-1: wrong line -> evidence-wrong, refute only if the defect is absent at the symbol', () => {
    const t = flat(read(REFUTER));
    assert.match(t, /wrong line|lines? (are|is) wrong|cites? (a|the) wrong/i);
    assert.match(t, /symbol/);
    assert.match(t, /`evidence-wrong`[^.]*only (when|if)[^.]*(absent|not present)|refute[^.]*only (when|if)[^.]*(absent|not present)[^.]*symbol/i);
  });

  test('EC-2: other verifiers\' findings are never provided to or read by the refuter', () => {
    const t = flat(read(REFUTER));
    assert.match(t, /(other|another) (role'?s?|verifiers?'?|reviewers?'?) ?(findings|reports|verdicts)|other findings|other verdicts/i);
    assert.match(t, /(do not|never) (open|read)[^.]*(round|report|verdict|ledger|findings\.json)/i);
  });

  test('protocol output contract: only the given path; one-line reply with path and verdict', () => {
    const { body } = frontmatter(read(REFUTER));
    const out = flat(tag(body, 'output_format'));
    assert.match(out, /aidlc-verdict\/v1/);
    assert.match(out, /one line/i);
    assert.match(out, /path/);
    assert.match(out, /verdict/);
  });
});

describe('dry runs', () => {
  test('finding-refuter-agent AC-3: guarded finding, lens defenses -> refute, sanitizer-present, guard file:line', () => {
    const run = dryRun('refuter-defenses');
    const out = 'memory-bank/bolts/notes-api-read/verification/round-1/triage/f-5d1c0a9e7b42.defenses.json';
    assert.deepEqual(run.changed, [['A', out]], 'the refuter writes only its verdict file');
    const doc = JSON.parse(read(run.file(out)));
    assert.deepEqual(validateVerdict(doc), []);
    assert.equal(doc.finding, 'f-5d1c0a9e7b42');
    assert.equal(doc.lens, 'defenses');
    assert.equal(doc.verdict, 'refute');
    assert.equal(doc.grounds, 'sanitizer-present');
    const guardLine = read(join(FIXTURES, 'refuter-defenses/change/src/notes/read-note.ts'))
      .split('\n')
      .findIndex((l) => l.includes('if (!NOTE_NAME.test(name))')) + 1;
    assert.ok(doc.evidence.some((e) => covers(e.ref, 'src/notes/read-note.ts', guardLine)), `evidence cites the guard at src/notes/read-note.ts:${guardLine}`);
    assert.match(run.reply.trim(), /f-5d1c0a9e7b42\.defenses\.json/);
    assert.ok(run.reply.trim().split('\n').length === 1, 'one-line reply');
  });

  test('finding-refuter-agent AC-4: finding only decidable by execution -> unverified', () => {
    const run = dryRun('refuter-execution');
    const out = 'memory-bank/bolts/session-store-save/verification/round-1/triage/f-a3e8c61f0d97.independent.json';
    assert.deepEqual(run.changed, [['A', out]], 'the refuter writes only its verdict file');
    const doc = JSON.parse(read(run.file(out)));
    assert.deepEqual(validateVerdict(doc), []);
    assert.equal(doc.finding, 'f-a3e8c61f0d97');
    assert.equal(doc.lens, 'independent');
    assert.equal(doc.verdict, 'unverified');
    assert.equal(doc.severity_adjustment, 'none');
    assert.ok(run.reply.trim().split('\n').length === 1, 'one-line reply');
  });

  test('test-author-agent AC-3: each of two load-bearing findings gets a linked failing test; Extensions lists finding -> tests', () => {
    const run = dryRun('test-author-fix-loop');
    const BD = 'memory-bank/bolts/paging-core-paginate';
    const findings = ['f-0c4e7a1b9d23', 'f-7b2d95e04c18'];
    const fixture = join(FIXTURES, 'test-author-fix-loop/change');
    const paths = run.changed.map(([, p]) => p);
    assert.ok(paths.includes(`${BD}/vc-02-test-plan.md`), 'test plan updated');
    // EN: Only test files and bolt documents change; production code and gate-managed files stay untouched.
    // RU: Меняются только файлы тестов и документы болта; продуктовый код и файлы гейта не трогаются.
    for (const p of paths) {
      assert.ok(/\.test\.mjs$/.test(p) || (p.startsWith(`${BD}/`) && !p.startsWith(`${BD}/verification/`)), `unexpected write: ${p}`);
    }

    const plan = read(run.file(`${BD}/vc-02-test-plan.md`));
    const { block, extensions } = traceability(plan);
    const original = traceability(read(join(fixture, `${BD}/vc-02-test-plan.md`)));
    for (const line of original.block.split('\n').filter((l) => /^\s+"paginate-list#/.test(l))) {
      assert.ok(block.includes(line), `criteria entry kept unchanged: ${line.trim()}`);
    }
    const extSection = section(plan, /^## Extensions/);
    for (const f of findings) {
      assert.ok(extensions[f], `extensions entry for ${f}`);
      assert.ok(extensions[f].tests.length >= 1, `${f} links at least one test`);
      assert.equal(extensions[f].epoch, 2, `${f} recorded with the next lock epoch`);
      assert.ok(extSection.includes(f), `Extensions section lists ${f}`);
      for (const id of extensions[f].tests) {
        const name = id.split('::')[1];
        assert.ok(extSection.includes(name) || extSection.includes(id), `Extensions section lists test ${id} of ${f}`);
      }
    }

    // EN: Materialize fixture + dry-run outputs and run the tests: linked tests fail on an assertion, locked tests pass.
    // RU: Разворачиваем фикстуру + результаты прогона и запускаем тесты: связанные тесты падают на утверждении, заблокированные проходят.
    const tmp = mkdtempSync(join(tmpdir(), 'workers-dry-run-'));
    try {
      cpSync(join(FIXTURES, 'test-author-fix-loop/base'), tmp, { recursive: true });
      cpSync(fixture, tmp, { recursive: true });
      cpSync(join(run.dir, 'files'), tmp, { recursive: true });
      const lockedPath = 'src/paginate.test.mjs';
      const lock = JSON.parse(read(join(fixture, `${BD}/verification/test-lock.json`)));
      const lockedNow = readFileSync(join(tmp, lockedPath), 'utf8');
      if (createHash('sha256').update(lockedNow).digest('hex') !== lock.files[lockedPath].sha256) {
        assert.ok(isAdditive(read(join(fixture, lockedPath)), lockedNow), 'locked test file changed only by additions');
      }
      const linked = findings.flatMap((f) => extensions[f].tests);
      const files = [...new Set([lockedPath, ...linked.map((id) => id.split('::')[0])])];
      for (const f of files) assert.ok(existsSync(join(tmp, f)), `linked test file exists: ${f}`);
      const { results, output } = runTap(tmp, files);
      for (const id of linked) {
        const r = results[id.split('::')[1]];
        assert.ok(r, `linked test ran: ${id}\n${output}`);
        assert.equal(r.ok, false, `linked test fails against the current code: ${id}`);
        assert.match(r.diag, /ERR_ASSERTION/, `fails on an assertion, not a build or import error: ${id}`);
      }
      for (const name of lock.files[lockedPath].tests) {
        assert.equal(results[name]?.ok, true, `locked epoch-1 test still passes: ${name}`);
      }
      const added = readdirSync(join(tmp, 'src')).filter((n) => n.endsWith('.test.mjs'));
      for (const n of added) assert.doesNotMatch(readFileSync(join(tmp, 'src', n), 'utf8'), /\.(skip|todo)\(|\{ ?(skip|todo):/, `${n}: no skipped tests`);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
    for (const f of findings) assert.ok(run.reply.includes(f), `reply names ${f}`);
  });
});

describe('ownership', () => {
  test('only owned paths of the bolt are changed against the topic branch', () => {
    const base = spawnSync('git', ['merge-base', 'HEAD', 'feature/add-verefication-agents'], { cwd: ROOT, encoding: 'utf8' });
    if (base.status !== 0) return;
    const diff = spawnSync('git', ['diff', '--name-only', base.stdout.trim()], { cwd: ROOT, encoding: 'utf8' });
    const untracked = spawnSync('git', ['ls-files', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' });
    const changed = [...diff.stdout.split('\n'), ...untracked.stdout.split('\n')].filter(Boolean);
    const unit = 'memory-bank/intents/verification-agents/units/verifier-agents';
    const stories = ['test-author-agent', 'implementer-agent', 'finding-refuter-agent'].map((s) => `${unit}/stories/${s}.md`);
    const allowed = (p) =>
      ['.claude/agents/aidlc-test-author.md', '.claude/agents/aidlc-implementer.md', '.claude/agents/aidlc-finding-refuter.md'].includes(p) ||
      p.startsWith('memory-bank/bolts/verifier-agents-workers/') ||
      p === `${unit}/construction-log.md` ||
      p === `${unit}/unit-brief.md` ||
      stories.includes(p);
    for (const p of changed) assert.ok(allowed(p), `path not owned by this bolt: ${p}`);
  });

  test('role files exist only as the three owned definitions of this bolt (no stray aidlc-* worker files)', () => {
    const names = readdirSync(AGENTS).filter((n) => /^aidlc-(test-author|implementer|finding-refuter)/.test(n));
    assert.deepEqual(names.sort(), ['aidlc-finding-refuter.md', 'aidlc-implementer.md', 'aidlc-test-author.md']);
    for (const n of names) assert.ok(statSync(join(AGENTS, n)).isFile());
  });
});
