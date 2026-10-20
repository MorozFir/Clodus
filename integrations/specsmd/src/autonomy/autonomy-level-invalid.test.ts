// EN: Invalid autonomy levels never fall back silently (story autonomy-level-setting, AC-8; finding f-bbb655ff5744).
// RU: Недопустимые уровни автономности никогда не заменяются молча другим уровнем (история autonomy-level-setting, AC-8;
// RU: замечание f-bbb655ff5744).
import fc from "fast-check";
import { afterEach, expect, it } from "vitest";
import { assertProperty } from "../git/test-helpers.js";
import {
  cleanupTempDirs,
  makeTempDir,
  writeFiles,
} from "../shared/test-helpers.js";
import { runAutonomyCommand } from "./commands.js";
import type { CommandResult } from "./commands.js";

afterEach(cleanupTempDirs);

const NOW = "2026-10-19T19:30:00Z";
const INTENT = "demo-intent";
const PROJECT_FILE = "memory-bank/autonomy.yaml";
const REQUIREMENTS = `memory-bank/intents/${INTENT}/requirements.md`;
const LEVELS = ["supervised", "assisted", "autonomous"] as const;

function requirements(autonomyLine: string | null): string {
  return [
    "---",
    `intent: ${INTENT}`,
    "phase: construction",
    ...(autonomyLine === null ? [] : [autonomyLine]),
    "---",
    "",
    "# Requirements",
    "",
  ].join("\n");
}

function projectFile(defaultLevel: string): string {
  return `schema: aidlc-autonomy/v1\ndefault_level: ${defaultLevel}\n`;
}

function makeRoot(files: Record<string, string>): string {
  const root = makeTempDir("aidlc-autonomy-invalid-");
  writeFiles(root, files);
  return root;
}

function autonomy(root: string, ...argv: string[]): Promise<CommandResult> {
  return runAutonomyCommand(argv, { root, now: () => NOW });
}

// EN: A level with letters in another case, surrounding blanks or a changed character: close to a level, never one.
// RU: Уровень с буквами в другом регистре, пробелами по краям или измененным символом: близок к уровню, но не уровень.
const nearLevel: fc.Arbitrary<string> = fc
  .tuple(
    fc.constantFrom(...LEVELS),
    fc.array(fc.boolean(), { minLength: 10, maxLength: 10 }),
    fc.constantFrom("", " ", "\t", " "),
    fc.constantFrom("", " ", "\t", " ", "\n"),
  )
  .map(([level, upper, before, after]) => {
    const cased = Array.from({ length: level.length }, (_, index) =>
      upper[index] === true
        ? level.charAt(index).toUpperCase()
        : level.charAt(index),
    ).join("");
    return `${before}${cased}${after}`;
  });

// EN: Any string that is not exactly one of the three levels, written as a double-quoted YAML scalar.
// RU: Любая строка, не равная в точности одному из трех уровней, записанная как YAML-скаляр в двойных кавычках.
const invalidString: fc.Arbitrary<string> = fc
  .oneof(nearLevel, fc.string(), fc.string({ unit: "grapheme", maxLength: 12 }))
  .filter((value) => !(LEVELS as readonly string[]).includes(value));

// EN: Scalar or collection values YAML reads as something other than a level string.
// RU: Скалярные значения или коллекции, которые YAML читает не как строку уровня.
const NON_STRING_VALUES: readonly string[] = [
  "~",
  "null",
  "true",
  "1",
  "0.5",
  "[assisted]",
  "{assisted: true}",
  "[]",
  "{}",
];

const invalidValue: fc.Arbitrary<string> = fc.oneof(
  invalidString.map((value) => JSON.stringify(value)),
  fc.constantFrom(...NON_STRING_VALUES),
);

it("f-bbb655ff5744 property: autonomy-level-setting AC-8 any intent autonomy value outside the three levels exits 5 and never falls back", async () => {
  await assertProperty(
    fc.asyncProperty(
      invalidValue,
      fc.constantFrom(...LEVELS),
      async (value, projectLevel) => {
        const root = makeRoot({
          [PROJECT_FILE]: projectFile(projectLevel),
          [REQUIREMENTS]: requirements(`autonomy: ${value}`),
        });

        const result = await autonomy(
          root,
          "get",
          "--intent",
          INTENT,
          "--json",
        );

        expect(result.exitCode, `autonomy: ${value}`).toBe(5);
        expect(result.stdout, `autonomy: ${value}`).toBe("");
        expect(result.stderr, `autonomy: ${value}`).toContain(REQUIREMENTS);
        expect(result.stderr, `autonomy: ${value}`).toContain("autonomy");
      },
    ),
    { numRuns: 60 },
  );
});

it("f-bbb655ff5744 property: autonomy-level-setting AC-8 any default_level outside the three levels exits 5 and never falls back", async () => {
  await assertProperty(
    fc.asyncProperty(invalidValue, fc.boolean(), async (value, withIntent) => {
      const root = makeRoot({
        [PROJECT_FILE]: projectFile(value),
        [REQUIREMENTS]: requirements(null),
      });

      const result = withIntent
        ? await autonomy(root, "get", "--intent", INTENT, "--json")
        : await autonomy(root, "get", "--project", "--json");

      const label = `default_level: ${value} (${withIntent ? "intent" : "project"})`;
      expect(result.exitCode, label).toBe(5);
      expect(result.stdout, label).toBe("");
      expect(result.stderr, label).toContain(PROJECT_FILE);
      expect(result.stderr, label).toContain("default_level");
    }),
    { numRuns: 60 },
  );
});
