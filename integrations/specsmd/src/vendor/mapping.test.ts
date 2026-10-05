import { describe, expect, it } from "vitest";
import {
  mapSource,
  mapSources,
  validateRules,
  type MappingRule,
} from "./mapping.js";

const RULES: MappingRule[] = [
  {
    from: "commands/{name}.md",
    to: [
      ".claude/commands/specsmd-{name}.md",
      ".claude/agents/specsmd-{name}.md",
    ],
  },
  { from: "{path}", to: [".specsmd/aidlc/{path}"] },
];

describe("mapSource", () => {
  it("maps a command file to both tool locations", () => {
    expect(mapSource(RULES, "commands/inception-role.md")).toEqual([
      ".claude/commands/specsmd-inception-role.md",
      ".claude/agents/specsmd-inception-role.md",
    ]);
  });

  it("maps everything else below .specsmd/aidlc keeping the depth", () => {
    expect(mapSource(RULES, "skills/construction/bolt-start.md")).toEqual([
      ".specsmd/aidlc/skills/construction/bolt-start.md",
    ]);
  });

  it("lets {name} match a single segment only; the first matching rule wins", () => {
    expect(mapSource(RULES, "commands/nested/x.md")).toEqual([
      ".specsmd/aidlc/commands/nested/x.md",
    ]);
  });

  it("returns undefined when no rule matches", () => {
    expect(
      mapSource([{ from: "docs/{name}.md", to: ["d/{name}.md"] }], "other.md"),
    ).toBeUndefined();
  });

  it("escapes regular expression characters of the pattern", () => {
    const rules = [{ from: "a.b/{name}.md", to: ["x/{name}.md"] }];
    expect(mapSource(rules, "aXb/c.md")).toBeUndefined();
    expect(mapSource(rules, "a.b/c.md")).toEqual(["x/c.md"]);
  });
});

describe("mapSources", () => {
  it("is total and injective for the upstream layout", () => {
    const result = mapSources(RULES, [
      "README.md",
      "commands/a.md",
      "commands/b.md",
      "roles/a.md",
    ]);
    expect(result.unmapped).toEqual([]);
    expect(result.collisions).toEqual([]);
    expect([...result.targets.keys()].sort()).toEqual([
      ".claude/agents/specsmd-a.md",
      ".claude/agents/specsmd-b.md",
      ".claude/commands/specsmd-a.md",
      ".claude/commands/specsmd-b.md",
      ".specsmd/aidlc/README.md",
      ".specsmd/aidlc/roles/a.md",
    ]);
    expect(result.targets.get(".claude/agents/specsmd-a.md")).toBe(
      "commands/a.md",
    );
  });

  it("reports unmapped sources", () => {
    const result = mapSources(
      [{ from: "docs/{name}.md", to: ["d/{name}.md"] }],
      ["docs/a.md", "other.md"],
    );
    expect(result.unmapped).toEqual(["other.md"]);
  });

  it("reports two sources that map to the same target", () => {
    const rules: MappingRule[] = [
      { from: "a/{name}.md", to: ["t/{name}.md"] },
      { from: "b/{name}.md", to: ["t/{name}.md"] },
    ];
    const result = mapSources(rules, ["a/x.md", "b/x.md"]);
    expect(result.collisions).toEqual([
      { target: "t/x.md", sources: ["a/x.md", "b/x.md"] },
    ]);
  });
});

describe("validateRules", () => {
  it("accepts the upstream rules", () => {
    expect(validateRules(RULES)).toEqual([]);
  });

  it("rejects a placeholder in `to` that is missing in `from`", () => {
    expect(
      validateRules([{ from: "a/{name}.md", to: ["t/{other}.md"] }]),
    ).toEqual([expect.stringContaining("{other}")]);
  });

  it("rejects empty target lists, absolute paths and parent segments", () => {
    expect(validateRules([{ from: "{path}", to: [] }])).not.toEqual([]);
    expect(
      validateRules([{ from: "{path}", to: ["/abs/{path}"] }]),
    ).not.toEqual([]);
    expect(validateRules([{ from: "{path}", to: ["../{path}"] }])).not.toEqual(
      [],
    );
  });
});
