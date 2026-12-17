// EN: Tests of release-and-hotfix-flow AC-4 and EC-1: SemVer validation and the names built from it.
// RU: Тесты release-and-hotfix-flow AC-4 и EC-1: проверка SemVer и построенные по нему имена.
import fc from "fast-check";
import { assertProperty } from "../test-helpers.js";
import { describe, expect, it } from "vitest";
import {
  assertSemver,
  hotfixBranch,
  parseSemver,
  releaseBranch,
  versionTag,
} from "./semver.js";

// EN: Reference of the rule: three non-negative integers without leading zeros.
// RU: Эталон правила: три неотрицательных целых без ведущих нулей.
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

const VALID = ["0.0.0", "1.2.0", "10.20.30", "0.1.0", "1.0.100"];
const INVALID = [
  "1.2",
  "v1.2.0",
  "01.2.3",
  "1.02.3",
  "1.2.03",
  "1.2.0-rc.1",
  "1.2.0+build.5",
  "1.2.3.4",
  "",
  " 1.2.0",
  "1.2.0 ",
  "1.-2.0",
  "a.b.c",
  "1..0",
];

describe("assertSemver", () => {
  it.each(VALID)(
    "release-and-hotfix-flow AC-4 accepts the version %s and returns it",
    (version) => {
      expect(assertSemver(version)).toBe(version);
    },
  );

  it.each(INVALID)(
    "release-and-hotfix-flow EC-1 refuses the version '%s' with exit 3 naming the value",
    (version) => {
      expect(() => assertSemver(version)).toThrow(
        expect.objectContaining({
          exitCode: 3,
          message: expect.stringContaining(`"${version}"`) as string,
        }) as Error,
      );
    },
  );

  it("release-and-hotfix-flow AC-4 property: a string is accepted if and only if it has the form MAJOR.MINOR.PATCH without leading zeros", async () => {
    const candidates = fc.oneof(
      fc.string({ maxLength: 12 }),
      fc
        .tuple(fc.nat(120), fc.nat(120), fc.nat(120))
        .map(([a, b, c]) => `${String(a)}.${String(b)}.${String(c)}`),
      fc
        .tuple(
          fc.stringMatching(/^[0-9]{1,3}$/),
          fc.stringMatching(/^[0-9]{1,3}$/),
          fc.stringMatching(/^[0-9]{1,3}$/),
        )
        .map(([a, b, c]) => `${a}.${b}.${c}`),
      fc
        .tuple(fc.nat(9), fc.constantFrom("", "-", "+", "v", " "), fc.nat(9))
        .map(([a, mark, b]) => `${mark}${String(a)}.${String(b)}.0${mark}`),
    );
    await assertProperty(
      fc.property(candidates, (text) => {
        if (SEMVER.test(text)) {
          expect(assertSemver(text)).toBe(text);
        } else {
          expect(() => assertSemver(text)).toThrow(
            expect.objectContaining({ exitCode: 3 }) as Error,
          );
        }
      }),
      { numRuns: 200 },
    );
  });
});

describe("parseSemver", () => {
  it("release-and-hotfix-flow EC-1 returns the numeric parts of a valid version", () => {
    expect(parseSemver("1.22.333")).toEqual({
      major: 1,
      minor: 22,
      patch: 333,
    });
    expect(parseSemver("0.0.0")).toEqual({ major: 0, minor: 0, patch: 0 });
  });

  it.each(["1.2", "01.2.3", "1.2.0-rc.1", "v1.2.0", ""])(
    "release-and-hotfix-flow EC-1 returns undefined for '%s'",
    (version) => {
      expect(parseSemver(version)).toBeUndefined();
    },
  );
});

describe("names of the release and hotfix flows", () => {
  it("release-and-hotfix-flow AC-1 the release branch is release/<version> and the tag is v<version>", () => {
    expect(releaseBranch("1.2.0")).toBe("release/1.2.0");
    expect(versionTag("1.2.0")).toBe("v1.2.0");
  });

  it("release-and-hotfix-flow AC-3 the hotfix branch is hotfix/<name>", () => {
    expect(hotfixBranch("login-fix")).toBe("hotfix/login-fix");
  });

  it("release-and-hotfix-flow AC-4 a name built from an invalid version is refused with exit 3", () => {
    expect(() => releaseBranch("1.2")).toThrow(
      expect.objectContaining({ exitCode: 3 }) as Error,
    );
    expect(() => versionTag("1.2.0-rc.1")).toThrow(
      expect.objectContaining({ exitCode: 3 }) as Error,
    );
  });

  it("release-and-hotfix-flow EC-2 a hotfix name that is not a kebab-case slug is refused with exit 2", () => {
    expect(() => hotfixBranch("Bad_Name")).toThrow(
      expect.objectContaining({ exitCode: 2 }) as Error,
    );
    expect(() => hotfixBranch("a/b")).toThrow(
      expect.objectContaining({ exitCode: 2 }) as Error,
    );
  });
});
