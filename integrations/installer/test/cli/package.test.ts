// EN: Acceptance tests of the packed tarball and of the assembly layout (story package-layout).
// RU: Приемочные тесты упакованного архива и раскладки сборки (история package-layout).
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, posix } from "node:path";
import { afterEach, describe, expect, inject, test } from "vitest";
import { buildPackage } from "../../src/cli/build.js";
import { loadManifest } from "../../src/cli/manifest.js";
import {
  MANIFEST_PATH,
  REPO_ROOT,
  TOOL_NAMES,
  readInstallerPackageJson,
} from "./paths.js";

// EN: Paths inside the tarball that are test, coverage or memory-bank runtime state.
// RU: Пути в архиве, которые являются тестами, покрытием или состоянием выполнения memory-bank.
const FORBIDDEN_PATHS: readonly RegExp[] = [
  /(^|\/)test\//,
  /\.test\.[cm]?[jt]s(\.map)?$/,
  /(^|\/)coverage\//,
  /(^|\/)memory-bank\/(bolts|intents)\//,
  /(^|\/)verification\//,
  /(^|\/)CLAUDE\.local\.md$/,
  /\.local\.(ya?ml|json)$/,
  /\.state\.(ya?ml|json)$/,
  /(^|\/)(state|run-state|model-runs\.state)\.json$/,
  /(^|\/)events\.jsonl$/,
  /(^|\/)\.aidlc-sync\//,
];

interface PackResult {
  readonly status: number | null;
  readonly output: string;
  readonly files: readonly string[];
}

// EN: Lists the tarball files with `npm pack --dry-run --json`, after asserting that the package was built.
// RU: Перечисляет файлы архива через `npm pack --dry-run --json`, предварительно проверив, что пакет собран.
function packFiles(): PackResult {
  const compile = inject("installerCompile");
  expect(compile.status, compile.output).toBe(0);
  const assemble = inject("installerAssemble");
  expect(assemble.status, assemble.output).toBe(0);
  const result = spawnSync(
    "npm",
    [
      "pack",
      "--dry-run",
      "--json",
      "--ignore-scripts",
      "-w",
      "integrations/installer",
    ],
    { cwd: REPO_ROOT, encoding: "utf8", timeout: 60_000 },
  );
  const output = `${result.stdout}\n${result.stderr}`;
  expect(result.status, output).toBe(0);
  const parsed = JSON.parse(result.stdout) as {
    files?: { path: string }[];
  }[];
  return {
    status: result.status,
    output,
    files: (parsed[0]?.files ?? []).map((file) => file.path),
  };
}

function normalize(path: string): string {
  return posix.normalize(path.replace(/^\.\//, ""));
}

describe("package-layout", () => {
  describe("AC-1 tarball", () => {
    test("tarball has bin, tools, templates", () => {
      // EN: Arrange.
      // RU: Подготовка.
      const bin = readInstallerPackageJson().bin.clodus;
      expect(bin, "package.json bin.clodus").toBeTypeOf("string");
      const manifest = loadManifest(MANIFEST_PATH);

      // EN: Act.
      // RU: Действие.
      const { files } = packFiles();

      // EN: Assert: the bin, every tool entry point, the manifest and every written template.
      // RU: Проверка: bin, точка входа каждого инструмента, манифест и каждый записываемый шаблон.
      const set = new Set(files);
      expect(set).toContain(normalize(bin ?? ""));
      for (const tool of TOOL_NAMES) {
        expect(set).toContain(`dist/tools/bin/${tool}.js`);
      }
      expect(set).toContain("dist/templates/manifest.json");
      const written = manifest.entries.filter(
        (entry) => entry.kind !== "overlay-dir",
      );
      expect(written.length).toBeGreaterThan(0);
      for (const entry of written) {
        expect(set).toContain(`dist/templates/${normalize(entry.target)}`);
      }
    });

    test("tarball has no test, coverage or runtime state", () => {
      const { files } = packFiles();

      expect(files.length).toBeGreaterThan(0);
      const forbidden = files.filter((file) =>
        FORBIDDEN_PATHS.some((pattern) => pattern.test(file)),
      );
      expect(forbidden).toEqual([]);
    });
  });

  describe("AC-1 assembly", () => {
    let workDir = "";

    afterEach(() => {
      if (workDir !== "") {
        rmSync(workDir, { recursive: true, force: true });
        workDir = "";
      }
    });

    function writeFile(root: string, relative: string, content: string): void {
      const path = join(root, relative);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, content);
    }

    test("build copies the tools and every listed source to its target", () => {
      // EN: Arrange: a repository with one managed file, one seed template and built tools.
      // RU: Подготовка: репозиторий с одним управляемым файлом, одним seed-шаблоном и собранными инструментами.
      workDir = mkdtempSync(join(tmpdir(), "clodus-build-"));
      const repo = join(workDir, "repo");
      const tools = join(workDir, "tools");
      const out = join(workDir, "out");
      writeFile(repo, ".specsmd/aidlc/agents/master.md", "master agent\n");
      writeFile(repo, "templates/git.yaml", "target_branch: dev\n");
      writeFile(tools, "bin/aidlc-git.js", "console.log('git');\n");
      writeFile(tools, "shared/util.js", "export {};\n");
      const manifestText = JSON.stringify({
        entries: [
          {
            source: ".specsmd/aidlc/agents/master.md",
            target: ".specsmd/aidlc/agents/master.md",
            kind: "managed",
          },
          {
            source: "templates/git.yaml",
            target: "memory-bank/git.yaml",
            kind: "seed",
          },
          { target: ".claude/agents/local", kind: "overlay-dir" },
        ],
      });
      writeFile(repo, "manifest.json", manifestText);

      // EN: Act.
      // RU: Действие.
      buildPackage({
        repoRoot: repo,
        manifestPath: join(repo, "manifest.json"),
        toolsDir: tools,
        outDir: out,
      });

      // EN: Assert: tools keep their layout, templates are stored by target, overlay dirs are not created.
      // RU: Проверка: инструменты сохраняют раскладку, шаблоны хранятся по целевому пути, overlay-каталоги не создаются.
      expect(readFileSync(join(out, "tools/bin/aidlc-git.js"), "utf8")).toBe(
        "console.log('git');\n",
      );
      expect(readFileSync(join(out, "tools/shared/util.js"), "utf8")).toBe(
        "export {};\n",
      );
      expect(
        readFileSync(
          join(out, "templates/.specsmd/aidlc/agents/master.md"),
          "utf8",
        ),
      ).toBe("master agent\n");
      expect(
        readFileSync(join(out, "templates/memory-bank/git.yaml"), "utf8"),
      ).toBe("target_branch: dev\n");
      expect(
        JSON.parse(readFileSync(join(out, "templates/manifest.json"), "utf8")),
      ).toEqual(JSON.parse(manifestText));
      expect(existsSync(join(out, "templates/.claude/agents/local"))).toBe(
        false,
      );
    });
  });
});
