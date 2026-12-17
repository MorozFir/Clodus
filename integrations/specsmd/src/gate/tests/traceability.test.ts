// EN: Tests of the traceability block reader (story red-gate-failure-classification, technical notes).
// RU: Тесты чтения блока трассировки (история red-gate-failure-classification, технические заметки).
import { describe, expect, it } from "vitest";
import {
  extensionTests,
  extractTraceability,
  plannedTests,
  splitTestId,
  TraceabilityError,
} from "./traceability.js";

const BLOCK = `# Test plan

Intro text.

\`\`\`yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "chunk#AC-1": { tests: ["a/x.test.ts::splits", "a/x.test.ts::joins"] }
  "chunk#AC-2": { tests: ["a/x.test.ts::splits"] }
  "chunk#EC-2": { manual: "requires a 2 GB file" }
properties:
  - { ref: "chunk#AC-3", test: "a/x.test.ts::round trip" }
extensions:
  "f-3b9c0d1e2a4f": { tests: ["internal/x/y_test.go::TestFind/injection"], epoch: 2 }
  "f-111111111111": { tests: ["a/x.test.ts::late"], epoch: 3 }
\`\`\`

\`\`\`yaml
other: block
\`\`\`
`;

function fails(markdown: string, pattern: RegExp): void {
  try {
    extractTraceability(markdown);
  } catch (error) {
    expect(error).toBeInstanceOf(TraceabilityError);
    expect((error as TraceabilityError).message).toMatch(pattern);
    expect((error as TraceabilityError).exitCode).toBe(3);
    return;
  }
  throw new Error("expected TraceabilityError");
}

describe("extractTraceability", () => {
  it("reads criteria, properties and extensions", () => {
    const traceability = extractTraceability(BLOCK);
    expect(traceability.criteria["chunk#AC-1"]?.tests).toEqual([
      "a/x.test.ts::splits",
      "a/x.test.ts::joins",
    ]);
    expect(traceability.criteria["chunk#EC-2"]).toEqual({
      tests: [],
      manual: "requires a 2 GB file",
    });
    expect(traceability.properties).toEqual([
      { ref: "chunk#AC-3", test: "a/x.test.ts::round trip" },
    ]);
    expect(traceability.extensions["f-3b9c0d1e2a4f"]).toEqual({
      tests: ["internal/x/y_test.go::TestFind/injection"],
      epoch: 2,
    });
  });

  it("defaults properties and extensions to empty", () => {
    const traceability = extractTraceability(
      '```yaml aidlc-traceability\nschema: aidlc-traceability/v1\ncriteria:\n  "s#AC-1": { tests: ["a.test.ts::t"] }\n```\n',
    );
    expect(traceability.properties).toEqual([]);
    expect(traceability.extensions).toEqual({});
  });

  it("fails when the block is absent or repeated", () => {
    fails("# no block\n", /aidlc-traceability/);
    fails(`${BLOCK}\n${BLOCK}`, /exactly one/);
  });

  it("fails on an unknown schema id or malformed content", () => {
    fails(
      "```yaml aidlc-traceability\nschema: x\ncriteria: {}\n```\n",
      /schema/,
    );
    fails(
      "```yaml aidlc-traceability\nschema: aidlc-traceability/v1\n```\n",
      /criteria/,
    );
    fails(
      "```yaml aidlc-traceability\nschema: aidlc-traceability/v1\ncriteria:\n  s#AC-1: { tests: oops }\n```\n",
      /tests/,
    );
    fails("```yaml aidlc-traceability\n: [bad\n```\n", /YAML/);
    fails(
      '```yaml aidlc-traceability\nschema: aidlc-traceability/v1\ncriteria:\n  "s#AC-1": { tests: ["no-separator"] }\n```\n',
      /::/,
    );
  });
});

describe("plannedTests", () => {
  it("lists each test once with every criterion it covers", () => {
    expect(plannedTests(extractTraceability(BLOCK))).toEqual([
      { id: "a/x.test.ts::splits", criteria: ["chunk#AC-1", "chunk#AC-2"] },
      { id: "a/x.test.ts::joins", criteria: ["chunk#AC-1"] },
      { id: "a/x.test.ts::round trip", criteria: ["chunk#AC-3"] },
    ]);
  });
});

describe("extensionTests", () => {
  it("lists finding-linked tests", () => {
    expect(extensionTests(extractTraceability(BLOCK))).toEqual([
      {
        id: "internal/x/y_test.go::TestFind/injection",
        finding: "f-3b9c0d1e2a4f",
      },
      { id: "a/x.test.ts::late", finding: "f-111111111111" },
    ]);
  });

  it("filters by epoch", () => {
    expect(extensionTests(extractTraceability(BLOCK), 3)).toEqual([
      { id: "a/x.test.ts::late", finding: "f-111111111111" },
    ]);
  });
});

describe("splitTestId", () => {
  it("splits on the first '::'", () => {
    expect(splitTestId("a/b.test.ts::x > y::z")).toEqual({
      file: "a/b.test.ts",
      name: "x > y::z",
    });
  });

  it("rejects ids without a separator or with an empty part", () => {
    expect(() => splitTestId("nothing")).toThrow(TraceabilityError);
    expect(() => splitTestId("::name")).toThrow(TraceabilityError);
    expect(() => splitTestId("file::")).toThrow(TraceabilityError);
  });
});
