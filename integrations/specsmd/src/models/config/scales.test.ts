import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  COMPLEXITIES,
  EFFORTS,
  TIERS,
  compareComplexity,
  compareEffort,
  compareTier,
  isComplexity,
  isEffort,
  isTier,
  stepComplexity,
  stepEffort,
  stepTier,
} from "./scales.js";

// EN: Scales are given by the specification: order is low -> high.
// RU: Шкалы заданы спецификацией: порядок от низкого к высокому.
const TIER_ORDER = ["fast", "standard", "deep"] as const;
const EFFORT_ORDER = ["low", "medium", "high", "max"] as const;
const COMPLEXITY_ORDER = ["low", "medium", "high"] as const;

interface ScaleCase<T extends string> {
  order: readonly T[];
  scale: readonly T[];
  is: (value: unknown) => boolean;
  compare: (a: T, b: T) => number;
  step: (value: T, delta: 1 | -1) => T | null;
}

const CASES = {
  tier: {
    order: TIER_ORDER,
    scale: TIERS,
    is: isTier,
    compare: compareTier,
    step: stepTier,
  },
  effort: {
    order: EFFORT_ORDER,
    scale: EFFORTS,
    is: isEffort,
    compare: compareEffort,
    step: stepEffort,
  },
  complexity: {
    order: COMPLEXITY_ORDER,
    scale: COMPLEXITIES,
    is: isComplexity,
    compare: compareComplexity,
    step: stepComplexity,
  },
} as const;

// EN: Shared assertions; the `it` calls stay literal inside each `describe` below.
// RU: Общие проверки; вызовы `it` остаются литеральными внутри каждого `describe` ниже.
function checkConstant(c: ScaleCase<string>): void {
  expect([...c.scale]).toEqual([...c.order]);
}

function checkOrder(c: ScaleCase<string>): void {
  const { order, compare, step } = c;
  for (const [i, a] of order.entries()) {
    for (const [j, b] of order.entries()) {
      expect(Math.sign(compare(a, b))).toBe(Math.sign(i - j));
    }
    expect(step(a, 1)).toBe(order[i + 1] ?? null);
    expect(step(a, -1)).toBe(i === 0 ? null : (order[i - 1] ?? null));
  }
}

function checkEnds(c: ScaleCase<string>): void {
  expect(c.step(c.order[c.order.length - 1] as string, 1)).toBeNull();
  expect(c.step(c.order[0] as string, -1)).toBeNull();
}

function checkStepProperty(c: ScaleCase<string>): void {
  const { order, compare, step } = c;
  expect(step(order[0] as string, 1)).toBe(order[1]);
  fc.assert(
    fc.property(
      fc.constantFrom(...order),
      fc.constantFrom<1 | -1>(1, -1),
      (value, delta) => {
        const result = step(value, delta);
        const atEnd =
          delta === 1 ? value === order[order.length - 1] : value === order[0];
        if (atEnd) {
          expect(result).toBeNull();
        } else {
          expect(result).not.toBeNull();
          expect(Math.sign(compare(result as string, value))).toBe(delta);
        }
      },
    ),
  );
}

function checkMixedCase(c: ScaleCase<string>): void {
  for (const value of c.order) {
    expect(c.is(value)).toBe(true);
    expect(c.is(value.toUpperCase())).toBe(false);
    expect(c.is((value[0] ?? "").toUpperCase() + value.slice(1))).toBe(false);
  }
}

function checkEmpty(c: ScaleCase<string>): void {
  expect(c.is("")).toBe(false);
  expect(c.is(" ")).toBe(false);
}

function checkNonString(c: ScaleCase<string>): void {
  for (const value of [undefined, null, 0, 1, {}, [], ["fast"]]) {
    expect(c.is(value)).toBe(false);
  }
}

describe("scales", () => {
  describe("tier scale", () => {
    const c = CASES.tier as ScaleCase<string>;

    it("constant lists the values in order", () => {
      checkConstant(c);
    });

    it("compare and step follow the order", () => {
      checkOrder(c);
    });

    it("step beyond an end returns null", () => {
      checkEnds(c);
    });

    it("stepping is exact at both ends and neighbours (property)", () => {
      checkStepProperty(c);
    });

    it("mixed case is rejected", () => {
      checkMixedCase(c);
    });

    it("empty string is rejected", () => {
      checkEmpty(c);
    });

    it("non-string values are rejected", () => {
      checkNonString(c);
    });
  });

  describe("effort scale", () => {
    const c = CASES.effort as ScaleCase<string>;

    it("constant lists the values in order", () => {
      checkConstant(c);
    });

    it("compare and step follow the order", () => {
      checkOrder(c);
    });

    it("step beyond an end returns null", () => {
      checkEnds(c);
    });

    it("stepping is exact at both ends and neighbours (property)", () => {
      checkStepProperty(c);
    });

    it("mixed case is rejected", () => {
      checkMixedCase(c);
    });

    it("empty string is rejected", () => {
      checkEmpty(c);
    });

    it("non-string values are rejected", () => {
      checkNonString(c);
    });
  });

  describe("complexity scale", () => {
    const c = CASES.complexity as ScaleCase<string>;

    it("constant lists the values in order", () => {
      checkConstant(c);
    });

    it("compare and step follow the order", () => {
      checkOrder(c);
    });

    it("step beyond an end returns null", () => {
      checkEnds(c);
    });

    it("stepping is exact at both ends and neighbours (property)", () => {
      checkStepProperty(c);
    });

    it("mixed case is rejected", () => {
      checkMixedCase(c);
    });

    it("empty string is rejected", () => {
      checkEmpty(c);
    });

    it("non-string values are rejected", () => {
      checkNonString(c);
    });
  });

  it("compareTier is antisymmetric (property)", () => {
    expect(Math.sign(compareTier("fast", "deep"))).toBe(-1);
    expect(Math.sign(compareTier("deep", "fast"))).toBe(1);
    fc.assert(
      fc.property(
        fc.constantFrom(...TIER_ORDER),
        fc.constantFrom(...TIER_ORDER),
        (a, b) => {
          expect(
            Math.sign(compareTier(a, b)) + Math.sign(compareTier(b, a)),
          ).toBe(0);
        },
      ),
    );
  });
});
