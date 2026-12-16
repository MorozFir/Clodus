// EN: Tests of story pr-merge-ci-gate AC-1 and AC-6: the keys `merge_request.require_ci` (boolean, default true) and
// EN: `merge_request.ci_wait_ms` (positive integer, default 1800000) of memory-bank/git.yaml are loaded and validated,
// EN: an invalid value is refused with the key name, and the committed file of this repository sets `require_ci: false`
// EN: with a bilingual comment.
// RU: Тесты истории pr-merge-ci-gate AC-1 и AC-6: ключи `merge_request.require_ci` (булево, по умолчанию true) и
// RU: `merge_request.ci_wait_ms` (положительное целое, по умолчанию 1800000) файла memory-bank/git.yaml загружаются и
// RU: проверяются, неверное значение отклоняется с именем ключа, а закоммиченный файл этого репозитория задает
// RU: `require_ci: false` с двуязычным комментарием.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { parse } from "yaml";
import {
  cleanupTempDirs,
  makeRepo,
  writeFiles,
} from "../../shared/test-helpers.js";
import { harnessFor, makeMergeEnv, runPrMerge } from "../test-helpers.js";
import { DEFAULT_GIT_CONFIG, GitConfigError, loadGitConfig } from "./config.js";

afterEach(cleanupTempDirs);

// EN: Root of this repository, five levels above the directory of this test file.
// RU: Корень этого репозитория, на пять уровней выше каталога этого тестового файла.
const REPOSITORY = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
  "..",
  "..",
);
const PROJECT_CONFIG = join(REPOSITORY, "memory-bank", "git.yaml");

const DEFAULT_CI = { require_ci: true, ci_wait_ms: 1_800_000 };

function repoWithConfig(yaml: string): string {
  const root = makeRepo();
  writeFiles(root, { "memory-bank/git.yaml": `schema: aidlc-git/v1\n${yaml}` });
  return root;
}

// EN: The `merge_request` section of a loaded configuration, or the message of the load error; never rejects.
// RU: Секция `merge_request` загруженной конфигурации либо сообщение ошибки загрузки; никогда не отклоняется.
async function loadOutcome(
  root: string,
): Promise<{ mergeRequest?: unknown; error?: string }> {
  try {
    return { mergeRequest: (await loadGitConfig(root)).merge_request };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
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

describe("merge_request.require_ci and merge_request.ci_wait_ms", () => {
  it("pr-merge-ci-gate#AC-1 without the keys require_ci is true and ci_wait_ms is 1800000", async () => {
    expect(DEFAULT_GIT_CONFIG.merge_request).toMatchObject(DEFAULT_CI);
    const absent = await loadGitConfig(makeRepo());
    expect(absent.merge_request).toMatchObject(DEFAULT_CI);
    const other = await loadGitConfig(
      repoWithConfig("merge_request:\n  body_max_length: 1000\n"),
    );
    expect(other.merge_request).toMatchObject({
      ...DEFAULT_CI,
      body_max_length: 1000,
      module_files_threshold: 20,
    });
  });

  it.each([
    {
      label: "require_ci false",
      yaml: "merge_request:\n  require_ci: false\n",
      expected: { require_ci: false, ci_wait_ms: 1_800_000 },
    },
    {
      label: "require_ci true",
      yaml: "merge_request:\n  require_ci: true\n",
      expected: { require_ci: true, ci_wait_ms: 1_800_000 },
    },
    {
      label: "ci_wait_ms 60000",
      yaml: "merge_request:\n  ci_wait_ms: 60000\n",
      expected: { require_ci: true, ci_wait_ms: 60_000 },
    },
    {
      label: "ci_wait_ms 1",
      yaml: "merge_request:\n  ci_wait_ms: 1\n",
      expected: { require_ci: true, ci_wait_ms: 1 },
    },
    {
      label: "both keys with the size limits",
      yaml: "merge_request:\n  body_max_length: 500\n  module_files_threshold: 3\n  require_ci: false\n  ci_wait_ms: 90000\n",
      expected: {
        body_max_length: 500,
        module_files_threshold: 3,
        require_ci: false,
        ci_wait_ms: 90_000,
      },
    },
  ])(
    "pr-merge-ci-gate#AC-1 valid values are read from $label",
    async ({ yaml, expected }) => {
      const loaded = await loadOutcome(repoWithConfig(yaml));
      expect(loaded.error).toBeUndefined();
      expect(loaded.mergeRequest).toMatchObject(expected);
    },
  );

  it.each([
    {
      label: "require_ci as the text true",
      key: "require_ci",
      value: '"true"',
    },
    { label: "require_ci as yes", key: "require_ci", value: "yes" },
    { label: "require_ci as 1", key: "require_ci", value: "1" },
    { label: "require_ci as 0", key: "require_ci", value: "0" },
    { label: "require_ci as null", key: "require_ci", value: "~" },
    { label: "require_ci as a list", key: "require_ci", value: "[true]" },
    { label: "ci_wait_ms as 0", key: "ci_wait_ms", value: "0" },
    { label: "ci_wait_ms as -1000", key: "ci_wait_ms", value: "-1000" },
    { label: "ci_wait_ms as 1.5", key: "ci_wait_ms", value: "1.5" },
    { label: "ci_wait_ms as text", key: "ci_wait_ms", value: '"1800000"' },
    { label: "ci_wait_ms as true", key: "ci_wait_ms", value: "true" },
    { label: "ci_wait_ms as null", key: "ci_wait_ms", value: "~" },
  ])(
    "pr-merge-ci-gate#AC-1 an invalid value is refused with exit 7 naming the key: $label",
    async ({ key, value }) => {
      const error = await loadError(
        repoWithConfig(`merge_request:\n  ${key}: ${value}\n`),
      );
      expect(error.exitCode).toBe(7);
      const named = error.problems.filter((problem) =>
        problem.startsWith(`merge_request.${key}: `),
      );
      expect(named.length, error.problems.join("; ")).toBeGreaterThan(0);
      expect(named).not.toContain(`merge_request.${key}: unknown key`);
    },
  );

  it("pr-merge-ci-gate#AC-1 pr merge with an invalid merge_request.ci_wait_ms exits 7 naming the key before any pr_tool call", async () => {
    const merge = await makeMergeEnv({
      configExtra: ["merge_request:", "  require_ci: true", "  ci_wait_ms: 0"],
    });
    const harness = harnessFor(merge);
    for (const confirm of [false, true]) {
      const run = await runPrMerge(merge.env.repo, harness.deps, { confirm });
      expect(run.code, run.err).toBe(7);
      expect(run.err).toContain("merge_request.ci_wait_ms");
      expect(run.err).not.toContain("merge_request.require_ci");
    }
    expect(harness.runner.calls()).toEqual([]);
    expect(merge.tool.calls()).toEqual([]);
  });
});

describe("merge_request.require_ci of the committed memory-bank/git.yaml", () => {
  it("pr-merge-ci-gate#AC-6 the committed file sets merge_request.require_ci to false and the loader reads it", async () => {
    const document = parse(readFileSync(PROJECT_CONFIG, "utf8")) as Record<
      string,
      unknown
    >;
    const section = document["merge_request"] as
      Record<string, unknown> | undefined;
    expect(section?.["require_ci"]).toBe(false);
    const config = await loadGitConfig(REPOSITORY);
    expect(config.merge_request).toMatchObject({ require_ci: false });
  });

  it("pr-merge-ci-gate#AC-6 the require_ci key carries a bilingual comment, English line first and Russian line second", () => {
    const lines = readFileSync(PROJECT_CONFIG, "utf8").split("\n");
    const english = lines.findIndex((line) =>
      /^\s*#\s*EN:.*require_ci/.test(line),
    );
    const russian = lines.findIndex((line) =>
      /^\s*#\s*RU:.*require_ci/.test(line),
    );
    expect(english).toBeGreaterThanOrEqual(0);
    expect(russian).toBeGreaterThan(english);
    expect(lines[russian]).toMatch(/[А-Яа-яЁё]/);
    const key = lines.findIndex((line) =>
      /^\s+require_ci:\s*false\s*$/.test(line),
    );
    expect(key).toBeGreaterThan(russian);
  });
});
