// EN: Tests of `nativeModelPattern`, the part of the delegate module that the hook keeps using (moved from
// EN: `executor.test.ts` when `aidlc-models delegate` was removed).
// RU: Тесты `nativeModelPattern` - части модуля delegate, которой продолжает пользоваться хук (перенесены из
// RU: `executor.test.ts` при удалении `aidlc-models delegate`).
import { describe, expect, it } from "vitest";
import { nativeModelPattern } from "./executor.js";
import { SUBAGENT_ONLY, WITH_ORCA } from "./test-helpers.js";

describe("nativeModelPattern", () => {
  it("accepts aliases and rejects provider ids for the alias kind", () => {
    const pattern = nativeModelPattern(WITH_ORCA);
    expect(pattern).not.toBeNull();
    expect(pattern?.test("mira")).toBe(true);
    expect(pattern?.test("vendor-x1")).toBe(false);
    expect(pattern?.test("Mira")).toBe(false);
    expect(pattern?.test("mira2")).toBe(false);
  });

  it("returns null without a native model kind", () => {
    expect(nativeModelPattern(SUBAGENT_ONLY)).toBeNull();
  });

  it("returns null for an unknown native model kind", () => {
    expect(
      nativeModelPattern({ ...WITH_ORCA, native_model_kind: "unlisted" }),
    ).toBeNull();
  });
});
