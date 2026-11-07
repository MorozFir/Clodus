// EN: Tests of story suite-configuration (AC-1, AC-3): the key `suite.commands` of `memory-bank/git.yaml` - the default
// EN: `make check` and `npm run check`, configured argument arrays, and invalid values reported with their JSON path.
// RU: Тесты истории suite-configuration (AC-1, AC-3): ключ `suite.commands` файла `memory-bank/git.yaml` - значение по
// RU: умолчанию `make check` и `npm run check`, настроенные массивы аргументов и неверные значения с их JSON-путем.
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  makeRepo,
  writeFiles,
} from "../../shared/test-helpers.js";
import { assertProperty } from "../test-helpers.js";
import {
  DEFAULT_GIT_CONFIG,
  GitConfigError,
  loadGitConfig,
  validateGitConfig,
  type GitConfig,
} from "./config.js";

afterEach(cleanupTempDirs);

const DEFAULT_SUITE = [
  ["make", "check"],
  ["npm", "run", "check"],
];

// EN: The `suite` section of a configuration, read through a cast because the field is part of this change.
// RU: Секция `suite` конфигурации, читаемая через приведение типа, так как поле входит в это изменение.
function suiteOf(config: GitConfig): unknown {
  return (config as unknown as { suite?: unknown }).suite;
}

function repoWithConfig(lines: readonly string[]): string {
  const root = makeRepo();
  writeFiles(root, {
    "memory-bank/git.yaml": ["schema: aidlc-git/v1", ...lines, ""].join("\n"),
  });
  return root;
}

// EN: Problems of the `GitConfigError` of a load; an empty list when the load succeeds or fails otherwise.
// RU: Проблемы `GitConfigError` загрузки; пустой список, если загрузка успешна или падает иначе.
async function loadProblems(root: string): Promise<readonly string[]> {
  try {
    await loadGitConfig(root);
  } catch (error) {
    expect(error).toBeInstanceOf(GitConfigError);
    return (error as GitConfigError).problems;
  }
  return [];
}

function validateProblems(raw: unknown, root: string): readonly string[] {
  try {
    validateGitConfig(raw, root);
  } catch (error) {
    expect(error).toBeInstanceOf(GitConfigError);
    return (error as GitConfigError).problems;
  }
  return [];
}

// EN: True when one problem names exactly `path` (the path followed by a colon).
// RU: Истина, если одна из проблем называет ровно `path` (путь, за которым следует двоеточие).
function namesPath(problems: readonly string[], path: string): boolean {
  return problems.some((problem) => problem.startsWith(`${path}:`));
}

describe("suite.commands defaults", () => {
  it("suite-configuration AC-1 without memory-bank/git.yaml the suite is make check and npm run check", async () => {
    const root = makeRepo();
    const config = await loadGitConfig(root);
    expect(suiteOf(config)).toEqual({ commands: DEFAULT_SUITE });
  });

  it("suite-configuration AC-1 a git.yaml without the suite key resolves to the default suite", async () => {
    const root = repoWithConfig(["target_branch: dev"]);
    const config = await loadGitConfig(root);
    expect(suiteOf(config)).toEqual({ commands: DEFAULT_SUITE });
  });

  it("suite-configuration AC-1 DEFAULT_GIT_CONFIG holds the default suite", () => {
    expect(suiteOf(DEFAULT_GIT_CONFIG)).toEqual({ commands: DEFAULT_SUITE });
  });

  it("suite-configuration AC-1 configured argument arrays replace the default suite as given", async () => {
    const commands = [
      ["go", "test", "./..."],
      ["node", "a b;c"],
    ];
    const root = repoWithConfig([
      "suite:",
      "  commands:",
      ...commands.map((command) => `    - ${JSON.stringify(command)}`),
    ]);
    const problems = await loadProblems(root);
    expect(problems).toEqual([]);
    const config = await loadGitConfig(root);
    expect(suiteOf(config)).toEqual({ commands });
  });
});

describe("suite.commands validation", () => {
  it.each([
    {
      label: "a shell line instead of an array",
      value: "make check",
      path: "suite.commands",
    },
    { label: "an empty list", value: [], path: "suite.commands" },
    { label: "a mapping", value: { make: "check" }, path: "suite.commands" },
    { label: "an empty command", value: [[]], path: "suite.commands[0]" },
    {
      label: "a shell line as the second command",
      value: [["make", "check"], "npm run check"],
      path: "suite.commands[1]",
    },
    {
      label: "an empty program",
      value: [
        ["make", "check"],
        ["", "run"],
      ],
      path: "suite.commands[1][0]",
    },
    {
      label: "a number argument",
      value: [
        ["make", "check"],
        ["npm", 3],
      ],
      path: "suite.commands[1][1]",
    },
    {
      label: "a null argument",
      value: [["make", null]],
      path: "suite.commands[0][1]",
    },
  ])(
    "suite-configuration AC-3 $label fails to load with GitConfigError naming $path",
    async ({ value, path }) => {
      const root = repoWithConfig([
        "suite:",
        `  commands: ${JSON.stringify(value)}`,
      ]);
      const problems = await loadProblems(root);
      expect(problems, problems.join("; ")).not.toEqual([]);
      expect(namesPath(problems, path), problems.join("; ")).toBe(true);
    },
  );

  it("suite-configuration AC-3 property: any value that is not a non-empty array of non-empty arrays of non-empty strings fails naming the JSON path of the first offending element", async () => {
    const root = makeRepo();
    const word = fc.string({ minLength: 1, maxLength: 8 });
    const command = fc.array(word, { minLength: 1, maxLength: 3 });
    const badElement = fc.oneof(
      fc.constant(""),
      fc.integer(),
      fc.boolean(),
      fc.constant(null),
      fc.array(word, { maxLength: 2 }),
      fc.dictionary(word, word, { maxKeys: 2 }),
    );
    const badCommand = fc.oneof(
      fc.constant([]),
      word,
      fc.integer(),
      fc.constant(null),
      fc.dictionary(word, word, { maxKeys: 2 }),
      fc
        .tuple(
          fc.array(word, { maxLength: 2 }),
          badElement,
          fc.array(fc.oneof(word, badElement), { maxLength: 2 }),
        )
        .map(([before, bad, after]) => [...before, bad, ...after]),
    );
    const invalidList = fc
      .tuple(
        fc.array(command, { maxLength: 2 }),
        badCommand,
        fc.array(fc.oneof(command, badCommand), { maxLength: 2 }),
      )
      .map(([before, bad, after]) => [...before, bad, ...after]);
    const notAList = fc.oneof(
      word,
      fc.integer(),
      fc.boolean(),
      fc.constant([]),
      fc.dictionary(word, command, { maxKeys: 2 }),
    );
    // EN: Oracle: the JSON path of the first element that breaks the shape, in document order.
    // RU: Оракул: JSON-путь первого элемента, нарушающего форму, в порядке документа.
    const firstOffence = (value: unknown): string | null => {
      if (!Array.isArray(value) || value.length === 0) {
        return "suite.commands";
      }
      for (const [index, entry] of (value as unknown[]).entries()) {
        const at = `suite.commands[${String(index)}]`;
        if (!Array.isArray(entry) || entry.length === 0) {
          return at;
        }
        for (const [position, item] of (entry as unknown[]).entries()) {
          if (typeof item !== "string" || item === "") {
            return `${at}[${String(position)}]`;
          }
        }
      }
      return null;
    };
    await assertProperty(
      fc.property(fc.oneof(invalidList, notAList), (value) => {
        const expected = firstOffence(value);
        fc.pre(expected !== null);
        const problems = validateProblems(
          { schema: "aidlc-git/v1", suite: { commands: value } },
          root,
        );
        expect(
          namesPath(problems, expected),
          `${JSON.stringify(value)} -> ${problems.join("; ")}`,
        ).toBe(true);
      }),
      { numRuns: 200 },
    );
  });
});
