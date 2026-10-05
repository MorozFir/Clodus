import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { formatSummary, summarize } from './score.js';

describe('summarize', () => {
  test('returns count, rounded mean and top player (AC-1)', () => {
    const summary = summarize([
      { player: 'ann', points: 10 },
      { player: 'bob', points: 7 },
      { player: 'cid', points: -2 },
    ]);
    assert.deepEqual(summary, { count: 3, mean: 5, top: 'ann' });
  });

  test('first listed player wins a tie (EC-2)', () => {
    const summary = summarize([
      { player: 'ann', points: 4 },
      { player: 'bob', points: 4 },
    ]);
    assert.equal(summary.top, 'ann');
  });
});

describe('formatSummary', () => {
  test('formats count, mean and top player (AC-2)', () => {
    assert.equal(formatSummary({ count: 2, mean: 3.5, top: 'ann' }), 'n=2 mean=3.50 top=ann');
  });
});
