// EN: Tests of test selection for `test_selected` commands.
// RU: Тесты выбора тестов для команд `test_selected`.
import { describe, expect, it } from "vitest";
import { selectionFor } from "./select.js";

describe("selectionFor", () => {
  it("joins vitest ancestors with a space and escapes regular expression characters", () => {
    const { regex, packages } = selectionFor("vitest-json", [
      "a.test.ts::outer > inner (x)",
      "b.test.ts::top.level",
    ]);
    expect(regex).toBe("^(?:outer inner \\(x\\)|top\\.level)$");
    expect(packages).toEqual([]);
    expect(new RegExp(regex).test("outer inner (x)")).toBe(true);
    expect(new RegExp(regex).test("top-level")).toBe(false);
  });

  it("selects top-level Go tests and package directories once", () => {
    expect(
      selectionFor("go-test-json", [
        "internal/a/x_test.go::TestA/sub",
        "internal/a/y_test.go::TestA/other",
        "internal/b/z_test.go::TestB",
        "root_test.go::TestRoot",
      ]),
    ).toEqual({
      regex: "^(?:TestA|TestB|TestRoot)$",
      packages: ["./internal/a", "./internal/b", "."],
    });
  });
});
