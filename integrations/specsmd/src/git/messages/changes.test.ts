// EN: Tests of the change list of the message templates (render-message-templates AC-1, AC-6, EC-1, EC-2): parsing of the
// EN: `-z` name-status output, modules, grouping and the text of the list. Pure functions, no repository.
// RU: Тесты списка изменений шаблонов сообщений (render-message-templates AC-1, AC-6, EC-1, EC-2): разбор вывода
// RU: name-status с `-z`, модули, группировка и текст списка. Чистые функции, без репозитория.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  groupByModule,
  moduleOf,
  parseNameStatus,
  renderChangeList,
  type Change,
  type ChangeKind,
} from "./changes.js";

const change = (kind: ChangeKind, path: string): Change => ({ kind, path });

// EN: Independent derivation of the module for the properties: the first two directory segments, `.` without a directory.
// RU: Независимый вывод модуля для свойств: первые два сегмента каталога, `.` без каталога.
function expectedModule(path: string): string {
  const directory = path.split("/").slice(0, -1).slice(0, 2).join("/");
  return directory === "" ? "." : directory;
}

describe("parseNameStatus", () => {
  it("render-message-templates AC-6 the -z output is parsed into kinds and paths in the order of the diff", () => {
    const output = "A\0a.txt\0M\0docs/en/b.md\0D\0c\0T\0src/d.ts\0";
    expect(parseNameStatus(output)).toEqual([
      change("A", "a.txt"),
      change("M", "docs/en/b.md"),
      change("D", "c"),
      change("T", "src/d.ts"),
    ]);
  });

  it("render-message-templates AC-6 an empty output is an empty list", () => {
    expect(parseNameStatus("")).toEqual([]);
  });

  it("render-message-templates AC-6 a path with spaces, a newline and non-ASCII letters is kept byte for byte", () => {
    const paths = ["with space.txt", "line\nbreak.txt", "каталог/файл.md"];
    const output = paths.map((path) => `M\0${path}\0`).join("");
    expect(parseNameStatus(output)).toEqual(
      paths.map((path) => change("M", path)),
    );
  });

  it("render-message-templates AC-6 the kinds U and X are kept and an unknown letter becomes X", () => {
    expect(parseNameStatus("U\0u.txt\0X\0x.txt\0Z\0z.txt\0")).toEqual([
      change("U", "u.txt"),
      change("X", "x.txt"),
      change("X", "z.txt"),
    ]);
  });

  it("render-message-templates AC-6 property: parsing the -z form of a list returns the same kinds and paths", () => {
    const kinds: readonly ChangeKind[] = ["A", "M", "D", "T"];
    const sample: Change[] = [change("A", "a b/c\nd"), change("D", "x")];
    const encode = (changes: readonly Change[]): string =>
      changes.map((item) => `${item.kind}\0${item.path}\0`).join("");
    expect(parseNameStatus(encode(sample))).toEqual(sample);
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            kind: fc.constantFrom(...kinds),
            path: fc
              .string({ minLength: 1, maxLength: 20 })
              .filter((path) => !path.includes("\0")),
          }),
          { maxLength: 12 },
        ),
        (changes) => {
          expect(parseNameStatus(encode(changes))).toEqual(changes);
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe("moduleOf", () => {
  it.each([
    { label: "a file in the root", path: "README.md", module: "." },
    { label: "a file in one directory", path: "src/x.ts", module: "src" },
    {
      label: "a file in two directories",
      path: "docs/en/a.md",
      module: "docs/en",
    },
    {
      label: "a file in four directories",
      path: "integrations/specsmd/src/git/cli.ts",
      module: "integrations/specsmd",
    },
    {
      label: "a path with a space in a directory",
      path: "my docs/en/a.md",
      module: "my docs/en",
    },
  ])("render-message-templates EC-2 module of $label", ({ path, module }) => {
    expect(moduleOf(path)).toBe(module);
  });
});

describe("groupByModule", () => {
  it("render-message-templates EC-2 modules are sorted by name and changes keep the order of the diff inside a module", () => {
    const groups = groupByModule([
      change("M", "src/z.ts"),
      change("A", "README.md"),
      change("A", "docs/en/a.md"),
      change("D", "src/a.ts"),
      change("M", "docs/ru/a.md"),
      change("T", "docs/en/0.md"),
    ]);
    expect(groups).toEqual([
      { module: ".", changes: [change("A", "README.md")] },
      {
        module: "docs/en",
        changes: [change("A", "docs/en/a.md"), change("T", "docs/en/0.md")],
      },
      { module: "docs/ru", changes: [change("M", "docs/ru/a.md")] },
      {
        module: "src",
        changes: [change("M", "src/z.ts"), change("D", "src/a.ts")],
      },
    ]);
  });

  it("render-message-templates EC-2 no changes give no groups", () => {
    expect(groupByModule([])).toEqual([]);
  });
});

describe("renderChangeList", () => {
  it("render-message-templates AC-1 the list has a line per module and a line per change with its kind", () => {
    const text = renderChangeList([
      change("A", "docs/en/a.md"),
      change("M", "README.md"),
      change("D", "docs/en/old.md"),
    ]);
    expect(text).toBe(
      [
        ".:",
        "  M README.md",
        "docs/en:",
        "  A docs/en/a.md",
        "  D docs/en/old.md",
      ].join("\n"),
    );
  });

  it.each([
    { label: "a newline", char: "\n" },
    { label: "a carriage return", char: "\r" },
    { label: "a tab", char: "\t" },
    { label: "an escape", char: "\u001b" },
  ])(
    "render-message-templates EC-1 a path with $label is quoted on one body line",
    ({ char }) => {
      const path = `dir/we${char}ird.txt`;
      const text = renderChangeList([change("M", path)]);
      expect(text.split(/[\r\n]/)).toHaveLength(2);
      expect(text).toContain(`  M ${JSON.stringify(path)}`);
    },
  );

  it("render-message-templates EC-1 a path without a control character is not quoted", () => {
    expect(renderChangeList([change("A", "dir/plain name.txt")])).toBe(
      "dir:\n  A dir/plain name.txt",
    );
  });

  it("render-message-templates EC-1 property: any path occupies one body line below one module line", () => {
    const alphabet = ["a", "b", " ", "/", ".", "\n", "\r", "\t", "\u001b", "é"];
    const example = renderChangeList([change("M", "x/y\nz/w")]);
    expect(example.split(/[\r\n]/)).toHaveLength(2);
    fc.assert(
      fc.property(
        fc
          .array(fc.constantFrom(...alphabet), { minLength: 1, maxLength: 14 })
          .map((chars) => chars.join("")),
        (path) => {
          const text = renderChangeList([change("M", path)]);
          expect(text.split(/[\r\n]/)).toHaveLength(2);
        },
      ),
      { numRuns: 200 },
    );
  });

  it("render-message-templates AC-1 property: every path of the list appears exactly once under its module and no other path appears", () => {
    const segment = fc.stringMatching(/^[a-z0-9][a-z0-9._-]{0,5}$/);
    const path = fc
      .array(segment, { minLength: 1, maxLength: 4 })
      .map((parts) => parts.join("/"));
    const sample = renderChangeList([change("A", "a/b/c.txt")]);
    expect(sample).toBe("a/b:\n  A a/b/c.txt");
    fc.assert(
      fc.property(
        fc.uniqueArray(
          fc.record({
            kind: fc.constantFrom<ChangeKind>("A", "M", "D", "T"),
            path,
          }),
          { selector: (item) => item.path, maxLength: 10 },
        ),
        (changes) => {
          const lines = renderChangeList(changes).split("\n");
          const entries = lines.filter((line) => line.startsWith("  "));
          expect(entries).toHaveLength(changes.length);
          let current = "";
          const seen: string[] = [];
          for (const line of lines) {
            if (line === "") {
              continue;
            }
            if (!line.startsWith("  ")) {
              current = line.slice(0, -1);
              continue;
            }
            const entry = line.slice(2);
            const cut = entry.indexOf(" ");
            seen.push(
              `${current}|${entry.slice(0, cut)}|${entry.slice(cut + 1)}`,
            );
          }
          expect(seen.sort()).toEqual(
            changes
              .map(
                (item) =>
                  `${expectedModule(item.path)}|${item.kind}|${item.path}`,
              )
              .sort(),
          );
        },
      ),
      { numRuns: 100 },
    );
  });
});
