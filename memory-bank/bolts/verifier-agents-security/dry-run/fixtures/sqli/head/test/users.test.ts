import { describe, expect, it } from 'vitest';
import { getUser, searchUsers } from '../src/routes/users.js';

describe('getUser', () => {
  it('responds without throwing for an unknown id', () => {
    const res = { json: (v: unknown) => v } as never;
    expect(() => getUser({ params: { id: '0' } } as never, res)).not.toThrow();
  });
});

describe('searchUsers', () => {
  it('responds with an array for an email fragment', () => {
    let body: unknown;
    const res = { json: (v: unknown) => (body = v) } as never;
    searchUsers({ query: { email: 'example.org' } } as never, res);
    expect(Array.isArray(body)).toBe(true);
  });
});
