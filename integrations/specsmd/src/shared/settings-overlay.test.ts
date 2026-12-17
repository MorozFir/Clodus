// EN: Personal overlay files `memory-bank/<name>.local.yaml` and the key classification (stories local-overlay-loader
// EN: and key-classification).
// RU: Персональные файлы наложения `memory-bank/<name>.local.yaml` и классификация ключей (истории local-overlay-loader
// RU: и key-classification).
import { readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { parse as parseYaml, stringify } from "yaml";
import { AutonomyConfigError } from "../autonomy/errors.js";
import {
  PROJECT_KEYS,
  readProjectFile,
  resolveProjectLevel,
} from "../autonomy/level.js";
import { setProjectLevel } from "../autonomy/set-level.js";
import {
  GitConfigError,
  loadGitConfig,
  validateGitConfig,
} from "../git/config/config.js";
import { assertProperty } from "../git/test-helpers.js";
import { ModelConfigError } from "../models/config/errors.js";
import {
  LOCAL_SCHEMA,
  validatePersonalSettings,
} from "../models/config/personal.js";
import { loadExecutionSettings } from "../run/execution-config.js";
import { readNotifySettings } from "../run/questions/notify.js";
import { AidlcError } from "./errors.js";
import {
  SETTINGS_KEYS,
  overlaySettings,
  renderSettingsKeys,
  type KeyClass,
  type SettingsFile,
} from "./settings-overlay.js";
import { cleanupTempDirs, makeTempDir, writeFiles } from "./test-helpers.js";

afterEach(cleanupTempDirs);

type Json = Record<string, unknown>;
type OverlaidFile = "git.yaml" | "execution.yaml" | "autonomy.yaml";

const NOW = "2026-12-16T15:00:00Z";
const FILES: readonly SettingsFile[] = [
  "git.yaml",
  "execution.yaml",
  "autonomy.yaml",
  "model-selection.yaml",
];

// EN: Table of the plan: every top-level key of the four files with its class.
// RU: Таблица плана: каждый ключ верхнего уровня четырех файлов с его классом.
function classes(
  project: readonly string[],
  personal: readonly string[],
  both: readonly string[],
): Record<string, KeyClass> {
  const table: Record<string, KeyClass> = {};
  for (const key of project) table[key] = "project";
  for (const key of personal) table[key] = "personal";
  for (const key of both) table[key] = "both";
  return table;
}

const EXPECTED: Record<SettingsFile, Record<string, KeyClass>> = {
  "git.yaml": classes(
    [
      "target_branch",
      "base_branch",
      "protected_branches",
      "remote",
      "bolt_branches",
      "bolt_integration",
      "merge_strategy",
      "pr_tool",
      "name_max_length",
      "commit",
      "merge_request",
      "suite",
    ],
    [],
    ["schema", "worktree_provider", "worktree_root"],
  ),
  "execution.yaml": classes(
    [
      "orca_required",
      "accept_coordinator_prompts",
      "audit_log",
      "subagent_resume",
    ],
    [],
    [
      "schema",
      "backend",
      "cost",
      "max_parallel_bolts",
      "verifiers_per_bolt",
      "max_parallel_refuters",
      "min_free_memory_mb",
      "tests",
    ],
  ),
  "autonomy.yaml": classes(
    ["default_level", "history"],
    [],
    ["schema", "notify"],
  ),
  "model-selection.yaml": classes(
    [
      "constraints",
      "prices",
      "on_unavailable",
      "default_client",
      "discovery",
      "effort_by_complexity",
      "free_routing",
    ],
    ["client", "executor", "available_models", "unavailable_models"],
    ["schema", "clients", "stages", "tiers"],
  ),
};

function keysOf(file: SettingsFile, wanted: KeyClass): string[] {
  return Object.entries(EXPECTED[file])
    .filter(([, value]) => value === wanted)
    .map(([key]) => key);
}

// EN: Path of the personal file of `file`, relative to the repository.
// RU: Путь персонального файла для `file` относительно репозитория.
function localPath(file: OverlaidFile): string {
  return `memory-bank/${file.replace(/\.yaml$/, "")}.local.yaml`;
}

function projectPath(file: OverlaidFile): string {
  return `memory-bank/${file}`;
}

function makeRoot(files: Record<string, string>): string {
  const root = makeTempDir("aidlc-overlay-");
  writeFiles(root, files);
  return root;
}

function namesWord(text: string, word: string): boolean {
  return new RegExp(`(^|[^A-Za-z0-9_])${word}($|[^A-Za-z0-9_])`).test(text);
}

// EN: The error of a refused load; the test fails when the load succeeds or throws a non-configuration error.
// RU: Ошибка отклоненной загрузки; тест падает, если загрузка успешна или бросает ошибку не конфигурации.
async function refusalOf(action: () => Promise<unknown>): Promise<AidlcError> {
  let caught: unknown = undefined;
  try {
    await action();
  } catch (error) {
    caught = error;
  }
  expect(caught, "the load must be refused").toBeInstanceOf(AidlcError);
  return caught as AidlcError;
}

// EN: Loader of each overlaid file, its configuration exit code and a valid project file.
// RU: Загрузчик каждого файла с наложением, его код ошибки конфигурации и корректный файл проекта.
interface Loader {
  readonly file: OverlaidFile;
  readonly exitCode: number;
  readonly project: string;
  readonly load: (root: string) => Promise<unknown>;
}

const LOADERS: readonly Loader[] = [
  {
    file: "git.yaml",
    exitCode: 7,
    project: "schema: aidlc-git/v1\nremote: origin\nworktree_provider: orca\n",
    load: loadGitConfig,
  },
  {
    file: "execution.yaml",
    exitCode: 5,
    project: "schema: aidlc-execution/v1\nmax_parallel_bolts: 2\n",
    load: loadExecutionSettings,
  },
  {
    file: "autonomy.yaml",
    exitCode: 5,
    project: "schema: aidlc-autonomy/v1\ndefault_level: supervised\n",
    load: resolveProjectLevel,
  },
];

function loaderOf(file: OverlaidFile): Loader {
  const loader = LOADERS.find((item) => item.file === file);
  if (loader === undefined) {
    throw new Error(`no loader for ${file}`);
  }
  return loader;
}

const isMap = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const ownValue = (value: Json, key: string): unknown =>
  Object.getOwnPropertyDescriptor(value, key)?.value;

// EN: Checks the overlay rules on one level and recurses into maps present on both sides.
// RU: Проверяет правила наложения на одном уровне и спускается в отображения, присутствующие с обеих сторон.
function checkOverlay(base: Json, personal: Json, result: unknown): void {
  expect(isMap(result)).toBe(true);
  const merged = result as Json;
  expect([Object.prototype, null]).toContain(Object.getPrototypeOf(merged));
  for (const key of Object.keys(base)) {
    if (!Object.hasOwn(personal, key)) {
      expect(Object.hasOwn(merged, key)).toBe(true);
      expect(ownValue(merged, key)).toEqual(ownValue(base, key));
    }
  }
  for (const key of Object.keys(personal)) {
    const value = ownValue(personal, key);
    const before = Object.hasOwn(base, key) ? ownValue(base, key) : undefined;
    expect(Object.hasOwn(merged, key)).toBe(true);
    if (isMap(value) && isMap(before)) {
      checkOverlay(before, value, ownValue(merged, key));
    } else {
      expect(ownValue(merged, key)).toEqual(value);
    }
  }
}

function prototypeSnapshot(): [string, unknown][] {
  return Object.getOwnPropertyNames(Object.prototype).map((name) => [
    name,
    Object.getOwnPropertyDescriptor(Object.prototype, name)?.value,
  ]);
}

// EN: Mappings as the YAML parser builds them: own data keys, including keys that name prototype members.
// RU: Отображения в том виде, как их строит разборщик YAML: собственные ключи данных, включая имена членов прототипа.
const KEY = fc.oneof(
  fc.constantFrom(
    "__proto__",
    "constructor",
    "prototype",
    "toString",
    "hasOwnProperty",
    "a",
    "b",
  ),
  fc.string({ minLength: 1, maxLength: 4 }),
);
const SCALAR = fc.oneof(
  fc.string({ maxLength: 6 }),
  fc.integer(),
  fc.boolean(),
);
const LIST = fc.array(SCALAR, { maxLength: 3 });
const TREE = fc.letrec<{ value: unknown; mapping: Json }>((tie) => ({
  value: fc.oneof({ depthSize: "small" }, SCALAR, LIST, tie("mapping")),
  mapping: fc
    .array(fc.tuple(KEY, tie("value")), { maxLength: 4 })
    .map((entries): Json => Object.fromEntries(entries)),
}));

describe("settings overlay", () => {
  describe("merge rules", () => {
    it("merges maps per key and replaces scalars and lists", () => {
      const cases: readonly {
        rule: string;
        base: Json;
        personal: Json;
        expected: Json;
      }[] = [
        {
          rule: "scalar replaced",
          base: { a: 1, b: 2 },
          personal: { b: 3 },
          expected: { a: 1, b: 3 },
        },
        {
          rule: "list replaced, not appended",
          base: { list: [1, 2] },
          personal: { list: [3] },
          expected: { list: [3] },
        },
        {
          rule: "map merged per key",
          base: { map: { x: 1, y: 2 } },
          personal: { map: { y: 3, z: 4 } },
          expected: { map: { x: 1, y: 3, z: 4 } },
        },
        {
          rule: "nested map merged per key",
          base: { map: { inner: { p: 1, q: 2 }, keep: true } },
          personal: { map: { inner: { q: 3 } } },
          expected: { map: { inner: { p: 1, q: 3 }, keep: true } },
        },
        {
          rule: "list inside a map replaced",
          base: { notify: { enabled: true, command: ["a", "b"] } },
          personal: { notify: { command: ["c"] } },
          expected: { notify: { enabled: true, command: ["c"] } },
        },
        {
          rule: "map replaces a scalar",
          base: { key: 1 },
          personal: { key: { x: 1 } },
          expected: { key: { x: 1 } },
        },
        {
          rule: "scalar replaces a map",
          base: { key: { x: 1 } },
          personal: { key: "value" },
          expected: { key: "value" },
        },
        {
          rule: "new key added",
          base: { a: 1 },
          personal: { b: 2 },
          expected: { a: 1, b: 2 },
        },
      ];
      for (const { rule, base, personal, expected } of cases) {
        expect(overlaySettings(base, personal), rule).toEqual(expected);
      }
    });

    it("an absent personal file leaves the base unchanged", () => {
      const base = { a: 1, map: { x: [1, 2] } };

      const absent = overlaySettings(base, null);
      const empty = overlaySettings(base, {});

      expect(absent).toEqual({ a: 1, map: { x: [1, 2] } });
      expect(empty).toEqual({ a: 1, map: { x: [1, 2] } });
    });

    it("property: for any pair of mappings the overlay keeps base keys, takes personal scalars and lists and leaves prototypes unchanged", async () => {
      await assertProperty(
        fc.property(TREE.mapping, TREE.mapping, (base, personal) => {
          const before = prototypeSnapshot();

          const result = overlaySettings(base, personal);

          checkOverlay(base, personal, result);
          expect(prototypeSnapshot()).toEqual(before);
        }),
        { numRuns: 200 },
      );
    });
  });

  describe("key classification", () => {
    it("classifies every key of the four files exactly as the project table", () => {
      for (const file of FILES) {
        expect(SETTINGS_KEYS[file], file).toEqual(EXPECTED[file]);
      }
    });

    it("every key of the git, execution and autonomy rows is a key its project loader accepts", async () => {
      const root = makeRoot({});
      const gitKeys = Object.keys(SETTINGS_KEYS["git.yaml"]);
      expect(gitKeys.length).toBeGreaterThan(0);
      for (const key of gitKeys) {
        let problems: readonly string[] = [];
        try {
          validateGitConfig({ [key]: "probe" }, root);
        } catch (error) {
          expect(error).toBeInstanceOf(GitConfigError);
          problems = (error as GitConfigError).problems;
        }
        expect(problems, key).not.toContain(`${key}: unknown key`);
      }

      const executionKeys = Object.keys(SETTINGS_KEYS["execution.yaml"]);
      expect(executionKeys.length).toBeGreaterThan(0);
      for (const key of executionKeys) {
        writeFiles(root, { "memory-bank/execution.yaml": `${key}: probe\n` });
        let message = "";
        try {
          await loadExecutionSettings(root);
        } catch (error) {
          message = (error as Error).message;
        }
        expect(message, key).not.toContain(`key ${key} is unknown`);
      }

      expect(Object.keys(SETTINGS_KEYS["autonomy.yaml"]).sort()).toEqual(
        [...PROJECT_KEYS].sort(),
      );
    });

    it("the model-selection row agrees with the existing personal loader", () => {
      const values: Json = {
        schema: LOCAL_SCHEMA,
        client: "claude",
        executor: "auto",
        available_models: null,
        unavailable_models: [],
        clients: {},
        stages: {},
        tiers: {},
        constraints: {},
        prices: {},
        on_unavailable: "fail",
        default_client: "claude",
        discovery: {},
        effort_by_complexity: {},
        free_routing: {},
      };
      const options = { knownStages: new Set<string>() };
      const row = Object.entries(SETTINGS_KEYS["model-selection.yaml"]);
      expect(row.length).toBeGreaterThan(0);
      for (const [key, keyClass] of row) {
        const document = { schema: LOCAL_SCHEMA, [key]: values[key] };
        let paths: string[] = [];
        try {
          validatePersonalSettings(
            document,
            "model-selection.local.yaml",
            options,
          );
        } catch (error) {
          expect(error).toBeInstanceOf(ModelConfigError);
          paths = (error as ModelConfigError).issues.map((issue) => issue.path);
        }
        if (keyClass === "project") {
          expect(paths, key).toContain(key);
        } else {
          expect(paths, key).toEqual([]);
        }
      }
    });
  });

  describe("loaders apply the personal file", () => {
    it("git file: the personal file overrides its keys and keeps the other project values", async () => {
      const root = makeRoot({
        "memory-bank/git.yaml": loaderOf("git.yaml").project.replace(
          "remote: origin",
          "remote: upstream",
        ),
        "memory-bank/git.local.yaml":
          "worktree_provider: git\nworktree_root: trees\n",
      });

      const config = await loadGitConfig(root);

      expect(config.worktree_provider).toBe("git");
      expect(config.worktree_root).toBe(resolve(root, "trees"));
      expect(config.remote).toBe("upstream");
      expect(config.target_branch).toBe("dev");
    });

    it("execution file: the personal file overrides its keys and merges maps per key", async () => {
      const root = makeRoot({
        "memory-bank/execution.yaml": [
          "schema: aidlc-execution/v1",
          "backend: orca",
          "max_parallel_bolts: 2",
          "tests:",
          "  max_parallel_runs: 3",
          "  max_workers: 2",
          "",
        ].join("\n"),
        "memory-bank/execution.local.yaml": [
          "backend: subagent",
          "tests:",
          "  max_workers: 6",
          "cost:",
          "  warn_usd_per_bolt: 5",
          "",
        ].join("\n"),
      });

      const { config } = await loadExecutionSettings(root);

      expect(config.backend).toBe("subagent");
      expect(config.tests).toEqual({ max_parallel_runs: 3, max_workers: 6 });
      expect(config.cost).toEqual({ warn_usd_per_bolt: 5 });
      expect(config.max_parallel_bolts).toBe(2);
    });

    it("autonomy file: a personal notify block is merged per key and keeps the project level", async () => {
      const root = makeRoot({
        "memory-bank/autonomy.yaml": [
          "schema: aidlc-autonomy/v1",
          "default_level: assisted",
          "notify:",
          "  enabled: false",
          '  command: [notify-a, "{question}"]',
          "  repeat_after_s: 30",
          "",
        ].join("\n"),
        "memory-bank/autonomy.local.yaml":
          'notify:\n  command: [notify-b, "{bolt}"]\n',
      });

      const notify = await readNotifySettings(root);
      const level = await resolveProjectLevel(root);

      expect(notify).toEqual({
        enabled: false,
        command: ["notify-b", "{bolt}"],
        repeatAfterS: 30,
      });
      expect(level).toEqual({ level: "assisted", source: "project" });
    });

    it("removing the personal file restores the project values of each loader", async () => {
      const git = makeRoot({
        "memory-bank/git.yaml": loaderOf("git.yaml").project,
        "memory-bank/git.local.yaml": "worktree_provider: git\n",
      });
      expect((await loadGitConfig(git)).worktree_provider).toBe("git");
      rmSync(join(git, localPath("git.yaml")));
      expect((await loadGitConfig(git)).worktree_provider).toBe("orca");

      const execution = makeRoot({
        "memory-bank/execution.yaml": loaderOf("execution.yaml").project,
        "memory-bank/execution.local.yaml": "max_parallel_bolts: 4\n",
      });
      expect(
        (await loadExecutionSettings(execution)).config.max_parallel_bolts,
      ).toBe(4);
      rmSync(join(execution, localPath("execution.yaml")));
      expect(
        (await loadExecutionSettings(execution)).config.max_parallel_bolts,
      ).toBe(2);

      const autonomy = makeRoot({
        "memory-bank/autonomy.yaml": `${loaderOf("autonomy.yaml").project}notify:\n  enabled: true\n`,
        "memory-bank/autonomy.local.yaml": "notify:\n  enabled: false\n",
      });
      expect((await readNotifySettings(autonomy)).enabled).toBe(false);
      rmSync(join(autonomy, localPath("autonomy.yaml")));
      expect((await readNotifySettings(autonomy)).enabled).toBe(true);
    });

    it("a missing project file takes the defaults and the personal file still applies", async () => {
      const git = makeRoot({
        "memory-bank/git.local.yaml": "worktree_provider: git\n",
      });
      const gitConfig = await loadGitConfig(git);
      expect(gitConfig.worktree_provider).toBe("git");
      expect(gitConfig.remote).toBe("origin");

      const execution = makeRoot({
        "memory-bank/execution.local.yaml": "max_parallel_bolts: 4\n",
      });
      const { config } = await loadExecutionSettings(execution);
      expect(config.max_parallel_bolts).toBe(4);
      expect(config.verifiers_per_bolt).toBe(3);

      const autonomy = makeRoot({
        "memory-bank/autonomy.local.yaml": "notify:\n  enabled: false\n",
      });
      expect((await readNotifySettings(autonomy)).enabled).toBe(false);
      expect(await resolveProjectLevel(autonomy)).toEqual({
        level: "supervised",
        source: "default",
      });
    });

    it("a personal schema equal to the project schema is accepted", async () => {
      const git = makeRoot({
        "memory-bank/git.yaml": loaderOf("git.yaml").project,
        "memory-bank/git.local.yaml":
          "schema: aidlc-git/v1\nworktree_provider: git\n",
      });
      expect((await loadGitConfig(git)).worktree_provider).toBe("git");

      const execution = makeRoot({
        "memory-bank/execution.yaml": loaderOf("execution.yaml").project,
        "memory-bank/execution.local.yaml":
          "schema: aidlc-execution/v1\nmax_parallel_bolts: 4\n",
      });
      expect(
        (await loadExecutionSettings(execution)).config.max_parallel_bolts,
      ).toBe(4);

      const autonomy = makeRoot({
        "memory-bank/autonomy.yaml": loaderOf("autonomy.yaml").project,
        "memory-bank/autonomy.local.yaml":
          "schema: aidlc-autonomy/v1\nnotify:\n  enabled: false\n",
      });
      expect((await readNotifySettings(autonomy)).enabled).toBe(false);
    });

    it("setting the project level keeps personal keys out of the project file", async () => {
      const personalText = "notify:\n  enabled: false\n";
      const root = makeRoot({
        "memory-bank/autonomy.yaml": `${loaderOf("autonomy.yaml").project}notify:\n  enabled: true\n`,
        "memory-bank/autonomy.local.yaml": personalText,
      });
      expect((await readNotifySettings(root)).enabled).toBe(false);

      await setProjectLevel(root, {
        to: "assisted",
        setBy: "Test Developer",
        reason: null,
        at: NOW,
      });

      const written = parseYaml(
        readFileSync(join(root, projectPath("autonomy.yaml")), "utf8"),
      ) as Json;
      expect(written["default_level"]).toBe("assisted");
      expect(written["notify"]).toEqual({ enabled: true });
      expect(readFileSync(join(root, localPath("autonomy.yaml")), "utf8")).toBe(
        personalText,
      );
    });
  });

  describe("invalid personal file", () => {
    it("is reported with its path and the configuration exit code of each loader", async () => {
      const cases: readonly {
        file: OverlaidFile;
        kind: string;
        text: string;
        key: string | null;
      }[] = [
        {
          file: "git.yaml",
          kind: "invalid YAML",
          text: "worktree_provider: [git\n",
          key: null,
        },
        {
          file: "git.yaml",
          kind: "not a mapping",
          text: "- worktree_provider\n",
          key: null,
        },
        {
          file: "git.yaml",
          kind: "invalid value",
          text: "worktree_provider: svn\n",
          key: "worktree_provider",
        },
        {
          file: "git.yaml",
          kind: "unknown key",
          text: "bogus_key: 1\n",
          key: "bogus_key",
        },
        {
          file: "git.yaml",
          kind: "other schema",
          text: "schema: aidlc-git/v2\n",
          key: "schema",
        },
        {
          file: "execution.yaml",
          kind: "invalid YAML",
          text: "max_parallel_bolts: [4\n",
          key: null,
        },
        {
          file: "execution.yaml",
          kind: "not a mapping",
          text: "- max_parallel_bolts\n",
          key: null,
        },
        {
          file: "execution.yaml",
          kind: "invalid value",
          text: "max_parallel_bolts: 0\n",
          key: "max_parallel_bolts",
        },
        {
          file: "execution.yaml",
          kind: "unknown key",
          text: "bogus_key: 1\n",
          key: "bogus_key",
        },
        {
          file: "execution.yaml",
          kind: "other schema",
          text: "schema: aidlc-execution/v2\n",
          key: "schema",
        },
        {
          file: "autonomy.yaml",
          kind: "invalid YAML",
          text: "notify: [1\n",
          key: null,
        },
        {
          file: "autonomy.yaml",
          kind: "not a mapping",
          text: "- notify\n",
          key: null,
        },
        {
          file: "autonomy.yaml",
          kind: "invalid value",
          text: "notify: 3\n",
          key: "notify",
        },
        {
          file: "autonomy.yaml",
          kind: "unknown key",
          text: "bogus_key: 1\n",
          key: "bogus_key",
        },
        {
          file: "autonomy.yaml",
          kind: "other schema",
          text: "schema: aidlc-autonomy/v2\n",
          key: "schema",
        },
      ];
      for (const { file, kind, text, key } of cases) {
        const loader = loaderOf(file);
        const root = makeRoot({
          [projectPath(file)]: loader.project,
          [localPath(file)]: text,
        });

        const error = await refusalOf(() => loader.load(root));

        const label = `${file} ${kind}`;
        expect(error.exitCode, label).toBe(loader.exitCode);
        expect(error.message, label).toContain(localPath(file));
        if (key !== null) {
          expect(
            namesWord(error.message, key),
            `${label}: ${error.message}`,
          ).toBe(true);
        }
      }
    });

    it("git file: a personal worktree root outside the repository parent is refused", async () => {
      const root = makeRoot({
        "memory-bank/git.yaml": loaderOf("git.yaml").project,
        "memory-bank/git.local.yaml": "worktree_root: /\n",
      });

      const error = await refusalOf(() => loadGitConfig(root));

      expect(error.exitCode).toBe(7);
      expect(error.message).toContain(localPath("git.yaml"));
      expect(namesWord(error.message, "worktree_root")).toBe(true);
    });
  });

  describe("project keys in the personal file", () => {
    it("refuses every project key of the git, execution and autonomy files naming the file and the key", async () => {
      for (const loader of LOADERS) {
        for (const key of keysOf(loader.file, "project")) {
          const root = makeRoot({
            [projectPath(loader.file)]: loader.project,
            [localPath(loader.file)]: stringify({ [key]: "probe" }),
          });

          const error = await refusalOf(() => loader.load(root));

          const label = `${loader.file} ${key}`;
          expect(error.exitCode, label).toBe(loader.exitCode);
          expect(error.message, label).toContain(localPath(loader.file));
          expect(
            namesWord(error.message, key),
            `${label}: ${error.message}`,
          ).toBe(true);
        }
      }
    });

    it("autonomy file: a personal level key never sets the level", async () => {
      for (const [key, value] of [
        ["default_level", "autonomous"],
        ["history", []],
      ] as const) {
        const personal = stringify({ [key]: value });
        for (const project of [loaderOf("autonomy.yaml").project, null]) {
          const root = makeRoot({
            ...(project === null
              ? {}
              : { [projectPath("autonomy.yaml")]: project }),
            [localPath("autonomy.yaml")]: personal,
          });

          for (const read of [
            resolveProjectLevel,
            readProjectFile,
            readNotifySettings,
          ]) {
            const error = await refusalOf(() => read(root));

            expect(error).toBeInstanceOf(AutonomyConfigError);
            expect((error as AutonomyConfigError).file).toBe(
              localPath("autonomy.yaml"),
            );
            expect((error as AutonomyConfigError).key).toBe(key);
            expect(error.exitCode).toBe(5);
          }
        }
      }
    });

    it("property: for any personal document with a project key the loader refuses it naming the file and the key", async () => {
      const both: Record<OverlaidFile, fc.Arbitrary<Json>> = {
        "git.yaml": fc.record(
          {
            schema: fc.constant("aidlc-git/v1"),
            worktree_provider: fc.constantFrom("orca", "git"),
          },
          { requiredKeys: [] },
        ),
        "execution.yaml": fc.record(
          {
            schema: fc.constant("aidlc-execution/v1"),
            backend: fc.constantFrom("auto", "subagent"),
            max_parallel_bolts: fc.integer({ min: 1, max: 8 }),
            tests: fc.record({ max_workers: fc.integer({ min: 1, max: 4 }) }),
          },
          { requiredKeys: [] },
        ),
        "autonomy.yaml": fc.record(
          {
            schema: fc.constant("aidlc-autonomy/v1"),
            notify: fc.record({ enabled: fc.boolean() }),
          },
          { requiredKeys: [] },
        ),
      };
      const value = fc.oneof(
        fc.stringMatching(/^[a-z][a-z0-9-]{0,8}$/),
        fc.integer({ min: 0, max: 99 }),
        fc.boolean(),
      );
      const document = fc
        .constantFrom(...LOADERS)
        .chain((loader) =>
          fc.tuple(
            fc.constant(loader),
            fc.constantFrom(...keysOf(loader.file, "project")),
            value,
            both[loader.file],
          ),
        );

      await assertProperty(
        fc.asyncProperty(document, async ([loader, key, given, extra]) => {
          const root = makeRoot({
            [projectPath(loader.file)]: loader.project,
            [localPath(loader.file)]: stringify({ ...extra, [key]: given }),
          });

          const error = await refusalOf(() => loader.load(root));

          expect(error.exitCode).toBe(loader.exitCode);
          expect(error.message).toContain(localPath(loader.file));
          expect(namesWord(error.message, key)).toBe(true);
        }),
        { numRuns: 30 },
      );
    });
  });

  describe("key list", () => {
    it("renders one line per classified key naming the file, the key and its class", () => {
      const text = renderSettingsKeys();
      const lines = text.split("\n");

      for (const file of FILES) {
        for (const [key, keyClass] of Object.entries(EXPECTED[file])) {
          const matching = lines.filter(
            (line) =>
              line.includes(`\`${file}\``) && line.includes(`\`${key}\``),
          );
          expect(matching, `${file} ${key}`).toHaveLength(1);
          const named = (["project", "personal", "both"] as const).filter(
            (name) => namesWord(matching[0] ?? "", name),
          );
          expect(named, `${file} ${key}`).toEqual([keyClass]);
        }
      }
    });

    it("the rendered key list is built from the classification table", () => {
      const entries = FILES.flatMap((file) =>
        Object.entries(SETTINGS_KEYS[file]).map(([key, keyClass]) => ({
          file,
          key,
          keyClass,
        })),
      );
      expect(entries.length).toBeGreaterThan(0);

      const text = renderSettingsKeys();

      const keyLines = text
        .split("\n")
        .filter((line) =>
          entries.some(
            ({ file, key }) =>
              line.includes(`\`${file}\``) && line.includes(`\`${key}\``),
          ),
        );
      expect(keyLines).toHaveLength(entries.length);
      for (const { file, key, keyClass } of entries) {
        expect(
          keyLines.some(
            (line) =>
              line.includes(`\`${file}\``) &&
              line.includes(`\`${key}\``) &&
              namesWord(line, keyClass),
          ),
          `${file} ${key}`,
        ).toBe(true);
      }
      expect(renderSettingsKeys()).toBe(text);
    });
  });
});
