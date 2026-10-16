import { describe, expect, it } from "vitest";
import { readBoltModels } from "./bolt.js";
import { configError } from "./test-helpers.js";

// EN: Returns what `fn` throws; an assertion failure when nothing is thrown.
// RU: Возвращает то, что выбросила `fn`; падение проверки, если ничего не выброшено.
function thrown(fn: () => unknown): unknown {
  try {
    fn();
  } catch (error) {
    return error;
  }
  return expect.fail("expected the call to throw");
}

// EN: Repro tests of the round 1 findings of the `bolt.md` reader.
// RU: Тесты-воспроизведения замечаний раунда 1 для чтения `bolt.md`.
describe("bolt findings", () => {
  it("f-6ab258e6f2bc non-mapping models block is a validation error", () => {
    for (const models of [[{ pin: { tier: "deep" } }], "high", 3]) {
      const error = configError(thrown(() => readBoltModels({ models })));
      expect(error.issues.map((issue) => issue.path)).toContain("models");
    }
  });

  it("f-6ab258e6f2bc absent or null models block stays the default", () => {
    const expected = {
      complexity: { level: "medium", source: "defaulted" },
      pin: null,
    };
    // EN: A present non-mapping value must fail, so the default is only for the absent forms.
    // RU: Присутствующее значение не-словарь должно падать, поэтому значение по умолчанию только для отсутствия.
    expect(readBoltModels({})).toEqual(expected);
    expect(readBoltModels({ models: null })).toEqual(expected);
    configError(thrown(() => readBoltModels({ models: "" })));
  });

  it("f-c7c932cf2f95 pin with an empty stages list is a validation error", () => {
    const error = configError(
      thrown(() =>
        readBoltModels({ models: { pin: { tier: "deep", stages: [] } } }),
      ),
    );
    expect(error.issues.map((issue) => issue.path)).toContain(
      "models.pin.stages",
    );
  });

  it("f-4bdc0166eefc pin model id starting with a dash is a validation error", () => {
    for (const model of ["--dangerous", "-x"]) {
      const error = configError(
        thrown(() => readBoltModels({ models: { pin: { model } } })),
      );
      expect(
        error.issues.map((issue) => issue.path),
        model,
      ).toContain("models.pin.model");
    }
    expect(
      readBoltModels({ models: { pin: { model: "model-a" } } }).pin,
    ).toEqual({ model: "model-a" });
  });
});
