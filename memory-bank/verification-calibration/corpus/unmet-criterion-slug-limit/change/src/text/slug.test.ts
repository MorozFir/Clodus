import { describe, expect, it } from "vitest";
import { MAX_SLUG_LENGTH, slugify } from "./slug.js";

describe("slugify", () => {
  it("lowercases, strips diacritics and joins words with hyphens", () => {
    expect(slugify("  Crème Brûlée: A Recipe!  ")).toBe("creme-brulee-a-recipe");
    expect(slugify("Q3 -- Release Notes")).toBe("q3-release-notes");
  });

  it("shortens long titles to at most 60 characters at a word boundary", () => {
    const title = "Quarterly planning notes for the platform team plus several release trains";
    const slug = slugify(title);
    expect(slug.length).toBeLessThanOrEqual(MAX_SLUG_LENGTH);
    expect(slug).toBe("quarterly-planning-notes-for-the-platform-team-plus-several");
  });

  it("returns an empty slug for a title without letters or digits", () => {
    expect(slugify("!!! ---")).toBe("");
  });
});
