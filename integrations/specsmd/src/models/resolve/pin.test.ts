import { describe, expect, it } from "vitest";
import { LEGACY_PIN_SOURCE, readBoltPin } from "./pin.js";

const KNOWN = new Set(["model-a", "model-b", "model-c"]);

describe("bolt pin reader", () => {
  it("executor is read as a model pin", () => {
    const result = readBoltPin({ executor: "model-b" }, { knownModels: KNOWN });
    expect(result).toEqual({
      pin: { model: "model-b" },
      legacy: true,
      notes: [],
      warnings: [],
    });
    expect(LEGACY_PIN_SOURCE).toBe("pin(legacy)");
  });

  it("models.pin wins over executor and warns", () => {
    const result = readBoltPin(
      { executor: "model-b", models: { pin: { model: "model-c" } } },
      { knownModels: KNOWN },
    );
    expect(result.pin).toEqual({ model: "model-c" });
    expect(result.legacy).toBe(false);
    expect(result.notes).toEqual([]);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain("executor");
  });

  it("models.pin alone and a missing pin give no legacy pin", () => {
    const pinned = readBoltPin(
      {
        models: {
          pin: { model: "model-a", stages: ["construction.ddd.implement"] },
        },
      },
      {
        knownModels: KNOWN,
        knownStages: new Set(["construction.ddd.implement"]),
      },
    );
    expect(pinned).toEqual({
      pin: { model: "model-a", stages: ["construction.ddd.implement"] },
      legacy: false,
      notes: [],
      warnings: [],
    });
    for (const frontmatter of [{}, { models: { pin: null } }]) {
      expect(readBoltPin(frontmatter, { knownModels: KNOWN })).toEqual({
        pin: null,
        legacy: false,
        notes: [],
        warnings: [],
      });
    }
  });

  it("unknown executor model is ignored with a note", () => {
    const result = readBoltPin({ executor: "model-z" }, { knownModels: KNOWN });
    expect(result.pin).toBeNull();
    expect(result.legacy).toBe(false);
    expect(result.warnings).toEqual([]);
    expect(result.notes).toHaveLength(1);
    expect(result.notes[0]).toMatch(
      /^ignored: executor model-z \(not a model of client/,
    );
    const nothing = readBoltPin(
      { executor: "model-a" },
      { knownModels: new Set() },
    );
    expect(nothing.pin).toBeNull();
    expect(nothing.notes).toHaveLength(1);
  });
});
