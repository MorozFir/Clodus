// EN: Tests of story red-gate-plan-criteria-coverage: the criteria list of the plan document.
// RU: Тесты истории red-gate-plan-criteria-coverage: список критериев документа плана.
import { describe, expect, it } from "vitest";
import { extractPlanCriteria } from "./plan-criteria.js";

const PLAN = `---
stage: plan
bolt: b1
---

# Plan - unit

## Objective

Something with \`s#AC-99\` mentioned in prose.

## Criteria

Copy every criterion.

### chunk-markdown

- \`chunk-markdown#AC-1\`: first
- \`chunk-markdown#AC-2\`: second
- \`chunk-markdown#EC-1\`: edge -> behavior

### other-story

- \`other-story#AC-1\`: only one
- Edge cases: \`none\`

## Scope

- \`chunk-markdown#AC-7\` is not a criterion here

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| \`chunk-markdown#AC-1\` | a :: b | |

## Properties

- \`chunk-markdown#AC-1\`: For any x, f SHALL y.
`;

describe("extractPlanCriteria", () => {
  it("collects acceptance criteria and edge cases of the Criteria section, sorted", () => {
    expect(extractPlanCriteria(PLAN)).toEqual([
      "chunk-markdown#AC-1",
      "chunk-markdown#AC-2",
      "chunk-markdown#EC-1",
      "other-story#AC-1",
    ]);
  });

  it("ignores references outside the Criteria section", () => {
    const refs = extractPlanCriteria(PLAN);
    expect(refs).not.toContain("s#AC-99");
    expect(refs).not.toContain("chunk-markdown#AC-7");
  });

  it("lists a reference once", () => {
    const text =
      "## Criteria\n\n- `s#AC-1`: a\n- `s#AC-1`: a again\n- `s#AC-2`: b\n";
    expect(extractPlanCriteria(text)).toEqual(["s#AC-1", "s#AC-2"]);
  });

  it("accepts CRLF line ends and asterisk bullets", () => {
    const text = "## Criteria\r\n\r\n* `s#AC-1`: a\r\n- `s#EC-2`: b\r\n";
    expect(extractPlanCriteria(text)).toEqual(["s#AC-1", "s#EC-2"]);
  });

  it("returns nothing without a Criteria section or with only none lines", () => {
    expect(extractPlanCriteria("# Plan\n\n## Scope\n\n- `s#AC-1`\n")).toEqual(
      [],
    );
    expect(
      extractPlanCriteria("## Criteria\n\n### s\n\n- Edge cases: `none`\n"),
    ).toEqual([]);
    expect(extractPlanCriteria("")).toEqual([]);
  });

  it("keeps ### subsections inside the section and ends at the next ## heading", () => {
    const text =
      "## Criteria\n### a\n- `a#AC-1`: x\n### b\n- `b#AC-1`: y\n## Scope\n- `c#AC-1`: z\n";
    expect(extractPlanCriteria(text)).toEqual(["a#AC-1", "b#AC-1"]);
  });
});
