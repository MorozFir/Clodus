// EN: Tests of story configurable-target-branch (AC-7) and short-bolt-branches (AC-3): the keys `target_branch` (with
// EN: the read alias `base_branch`) and `bolt_branches` of `memory-bank/git.yaml`, through `loadGitConfig` and through
// EN: commands of `aidlc-git` on temporary repositories.
// RU: Тесты историй configurable-target-branch (AC-7) и short-bolt-branches (AC-3): ключи `target_branch` (с псевдонимом
// RU: чтения `base_branch`) и `bolt_branches` файла `memory-bank/git.yaml` через `loadGitConfig` и через команды
// RU: `aidlc-git` во временных репозиториях.
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  makeRepo,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  INTENT_ID,
  PLANNED_BOLT,
  makeTopicEnv,
  runGitCli,
} from "../test-helpers.js";
import { loadGitConfig } from "./config.js";

afterEach(cleanupTempDirs);

function repoWithConfig(lines: readonly string[]): string {
  const root = makeRepo();
  writeFiles(root, {
    "memory-bank/git.yaml": ["schema: aidlc-git/v1", ...lines, ""].join("\n"),
  });
  return root;
}

// EN: A key of the loaded configuration read without the static type, so the test also loads before the key exists.
// RU: Ключ загруженной конфигурации, читаемый без статического типа, чтобы тест загружался и до появления ключа.
async function keyOf(root: string, key: string): Promise<unknown> {
  const config = (await loadGitConfig(root)) as unknown as Record<
    string,
    unknown
  >;
  return config[key];
}

async function loadFailure(
  root: string,
): Promise<{ exitCode: unknown; message: string }> {
  try {
    await loadGitConfig(root);
  } catch (error) {
    return {
      exitCode: (error as { exitCode?: unknown }).exitCode,
      message: error instanceof Error ? error.message : String(error),
    };
  }
  throw new Error("expected loadGitConfig to refuse the configuration");
}

describe("target_branch and its alias base_branch", () => {
  it("configurable-target-branch#AC-7 a git.yaml with only base_branch gives target_branch with the same value", async () => {
    expect(
      await keyOf(repoWithConfig(["base_branch: dev"]), "target_branch"),
    ).toBe("dev");
    expect(
      await keyOf(repoWithConfig(["base_branch: develop"]), "target_branch"),
    ).toBe("develop");
    expect(
      await keyOf(repoWithConfig(["target_branch: develop"]), "target_branch"),
    ).toBe("develop");
  });

  it("configurable-target-branch#AC-7 base_branch and target_branch with different values exit 7 naming the key", async () => {
    const root = repoWithConfig(["base_branch: dev", "target_branch: main"]);
    const failure = await loadFailure(root);
    expect(failure.exitCode).toBe(7);
    expect(failure.message).toContain("target_branch");
    expect(failure.message).not.toContain("unknown key");
    const run = await runGitCli(root, ["status"]);
    expect(run.code, run.err).toBe(7);
    expect(run.err).toContain("target_branch");
    expect(run.err).not.toContain("unknown key");
  });

  it.each([
    { label: "a leading dash", value: "-dev" },
    { label: "a space", value: "de v" },
    { label: "a colon", value: "dev:x" },
  ])(
    "configurable-target-branch#AC-7 a target_branch with $label exits 7 naming the key",
    async ({ value }) => {
      const root = repoWithConfig([`target_branch: ${JSON.stringify(value)}`]);
      const failure = await loadFailure(root);
      expect(failure.exitCode).toBe(7);
      expect(failure.message).toContain("target_branch");
      expect(failure.message).not.toContain("unknown key");
    },
  );

  it.each([
    { label: "a double dot", value: "de..v" },
    { label: "a trailing slash", value: "dev/" },
    { label: "a .lock suffix", value: "dev.lock" },
  ])(
    "configurable-target-branch#AC-7 a target_branch with $label that git refuses exits 7 naming the key in bolt start",
    async ({ value }) => {
      const env = makeTopicEnv({
        configExtra: [`target_branch: ${JSON.stringify(value)}`],
      });
      const run = await runGitCli(
        env.topicDir,
        ["bolt", "start", PLANNED_BOLT, "--isolated"],
        {},
        env.deps,
      );
      expect(run.code, run.err).toBe(7);
      expect(run.err).toContain("target_branch");
      expect(run.err).not.toContain("unknown key");
    },
  );
});

describe("bolt_branches", () => {
  it("short-bolt-branches#AC-3 without bolt_branches the value is when-isolated and both allowed values are read as written", async () => {
    expect(await keyOf(makeRepo(), "bolt_branches")).toBe("when-isolated");
    expect(await keyOf(repoWithConfig([]), "bolt_branches")).toBe(
      "when-isolated",
    );
    expect(
      await keyOf(repoWithConfig(["bolt_branches: always"]), "bolt_branches"),
    ).toBe("always");
    expect(
      await keyOf(
        repoWithConfig(["bolt_branches: when-isolated"]),
        "bolt_branches",
      ),
    ).toBe("when-isolated");
  });

  const COMMANDS: { label: string; argv: readonly string[] }[] = [
    { label: "status", argv: ["status", "--intent", INTENT_ID] },
    {
      label: "id check",
      argv: [
        "id",
        "check",
        "--kind",
        "intent",
        "--id",
        INTENT_ID,
        "--no-fetch",
      ],
    },
    { label: "bolt start", argv: ["bolt", "start", PLANNED_BOLT] },
    {
      label: "commit",
      argv: [
        "commit",
        "--intent",
        INTENT_ID,
        "--stage",
        "inception",
        "--summary",
        "Stories added.",
      ],
    },
    {
      label: "pr prepare",
      argv: ["pr", "prepare", "--intent", INTENT_ID, "--no-fetch"],
    },
  ];

  it.each(
    ["sometimes", "true"].flatMap((value) =>
      COMMANDS.map((command) => ({ value, ...command })),
    ),
  )(
    "short-bolt-branches#AC-3 bolt_branches $value makes $label exit 7 naming the key",
    async ({ value, argv }) => {
      const env = makeTopicEnv({ configExtra: [`bolt_branches: ${value}`] });
      const run = await runGitCli(env.topicDir, argv, {}, env.deps);
      expect(run.code, run.err).toBe(7);
      expect(run.err).toContain("bolt_branches");
      expect(run.err).not.toContain("unknown key");
    },
  );
});
