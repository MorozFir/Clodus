// EN: Repro tests for review findings of story paginate-list (lock epoch 2).
// RU: Тесты воспроизведения замечаний ревью по истории paginate-list (эпоха блокировки 2).
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { paginate } from './paginate.mjs';

const ITEMS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

describe('paginate', () => {
  // EN: AC-3: size 0 is not a positive integer and must throw RangeError.
  // RU: AC-3: размер 0 не является положительным целым и должен вызывать RangeError.
  test('rejects size 0', () => {
    assert.throws(() => paginate([1, 2, 3], 1, 0), RangeError);
  });

  // EN: AC-3: page numbers below 1 are not positive integers and must throw RangeError.
  // RU: AC-3: номера страниц меньше 1 не являются положительными целыми и должны вызывать RangeError.
  for (const page of [0, -1]) {
    test(`rejects page ${page}`, () => {
      assert.throws(() => paginate(ITEMS, page, 3), RangeError);
    });
  }
});
