// EN: Tests of story worker-role-refusal (AC-1..AC-3): `aidlc-git publish --confirm` (intent, release, hotfix) and
// EN: `aidlc-git pr merge --confirm` are refused with exit 3 under a worker role (`AIDLC_ROLE` non-empty and not exactly
// EN: `coordinator`) before any git or `pr_tool` call and before any file write; the dry runs stay available, and the
// EN: coordinator role and an unset role are not refused.
// RU: Тесты истории worker-role-refusal (AC-1..AC-3): `aidlc-git publish --confirm` (интент, релиз, hotfix) и
// RU: `aidlc-git pr merge --confirm` отклоняются с кодом 3 под ролью рабочего (`AIDLC_ROLE` непуст и не равен в точности
// RU: `coordinator`) до любого вызова git или `pr_tool` и до любой записи файла; пробные запуски остаются доступными, а
// RU: роль координатора и незаданная роль не отклоняются.
import { lstatSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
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
  TOPIC,
  addBranchWorktree,
  assertProperty,
  commonGitDir,
  completeTopic,
  fixedClock,
  headOf,
  makeDeliveryEnv,
  makeFakePrTool,
  makeRealTempDir,
  mergeHarness,
  mergeRequestText,
  mrChangingCalls,
  openPullRequest,
  recordSuiteResult,
  refsOf,
  runGitCli,
  workTreeFiles,
  type DeliveryEnv,
  type FakePrTool,
  type MergeHarness,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const BODY = "## Summary\n\nPrepared text.\n\n## Breaking changes\n\nNone.\n";
const WORKER_ENV: NodeJS.ProcessEnv = {
  ...DEVELOPER_ENV,
  AIDLC_ROLE: "worker",
};

// EN: The four commands of the story, without `--confirm`.
// RU: Четыре команды истории без `--confirm`.
const COMMANDS = [
  { label: "publish --intent", argv: ["publish", "--intent", INTENT_ID] },
  { label: "publish --release", argv: ["publish", "--release", "1.2.0"] },
  { label: "publish --hotfix", argv: ["publish", "--hotfix", "login-fix"] },
  { label: "pr merge --intent", argv: ["pr", "merge", "--intent", INTENT_ID] },
];

interface RoleEnv {
  readonly env: DeliveryEnv;
  /** EN: Executable configured as `pr_tool`; it must never be started. RU: Исполняемый файл `pr_tool`; он не должен запускаться. */
  readonly tool: FakePrTool;
  readonly topicTip: string;
  readonly releaseDir: string;
  readonly hotfixDir: string;
  readonly pushed: boolean;
}

// EN: Writes the prepared MR/PR files of a release or hotfix branch to `main` and `dev` with the tag.
// RU: Записывает подготовленные файлы MR/PR ветки релиза или hotfix в `main` и `dev` с тегом.
function writeFlowFiles(
  dir: string,
  kind: "release" | "hotfix",
  name: string,
  tag: string,
): void {
  const source = `${kind}/${name}`;
  for (const target of ["main", "dev"]) {
    writeFiles(dir, {
      [`memory-bank/${kind === "release" ? "releases" : "hotfixes"}/${name}/to-${target}.md`]:
        mergeRequestText({
          source,
          target,
          title: `merge(${kind}-${name}): merge ${source} into ${target}`,
          body: BODY,
          tag,
        }),
    });
  }
}

// EN: A delivery fixture prepared for every command of the story: the topic branch with its MR/PR file and a passing
// EN: suite result of its tip (pushed when asked), the release `release/1.2.0` and the hotfix `hotfix/login-fix` with
// EN: their tags and MR/PR files.
// RU: Фикстура доставки, подготовленная для каждой команды истории: ветка topic с файлом MR/PR и успешным результатом
// RU: набора для ее вершины (отправленная по запросу), релиз `release/1.2.0` и hotfix `hotfix/login-fix` с тегами и
// RU: файлами MR/PR.
async function prepareAll(options: { pushed: boolean }): Promise<RoleEnv> {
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
  const releaseDir = addBranchWorktree(env, "release/1.2.0", "origin/dev", {
    VERSION: "1.2.0\n",
  });
  gitSync(releaseDir, "tag", "-a", "v1.2.0", "-m", "release 1.2.0");
  writeFlowFiles(releaseDir, "release", "1.2.0", "v1.2.0");
  const hotfixDir = addBranchWorktree(env, "hotfix/login-fix", "origin/main", {
    VERSION: "1.2.1\n",
  });
  gitSync(hotfixDir, "tag", "-a", "v1.2.1", "-m", "hotfix 1.2.1");
  writeFlowFiles(hotfixDir, "hotfix", "login-fix", "v1.2.1");
  if (options.pushed) {
    gitSync(
      env.topicDir,
      "push",
      "-q",
      "origin",
      `refs/heads/${TOPIC}:refs/heads/${TOPIC}`,
    );
  }
  const topicTip = headOf(env.topicDir);
  await recordSuiteResult(commonGitDir(env.repo), topicTip, "passed");
  return {
    env,
    tool,
    topicTip,
    releaseDir,
    hotfixDir,
    pushed: options.pushed,
  };
}

// EN: A harness whose runner holds the open MR/PR of the topic branch when the branch was pushed.
// RU: Обвязка, чей исполнитель хранит открытый MR/PR ветки topic, если ветка была отправлена.
function harnessOf(role: RoleEnv): MergeHarness {
  return mergeHarness(role.env.deps, {
    program: role.tool.path,
    bare: role.env.bare,
    pullRequests: role.pushed ? [openPullRequest(role.topicTip)] : [],
  });
}

// EN: Size and modification time of every file below `dir`, keyed by relative path.
// RU: Размер и время изменения каждого файла в `dir` по относительному пути.
function fileStamps(dir: string): Record<string, string> {
  const stamps: Record<string, string> = {};
  const walk = (relative: string): void => {
    for (const name of readdirSync(join(dir, relative)).sort()) {
      const path = relative === "" ? name : `${relative}/${name}`;
      const stat = lstatSync(join(dir, path));
      if (stat.isDirectory()) {
        walk(path);
      } else {
        stamps[path] = `${String(stat.size)}:${String(stat.mtimeMs)}`;
      }
    }
  };
  walk("");
  return stamps;
}

// EN: Refs of the repository and of the remote, the files of every work tree and of the common git directory.
// RU: Ссылки репозитория и remote, файлы каждого рабочего дерева и общего каталога git.
function snapshot(role: RoleEnv): Record<string, unknown> {
  return {
    repoRefs: refsOf(role.env.repo),
    bareRefs: refsOf(role.env.bare),
    main: workTreeFiles(role.env.repo),
    topic: workTreeFiles(role.env.topicDir),
    release: workTreeFiles(role.releaseDir),
    hotfix: workTreeFiles(role.hotfixDir),
    common: fileStamps(commonGitDir(role.env.repo)),
  };
}

describe("worker role refusal of publish --confirm and pr merge --confirm", () => {
  it.each(COMMANDS)(
    "worker-role-refusal#AC-1 $label --confirm under AIDLC_ROLE=worker exits 3 before any pr_tool call, git side effect or file write",
    async ({ argv }) => {
      const role = await prepareAll({ pushed: true });
      const harness = harnessOf(role);
      const before = snapshot(role);
      const run = await runGitCli(
        role.env.repo,
        [...argv, "--confirm"],
        WORKER_ENV,
        harness.deps,
      );
      expect(run.code, run.err).toBe(3);
      expect(run.err).toMatch(/worker role/i);
      expect(run.err).toContain("AIDLC_ROLE");
      expect(harness.runner.calls()).toEqual([]);
      expect(role.tool.calls()).toEqual([]);
      expect(snapshot(role)).toEqual(before);
    },
  );

  it("worker-role-refusal#AC-1 the refusal comes before any repository read: outside a git repository every command still gets the worker-role refusal", async () => {
    const outside = makeRealTempDir("aidlc-outside-");
    const harness = mergeHarness({ now: fixedClock }, { program: "gh" });
    for (const { argv } of COMMANDS) {
      const run = await runGitCli(
        outside,
        [...argv, "--confirm"],
        WORKER_ENV,
        harness.deps,
      );
      expect(run.code, `${argv.join(" ")}: ${run.err}`).toBe(3);
      expect(run.err).toMatch(/worker role/i);
      expect(run.err).toContain("AIDLC_ROLE");
    }
    expect(harness.runner.calls()).toEqual([]);
  });

  it("worker-role-refusal#AC-1 property: for any AIDLC_ROLE that is non-empty and not exactly coordinator, publish --confirm and pr merge --confirm exit 3 before any runner call", async () => {
    const role = await prepareAll({ pushed: true });
    const before = refsOf(role.env.bare);
    await assertProperty(
      fc.asyncProperty(
        fc
          .oneof(
            fc.constantFrom(
              "worker",
              "Coordinator",
              "COORDINATOR",
              "coordinator ",
              " coordinator",
              "bolt-worker",
              " ",
            ),
            fc.string({ minLength: 1, maxLength: 16 }),
          )
          .filter((value) => value !== "" && value !== "coordinator"),
        async (value) => {
          const harness = harnessOf(role);
          for (const argv of [
            ["publish", "--intent", INTENT_ID],
            ["pr", "merge", "--intent", INTENT_ID],
          ]) {
            const run = await runGitCli(
              role.env.repo,
              [...argv, "--confirm"],
              { ...DEVELOPER_ENV, AIDLC_ROLE: value },
              harness.deps,
            );
            expect(run.code, `${argv.join(" ")}: ${run.err}`).toBe(3);
            expect(run.err).toMatch(/worker role/i);
          }
          expect(harness.runner.calls()).toEqual([]);
          expect(refsOf(role.env.bare)).toBe(before);
        },
      ),
      { numRuns: 25 },
    );
    expect(role.tool.calls()).toEqual([]);
  });
});

describe("dry runs under a worker role", () => {
  it("worker-role-refusal#AC-2 the dry runs of publish for an intent, a release and a hotfix and of pr merge exit 0 under a worker role and change nothing", async () => {
    const role = await prepareAll({ pushed: true });
    const harness = harnessOf(role);
    const before = refsOf(role.env.bare);
    for (const { argv } of COMMANDS) {
      const run = await runGitCli(
        role.env.repo,
        argv,
        WORKER_ENV,
        harness.deps,
      );
      expect(run.code, `${argv.join(" ")}: ${run.err}`).toBe(0);
    }
    expect(harness.runner.callsOf("merge")).toEqual([]);
    expect(harness.runner.callsOf("create")).toEqual([]);
    expect(mrChangingCalls(harness.runner)).toEqual([]);
    expect(refsOf(role.env.bare)).toBe(before);
    expect(role.tool.calls()).toEqual([]);
  });
});

describe("roles that are not refused", () => {
  it.each([
    {
      label: "AIDLC_ROLE=coordinator",
      vars: { ...DEVELOPER_ENV, AIDLC_ROLE: "coordinator" },
    },
    {
      label: "an unset AIDLC_ROLE",
      vars: { ...DEVELOPER_ENV, AIDLC_ROLE: undefined },
    },
  ])(
    "worker-role-refusal#AC-3 with $label publish --confirm and pr merge --confirm are not refused",
    async ({ vars }) => {
      const role = await prepareAll({ pushed: false });
      const harness = harnessOf(role);
      const published = await runGitCli(
        role.env.repo,
        ["publish", "--intent", INTENT_ID, "--confirm"],
        vars,
        harness.deps,
      );
      expect(published.code, published.err).toBe(0);
      expect(gitSync(role.env.bare, "rev-parse", `refs/heads/${TOPIC}`)).toBe(
        role.topicTip,
      );
      expect(harness.runner.callsOf("create")).toHaveLength(1);
      const merged = await runGitCli(
        role.env.repo,
        ["pr", "merge", "--intent", INTENT_ID, "--confirm"],
        vars,
        harness.deps,
      );
      expect(merged.code, merged.err).toBe(0);
      expect(harness.runner.callsOf("merge")).toHaveLength(1);
      expect(role.tool.calls()).toEqual([]);
    },
  );
});
