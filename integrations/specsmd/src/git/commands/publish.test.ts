// EN: Tests of `aidlc-git publish` (prepare-and-publish-pr AC-2..AC-4, EC-3..EC-5; release-and-hotfix-flow EC-5): the
// EN: dry run prints the commands and changes nothing; `--confirm` pushes to a bare local remote and calls a fake
// EN: `pr_tool` (an executable that logs its argv). The prepared files are written by hand, so the tests do not depend on
// EN: `pr prepare`, `release finish` or `hotfix finish`.
// RU: Тесты `aidlc-git publish` (prepare-and-publish-pr AC-2..AC-4, EC-3..EC-5; release-and-hotfix-flow EC-5): пробный
// RU: запуск печатает команды и ничего не меняет; `--confirm` отправляет в bare-remote и вызывает поддельный `pr_tool`
// RU: (исполняемый файл, записывающий argv). Подготовленные файлы пишутся вручную, поэтому тесты не зависят от
// RU: `pr prepare`, `release finish` и `hotfix finish`.
import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  assertProperty,
  INTENT_ID,
  MERGE_REQUEST_PATH,
  REQUIREMENTS_PATH,
  TOPIC,
  addBranchWorktree,
  breakRemote,
  completeTopic,
  headOf,
  makeDeliveryEnv,
  makeFakePrTool,
  mergeRequestText,
  parseSingleJson,
  porcelain,
  pushToRemote,
  refsOf,
  requirementsMd,
  runGitCli,
  writeAndCommit,
  type CliRun,
  type DeliveryEnv,
  type FakePrTool,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const BODY = "## Summary\n\nPrepared text.\n\n## Breaking changes\n\nNone.\n";
const TOPIC_TITLE = `merge(${INTENT_ID}): merge ${TOPIC} into dev`;
const TOPIC_PUSH = `refs/heads/${TOPIC}:refs/heads/${TOPIC}`;

interface Published {
  readonly env: DeliveryEnv;
  readonly tool: FakePrTool;
  /** EN: Worktree of the source branch. RU: Worktree ветки-источника. */
  readonly dir: string;
  /** EN: Files of the MR/PR in the order of the targets. RU: Файлы MR/PR в порядке целей. */
  readonly files: { target: string; title: string; file: string }[];
  readonly args: string[];
  readonly source: string;
  readonly tag: string | undefined;
}

interface Setup {
  readonly toolName?: string;
  readonly toolExit?: number;
}

function prepareTopic(setup: Setup = {}): Published {
  const tool = makeFakePrTool({
    ...(setup.toolName === undefined ? {} : { name: setup.toolName }),
    ...(setup.toolExit === undefined ? {} : { exitCode: setup.toolExit }),
  });
  const env = makeDeliveryEnv({ prTool: tool.path });
  completeTopic(env);
  const file = join(env.topicDir, MERGE_REQUEST_PATH);
  writeFileSync(
    file,
    mergeRequestText({
      source: TOPIC,
      target: "dev",
      title: TOPIC_TITLE,
      body: BODY,
    }),
  );
  return {
    env,
    tool,
    dir: env.topicDir,
    files: [{ target: "dev", title: TOPIC_TITLE, file }],
    args: ["--intent", INTENT_ID],
    source: TOPIC,
    tag: undefined,
  };
}

function prepareFlow(kind: "release" | "hotfix", setup: Setup = {}): Published {
  const tool = makeFakePrTool({
    ...(setup.toolName === undefined ? {} : { name: setup.toolName }),
    ...(setup.toolExit === undefined ? {} : { exitCode: setup.toolExit }),
  });
  const env = makeDeliveryEnv({ prTool: tool.path });
  const name = kind === "release" ? "1.2.0" : "login-fix";
  const version = kind === "release" ? "1.2.0" : "1.2.1";
  const source = `${kind}/${name}`;
  const scope = `${kind}-${name}`;
  const dir = addBranchWorktree(
    env,
    source,
    kind === "release" ? "origin/dev" : "origin/main",
    { VERSION: `${version}\n` },
  );
  gitSync(dir, "tag", "-a", `v${version}`, "-m", `${kind} ${version}`);
  const files = ["main", "dev"].map((target) => {
    const title = `merge(${scope}): merge ${source} into ${target}`;
    const file = join(
      dir,
      `memory-bank/${kind === "release" ? "releases" : "hotfixes"}/${name}/to-${target}.md`,
    );
    writeFiles(dir, {
      [`memory-bank/${kind === "release" ? "releases" : "hotfixes"}/${name}/to-${target}.md`]:
        mergeRequestText({
          source,
          target,
          title,
          body: BODY,
          tag: `v${version}`,
        }),
    });
    return { target, title, file };
  });
  return {
    env,
    tool,
    dir,
    files,
    args: [kind === "release" ? "--release" : "--hotfix", name],
    source,
    tag: `v${version}`,
  };
}

function runPublish(
  published: Published,
  extra: readonly string[] = [],
  cwd = published.env.repo,
): Promise<CliRun> {
  return runGitCli(
    cwd,
    ["publish", ...published.args, ...extra],
    {},
    published.env.deps,
  );
}

function expectedCommands(published: Published): string[][] {
  const { source, tag, tool, files } = published;
  const glab = tool.path.endsWith("/glab");
  return [
    ["git", "push", "origin", `refs/heads/${source}:refs/heads/${source}`],
    ...(tag === undefined
      ? []
      : [["git", "push", "origin", `refs/tags/${tag}`]]),
    ...files.map(({ target, title }) =>
      glab
        ? [
            tool.path,
            "mr",
            "create",
            "--target-branch",
            target,
            "--source-branch",
            source,
            "--title",
            title,
            "--description",
            BODY,
          ]
        : [
            tool.path,
            "pr",
            "create",
            "--base",
            target,
            "--head",
            source,
            "--title",
            title,
            "--body",
            BODY,
          ],
    ),
  ];
}

function resultOf(run: CliRun): Record<string, unknown> {
  return parseSingleJson(run.out)["result"] as Record<string, unknown>;
}

function state(published: Published): Record<string, unknown> {
  const { env } = published;
  return {
    repo: refsOf(env.repo),
    bare: refsOf(env.bare),
    status: porcelain(env.topicDir),
    flowStatus: porcelain(published.dir),
    calls: published.tool.calls(),
    files: published.files.map(({ file }) => readFileSync(file, "utf8")),
  };
}

const remoteRef = (bare: string, ref: string): string | undefined => {
  try {
    return gitSync(bare, "rev-parse", "--verify", "--quiet", ref);
  } catch {
    return undefined;
  }
};

describe("publish without --confirm", () => {
  it("prepare-and-publish-pr AC-2 a topic dry run prints the push and the pr_tool command, one per line, and exits 0", async () => {
    const published = prepareTopic();
    const run = await runPublish(published);
    expect(run.code, run.err).toBe(0);
    // EN: The body is one single-quoted element, so it spans several lines of the output.
    // RU: Тело - один элемент в одинарных кавычках, поэтому оно занимает несколько строк вывода.
    expect(run.out.trimEnd()).toBe(
      [
        `git push origin ${TOPIC_PUSH}`,
        `${published.tool.path} pr create --base dev --head ${TOPIC} --title 'merge(${INTENT_ID}): merge ${TOPIC} into dev' --body '${BODY}'`,
      ].join("\n"),
    );
  });

  it("prepare-and-publish-pr AC-2 the JSON result lists the commands as argv arrays, the source and the MR/PR", async () => {
    const published = prepareTopic();
    const run = await runPublish(published, ["--json"]);
    expect(run.code, run.err).toBe(0);
    expect(parseSingleJson(run.out)).toMatchObject({
      command: "publish",
      ok: true,
      exit_code: 0,
    });
    const result = resultOf(run);
    expect(result).toMatchObject({
      confirmed: false,
      pushed: false,
      source: TOPIC,
      merge_requests: published.files,
      commands: expectedCommands(published),
    });
    expect(result["tag"]).toBeUndefined();
  });

  it("prepare-and-publish-pr AC-2 a dry run has no side effects and does not even fetch", async () => {
    const published = prepareTopic();
    breakRemote(published.env.repo);
    const before = state(published);
    const run = await runPublish(published, ["--json"]);
    expect(run.code, run.err).toBe(0);
    expect(state(published)).toEqual(before);
    expect(published.tool.calls()).toEqual([]);
  });

  it("prepare-and-publish-pr EC-4 every element is quoted: a title with a quote and a dollar sign is printed in single quotes", async () => {
    const published = prepareTopic();
    const file = published.files[0]?.file ?? "";
    writeFileSync(
      file,
      mergeRequestText({
        source: TOPIC,
        target: "dev",
        title: "merge(x): it's $HOME",
        body: BODY,
      }),
    );
    const run = await runPublish(published);
    expect(run.code, run.err).toBe(0);
    expect(run.out).toContain("--title 'merge(x): it'\\''s $HOME' --body");
  });

  it("release-and-hotfix-flow EC-5 a release dry run prints the push of the branch, the push of the tag and the MR/PR to main and to dev", async () => {
    const published = prepareFlow("release");
    const before = state(published);
    const run = await runPublish(published, ["--json"]);
    expect(run.code, run.err).toBe(0);
    const result = resultOf(run);
    expect(result).toMatchObject({
      confirmed: false,
      source: "release/1.2.0",
      tag: "v1.2.0",
      merge_requests: published.files,
      commands: expectedCommands(published),
    });
    expect(
      (result["merge_requests"] as { target: string }[]).map(
        (item) => item.target,
      ),
    ).toEqual(["main", "dev"]);
    expect(state(published)).toEqual(before);
  });

  it("release-and-hotfix-flow EC-5 a hotfix dry run prints the same shape for hotfix/<name> and the tag", async () => {
    const published = prepareFlow("hotfix");
    const before = state(published);
    const run = await runPublish(published, ["--json"]);
    expect(run.code, run.err).toBe(0);
    expect(resultOf(run)).toMatchObject({
      confirmed: false,
      source: "hotfix/login-fix",
      tag: "v1.2.1",
      commands: expectedCommands(published),
    });
    expect(state(published)).toEqual(before);
  });

  it("prepare-and-publish-pr EC-4 a pr_tool named glab gets mr create with the body of the file as the description", async () => {
    const published = prepareTopic({ toolName: "glab" });
    const run = await runPublish(published, ["--json"]);
    expect(run.code, run.err).toBe(0);
    expect(resultOf(run)["commands"]).toEqual(expectedCommands(published));
  });

  it("prepare-and-publish-pr AC-2 property: for any prepared state a dry run leaves the refs of the repository and of the remote, the tree and the files unchanged and prints the commands that --confirm runs", async () => {
    await assertProperty(
      fc.asyncProperty(
        fc.constantFrom("topic", "release", "hotfix"),
        async (kind) => {
          const published =
            kind === "topic" ? prepareTopic() : prepareFlow(kind);
          const before = state(published);
          const run = await runPublish(published, ["--json"]);
          expect(run.code, run.err).toBe(0);
          expect(state(published)).toEqual(before);
          expect(resultOf(run)["commands"]).toEqual(
            expectedCommands(published),
          );
          expect(published.tool.calls()).toEqual([]);
        },
      ),
      { numRuns: 5 },
    );
  });
});

describe("publish --confirm", () => {
  it("prepare-and-publish-pr AC-3 pushes the topic branch and opens the MR/PR with the prepared file in the worktree of the branch", async () => {
    const published = prepareTopic();
    const tip = headOf(published.env.topicDir);
    const devBefore = remoteRef(published.env.bare, "refs/heads/dev");
    const mainBefore = remoteRef(published.env.bare, "refs/heads/main");
    const run = await runPublish(published, ["--confirm", "--json"]);
    expect(run.code, run.err).toBe(0);
    expect(remoteRef(published.env.bare, `refs/heads/${TOPIC}`)).toBe(tip);
    expect(remoteRef(published.env.bare, "refs/heads/dev")).toBe(devBefore);
    expect(remoteRef(published.env.bare, "refs/heads/main")).toBe(mainBefore);
    const calls = published.tool.calls();
    expect(calls).toHaveLength(1);
    expect(calls[0]?.argv).toEqual(expectedCommands(published)[1]?.slice(1));
    expect(realpathSync(calls[0]?.cwd ?? "")).toBe(published.env.topicDir);
    expect(resultOf(run)).toMatchObject({
      confirmed: true,
      pushed: true,
      source: TOPIC,
      merge_requests: published.files,
      commands: expectedCommands(published),
    });
  });

  it("prepare-and-publish-pr EC-5 the title and the file are passed as single argv elements without a shell", async () => {
    const published = prepareTopic();
    const file = published.files[0]?.file ?? "";
    const title = "merge(x): it's $(echo hi) `id` ; done";
    writeFileSync(
      file,
      mergeRequestText({ source: TOPIC, target: "dev", title, body: BODY }),
    );
    const run = await runPublish(published, ["--confirm"]);
    expect(run.code, run.err).toBe(0);
    expect(published.tool.calls()[0]?.argv).toEqual([
      "pr",
      "create",
      "--base",
      "dev",
      "--head",
      TOPIC,
      "--title",
      title,
      "--body",
      BODY,
    ]);
  });

  it("prepare-and-publish-pr EC-5 the glab shape passes the body of the file as one element", async () => {
    const published = prepareTopic({ toolName: "glab" });
    const run = await runPublish(published, ["--confirm"]);
    expect(run.code, run.err).toBe(0);
    expect(published.tool.calls()[0]?.argv).toEqual(
      expectedCommands(published)[1]?.slice(1),
    );
  });

  it("release-and-hotfix-flow EC-5 a release is pushed with its annotated tag and both MR/PR are opened, to main first and then to dev", async () => {
    const published = prepareFlow("release");
    const tip = headOf(published.dir);
    const tagObject = gitSync(published.dir, "rev-parse", "refs/tags/v1.2.0");
    const run = await runPublish(published, ["--confirm", "--json"]);
    expect(run.code, run.err).toBe(0);
    const { bare } = published.env;
    expect(remoteRef(bare, "refs/heads/release/1.2.0")).toBe(tip);
    expect(remoteRef(bare, "refs/tags/v1.2.0")).toBe(tagObject);
    expect(remoteRef(bare, "refs/heads/dev")).toBe(published.env.base);
    expect(remoteRef(bare, "refs/heads/main")).toBe(published.env.main);
    const calls = published.tool.calls();
    expect(calls.map((call) => call.argv.slice(0, 5))).toEqual([
      ["pr", "create", "--base", "main", "--head"],
      ["pr", "create", "--base", "dev", "--head"],
    ]);
    expect(calls.map((call) => realpathSync(call.cwd))).toEqual([
      published.dir,
      published.dir,
    ]);
    expect(resultOf(run)).toMatchObject({
      confirmed: true,
      pushed: true,
      source: "release/1.2.0",
      tag: "v1.2.0",
    });
  });

  it("release-and-hotfix-flow EC-5 a hotfix is pushed with its tag and both MR/PR are opened", async () => {
    const published = prepareFlow("hotfix");
    const tip = headOf(published.dir);
    const run = await runPublish(published, ["--confirm", "--json"]);
    expect(run.code, run.err).toBe(0);
    const { bare } = published.env;
    expect(remoteRef(bare, "refs/heads/hotfix/login-fix")).toBe(tip);
    expect(remoteRef(bare, "refs/tags/v1.2.1")).toBe(
      gitSync(published.dir, "rev-parse", "refs/tags/v1.2.1"),
    );
    expect(published.tool.calls().map((call) => call.argv[3])).toEqual([
      "main",
      "dev",
    ]);
  });

  it("prepare-and-publish-pr AC-4 a prepared file whose target is main opens an MR/PR and never pushes to main", async () => {
    const published = prepareTopic();
    const file = published.files[0]?.file ?? "";
    writeFileSync(
      file,
      mergeRequestText({
        source: TOPIC,
        target: "main",
        title: `merge(${INTENT_ID}): merge ${TOPIC} into main`,
        body: BODY,
      }),
    );
    const run = await runPublish(published, ["--confirm"]);
    expect(run.code, run.err).toBe(0);
    expect(published.tool.calls()[0]?.argv.slice(0, 4)).toEqual([
      "pr",
      "create",
      "--base",
      "main",
    ]);
    expect(remoteRef(published.env.bare, "refs/heads/main")).toBe(
      published.env.main,
    );
    expect(remoteRef(published.env.bare, "refs/heads/dev")).toBe(
      published.env.base,
    );
  });

  it("prepare-and-publish-pr AC-4 property: --confirm changes only the refs of the source branch and the tag and opens an MR/PR for every protected target", async () => {
    await assertProperty(
      fc.asyncProperty(
        fc.constantFrom("topic", "release", "hotfix"),
        async (kind) => {
          const published =
            kind === "topic" ? prepareTopic() : prepareFlow(kind);
          const { bare } = published.env;
          const before = refsOf(bare).split("\n").filter(Boolean);
          const run = await runPublish(published, ["--confirm", "--json"]);
          expect(run.code, run.err).toBe(0);
          const after = refsOf(bare).split("\n").filter(Boolean);
          const changed = after
            .filter((line) => !before.includes(line))
            .map((line) => line.split(" ")[0]);
          expect(changed.sort()).toEqual(
            [
              `refs/heads/${published.source}`,
              ...(published.tag === undefined
                ? []
                : [`refs/tags/${published.tag}`]),
            ].sort(),
          );
          expect(before.filter((line) => !after.includes(line))).toEqual([]);
          const bases = published.tool.calls().map((call) => call.argv[3]);
          expect(bases).toEqual(published.files.map((item) => item.target));
          for (const protectedBranch of ["main", "dev"]) {
            expect(
              published.files.some((item) => item.target === protectedBranch),
            ).toBe(kind !== "topic" || protectedBranch === "dev");
          }
        },
      ),
      { numRuns: 5 },
    );
  });

  it("prepare-and-publish-pr EC-5 a failing pr_tool stops the run with exit 1 naming the step and the push that was done", async () => {
    const published = prepareFlow("release", { toolExit: 7 });
    const run = await runPublish(published, ["--confirm"]);
    expect(run.code).toBe(1);
    expect(run.err).toContain(`${published.tool.path} pr create --base main`);
    expect(run.err).toContain(
      "git push origin refs/heads/release/1.2.0:refs/heads/release/1.2.0",
    );
    expect(run.err).toContain("git push origin refs/tags/v1.2.0");
    expect(
      remoteRef(published.env.bare, "refs/heads/release/1.2.0"),
    ).toBeDefined();
    expect(published.tool.calls()).toHaveLength(1);
  });

  it("prepare-and-publish-pr EC-5 a rejected push stops the run with exit 1 before the tag and the pr_tool", async () => {
    const published = prepareFlow("release");
    pushToRemote(published.env.bare, "release/1.2.0", { "other.txt": "o\n" });
    const run = await runPublish(published, ["--confirm"]);
    expect(run.code).toBe(1);
    expect(run.err).toContain(
      "git push origin refs/heads/release/1.2.0:refs/heads/release/1.2.0",
    );
    expect(remoteRef(published.env.bare, "refs/tags/v1.2.0")).toBeUndefined();
    // EN: Amended for f-99349ae0ef29: the report may name the open MR/PR through a read-only `pr list` lookup,
    // EN: so only list calls are allowed and nothing is created, merged, edited or closed after the rejected push.
    // RU: Изменено для f-99349ae0ef29: отчёт может назвать открытый MR/PR через `pr list` только для чтения,
    // RU: поэтому разрешены только вызовы list, и после отклонённого push ничего не создаётся, не сливается,
    // RU: не изменяется и не закрывается.
    const calls = published.tool.calls();
    for (const call of calls) {
      expect(call.argv.slice(0, 2)).toEqual(["pr", "list"]);
    }
    expect(
      calls.filter((call) =>
        ["create", "merge", "edit", "close"].includes(call.argv[1] ?? ""),
      ),
    ).toEqual([]);
  });

  it("prepare-and-publish-pr EC-5 a pr_tool that cannot be started exits 1 naming it", async () => {
    const published = prepareTopic();
    const missing = join(published.env.root, "no-such-tool");
    writeAndCommit(
      published.env.repo,
      {
        "memory-bank/git.yaml": [
          "schema: aidlc-git/v1",
          "worktree_provider: git",
          `worktree_root: ${JSON.stringify(published.env.root)}`,
          `pr_tool: ${JSON.stringify(missing)}`,
          "",
        ].join("\n"),
      },
      "point pr_tool at a missing program",
    );
    const run = await runPublish(published, ["--confirm"]);
    expect(run.code).toBe(1);
    expect(run.err).toContain(missing);
    expect(remoteRef(published.env.bare, `refs/heads/${TOPIC}`)).toBeDefined();
  });
});

describe("publish selectors and preconditions", () => {
  it.each([
    { label: "no selector", args: [] as string[] },
    {
      label: "two selectors",
      args: ["--intent", INTENT_ID, "--release", "1.2.0"],
    },
    {
      label: "three selectors",
      args: ["--intent", INTENT_ID, "--release", "1.2.0", "--hotfix", "x"],
    },
  ])(
    "prepare-and-publish-pr EC-3 $label exits 2 naming the selectors",
    async ({ args }) => {
      const published = prepareTopic();
      const run = await runGitCli(
        published.env.repo,
        ["publish", ...args],
        {},
        published.env.deps,
      );
      expect(run.code).toBe(2);
      expect(run.err).toContain("--intent");
      expect(run.err).toContain("--release");
      expect(run.err).toContain("--hotfix");
    },
  );

  it("prepare-and-publish-pr EC-3 an invalid release version exits 3 and an invalid hotfix name exits 2", async () => {
    const published = prepareTopic();
    const release = await runGitCli(
      published.env.repo,
      ["publish", "--release", "1.2"],
      {},
      published.env.deps,
    );
    expect(release.code, release.err).toBe(3);
    expect(release.err).toContain("1.2");
    const hotfix = await runGitCli(
      published.env.repo,
      ["publish", "--hotfix", "Bad_Name"],
      {},
      published.env.deps,
    );
    expect(hotfix.code, hotfix.err).toBe(2);
  });

  it("prepare-and-publish-pr EC-3 a missing topic file exits 3 telling to run pr prepare", async () => {
    const published = prepareTopic();
    gitSync(published.env.topicDir, "clean", "-fdq");
    expect(existsSync(published.files[0]?.file ?? "")).toBe(false);
    const run = await runPublish(published, ["--confirm"]);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain("pr prepare");
    expect(
      remoteRef(published.env.bare, `refs/heads/${TOPIC}`),
    ).toBeUndefined();
    expect(published.tool.calls()).toEqual([]);
  });

  it("prepare-and-publish-pr EC-3 a missing release file exits 3 telling to run release finish", async () => {
    const published = prepareFlow("release");
    gitSync(published.dir, "clean", "-fdq");
    const run = await runPublish(published, ["--confirm"]);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain("release finish");
    expect(
      remoteRef(published.env.bare, "refs/heads/release/1.2.0"),
    ).toBeUndefined();
  });

  it("prepare-and-publish-pr EC-3 a missing hotfix file exits 3 telling to run hotfix finish", async () => {
    const published = prepareFlow("hotfix");
    gitSync(published.dir, "clean", "-fdq");
    const run = await runPublish(published, ["--confirm"]);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain("hotfix finish");
  });

  it("prepare-and-publish-pr EC-3 a release without its local tag exits 3 telling to run release finish", async () => {
    const published = prepareFlow("release");
    gitSync(published.dir, "tag", "-d", "v1.2.0");
    const run = await runPublish(published, ["--confirm"]);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain("release finish");
    expect(
      remoteRef(published.env.bare, "refs/heads/release/1.2.0"),
    ).toBeUndefined();
  });

  it("prepare-and-publish-pr EC-3 a prepared file that names another source exits 3", async () => {
    const published = prepareTopic();
    const file = published.files[0]?.file ?? "";
    writeFileSync(
      file,
      mergeRequestText({
        source: "feature/other",
        target: "dev",
        title: "merge(x): merge feature/other into dev",
        body: BODY,
      }),
    );
    const run = await runPublish(published, ["--confirm"]);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain("feature/other");
    expect(published.tool.calls()).toEqual([]);
    expect(
      remoteRef(published.env.bare, `refs/heads/${TOPIC}`),
    ).toBeUndefined();
  });

  it("prepare-and-publish-pr EC-3 a protected source branch exits 3 and nothing is pushed or opened", async () => {
    const published = prepareTopic();
    writeAndCommit(
      published.env.repo,
      {
        [REQUIREMENTS_PATH]: requirementsMd({
          schema: "aidlc-git-state/v2",
          topic_branch: "main",
          target_branch: "dev",
          topic_worktree: published.env.repo,
          provider: "git",
        }),
      },
      "record main as the topic",
    );
    const before = refsOf(published.env.bare);
    const run = await runPublish(published, ["--confirm"]);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toMatch(/protected/i);
    expect(refsOf(published.env.bare)).toBe(before);
    expect(published.tool.calls()).toEqual([]);
  });

  it("prepare-and-publish-pr EC-3 a source that is not checked out in a registered worktree exits 3", async () => {
    const published = prepareTopic();
    gitSync(
      published.env.repo,
      "worktree",
      "remove",
      "--force",
      published.env.topicDir,
    );
    const run = await runPublish(published, ["--confirm"]);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toMatch(/worktree/i);
    expect(
      remoteRef(published.env.bare, `refs/heads/${TOPIC}`),
    ).toBeUndefined();
    expect(published.tool.calls()).toEqual([]);
  });

  it("prepare-and-publish-pr EC-3 an unknown intent exits 3 naming it", async () => {
    const published = prepareTopic();
    const run = await runGitCli(
      published.env.repo,
      ["publish", "--intent", "ghost-9f8e7d6c"],
      {},
      published.env.deps,
    );
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain("ghost-9f8e7d6c");
  });

  it("prepare-and-publish-pr EC-3 the command runs from any worktree of the repository", async () => {
    const published = prepareFlow("release");
    const fromRelease = await runPublish(published, ["--json"], published.dir);
    expect(fromRelease.code, fromRelease.err).toBe(0);
    const fromTopic = await runPublish(
      published,
      ["--json"],
      published.env.topicDir,
    );
    expect(fromTopic.code, fromTopic.err).toBe(0);
    expect(resultOf(fromTopic)["commands"]).toEqual(
      expectedCommands(published),
    );
  });
});
