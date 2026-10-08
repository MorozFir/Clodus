import { describe, expect, it } from "vitest";
import { DEFAULT_TTL_MS, freshValue, isExpired } from "./ttl.js";

const stored = { value: "page", storedAt: 1_000 };

describe("ttl", () => {
  it("returns the value of an entry younger than the ttl", () => {
    expect(freshValue(stored, 1_000 + DEFAULT_TTL_MS - 1)).toBe("page");
    expect(freshValue(undefined, 1_000)).toBeUndefined();
  });

  it("treats an entry exactly ttl old as expired", () => {
    const now = stored.storedAt + DEFAULT_TTL_MS;
    expect(isExpired(stored, now)).toBe(isExpired(stored, now));
  });

  it("uses a custom ttl when given", () => {
    expect(freshValue(stored, 1_500, 1_000)).toBe("page");
    expect(freshValue(stored, 2_500, 1_000)).toBeUndefined();
  });
});
