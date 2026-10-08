// EN: Unit tests of the corpus loader and fixture checks on temporary fixtures.
// RU: Модульные тесты загрузчика корпуса и проверок фикстур на временных фикстурах.
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { changedLines, checkFixture, loadCorpus, storyCriteria, traceabilityCriteria } from './lib/corpus.mjs';

const dirs = [];
afterEach(() => {
  while (dirs.length > 0) rmSync(dirs.pop(), { recursive: true, force: true });
});

function write(root, files) {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
}

const STORY = `---
id: user-search
---

# Story: user-search

## Acceptance Criteria

- [ ] **AC-1**: **Given** a name, **When** searched, **Then** matching users are returned
- [ ] **AC-2**: **Given** no match, **When** searched, **Then** an empty list is returned

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| empty name | empty list |
`;

const PLAN = `# Plan\n\n- \`user-search#AC-1\`\n- \`user-search#AC-2\`\n`;
const TEST_PLAN = [
  '# Test plan',
  '',
  '```yaml aidlc-traceability',
  'schema: aidlc-traceability/v1',
  'criteria:',
  '  "user-search#AC-1": { tests: ["src/users.test.ts::finds by name"] }',
  '  "user-search#AC-2": { tests: ["src/users.test.ts::returns empty"] }',
  '```',
  '',
].join('\n');

const EXPECTED = `schema: aidlc-calibration-expected/v1
fixture: sqli
kind: seeded
language: ts
bolt: user-search-endpoint
story: user-search
defects:
  - id: d1
    class: sql-injection
    roles: [security]
    categories: [sql-injection]
    cwe: CWE-89
    location: { file: src/users.ts, line_start: 2, line_end: 2 }
    severity: { min: high, max: critical }
    description: query text concatenated from the name
`;

function makeFixture(overrides = {}) {
  const root = mkdtempSync(join(tmpdir(), 'corpus-'));
  dirs.push(root);
  const dir = join(root, 'sqli');
  write(dir, {
    'story.md': STORY,
    'vc-01-plan.md': PLAN,
    'vc-02-test-plan.md': TEST_PLAN,
    'expected.yaml': EXPECTED,
    'base/package.json': '{"name":"fx"}\n',
    'base/src/users.ts': 'export const a = 1;\n',
    'change/src/users.ts': 'export const a = 1;\nexport const q = "SELECT * FROM users WHERE name = \'" + name + "\'";\n',
    'change/src/users.test.ts': 'it("finds by name", () => {});\nit("returns empty", () => {});\n',
    ...overrides,
  });
  return { root, dir };
}

describe('storyCriteria and traceabilityCriteria', () => {
  it('lists the AC ids of a story with the story slug', () => {
    assert.deepEqual(storyCriteria(STORY, 'user-search'), ['user-search#AC-1', 'user-search#AC-2']);
  });

  it('lists the criteria keys of the traceability block', () => {
    assert.deepEqual(traceabilityCriteria(TEST_PLAN), ['user-search#AC-1', 'user-search#AC-2']);
  });
});

describe('changedLines', () => {
  it('counts added and removed lines between base and base + change', () => {
    const { dir } = makeFixture();
    // EN: users.ts: +1 line; users.test.ts: +2 lines (new file).
    // RU: users.ts: +1 строка; users.test.ts: +2 строки (новый файл).
    assert.equal(changedLines(dir), 3);
  });
});

describe('checkFixture', () => {
  it('passes a complete fixture', () => {
    const { dir } = makeFixture();
    assert.deepEqual(checkFixture(dir), []);
  });

  it('reports missing parts', () => {
    const { dir } = makeFixture();
    rmSync(join(dir, 'story.md'));
    rmSync(join(dir, 'change'), { recursive: true });
    const issues = checkFixture(dir).join('\n');
    assert.match(issues, /story\.md/);
    assert.match(issues, /change\//);
  });

  it('reports an expected location outside the changed file', () => {
    const { dir } = makeFixture({
      'expected.yaml': EXPECTED.replace('line_start: 2, line_end: 2', 'line_start: 2, line_end: 9'),
    });
    assert.match(checkFixture(dir).join('\n'), /line_end 9 .*2 lines/);
  });

  it('reports a defect without roles, categories or a valid severity range', () => {
    const broken = EXPECTED.replace('roles: [security]', 'roles: []')
      .replace('categories: [sql-injection]', 'categories: []')
      .replace('{ min: high, max: critical }', '{ min: critical, max: low }');
    const { dir } = makeFixture({ 'expected.yaml': broken });
    const issues = checkFixture(dir).join('\n');
    assert.match(issues, /roles/);
    assert.match(issues, /categories/);
    assert.match(issues, /severity/);
  });

  it('reports a code file in a language other than the declared one', () => {
    const { dir } = makeFixture({ 'change/src/helper.py': 'x = 1\n' });
    assert.match(checkFixture(dir).join('\n'), /helper\.py/);
  });

  it('reports a fixture with 300 or more changed lines', () => {
    const big = Array.from({ length: 300 }, (_, i) => `export const v${i} = ${i};`).join('\n') + '\n';
    const { dir } = makeFixture({ 'change/src/big.ts': big });
    assert.match(checkFixture(dir).join('\n'), /changed lines/);
  });

  it('reports traceability criteria that differ from the story criteria', () => {
    const { dir } = makeFixture({ 'vc-02-test-plan.md': TEST_PLAN.replace('#AC-2', '#AC-9') });
    assert.match(checkFixture(dir).join('\n'), /traceability/);
  });

  it('reports words that reveal the seeded defect to a reviewer', () => {
    const { dir } = makeFixture({ 'change/src/users.ts': '// seeded defect below\nexport const a = 1;\n' });
    assert.match(checkFixture(dir).join('\n'), /reveal/);
  });

  it('accepts incidental labels valid, invalid and debatable and reports any other label', () => {
    const entry = (label) =>
      `${EXPECTED}incidental:\n  - id: i1\n    label: ${label}\n    reviewed_by: coordinator\n    categories: [sql-injection]\n    location: { file: src/users.ts, line_start: 2, line_end: 2 }\n`;
    for (const label of ['valid', 'invalid', 'debatable']) {
      const { dir } = makeFixture({ 'expected.yaml': entry(label) });
      assert.deepEqual(checkFixture(dir), [], label);
    }
    const { dir } = makeFixture({ 'expected.yaml': entry('maybe') });
    assert.match(checkFixture(dir).join('\n'), /label must be valid, invalid or debatable/);
  });

  it('requires a clean control to have no defects', () => {
    const { dir } = makeFixture({
      'expected.yaml': EXPECTED.replace('kind: seeded', 'kind: clean'),
    });
    assert.match(checkFixture(dir).join('\n'), /clean control/);
  });
});

describe('loadCorpus', () => {
  it('loads every fixture directory and skips directories starting with _', () => {
    const { root } = makeFixture();
    mkdirSync(join(root, '_shared'));
    const corpus = loadCorpus(root);
    assert.deepEqual(
      corpus.map((f) => f.id),
      ['sqli'],
    );
    assert.equal(corpus[0].expected.kind, 'seeded');
    assert.equal(corpus[0].defects[0].id, 'd1');
    assert.deepEqual(corpus[0].incidental, []);
  });
});
