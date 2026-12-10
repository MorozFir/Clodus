import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitTestEnv,
  makeTempDir,
  REPOSITORY_ROOT,
  writeFiles,
} from "../../shared/test-helpers.js";
import { loadSecretRules, scanSecretText } from "./secret-rules.js";

interface Fixture {
  readonly text: string;
  readonly rule: string;
}
interface Catalog {
  readonly schema: string;
  readonly rules: readonly { readonly id: string; readonly pattern: string }[];
}
interface GoEvent {
  readonly Test?: string;
  readonly Action?: string;
  readonly Output?: string;
}
const catalogPath = join(
  REPOSITORY_ROOT,
  "internal/research/guard/secret-rules.json",
);
const catalogText = readFileSync(catalogPath, "utf8");
const fixtures = JSON.parse(
  readFileSync(
    join(
      REPOSITORY_ROOT,
      "internal/research/guard/testdata/shared-secret-fixtures.json",
    ),
    "utf8",
  ),
) as Fixture[];

afterEach(cleanupTempDirs);

function goScan(catalog: string, inputs: readonly Fixture[]): string[] {
  const directory = makeTempDir("catalog-parity-");
  writeFiles(directory, {
    "catalog.json": catalog,
    "inputs.json": JSON.stringify(inputs),
  });
  const result = spawnSync(
    "go",
    [
      "test",
      "-race",
      "-json",
      "-count=1",
      "-run",
      "^TestSharedCatalog_ExternalInput$",
      "./internal/research/guard",
    ],
    {
      cwd: REPOSITORY_ROOT,
      env: {
        ...gitTestEnv(),
        CLODUS_SECRET_TEST_CATALOG: join(directory, "catalog.json"),
        CLODUS_SECRET_TEST_INPUT: join(directory, "inputs.json"),
      },
      encoding: "utf8",
      timeout: 120_000,
      maxBuffer: 8 * 1024 * 1024,
    },
  );
  expect(result.error).toBeUndefined();
  expect(result.status, result.stdout + result.stderr).toBe(0);
  const events = result.stdout
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as GoEvent);
  expect(
    events.some(
      (event) =>
        event.Test === "TestSharedCatalog_ExternalInput" &&
        event.Action === "pass",
    ),
  ).toBe(true);
  const output = events.map((event) => event.Output ?? "").join("");
  const encoded = /CATALOG_RESULT=(\[[^\n]*\])/.exec(output)?.[1];
  expect(encoded, output).toBeDefined();
  return JSON.parse(encoded ?? "null") as string[];
}

describe("shared secret catalog", () => {
  it("reports the expected first rule for every shared fixture in both languages", () => {
    const rules = loadSecretRules(catalogText);
    const expected = fixtures.map((fixture) => fixture.rule);
    expect(fixtures.length).toBeGreaterThanOrEqual(16);
    expect(
      fixtures.map((fixture) => scanSecretText(fixture.text, rules) ?? ""),
    ).toEqual(expected);
    expect(goScan(catalogText, fixtures)).toEqual(expected);
  });

  it("applies a rule added only to a temporary catalog in both languages", () => {
    const original = JSON.parse(catalogText) as Catalog;
    const updated = JSON.stringify({
      ...original,
      rules: [
        ...original.rules,
        { id: "catalog-extension", pattern: "\\bfixture-marker-[0-9]{4}\\b" },
      ],
    });
    const inputs = [{ text: "fixture-marker-9241", rule: "catalog-extension" }];
    expect(
      scanSecretText(inputs[0]?.text ?? "", loadSecretRules(catalogText)),
    ).toBeUndefined();
    expect(
      scanSecretText(inputs[0]?.text ?? "", loadSecretRules(updated)),
    ).toBe("catalog-extension");
    expect(goScan(updated, inputs)).toEqual(["catalog-extension"]);
    expect(
      goScan(catalogText, [{ text: "fixture-marker-9241", rule: "" }]),
    ).toEqual([""]);
    expect(readFileSync(catalogPath, "utf8")).toBe(catalogText);
  });

  it("property: bounded shared fixture variants retain identical first rule ids", () => {
    const variant = fc
      .tuple(
        fc.integer({ min: 0, max: fixtures.length - 1 }),
        fc.integer({ min: 0, max: 4 }),
        fc.integer({ min: 0, max: 4 }),
      )
      .map(([index, before, after]) => {
        const fixture = fixtures[index];
        if (!fixture) throw new Error("fixture index outside generator bounds");
        return {
          text: `${"safe prefix\n".repeat(before)}${fixture.text}${"\nsafe suffix".repeat(after)}`,
          rule: fixture.rule,
        };
      });
    const rules = loadSecretRules(catalogText);
    fc.assert(
      fc.property(
        fc.array(variant, { minLength: 8, maxLength: 16 }),
        (inputs) => {
          const expected = inputs.map((input) => input.rule);
          expect(
            inputs.map((input) => scanSecretText(input.text, rules) ?? ""),
          ).toEqual(expected);
          expect(goScan(catalogText, inputs)).toEqual(expected);
        },
      ),
      { numRuns: 4, seed: 6245, includeErrorInReport: true },
    );
  });
});
