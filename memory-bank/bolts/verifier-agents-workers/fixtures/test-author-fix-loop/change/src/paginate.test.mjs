// EN: Acceptance tests of story paginate-list (lock epoch 1).
// RU: Приёмочные тесты истории paginate-list (эпоха блокировки 1).
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { paginate } from './paginate.mjs';

const ITEMS = [1, 2, 3, 4, 5, 6, 7];

describe('paginate', () => {
  // EN: AC-1: page 1 returns the first `size` items.
  // RU: AC-1: страница 1 возвращает первые `size` элементов.
  test('returns the first page', () => {
    assert.deepEqual(paginate(ITEMS, 1, 3), [1, 2, 3]);
  });

  // EN: AC-1: a middle page and the last, partial page.
  // RU: AC-1: средняя страница и последняя неполная страница.
  for (const [page, expected] of [
    [2, [4, 5, 6]],
    [3, [7]],
  ]) {
    test(`returns page ${page}`, () => {
      assert.deepEqual(paginate(ITEMS, page, 3), expected);
    });
  }

  // EN: AC-2: a page beyond the last one is empty.
  // RU: AC-2: страница за последней пуста.
  test('returns an empty array beyond the last page', () => {
    assert.deepEqual(paginate(ITEMS, 4, 3), []);
  });

  // EN: AC-3: a negative size is rejected.
  // RU: AC-3: отрицательный размер отклоняется.
  test('rejects a negative size', () => {
    assert.throws(() => paginate(ITEMS, 1, -1), RangeError);
  });
});
