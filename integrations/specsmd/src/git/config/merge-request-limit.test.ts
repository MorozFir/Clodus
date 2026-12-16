// EN: Tests of story merge-request-size-limit AC-1: the section merge_request of memory-bank/git.yaml (defaults, custom
// EN: values, invalid values and unknown keys named by JSON path) and its agreement with git-config.schema.json.
// RU: Тесты истории merge-request-size-limit AC-1: секция merge_request файла memory-bank/git.yaml (значения по
// RU: умолчанию, свои значения, неверные значения и неизвестные ключи с JSON-путем) и ее согласие с git-config.schema.json.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { parse } from "yaml";
import {
  cleanupTempDirs,
  makeRepo,
  makeTempDir,
  PACKAGE_ROOT,
  REPOSITORY_ROOT,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  DEFAULT_GIT_CONFIG,
  GitConfigError,
  loadGitConfig,
  validateGitConfig,
} from "./config.js";

afterEach(cleanupTempDirs);

const DEFAULT_LIMITS = { body_max_length: 65536, module_files_threshold: 20 };

const SCHEMA_FILE = join(
  PACKAGE_ROOT,
  "src",
  "schema",
  "git-config.schema.json",
);

function repoWithConfig(yaml: string): string {
  const root = makeRepo();
  writeFiles(root, { "memory-bank/git.yaml": `schema: aidlc-git/v1\n${yaml}` });
  return root;
}

async function loadError(root: string): Promise<GitConfigError> {
  const outcome = await loadGitConfig(root).then(
    () => "resolved",
    (error: unknown) => error,
  );
  expect(outcome).not.toBe("resolved");
  expect(outcome).toBeInstanceOf(GitConfigError);
  return outcome as GitConfigError;
}

type Schema = Record<string, unknown>;

// EN: Minimal evaluator of the JSON Schema keywords used by git-config.schema.json; returns true when `value` matches.
// RU: Минимальный вычислитель ключевых слов JSON Schema, используемых в git-config.schema.json; истина, если `value`
// RU: соответствует схеме.
function schemaAccepts(schema: Schema, value: unknown): boolean {
  const typeOf = (item: unknown): string[] => {
    if (item === null) {
      return ["null"];
    }
    if (Array.isArray(item)) {
      return ["array"];
    }
    if (typeof item === "number") {
      return Number.isInteger(item) ? ["integer", "number"] : ["number"];
    }
    return [typeof item];
  };
  const type = schema["type"];
  if (type !== undefined) {
    const allowed = Array.isArray(type) ? (type as string[]) : [type as string];
    if (!typeOf(value).some((name) => allowed.includes(name))) {
      return false;
    }
  }
  if ("const" in schema && schema["const"] !== value) {
    return false;
  }
  if (
    Array.isArray(schema["enum"]) &&
    !(schema["enum"] as unknown[]).includes(value)
  ) {
    return false;
  }
  if (typeof value === "number") {
    if (typeof schema["minimum"] === "number" && value < schema["minimum"]) {
      return false;
    }
    if (
      typeof schema["exclusiveMinimum"] === "number" &&
      value <= schema["exclusiveMinimum"]
    ) {
      return false;
    }
    if (typeof schema["maximum"] === "number" && value > schema["maximum"]) {
      return false;
    }
  }
  if (typeof value === "string") {
    if (
      typeof schema["minLength"] === "number" &&
      value.length < schema["minLength"]
    ) {
      return false;
    }
    if (
      typeof schema["pattern"] === "string" &&
      !new RegExp(schema["pattern"]).test(value)
    ) {
      return false;
    }
  }
  if (Array.isArray(value)) {
    if (
      typeof schema["minItems"] === "number" &&
      value.length < schema["minItems"]
    ) {
      return false;
    }
    const items = schema["items"] as Schema | undefined;
    if (
      items !== undefined &&
      !value.every((item) => schemaAccepts(items, item))
    ) {
      return false;
    }
  }
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    const properties = (schema["properties"] ?? {}) as Record<string, Schema>;
    for (const [key, item] of Object.entries(value)) {
      const property = properties[key];
      if (property === undefined) {
        if (schema["additionalProperties"] === false) {
          return false;
        }
      } else if (!schemaAccepts(property, item)) {
        return false;
      }
    }
  }
  return true;
}

function loaderAccepts(raw: unknown): boolean {
  const root = makeTempDir("aidlc-mr-config-");
  try {
    validateGitConfig(raw, root);
    return true;
  } catch (error) {
    expect(error).toBeInstanceOf(GitConfigError);
    return false;
  }
}

describe("merge_request section of memory-bank/git.yaml", () => {
  it("merge-request-size-limit#AC-1 without memory-bank/git.yaml the limits are 65536 characters and 20 files", async () => {
    const config = await loadGitConfig(makeRepo());
    expect(config.merge_request).toMatchObject(DEFAULT_LIMITS);
    expect(DEFAULT_GIT_CONFIG.merge_request).toMatchObject(DEFAULT_LIMITS);
  });

  it("merge-request-size-limit#AC-1 a file without the section takes the default limits", async () => {
    const config = await loadGitConfig(repoWithConfig("name_max_length: 90\n"));
    expect(config.merge_request).toMatchObject(DEFAULT_LIMITS);
    expect(config.name_max_length).toBe(90);
  });

  it.each([
    {
      label: "both keys",
      yaml: "merge_request:\n  body_max_length: 1000\n  module_files_threshold: 5\n",
      expected: { body_max_length: 1000, module_files_threshold: 5 },
    },
    {
      label: "only body_max_length",
      yaml: "merge_request:\n  body_max_length: 250000\n",
      expected: { body_max_length: 250000, module_files_threshold: 20 },
    },
    {
      label: "only module_files_threshold",
      yaml: "merge_request:\n  module_files_threshold: 1\n",
      expected: { body_max_length: 65536, module_files_threshold: 1 },
    },
    {
      label: "an empty section",
      yaml: "merge_request: {}\n",
      expected: DEFAULT_LIMITS,
    },
  ])(
    "merge-request-size-limit#AC-1 custom values are read from $label, missing keys take the defaults",
    async ({ yaml, expected }) => {
      const config = await loadGitConfig(repoWithConfig(yaml));
      expect(config.merge_request).toMatchObject(expected);
    },
  );

  it.each([
    { key: "body_max_length", value: "0" },
    { key: "body_max_length", value: "-5" },
    { key: "body_max_length", value: "1.5" },
    { key: "body_max_length", value: '"65536"' },
    { key: "body_max_length", value: "true" },
    { key: "body_max_length", value: "~" },
    { key: "module_files_threshold", value: "0" },
    { key: "module_files_threshold", value: "-1" },
    { key: "module_files_threshold", value: "2.5" },
    { key: "module_files_threshold", value: '"20"' },
  ])(
    "merge-request-size-limit#AC-1 the value $value of $key is refused with exit 7 naming its JSON path",
    async ({ key, value }) => {
      const error = await loadError(
        repoWithConfig(`merge_request:\n  ${key}: ${value}\n`),
      );
      expect(error.exitCode).toBe(7);
      expect(error.problems).toEqual(
        expect.arrayContaining([
          expect.stringMatching(new RegExp(`^merge_request\\.${key}: `)),
        ]) as string[],
      );
    },
  );

  it.each(["100", "[1, 2]", "text"])(
    "merge-request-size-limit#AC-1 a section of value %s is refused with exit 7 naming merge_request",
    async (value) => {
      const error = await loadError(
        repoWithConfig(`merge_request: ${value}\n`),
      );
      expect(error.exitCode).toBe(7);
      expect(error.problems).toEqual(
        expect.arrayContaining([
          expect.stringMatching(/^merge_request: /),
        ]) as string[],
      );
    },
  );

  it("merge-request-size-limit#AC-1 an unknown key of the section is refused with its JSON path together with the other errors", async () => {
    const error = await loadError(
      repoWithConfig("merge_request:\n  body_max_length: 0\n  max_files: 5\n"),
    );
    expect(error.exitCode).toBe(7);
    expect(error.problems).toContain("merge_request.max_files: unknown key");
    expect(error.problems).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^merge_request\.body_max_length: /),
      ]) as string[],
    );
  });
});

describe("merge_request section of git-config.schema.json", () => {
  const schema = JSON.parse(readFileSync(SCHEMA_FILE, "utf8")) as Schema;

  it("merge-request-size-limit#AC-1 the schema declares merge_request with the defaults of the loader", () => {
    const properties = schema["properties"] as Record<string, Schema>;
    const section = properties["merge_request"];
    expect(section).toBeDefined();
    expect(section?.["additionalProperties"]).toBe(false);
    const keys = (section?.["properties"] ?? {}) as Record<string, Schema>;
    expect(Object.keys(keys).sort()).toEqual([
      "body_max_length",
      "module_files_threshold",
    ]);
    expect(keys["body_max_length"]?.["default"]).toBe(65536);
    expect(keys["module_files_threshold"]?.["default"]).toBe(20);
  });

  it.each([
    { label: "an empty section", section: {} },
    {
      label: "both keys",
      section: { body_max_length: 1000, module_files_threshold: 5 },
    },
    { label: "a limit of 1", section: { body_max_length: 1 } },
    { label: "a threshold of 1", section: { module_files_threshold: 1 } },
    { label: "a large limit", section: { body_max_length: 1048576 } },
    { label: "a limit of 0", section: { body_max_length: 0 } },
    { label: "a negative limit", section: { body_max_length: -1 } },
    { label: "a fractional limit", section: { body_max_length: 1.5 } },
    { label: "a limit as text", section: { body_max_length: "65536" } },
    { label: "a null limit", section: { body_max_length: null } },
    { label: "a threshold of 0", section: { module_files_threshold: 0 } },
    {
      label: "a fractional threshold",
      section: { module_files_threshold: 2.5 },
    },
    { label: "a boolean threshold", section: { module_files_threshold: true } },
    { label: "an unknown key", section: { max_files: 5 } },
    { label: "a number as the section", section: 100 },
    { label: "a list as the section", section: [1] },
    { label: "null as the section", section: null },
  ])(
    "merge-request-size-limit#AC-1 the schema and the loader agree on $label",
    ({ section }) => {
      const document = { schema: "aidlc-git/v1", merge_request: section };
      expect(schemaAccepts(schema, document)).toBe(loaderAccepts(document));
    },
  );

  it("merge-request-size-limit#AC-1 the schema accepts a valid section that the loader accepts", () => {
    const document = {
      schema: "aidlc-git/v1",
      merge_request: { body_max_length: 1000, module_files_threshold: 5 },
    };
    expect(loaderAccepts(document)).toBe(true);
    expect(schemaAccepts(schema, document)).toBe(true);
  });
});

describe("merge_request section of the committed memory-bank/git.yaml", () => {
  it("merge-request-size-limit#AC-1 the project file sets both limits and the loader reads them", async () => {
    const document = parse(
      readFileSync(join(REPOSITORY_ROOT, "memory-bank", "git.yaml"), "utf8"),
    ) as Record<string, unknown>;
    const section = document["merge_request"] as
      Record<string, unknown> | undefined;
    // EN: The section also holds the CI keys of the merge (story pr-merge-ci-gate), so only the limits are pinned here.
    // RU: Секция содержит и ключи CI слияния (история pr-merge-ci-gate), поэтому здесь закреплены только ограничения.
    expect(Object.keys(section ?? {})).toEqual(
      expect.arrayContaining(["body_max_length", "module_files_threshold"]),
    );
    const config = await loadGitConfig(REPOSITORY_ROOT);
    expect(config.merge_request).toMatchObject(section ?? {});
    expect(config.merge_request.body_max_length).toBeGreaterThan(0);
    expect(config.merge_request.module_files_threshold).toBeGreaterThan(0);
  });
});
