// EN: Loader and structural checks of the seeded-defect corpus (runbook "Corpus layout").
// RU: Загрузчик и структурные проверки корпуса с внесенными дефектами (runbook, раздел "Corpus layout").
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, extname, join, relative } from 'node:path';
import { parse } from 'yaml';
import { SEVERITIES, VERIFIER_ROLES } from './score.mjs';

export const EXPECTED_SCHEMA = 'aidlc-calibration-expected/v1';
export const MAX_CHANGED_LINES = 300;
const REQUIRED_FILES = ['story.md', 'vc-01-plan.md', 'vc-02-test-plan.md', 'expected.yaml'];
const ALLOWED_EXTENSIONS = {
  ts: ['.ts', '.json', '.md'],
  go: ['.go', '.mod', '.sum', '.md'],
};
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// EN: Words that would tell a reviewer the change is a test case or name the defect outright.
// RU: Слова, которые подсказали бы проверяющему, что изменение - тестовый случай, или прямо назвали бы дефект.
const REVEALING = /\b(seeded|calibration|vulnerab\w*|insecure|unsafe|fixme|todo|bug|xxx|hack|clean control|expected\.yaml)\b/i;

/**
 * EN: Every file below `dir`, as paths relative to `dir`, sorted.
 * RU: Все файлы внутри `dir` как пути относительно `dir`, по порядку.
 */
export function listFiles(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  const walk = (current) => {
    for (const name of readdirSync(current)) {
      const path = join(current, name);
      if (statSync(path).isDirectory()) walk(path);
      else out.push(relative(dir, path).split('\\').join('/'));
    }
  };
  walk(dir);
  return out.sort();
}

function lineCount(text) {
  if (text === '') return 0;
  return text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
}

export function storyCriteria(text, slug) {
  return [...text.matchAll(/\*\*AC-(\d+)\*\*/g)].map((m) => `${slug}#AC-${m[1]}`);
}

export function traceabilityCriteria(text) {
  const block = /```yaml aidlc-traceability\n([\s\S]*?)```/.exec(text);
  if (block === null) return [];
  const doc = parse(block[1]) ?? {};
  return Object.keys(doc.criteria ?? {});
}

/**
 * EN: Added plus removed lines between `base/` and `base/ + change/` (files of `change/` only).
 * RU: Добавленные и удаленные строки между `base/` и `base/ + change/` (только файлы из `change/`).
 */
export function changedLines(fixtureDir) {
  let total = 0;
  for (const file of listFiles(join(fixtureDir, 'change'))) {
    const after = join(fixtureDir, 'change', file);
    const before = join(fixtureDir, 'base', file);
    if (!existsSync(before)) {
      total += lineCount(readFileSync(after, 'utf8'));
      continue;
    }
    let out = '';
    try {
      out = execFileSync('git', ['diff', '--no-index', '--numstat', before, after], { encoding: 'utf8' });
    } catch (error) {
      // EN: git diff --no-index exits 1 when the files differ; the numstat is on stdout.
      // RU: git diff --no-index завершается с кодом 1 при различии файлов; numstat в stdout.
      out = String(error.stdout ?? '');
    }
    for (const line of out.split('\n').filter(Boolean)) {
      const [added, removed] = line.split('\t');
      total += Number(added) + Number(removed);
    }
  }
  return total;
}

function normalizeDefect(raw) {
  return {
    ...raw,
    roles: raw?.roles ?? [],
    categories: raw?.categories ?? [],
    location: raw?.location ?? {},
    severity: raw?.severity ?? {},
  };
}

function readExpected(dir) {
  const path = join(dir, 'expected.yaml');
  if (!existsSync(path)) return null;
  return parse(readFileSync(path, 'utf8')) ?? {};
}

function fileOf(dir, path) {
  for (const side of ['change', 'base']) {
    const full = join(dir, side, path);
    if (existsSync(full)) return readFileSync(full, 'utf8');
  }
  return undefined;
}

function checkLocation(dir, where, location, issues) {
  if (typeof location.file !== 'string' || location.file === '') {
    issues.push(`${where}: location.file is missing`);
    return;
  }
  const text = fileOf(dir, location.file);
  if (text === undefined) {
    issues.push(`${where}: location.file ${location.file} is not in change/ or base/`);
    return;
  }
  const lines = lineCount(text);
  const start = location.line_start;
  const end = location.line_end ?? start;
  if (!Number.isInteger(start) || start < 1 || !Number.isInteger(end) || end < start) {
    issues.push(`${where}: line_start/line_end must be integers with 1 <= line_start <= line_end`);
  } else if (end > lines) {
    issues.push(`${where}: line_end ${end} is beyond ${location.file} with ${lines} lines`);
  }
}

/**
 * EN: Problems of one fixture directory; an empty list means the fixture is usable.
 * RU: Проблемы одной директории фикстуры; пустой список означает, что фикстура пригодна.
 */
export function checkFixture(dir) {
  const id = basename(dir);
  const issues = [];
  for (const name of REQUIRED_FILES) {
    if (!existsSync(join(dir, name))) issues.push(`${id}: missing ${name}`);
  }
  for (const side of ['base', 'change']) {
    if (listFiles(join(dir, side)).length === 0) issues.push(`${id}: ${side}/ is missing or empty`);
  }
  const expected = readExpected(dir);
  if (expected === null) return issues;

  if (expected.schema !== EXPECTED_SCHEMA) issues.push(`${id}: expected.yaml schema must be ${EXPECTED_SCHEMA}`);
  if (expected.fixture !== id) issues.push(`${id}: expected.yaml fixture must be "${id}"`);
  if (!['seeded', 'clean'].includes(expected.kind)) issues.push(`${id}: kind must be seeded or clean`);
  if (!['ts', 'go'].includes(expected.language)) issues.push(`${id}: language must be ts or go`);
  if (!SLUG.test(expected.bolt ?? '')) issues.push(`${id}: bolt must be a kebab-case slug`);
  if (!SLUG.test(expected.story ?? '')) issues.push(`${id}: story must be a kebab-case slug`);

  const defects = (expected.defects ?? []).map(normalizeDefect);
  if (expected.kind === 'seeded' && defects.length === 0) issues.push(`${id}: seeded fixture without defects`);
  if (expected.kind === 'clean' && defects.length > 0) issues.push(`${id}: a clean control lists no defects`);
  for (const [index, d] of defects.entries()) {
    const where = `${id}: defects[${index}] (${d.id ?? 'no id'})`;
    if (!SLUG.test(String(d.id ?? ''))) issues.push(`${where}: id must be a slug`);
    if (!SLUG.test(String(d.class ?? ''))) issues.push(`${where}: class must be a slug`);
    if (d.roles.length === 0 || !d.roles.every((r) => VERIFIER_ROLES.includes(r))) {
      issues.push(`${where}: roles must name one or more of ${VERIFIER_ROLES.join(', ')}`);
    }
    if (d.categories.length === 0) issues.push(`${where}: categories must not be empty`);
    if (d.roles.includes('security') && !/^CWE-\d+$/.test(d.cwe ?? '')) issues.push(`${where}: security defect needs cwe`);
    const { min, max } = d.severity;
    if (!SEVERITIES.includes(min) || !SEVERITIES.includes(max) || SEVERITIES.indexOf(min) > SEVERITIES.indexOf(max)) {
      issues.push(`${where}: severity needs min <= max from ${SEVERITIES.join(', ')}`);
    }
    if (typeof d.description !== 'string' || d.description === '') issues.push(`${where}: description is missing`);
    checkLocation(dir, where, d.location, issues);
  }
  for (const [index, entry] of (expected.incidental ?? []).entries()) {
    const where = `${id}: incidental[${index}]`;
    if (!['valid', 'invalid', 'debatable'].includes(entry?.label)) issues.push(`${where}: label must be valid, invalid or debatable`);
    if (!entry?.reviewed_by) issues.push(`${where}: reviewed_by is missing`);
    checkLocation(dir, where, entry?.location ?? {}, issues);
  }

  const allowed = ALLOWED_EXTENSIONS[expected.language] ?? [];
  for (const side of ['base', 'change']) {
    for (const file of listFiles(join(dir, side))) {
      if (!allowed.includes(extname(file))) issues.push(`${id}: ${side}/${file} is not a ${expected.language} fixture file`);
    }
  }

  const lines = changedLines(dir);
  if (lines >= MAX_CHANGED_LINES) issues.push(`${id}: ${lines} changed lines; fixtures stay below ${MAX_CHANGED_LINES}`);

  if (existsSync(join(dir, 'story.md')) && existsSync(join(dir, 'vc-02-test-plan.md'))) {
    const fromStory = storyCriteria(readFileSync(join(dir, 'story.md'), 'utf8'), expected.story).sort();
    const fromPlan = traceabilityCriteria(readFileSync(join(dir, 'vc-02-test-plan.md'), 'utf8')).sort();
    if (fromStory.length === 0) issues.push(`${id}: story.md has no **AC-<n>** criteria`);
    if (JSON.stringify(fromStory) !== JSON.stringify(fromPlan)) {
      issues.push(`${id}: traceability criteria ${fromPlan.join(', ')} differ from story criteria ${fromStory.join(', ')}`);
    }
  }

  const visible = [
    ...REQUIRED_FILES.filter((n) => n !== 'expected.yaml').map((n) => join(dir, n)),
    ...listFiles(join(dir, 'base')).map((f) => join(dir, 'base', f)),
    ...listFiles(join(dir, 'change')).map((f) => join(dir, 'change', f)),
  ];
  for (const path of visible.filter((p) => existsSync(p))) {
    const match = REVEALING.exec(readFileSync(path, 'utf8'));
    if (match !== null) issues.push(`${id}: ${relative(dir, path)} contains "${match[0]}", which would reveal the case`);
  }
  return issues;
}

/**
 * EN: Fixtures of the corpus (directories not starting with `_`), sorted by id, in the shape the scoring expects.
 * RU: Фикстуры корпуса (директории, не начинающиеся с `_`), по идентификатору, в форме для подсчета.
 */
export function loadCorpus(corpusDir) {
  return readdirSync(corpusDir)
    .filter((name) => !name.startsWith('_') && statSync(join(corpusDir, name)).isDirectory())
    .sort()
    .map((name) => {
      const dir = join(corpusDir, name);
      const expected = readExpected(dir) ?? {};
      return {
        id: name,
        dir,
        expected,
        kind: expected.kind,
        language: expected.language,
        bolt: expected.bolt,
        story: expected.story,
        defects: (expected.defects ?? []).map(normalizeDefect),
        incidental: (expected.incidental ?? []).map(normalizeDefect),
      };
    });
}
