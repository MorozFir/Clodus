// EN: Acceptance tests of the template manifest and of the build check (story template-manifest).
// RU: Приемочные тесты манифеста шаблонов и проверки сборки (история template-manifest).
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, test } from "vitest";
import { buildPackage } from "../../src/cli/build.js";
import {
  MANAGED_DIRS,
  ManifestCheckError,
  ManifestError,
  checkManifest,
  loadManifest,
  parseManifest,
  type Manifest,
  type ManifestEntry,
  type ManifestProblem,
} from "../../src/cli/manifest.js";
import { MANIFEST_PATH, REPO_ROOT } from "./paths.js";

const KINDS = ["managed", "seed", "overlay-dir"];
const TEMPLATE_FILES_PREFIX = "integrations/installer/src/templates/files/";

// EN: Repository-specific files of a target project; their content comes from template files.
// RU: Файлы целевого проекта, зависящие от репозитория; их содержимое берется из файлов шаблонов.
const TEMPLATED_TARGETS = [
  ".claude/settings.json",
  "CLAUDE.md",
  "AGENTS.md",
  ".mcp.json",
  "memory-bank/git.yaml",
  "memory-bank/execution.yaml",
  "memory-bank/autonomy.yaml",
  "memory-bank/verification.yaml",
  "memory-bank/model-selection.yaml",
];

let tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
  tempDirs = [];
});

function makeRepo(files: readonly string[]): string {
  const root = mkdtempSync(join(tmpdir(), "clodus-manifest-"));
  tempDirs.push(root);
  for (const file of files) {
    const path = join(root, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `content of ${file}\n`);
  }
  return root;
}

function managed(path: string): ManifestEntry {
  return { source: path, target: path, kind: "managed" };
}

function byPath(problems: readonly ManifestProblem[]): ManifestProblem[] {
  return [...problems].sort((a, b) =>
    a.path === b.path ? a.kind.localeCompare(b.kind) : a.path.localeCompare(b.path),
  );
}

describe("template-manifest", () => {
  describe("AC-1 manifest entries", () => {
    test("every entry has source, target and a known kind", () => {
      const manifest = loadManifest(MANIFEST_PATH);

      expect(manifest.entries.length).toBeGreaterThan(0);
      for (const entry of manifest.entries) {
        expect(KINDS).toContain(entry.kind);
        expect(entry.target).toMatch(/^[^/]/);
        if (entry.kind === "overlay-dir") {
          expect(entry.source, entry.target).toBeUndefined();
        } else {
          expect(entry.source, entry.target).toBeTypeOf("string");
          expect(entry.source?.length ?? 0, entry.target).toBeGreaterThan(0);
        }
      }
    });

    test("all toolkit files listed", () => {
      const manifest = loadManifest(MANIFEST_PATH);

      // EN: Every managed file of the repository is listed and every source exists.
      // RU: Каждый управляемый файл репозитория указан, и каждый источник существует.
      expect(checkManifest(manifest, REPO_ROOT)).toEqual([]);
    });

    test("parseManifest returns the entries of a valid manifest", () => {
      const entries = [
        managed(".specsmd/aidlc/agents/master.md"),
        {
          source: "integrations/installer/src/templates/files/CLAUDE.md",
          target: "CLAUDE.md",
          kind: "seed",
        },
        { target: ".claude/agents/local", kind: "overlay-dir" },
      ];

      const manifest = parseManifest(JSON.stringify({ entries }));

      expect(manifest).toEqual({ entries });
    });

    test.each([
      ["text that is not JSON", "{ entries: "],
      ["entries that are not an array", JSON.stringify({ entries: {} })],
      [
        "an unknown kind",
        JSON.stringify({ entries: [{ source: "a", target: "a", kind: "copy" }] }),
      ],
      [
        "a missing target",
        JSON.stringify({ entries: [{ source: "a", kind: "managed" }] }),
      ],
      [
        "a managed entry without source",
        JSON.stringify({ entries: [{ target: "a", kind: "managed" }] }),
      ],
      [
        "a seed entry without source",
        JSON.stringify({ entries: [{ target: "a", kind: "seed" }] }),
      ],
      [
        "an overlay-dir entry with source",
        JSON.stringify({
          entries: [{ source: "a", target: "a", kind: "overlay-dir" }],
        }),
      ],
      [
        "an absolute source",
        JSON.stringify({
          entries: [{ source: "/etc/passwd", target: "a", kind: "managed" }],
        }),
      ],
      [
        "an absolute target",
        JSON.stringify({
          entries: [{ source: "a", target: "/tmp/a", kind: "managed" }],
        }),
      ],
      [
        "a source with a parent segment",
        JSON.stringify({
          entries: [{ source: "a/../../b", target: "a", kind: "managed" }],
        }),
      ],
      [
        "a target with a parent segment",
        JSON.stringify({
          entries: [{ source: "a", target: "../outside", kind: "seed" }],
        }),
      ],
      [
        "an overlay-dir target with a parent segment",
        JSON.stringify({ entries: [{ target: "x/..", kind: "overlay-dir" }] }),
      ],
    ])("parseManifest rejects %s", (_name, text) => {
      expect(() => parseManifest(text)).toThrow(ManifestError);
    });
  });

  describe("AC-2 build check", () => {
    test("check reports a missing source", () => {
      const repo = makeRepo([".specsmd/aidlc/agents/master.md"]);
      const manifest: Manifest = {
        entries: [
          managed(".specsmd/aidlc/agents/master.md"),
          managed(".specsmd/aidlc/agents/removed.md"),
        ],
      };

      expect(checkManifest(manifest, repo)).toEqual([
        { kind: "missing-source", path: ".specsmd/aidlc/agents/removed.md" },
      ]);
    });

    test.each([
      ".specsmd/aidlc/templates/new-template.md",
      ".claude/agents/new-agent.md",
      ".claude/skills/new-skill/SKILL.md",
      ".claude/commands/new-command.md",
    ])("check reports an unlisted managed file %s", (unlisted) => {
      const listed = ".specsmd/aidlc/agents/master.md";
      const repo = makeRepo([listed, unlisted]);

      expect(checkManifest({ entries: [managed(listed)] }, repo)).toEqual([
        { kind: "unlisted", path: unlisted },
      ]);
    });

    test("check accepts unlisted files outside the managed directories", () => {
      const listed = ".claude/agents/master.md";
      const repo = makeRepo([
        listed,
        ".claude/settings.local.json",
        ".claude/other/notes.md",
        "memory-bank/intents/x/requirements.md",
        "CLAUDE.local.md",
      ]);

      expect(checkManifest({ entries: [managed(listed)] }, repo)).toEqual([]);
    });

    test("check reports an unlisted managed file for any file set", () => {
      // EN: Fixed example first, outside the property runner, so a failure is reported with its own error.
      // RU: Сначала фиксированный пример вне генератора свойств, чтобы падение сообщалось со своей ошибкой.
      const exampleRepo = makeRepo([
        ".claude/skills/a/SKILL.md",
        ".specsmd/b.md",
      ]);
      expect(
        checkManifest(
          { entries: [managed(".claude/skills/a/SKILL.md")] },
          exampleRepo,
        ),
      ).toEqual([{ kind: "unlisted", path: ".specsmd/b.md" }]);

      const segment = fc.stringMatching(/^[a-z0-9][a-z0-9-]{0,7}$/);
      const file = fc
        .tuple(
          fc.constantFrom(...MANAGED_DIRS),
          fc.array(segment, { minLength: 0, maxLength: 2 }),
          segment,
        )
        .map(([dir, dirs, name]) => [dir, ...dirs, `${name}.md`].join("/"));
      const cases = fc
        .uniqueArray(file, { minLength: 1, maxLength: 8 })
        .chain((files) =>
          fc.tuple(
            fc.constant(files),
            fc.array(fc.boolean(), {
              minLength: files.length,
              maxLength: files.length,
            }),
          ),
        );

      fc.assert(
        fc.property(cases, ([files, isListed]) => {
          // EN: Arrange: every file exists, a subset is listed.
          // RU: Подготовка: все файлы существуют, часть из них указана.
          const repo = makeRepo(files);
          const listed = files.filter((_, i) => isListed[i] === true);
          const unlisted = files.filter((_, i) => isListed[i] !== true);

          // EN: Act.
          // RU: Действие.
          const problems = checkManifest(
            { entries: listed.map(managed) },
            repo,
          );

          // EN: Assert: exactly the unlisted files are reported.
          // RU: Проверка: сообщается ровно о неуказанных файлах.
          expect(byPath(problems)).toEqual(
            byPath(unlisted.map((path) => ({ kind: "unlisted", path }))),
          );
        }),
        { numRuns: 40 },
      );
    });

    test("build fails", () => {
      // EN: Arrange: one unlisted managed file and one missing source.
      // RU: Подготовка: один неуказанный управляемый файл и один отсутствующий источник.
      const repo = makeRepo([
        ".claude/agents/master.md",
        ".claude/commands/unlisted.md",
        "tools/bin/aidlc-git.js",
      ]);
      const manifestPath = join(repo, "manifest.json");
      writeFileSync(
        manifestPath,
        JSON.stringify({
          entries: [
            managed(".claude/agents/master.md"),
            managed(".claude/agents/missing.md"),
          ],
        }),
      );
      const out = join(repo, "out");

      // EN: Act.
      // RU: Действие.
      let thrown: unknown;
      try {
        buildPackage({
          repoRoot: repo,
          manifestPath,
          toolsDir: join(repo, "tools"),
          outDir: out,
        });
      } catch (error) {
        thrown = error;
      }

      // EN: Assert: the check error carries both problems and nothing was assembled.
      // RU: Проверка: ошибка проверки содержит обе проблемы, и ничего не собрано.
      expect(thrown).toBeInstanceOf(ManifestCheckError);
      expect(byPath((thrown as ManifestCheckError).problems)).toEqual([
        { kind: "missing-source", path: ".claude/agents/missing.md" },
        { kind: "unlisted", path: ".claude/commands/unlisted.md" },
      ]);
      expect(existsSync(join(out, "templates"))).toBe(false);
      expect(existsSync(join(out, "tools"))).toBe(false);
    });
  });

  describe("AC-3 project-specific files", () => {
    test("no project-specific source or target", () => {
      const manifest = loadManifest(MANIFEST_PATH);
      const standards = readdirSync(join(REPO_ROOT, "memory-bank/standards"));

      for (const entry of manifest.entries) {
        const label = JSON.stringify(entry);
        if (entry.source !== undefined) {
          // EN: memory-bank and the root project files of this repository are never copied.
          // RU: memory-bank и корневые файлы проекта этого репозитория никогда не копируются.
          expect(entry.source, label).not.toMatch(/^memory-bank\//);
          expect(entry.source, label).not.toMatch(
            /^(CLAUDE\.md|CLAUDE\.local\.md|AGENTS\.md|\.mcp\.json|\.claude\/settings(\.local)?\.json)$/,
          );
          expect(entry.source, label).not.toMatch(/\.local\.(ya?ml|json|md)$/);
        }
        expect(entry.target, label).not.toMatch(
          /^memory-bank\/(intents|bolts)(\/|$)/,
        );
        expect(entry.target, label).not.toMatch(/(^|\/)CLAUDE\.local\.md$/);
        expect(entry.target, label).not.toMatch(/\.local\.(ya?ml|json)$/);
        for (const name of standards) {
          expect(entry.target, label).not.toBe(`memory-bank/standards/${name}`);
        }
      }
    });

    test("repository-specific files come from template files", () => {
      const manifest = loadManifest(MANIFEST_PATH);

      for (const target of TEMPLATED_TARGETS) {
        const entry = manifest.entries.find((item) => item.target === target);
        expect(entry, target).toBeDefined();
        expect(
          (entry?.source ?? "").startsWith(TEMPLATE_FILES_PREFIX),
          `${target} <- ${entry?.source ?? "(none)"}`,
        ).toBe(true);
      }
    });
  });
});
