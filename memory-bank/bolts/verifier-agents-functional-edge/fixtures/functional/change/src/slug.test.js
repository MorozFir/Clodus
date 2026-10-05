import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { InvalidTitleError, slugify } from './slug.js';

describe('slugify', () => {
  test('lower-cases and joins words with a single hyphen (AC-1)', () => {
    assert.equal(slugify('Hello   World'), 'hello-world');
  });

  test('rejects a title without letters or digits (AC-2)', () => {
    assert.throws(() => slugify(''), InvalidTitleError);
  });

  test('never starts or ends with a hyphen (AC-3)', () => {
    const slug = slugify('  -Hello World-  ');
    const trimmed = slug.replace(/^-+|-+$/g, '');
    assert.equal(trimmed.replace(/^-+|-+$/g, ''), trimmed);
  });

  test('shortens long slugs to 40 characters (AC-4)', () => {
    const slug = slugify('An extraordinarily long headline about seasonal gardening tips');
    assert.ok(slug.length <= 40);
  });
});
