// EN: Tests of story short-bolt-branches (AC-5, EC-5): `classifyBranchName` knows the kind `bolt` for `bolt/<bolt-id>`
// EN: and keeps the old work names as `work`.
// RU: Тесты истории short-bolt-branches (AC-5, EC-5): `classifyBranchName` знает вид `bolt` для `bolt/<bolt-id>` и
// RU: сохраняет старые рабочие имена как `work`.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DEFAULT_GIT_CONFIG } from "../config/config.js";
import { assertProperty } from "../test-helpers.js";
import { classifyBranchName } from "./branch-names.js";

const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const kindOf = (name: string): string =>
  classifyBranchName(name, DEFAULT_GIT_CONFIG).kind;

describe("classifyBranchName and bolt branches", () => {
  it("short-bolt-branches#AC-5 bolt/<valid-bolt-id> is kind bolt, malformed bolt names are invalid and an old work name is still work", () => {
    expect(kindOf("bolt/core-naming-1a2b3c4d")).toBe("bolt");
    expect(kindOf("bolt/legacy-work")).toBe("bolt");
    for (const name of ["bolt/", "bolt/Bad_Id", "bolt/a/b", "bolt/a--b"]) {
      expect({ name, kind: kindOf(name) }).toEqual({ name, kind: "invalid" });
    }
    expect(
      classifyBranchName(
        "feature/x--construction--a-b--i-12345678",
        DEFAULT_GIT_CONFIG,
      ),
    ).toMatchObject({
      kind: "work",
      topic: "feature/x",
      stage: "construction",
      segment: "a-b",
      intent: "i-12345678",
    });
  });

  it("short-bolt-branches#EC-5 a branch named bolt without a slash is invalid while bolt/<id> is a bolt branch", () => {
    expect(kindOf("bolt")).toBe("invalid");
    expect(kindOf("bolt/core-naming-1a2b3c4d")).toBe("bolt");
  });

  it("short-bolt-branches#AC-5 property: bolt/<s> is kind bolt exactly when s is a kebab-case id without -- and /, otherwise invalid", async () => {
    // EN: A plain example first, so a missing kind is reported as itself and not only by the property runner.
    // RU: Сначала простой пример, чтобы отсутствующий вид сообщался как есть, а не только запуском свойства.
    expect(kindOf("bolt/core-work-1a2b3c4d")).toBe("bolt");
    const kebab = fc.stringMatching(/^[a-z0-9]{1,6}(-[a-z0-9]{1,6}){0,3}$/);
    const suffix = fc.oneof(
      kebab,
      kebab.map((value) => `${value}--x`),
      kebab.map((value) => `${value}/x`),
      kebab.map((value) => value.toUpperCase()),
      fc.string({ maxLength: 12 }),
    );
    await assertProperty(
      fc.property(suffix, (value) => {
        const expected = KEBAB.test(value) ? "bolt" : "invalid";
        expect(kindOf(`bolt/${value}`)).toBe(expected);
      }),
      { numRuns: 200 },
    );
  });
});
