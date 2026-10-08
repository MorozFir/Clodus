import { describe, expect, it } from "vitest";
import { anchorSlug, headingAnchors } from "./anchors.js";

describe("headingAnchors", () => {
  it("returns anchors of level 1-6 headings in document order", () => {
    const doc = "# Getting Started\ntext\n## Install & Run!\n###### Deep   level ##\n####### not a heading\n#missing space";
    expect(headingAnchors(doc)).toEqual(["getting-started", "install-run", "deep-level"]);
    expect(anchorSlug("Ünïcode Title 2")).toBe("ünïcode-title-2");
  });

  it("suffixes repeated anchors with the first free number", () => {
    const doc = "# Intro\n# Intro\n# Intro 1\n# Intro";
    expect(headingAnchors(doc)).toEqual(["intro", "intro-1", "intro-1-1", "intro-2"]);
  });

  it("ignores lines inside fenced code blocks", () => {
    const doc = ["# Usage", "```sh", "# not a heading", "~~~", "# still code", "```", "~~~", "# also code", "~~~", "# Next"].join("\n");
    expect(headingAnchors(doc)).toEqual(["usage", "next"]);
  });

  it("accepts a tab after the marker and keeps hyphens inside the heading text", () => {
    expect(headingAnchors("#\tTabbed Title\n## Pre-release notes\n### Read-only - mode")).toEqual([
      "tabbed-title",
      "pre-release-notes",
      "read-only---mode",
    ]);
  });

  it("skips headings without letters or digits", () => {
    expect(headingAnchors("# !!!\n## ---\n# Real")).toEqual(["real"]);
  });
});
