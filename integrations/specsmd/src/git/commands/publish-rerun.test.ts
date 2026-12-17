// EN: Tests of story publish-merge-failure-report (AC-1..AC-4) for `aidlc-git publish --confirm`: a re-run skips the push
// EN: of a topic branch that the remote already holds at the same commit and the create of an MR/PR that is already
// EN: open, a diverged remote fails without force, and a failed step stops with the report lines `finished:`, `failed:`,
// EN: `MR/PR:` and `remaining:` without any retry or change of the MR/PR. Git runs for real against a bare remote; the
// EN: `pr_tool` is the in-memory runner.
// RU: Тесты истории publish-merge-failure-report (AC-1..AC-4) для `aidlc-git publish --confirm`: повторный запуск
// RU: пропускает отправку ветки topic, которую remote уже содержит на том же коммите, и создание уже открытого MR/PR,
// RU: разошедшийся remote приводит к ошибке без принудительной отправки, а упавший шаг останавливает запуск со строками
// RU: отчета `finished:`, `failed:`, `MR/PR:` и `remaining:` без повторов и изменений MR/PR. Git выполняется по-настоящему
// RU: с bare-remote; `pr_tool` - исполнитель в памяти.
import { chmodSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  DEVELOPER_ENV,
  INTENT_ID,
  MERGE_REQUEST_PATH,
  PR_URL,
  TOPIC,
  addBranchWorktree,
  completeTopic,
  headOf,
  makeDeliveryEnv,
  makeFakePrTool,
  makeRealTempDir,
  mergeHarness,
  mergeRequestText,
  mrChangingCalls,
  openPullRequest,
  pushToRemote,
  refsOf,
  reportLine,
  runGitCli,
  type CliRun,
  type DeliveryEnv,
  type FakePrRunnerOptions,
  type FakePrTool,
  type MergeHarness,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const BODY = "## Summary\n\nPrepared text.\n\n## Breaking changes\n\nNone.\n";
const TOPIC_PUSH = `git push origin refs/heads/${TOPIC}:refs/heads/${TOPIC}`;
const CREATE_ERROR =
  "GraphQL: Resource not accessible by integration (createPullRequest)";

interface Prepared {
  readonly env: DeliveryEnv;
  /** EN: Executable configured as `pr_tool`; it must never be started. RU: Исполняемый файл `pr_tool`; он не должен запускаться. */
  readonly tool: FakePrTool;
  /** EN: Worktree of the source branch. RU: Worktree ветки-источника. */
  readonly dir: string;
  readonly args: readonly string[];
  readonly source: string;
}

// EN: A complete topic branch with its prepared MR/PR file in the topic worktree.
// RU: Завершенная ветка topic с подготовленным файлом MR/PR в worktree topic.
function prepareTopic(): Prepared {
  const tool = makeFakePrTool({ name: "gh", exitCode: 1 });
  const env = makeDeliveryEnv({ prTool: tool.path });
  completeTopic(env);
  writeFileSync(
    join(env.topicDir, MERGE_REQUEST_PATH),
    mergeRequestText({
      source: TOPIC,
      target: "dev",
      title: `merge(${INTENT_ID}): merge ${TOPIC} into dev`,
      body: BODY,
    }),
  );
  return {
    env,
    tool,
    dir: env.topicDir,
    args: ["--intent", INTENT_ID],
    source: TOPIC,
  };
}

// EN: A release branch `release/1.2.0` with its annotated tag and both prepared MR/PR files.
// RU: Ветка релиза `release/1.2.0` с аннотированным тегом и обоими подготовленными файлами MR/PR.
function prepareRelease(): Prepared {
  const tool = makeFakePrTool({ name: "gh", exitCode: 1 });
  const env = makeDeliveryEnv({ prTool: tool.path });
  const source = "release/1.2.0";
  const dir = addBranchWorktree(env, source, "origin/dev", {
    VERSION: "1.2.0\n",
  });
  gitSync(dir, "tag", "-a", "v1.2.0", "-m", "release 1.2.0");
  for (const target of ["main", "dev"]) {
    writeFiles(dir, {
      [`memory-bank/releases/1.2.0/to-${target}.md`]: mergeRequestText({
        source,
        target,
        title: `merge(release-1.2.0): merge ${source} into ${target}`,
        body: BODY,
        tag: "v1.2.0",
      }),
    });
  }
  return { env, tool, dir, args: ["--release", "1.2.0"], source };
}

function harnessOf(
  prepared: Prepared,
  overrides: Omit<FakePrRunnerOptions, "program" | "bare"> = {},
): MergeHarness {
  return mergeHarness(prepared.env.deps, {
    program: prepared.tool.path,
    bare: prepared.env.bare,
    ...overrides,
  });
}

function runPublish(
  prepared: Prepared,
  harness: MergeHarness,
): Promise<CliRun> {
  return runGitCli(
    prepared.env.repo,
    ["publish", ...prepared.args, "--confirm"],
    DEVELOPER_ENV,
    harness.deps,
  );
}

function remoteTip(bare: string, branch: string): string | undefined {
  try {
    return gitSync(
      bare,
      "rev-parse",
      "--verify",
      "--quiet",
      `refs/heads/${branch}`,
    );
  } catch {
    return undefined;
  }
}

// EN: Points the push URL of `origin` at a missing repository, so any push fails while fetch keeps working.
// RU: Направляет URL отправки `origin` на несуществующий репозиторий: любая отправка падает, а fetch работает.
function breakPushUrl(repo: string): void {
  gitSync(
    repo,
    "remote",
    "set-url",
    "--push",
    "origin",
    join(makeRealTempDir("aidlc-nopush-"), "missing.git"),
  );
}

// EN: Installs a pre-receive hook in the bare remote that rejects every push with a message.
// RU: Устанавливает в bare-remote хук pre-receive, отклоняющий любую отправку с сообщением.
function rejectPushes(bare: string): void {
  const hook = join(bare, "hooks", "pre-receive");
  writeFileSync(hook, "#!/bin/sh\necho 'rejected by policy' >&2\nexit 1\n");
  chmodSync(hook, 0o755);
}

describe("publish --confirm re-run", () => {
  it("publish-merge-failure-report#AC-3 a re-run with the topic pushed at the same commit and an open MR/PR pushes nothing and creates no second MR/PR", async () => {
    const prepared = prepareTopic();
    const harness = harnessOf(prepared);
    const first = await runPublish(prepared, harness);
    expect(first.code, first.err).toBe(0);
    const tip = headOf(prepared.dir);
    expect(remoteTip(prepared.env.bare, TOPIC)).toBe(tip);
    expect(harness.runner.callsOf("create")).toHaveLength(1);
    // EN: The second run would fail on any push, so it passes only when the push is skipped.
    // RU: Второй запуск упал бы на любой отправке, поэтому он проходит, только если отправка пропущена.
    breakPushUrl(prepared.env.repo);
    const before = refsOf(prepared.env.bare);
    const second = await runPublish(prepared, harness);
    expect(second.code, second.err).toBe(0);
    expect(harness.runner.callsOf("create")).toHaveLength(1);
    expect(
      harness.runner.pullRequests.filter((pr) => pr.state === "OPEN"),
    ).toHaveLength(1);
    expect(refsOf(prepared.env.bare)).toBe(before);
    expect(mrChangingCalls(harness.runner)).toEqual([]);
    expect(prepared.tool.calls()).toEqual([]);
  });

  it("publish-merge-failure-report#AC-3 an open MR/PR that already exists for the pushed topic is found and no create call is made", async () => {
    const prepared = prepareTopic();
    gitSync(
      prepared.dir,
      "push",
      "-q",
      "origin",
      `refs/heads/${TOPIC}:refs/heads/${TOPIC}`,
    );
    const tip = headOf(prepared.dir);
    const harness = harnessOf(prepared, {
      pullRequests: [openPullRequest(tip)],
    });
    breakPushUrl(prepared.env.repo);
    const before = refsOf(prepared.env.bare);
    const run = await runPublish(prepared, harness);
    expect(run.code, run.err).toBe(0);
    expect(harness.runner.callsOf("create")).toEqual([]);
    expect(harness.runner.pullRequests).toHaveLength(1);
    expect(refsOf(prepared.env.bare)).toBe(before);
    expect(prepared.tool.calls()).toEqual([]);
  });

  it("publish-merge-failure-report#AC-3 a re-run after a failed create opens the MR/PR once and exits 0", async () => {
    const prepared = prepareTopic();
    const harness = harnessOf(prepared, {
      createReplies: [{ status: 1, stderr: `${CREATE_ERROR}\n` }],
    });
    const first = await runPublish(prepared, harness);
    expect(first.code, first.err).toBe(1);
    expect(remoteTip(prepared.env.bare, TOPIC)).toBe(headOf(prepared.dir));
    const second = await runPublish(prepared, harness);
    expect(second.code, second.err).toBe(0);
    expect(harness.runner.callsOf("create")).toHaveLength(2);
    expect(
      harness.runner.pullRequests.filter(
        (pr) => pr.state === "OPEN" && pr.head === TOPIC && pr.base === "dev",
      ),
    ).toHaveLength(1);
    expect(prepared.tool.calls()).toEqual([]);
  });

  it("publish-merge-failure-report#AC-4 a re-run with a diverged remote topic branch fails without force and leaves the remote unchanged", async () => {
    const prepared = prepareTopic();
    gitSync(
      prepared.dir,
      "push",
      "-q",
      "origin",
      `refs/heads/${TOPIC}:refs/heads/${TOPIC}`,
    );
    pushToRemote(prepared.env.bare, TOPIC, { "elsewhere.txt": "elsewhere\n" });
    const diverged = remoteTip(prepared.env.bare, TOPIC);
    expect(diverged).not.toBe(headOf(prepared.dir));
    const harness = harnessOf(prepared, {
      pullRequests: [openPullRequest(diverged ?? "")],
    });
    const before = refsOf(prepared.env.bare);
    const run = await runPublish(prepared, harness);
    expect(run.code, run.err).not.toBe(0);
    expect(remoteTip(prepared.env.bare, TOPIC)).toBe(diverged);
    expect(refsOf(prepared.env.bare)).toBe(before);
    expect(reportLine(run.err, "failed")).toContain("git push");
    expect(harness.runner.callsOf("create")).toEqual([]);
    expect(mrChangingCalls(harness.runner)).toEqual([]);
    expect(prepared.tool.calls()).toEqual([]);
  });
});

describe("publish --confirm failure report", () => {
  it("publish-merge-failure-report#AC-1 a rejected push exits 1 and prints the finished steps, the failed push with the git error and the remaining commands", async () => {
    const prepared = prepareTopic();
    rejectPushes(prepared.env.bare);
    const harness = harnessOf(prepared);
    const before = refsOf(prepared.env.bare);
    const run = await runPublish(prepared, harness);
    expect(run.code, run.err).toBe(1);
    expect(reportLine(run.err, "finished")).toBeDefined();
    expect(reportLine(run.err, "failed")).toContain(TOPIC_PUSH);
    expect(run.err).toMatch(/rejected/);
    expect(reportLine(run.err, "remaining")).toContain("pr create");
    expect(refsOf(prepared.env.bare)).toBe(before);
    expect(harness.runner.callsOf("create")).toEqual([]);
  });

  it("publish-merge-failure-report#AC-1 a failed create exits 1 and prints the finished push, the failed create with the pr_tool error and the remaining commands", async () => {
    const prepared = prepareTopic();
    const harness = harnessOf(prepared, {
      createReplies: [{ status: 1, stderr: `${CREATE_ERROR}\n` }],
    });
    const run = await runPublish(prepared, harness);
    expect(run.code, run.err).toBe(1);
    expect(reportLine(run.err, "finished")).toContain(TOPIC_PUSH);
    expect(reportLine(run.err, "failed")).toContain("pr create");
    expect(run.err).toContain(CREATE_ERROR);
    expect(reportLine(run.err, "remaining")).toContain("pr create");
  });

  it("publish-merge-failure-report#AC-1 a failed second create of a release prints the URL of the MR/PR that exists", async () => {
    const prepared = prepareRelease();
    const harness = harnessOf(prepared, {
      createReplies: [null, { status: 1, stderr: `${CREATE_ERROR}\n` }],
    });
    const run = await runPublish(prepared, harness);
    expect(run.code, run.err).toBe(1);
    expect(harness.runner.callsOf("create")).toHaveLength(2);
    expect(reportLine(run.err, "MR/PR")).toContain(PR_URL);
    expect(reportLine(run.err, "failed")).toContain("pr create");
    expect(run.err).toContain(CREATE_ERROR);
    expect(reportLine(run.err, "remaining")).toContain("--base dev");
    expect(prepared.tool.calls()).toEqual([]);
  });

  it("publish-merge-failure-report#AC-2 after a failed create the runner saw one create call, no other flags and no close, edit or rebase call, and no force push", async () => {
    const prepared = prepareTopic();
    const harness = harnessOf(prepared, {
      createReplies: [{ status: 1, stderr: `${CREATE_ERROR}\n` }],
    });
    const run = await runPublish(prepared, harness);
    expect(run.code, run.err).toBe(1);
    expect(harness.runner.callsOf("create").map((call) => call.argv)).toEqual([
      [
        prepared.tool.path,
        "pr",
        "create",
        "--base",
        "dev",
        "--head",
        TOPIC,
        "--title",
        `merge(${INTENT_ID}): merge ${TOPIC} into dev`,
        "--body",
        BODY,
      ],
    ]);
    expect(mrChangingCalls(harness.runner)).toEqual([]);
    expect(harness.runner.callsOf("merge")).toEqual([]);
    expect(remoteTip(prepared.env.bare, TOPIC)).toBe(headOf(prepared.dir));
    expect(prepared.tool.calls()).toEqual([]);
  });
});
