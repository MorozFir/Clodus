// EN: Tests of the hardening bolt for `aidlc-git publish` (deferred-findings-git-cli AC-1, EC-1, EC-2, EC-13, EC-14):
// EN: the body argument of `gh`, the size bound of one argv element, the remaining commands after a failed step and the
// EN: containment of the release tag. The prepared files are written by hand; `pr_tool` is an executable that logs its argv.
// RU: Тесты bolt hardening для `aidlc-git publish` (deferred-findings-git-cli AC-1, EC-1, EC-2, EC-13, EC-14):
// RU: аргумент тела для `gh`, ограничение размера одного элемента argv, оставшиеся команды после упавшего шага и
// RU: вхождение тега релиза. Подготовленные файлы пишутся вручную; `pr_tool` - исполняемый файл, записывающий argv.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  makeExecutable,
  writeFiles,
} from "../../shared/test-helpers.js";
import { formatCommand } from "../finish/publish-plan.js";
import {
  INTENT_ID,
  MERGE_REQUEST_PATH,
  TOPIC,
  addBranchWorktree,
  completeTopic,
  makeDeliveryEnv,
  makeFakePrTool,
  makeRealTempDir,
  mergeRequestText,
  parseSingleJson,
  refsOf,
  runGitCli,
  writeAndCommit,
  type CliRun,
  type DeliveryEnv,
  type FakePrTool,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const BODY = "## Summary\n\nPrepared text.\n\n## Breaking changes\n\nNone.\n";
const FRONTMATTER_MARK = "aidlc-merge-request/v1";
const LIMIT = 131072;

interface Prepared {
  readonly env: DeliveryEnv;
  readonly tool: FakePrTool;
  /** EN: Worktree of the source branch. RU: Worktree ветки-источника. */
  readonly dir: string;
  readonly args: string[];
  /** EN: Prepared files in the order of the targets. RU: Подготовленные файлы в порядке целей. */
  readonly files: string[];
}

function prepareTopic(
  options: { body?: string; toolName?: string; title?: string } = {},
): Prepared {
  const tool = makeFakePrTool(
    options.toolName === undefined ? {} : { name: options.toolName },
  );
  const env = makeDeliveryEnv({ prTool: tool.path });
  completeTopic(env);
  const file = join(env.topicDir, MERGE_REQUEST_PATH);
  writeFileSync(
    file,
    mergeRequestText({
      source: TOPIC,
      target: "dev",
      title: options.title ?? `merge(${INTENT_ID}): merge ${TOPIC} into dev`,
      body: options.body ?? BODY,
    }),
  );
  return {
    env,
    tool,
    dir: env.topicDir,
    args: ["--intent", INTENT_ID],
    files: [file],
  };
}

// EN: A release branch with an annotated tag `v1.2.0` at `tagAt` (the tip by default) and both prepared files.
// RU: Ветка релиза с аннотированным тегом `v1.2.0` на `tagAt` (по умолчанию вершина) и обоими подготовленными файлами.
function prepareRelease(
  toolPath: string,
  options: { tagAt?: (env: DeliveryEnv, dir: string) => string } = {},
): Prepared & { tool: FakePrTool } {
  const env = makeDeliveryEnv({ prTool: toolPath });
  const dir = addBranchWorktree(env, "release/1.2.0", "origin/dev", {
    VERSION: "1.2.0\n",
  });
  const at = options.tagAt?.(env, dir) ?? "HEAD";
  gitSync(dir, "tag", "-a", "v1.2.0", "-m", "release 1.2.0", at);
  const files = ["main", "dev"].map((target) => {
    const relative = `memory-bank/releases/1.2.0/to-${target}.md`;
    writeFiles(dir, {
      [relative]: mergeRequestText({
        source: "release/1.2.0",
        target,
        title: `merge(release-1.2.0): merge release/1.2.0 into ${target}`,
        body: BODY,
        tag: "v1.2.0",
      }),
    });
    return join(dir, relative);
  });
  return {
    env,
    tool: { path: toolPath, calls: () => [] },
    dir,
    args: ["--release", "1.2.0"],
    files,
  };
}

function runPublish(
  published: Prepared,
  extra: readonly string[] = [],
): Promise<CliRun> {
  return runGitCli(
    published.env.repo,
    ["publish", ...published.args, ...extra],
    {},
    published.env.deps,
  );
}

// EN: `pr_tool` that logs every call to `calls.jsonl` and exits 1 when its argv holds `failOn`.
// RU: `pr_tool`, записывающий каждый вызов в `calls.jsonl` и завершающийся с кодом 1, если в argv есть `failOn`.
function makeSelectiveTool(failOn: string): {
  path: string;
  calls: () => string[][];
} {
  const dir = makeRealTempDir("aidlc-selective-");
  const path = join(dir, "pr-tool");
  const log = join(dir, "calls.jsonl");
  writeFileSync(
    path,
    [
      `#!${process.execPath}`,
      'const { appendFileSync } = require("node:fs");',
      `appendFileSync(${JSON.stringify(log)}, JSON.stringify(process.argv.slice(2)) + "\\n");`,
      `process.exit(process.argv.includes(${JSON.stringify(failOn)}) ? 1 : 0);`,
      "",
    ].join("\n"),
  );
  makeExecutable(path);
  return {
    path,
    calls: () =>
      existsSync(log)
        ? readFileSync(log, "utf8")
            .split("\n")
            .filter((line) => line !== "")
            .map((line) => JSON.parse(line) as string[])
        : [],
  };
}

function commandsOf(run: CliRun): string[][] {
  return (parseSingleJson(run.out)["result"] as { commands: string[][] })
    .commands;
}

describe("the body argument of the gh shape", () => {
  it("deferred-findings-git-cli#EC-1 a topic confirm passes the text after the frontmatter as the single --body argument", async () => {
    const published = prepareTopic();
    const run = await runPublish(published, ["--confirm"]);
    expect(run.code, run.err).toBe(0);
    const argv = published.tool.calls()[0]?.argv ?? [];
    const at = argv.indexOf("--body");
    expect(at).toBeGreaterThan(-1);
    expect(argv[at + 1]).toBe(BODY);
    expect(argv).not.toContain("--body-file");
    expect(argv.some((element) => element.includes(FRONTMATTER_MARK))).toBe(
      false,
    );
    expect(argv).not.toContain(published.files[0]);
  });

  it("deferred-findings-git-cli#AC-1 no pr_tool argument of a release starts with the frontmatter or names the prepared file", async () => {
    const tool = makeSelectiveTool("never-present");
    const published = prepareRelease(tool.path);
    const run = await runPublish(published, ["--confirm"]);
    expect(run.code, run.err).toBe(0);
    const calls = tool.calls();
    expect(calls).toHaveLength(2);
    for (const argv of calls) {
      expect(argv[argv.indexOf("--body") + 1]).toBe(BODY);
      expect(argv.some((element) => element.includes(FRONTMATTER_MARK))).toBe(
        false,
      );
      expect(argv.some((element) => published.files.includes(element))).toBe(
        false,
      );
    }
  });

  it("deferred-findings-git-cli#EC-1 the dry run prints the same argv without the frontmatter and the file path", async () => {
    const published = prepareTopic();
    const run = await runPublish(published, ["--json"]);
    expect(run.code, run.err).toBe(0);
    const argv = commandsOf(run)[1] ?? [];
    expect(argv[argv.indexOf("--body") + 1]).toBe(BODY);
    expect(argv).not.toContain("--body-file");
    expect(argv.some((element) => element.includes(FRONTMATTER_MARK))).toBe(
      false,
    );
    expect(argv).not.toContain(published.files[0]);
  });
});

describe("the size bound of one pr_tool argument", () => {
  function expectRefusedBeforeAnyPush(
    published: Prepared,
    run: CliRun,
    before: string,
  ): void {
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain("dev");
    expect(run.err).toMatch(/\b2[0-9]{5}\b|\b13[0-9]{4}\b/);
    expect(refsOf(published.env.bare)).toBe(before);
    expect(published.tool.calls()).toEqual([]);
  }

  it("deferred-findings-git-cli#EC-2 a confirm with a body of 131072 bytes or more is refused with exit 3 before any push", async () => {
    const published = prepareTopic({ body: "a".repeat(200000) });
    const before = refsOf(published.env.bare);
    const run = await runPublish(published, ["--confirm"]);
    expectRefusedBeforeAnyPush(published, run, before);
  });

  it("deferred-findings-git-cli#EC-2 the dry run refuses the oversized body with exit 3", async () => {
    const published = prepareTopic({ body: "a".repeat(200000) });
    const before = refsOf(published.env.bare);
    const run = await runPublish(published);
    expectRefusedBeforeAnyPush(published, run, before);
  });

  it("deferred-findings-git-cli#EC-2 the limit counts UTF-8 bytes, not characters", async () => {
    // EN: 70000 Cyrillic letters are 140000 bytes, below the limit as characters and above it as bytes.
    // RU: 70000 кириллических букв - 140000 байт: меньше предела в символах и больше в байтах.
    const published = prepareTopic({ body: "я".repeat(70000) });
    const before = refsOf(published.env.bare);
    const run = await runPublish(published, ["--confirm"]);
    expect(run.code, run.err).toBe(3);
    expect(refsOf(published.env.bare)).toBe(before);
    expect(published.tool.calls()).toEqual([]);
  });

  it("deferred-findings-git-cli#EC-2 a glab call with an oversized body is refused before any push", async () => {
    const published = prepareTopic({
      body: "a".repeat(200000),
      toolName: "glab",
    });
    const before = refsOf(published.env.bare);
    const run = await runPublish(published, ["--confirm"]);
    expectRefusedBeforeAnyPush(published, run, before);
  });

  it("deferred-findings-git-cli#EC-2 a body below the limit is unaffected", async () => {
    const published = prepareTopic({ body: "a".repeat(LIMIT - 1000) });
    const run = await runPublish(published, ["--confirm"]);
    expect(run.code, run.err).toBe(0);
    expect(published.tool.calls()).toHaveLength(1);
  });
});

describe("the commands that remain after a failed step", () => {
  it("deferred-findings-git-cli#EC-13 a failure of the first MR/PR names the failed step and the following one as the dry run prints them, and exits 1", async () => {
    const tool = makeSelectiveTool("main");
    const published = prepareRelease(tool.path);
    const dry = await runPublish(published, ["--json"]);
    expect(dry.code, dry.err).toBe(0);
    const commands = commandsOf(dry);
    expect(commands).toHaveLength(4);
    const run = await runPublish(published, ["--confirm"]);
    expect(run.code).toBe(1);
    expect(tool.calls()).toHaveLength(1);
    for (const argv of commands.slice(2)) {
      expect(run.err).toContain(formatCommand(argv));
    }
    expect(run.err).toMatch(/remain|still to run|to run/i);
  });
});

describe("the containment of the release tag", () => {
  it("deferred-findings-git-cli#EC-14 a tag that is not an ancestor of the source tip is refused with exit 3 naming tag and branch, nothing pushed", async () => {
    const tool = makeSelectiveTool("never-present");
    const published = prepareRelease(tool.path, {
      tagAt: (env) => {
        const other = addBranchWorktree(env, "feature/other", "origin/main", {
          "other.txt": "x\n",
        });
        return gitSync(other, "rev-parse", "HEAD");
      },
    });
    const before = refsOf(published.env.bare);
    const run = await runPublish(published, ["--confirm"]);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain("v1.2.0");
    expect(run.err).toContain("release/1.2.0");
    expect(refsOf(published.env.bare)).toBe(before);
    expect(tool.calls()).toEqual([]);
  });

  it("deferred-findings-git-cli#EC-14 the dry run refuses a tag that is not an ancestor of the source tip", async () => {
    const tool = makeSelectiveTool("never-present");
    const published = prepareRelease(tool.path, {
      tagAt: (env) => {
        const other = addBranchWorktree(env, "feature/other", "origin/main", {
          "other.txt": "x\n",
        });
        return gitSync(other, "rev-parse", "HEAD");
      },
    });
    const run = await runPublish(published);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain("v1.2.0");
  });

  it("deferred-findings-git-cli#EC-14 a tag behind the tip after later commits is accepted", async () => {
    const tool = makeSelectiveTool("never-present");
    const published = prepareRelease(tool.path);
    writeAndCommit(published.dir, { "late.txt": "late\n" }, "late fix");
    const run = await runPublish(published, ["--confirm"]);
    expect(run.code, run.err).toBe(0);
    expect(tool.calls()).toHaveLength(2);
  });
});
