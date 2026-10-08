import { describe, expect, it } from 'vitest';
import { getUser } from '../src/routes/users.js';

describe('getUser', () => {
  it('responds without throwing for an unknown id', () => {
    const res = { json: (v: unknown) => v } as never;
    expect(() => getUser({ params: { id: '0' } } as never, res)).not.toThrow();
  });
});
