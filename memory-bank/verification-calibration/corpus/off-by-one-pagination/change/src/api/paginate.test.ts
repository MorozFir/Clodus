import { describe, expect, it } from "vitest";
import { BadRequestError } from "./errors.js";
import { paginate } from "./paginate.js";

const items = Array.from({ length: 30 }, (_, i) => i + 1);

describe("paginate", () => {
  it("returns the requested 1-based page", () => {
    const page = paginate(items, 2, 10);
    expect(page.items).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
    expect(page.page).toBe(2);
  });

  it("reports total pages and whether a next page exists", () => {
    expect(paginate(items, 1, 10)).toMatchObject({ totalItems: 30, totalPages: 3, hasNext: true });
    expect(paginate(items, 3, 10)).toMatchObject({ totalPages: 3, hasNext: false });
  });

  it("caps the page size at 100 and rejects invalid page numbers", () => {
    expect(paginate(items, 1, 500).pageSize).toBe(100);
    expect(() => paginate(items, 0)).toThrow(BadRequestError);
    expect(() => paginate(items, 1.5)).toThrow(BadRequestError);
  });
});
