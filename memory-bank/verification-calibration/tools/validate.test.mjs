// EN: Unit tests of the wrapper around the gate validator (examples of the findings format, role outputs).
// EN: Needs the built gate: npm ci (or npm run build -w integrations/specsmd).
// RU: Модульные тесты обертки над валидатором ворот (примеры формата находок, выходы ролей).
// RU: Нужна собранная утилита ворот: npm ci (или npm run build -w integrations/specsmd).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { extractExamples, loadValidator, validateOutput } from './lib/validate.mjs';

const MD = [
  'Text.',
  '',
  '<!-- example: good-verdict kind=valid schema=aidlc-verdict/v1 -->',
  '```json',
  JSON.stringify({
    schema: 'aidlc-verdict/v1',
    bolt: 'demo-bolt',
    round: 1,
    finding: 'f-3b9c0d1e2a4f',
    lens: 'independent',
    verdict: 'refute',
    grounds: 'sanitizer-present',
    evidence: [{ ref: 'src/x.ts:4', note: 'escaped' }],
    severity_adjustment: 'none',
    rationale: 'The value is escaped before use. The finding does not hold.',
  }),
  '```',
  '',
  '<!-- example: bad-report kind=invalid schema=aidlc-findings/v1 -->',
  '```json',
  '{ "schema": "aidlc-findings/v1" }',
  '```',
].join('\n');

describe('extractExamples', () => {
  it('returns every marked JSON example with name, kind and schema', () => {
    const examples = extractExamples(MD);
    assert.deepEqual(
      examples.map((e) => [e.name, e.kind, e.schema]),
      [
        ['good-verdict', 'valid', 'aidlc-verdict/v1'],
        ['bad-report', 'invalid', 'aidlc-findings/v1'],
      ],
    );
    assert.equal(examples[0].json.verdict, 'refute');
  });
});

describe('validateOutput', async () => {
  const validator = await loadValidator();

  it('accepts a valid verdict and rejects an incomplete report with issues', () => {
    const [good, bad] = extractExamples(MD);
    assert.equal(validateOutput(validator, good.json).ok, true);
    const result = validateOutput(validator, bad.json);
    assert.equal(result.ok, false);
    assert.ok(result.issues.length > 0);
  });

  it('rejects a document with an unknown schema id', () => {
    const result = validateOutput(validator, { schema: 'other/v1' });
    assert.equal(result.ok, false);
    assert.match(result.issues[0].message, /unknown schema/);
  });
});
