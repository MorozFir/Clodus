// EN: Tests of story continue-uses-topic-suite (AC-1): when the bolt changes `suite.commands` of `memory-bank/git.yaml`,
// EN: `aidlc-git integrate --continue` and the plain `aidlc-git integrate` run the suite commands of the topic branch as
// EN: they were before the merge, never those of the bolt or of the work tree the command runs in. Temporary
// EN: repositories with real git; the suite commands are node probes that record their label.
// RU: Тесты истории continue-uses-topic-suite (AC-1): если болт меняет `suite.commands` в `memory-bank/git.yaml`,
// RU: `aidlc-git integrate --continue` и обычный `aidlc-git integrate` выполняют команды набора ветки topic в том виде,
// RU: какой был до слияния, и никогда - команды болта или рабочего дерева, в котором запущена команда. Временные
// RU: репозитории с настоящим git; команды набора - пробы node, записывающие свою метку.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, gitSync } from "../../shared/test-helpers.js";
import {
  BOLT_ID,
  INTENT_ID,
  WORK_BRANCH,
  hasBranch,
  headOf,
  makeWorkEnv,
  parentsOf,
  runGitCli,
  writeAndCommit,
  type CliRun,
  type WorkEnv,
} from "../test-helpers.js";
import {
  TERMINAL_ENV,
  makeSuiteProbe,
  suiteConfigLines,
  type SuiteProbe,
} from "../suite/test-helpers.js";

afterEach(cleanupTempDirs);

const GIT_YAML = "memory-bank/git.yaml";

interface SuiteEnv {
  readonly env: WorkEnv;
  readonly probe: SuiteProbe;
  /** EN: Tip of the topic branch before the merge. RU: Вершина ветки topic до слияния. */
  readonly preMerge: string;
  /** EN: Tip of the bolt branch after it changed the suite. RU: Вершина ветки болта после изменения набора. */
  readonly boltTip: string;
}

// EN: `git.yaml` of `dir` with the configured suite command of `from` replaced by the one of `to`.
// RU: `git.yaml` каталога `dir`, в котором настроенная команда набора `from` заменена командой `to`.
function replacedSuite(
  dir: string,
  from: readonly string[],
  to: readonly string[],
): string {
  const text = readFileSync(join(dir, GIT_YAML), "utf8");
  const line = JSON.stringify(from);
  expect(text).toContain(line);
  return text.replace(line, JSON.stringify(to));
}

// EN: The topic branch configures the probe `topic` as its suite; the bolt branch replaces it with the probe `bolt` in a
// EN: commit of its own.
// RU: Ветка topic задает пробу `topic` своим набором; ветка болта заменяет ее пробой `bolt` собственным коммитом.
function suiteChangedByBolt(): SuiteEnv {
  const probe = makeSuiteProbe();
  const topic = probe.command("topic");
  const env = makeWorkEnv({ configExtra: suiteConfigLines([topic]) });
  const boltTip = writeAndCommit(
    env.workDir,
    { [GIT_YAML]: replacedSuite(env.workDir, topic, probe.command("bolt")) },
    "chore(core): change the suite commands",
  );
  return { env, probe, preMerge: headOf(env.topicDir), boltTip };
}

function integrate(
  env: WorkEnv,
  cwd: string,
  extra: readonly string[] = [],
): Promise<CliRun> {
  return runGitCli(
    cwd,
    ["integrate", "--intent", INTENT_ID, "--bolt", BOLT_ID, ...extra],
    TERMINAL_ENV,
    env.deps,
  );
}

describe("integrate takes the suite commands of the topic branch before the merge", () => {
  it("continue-uses-topic-suite#AC-1 continue uses topic commands when the bolt changes suite.commands", async () => {
    const ctx = suiteChangedByBolt();
    gitSync(ctx.env.topicDir, "merge", "--no-ff", "--no-commit", WORK_BRANCH);
    expect(
      gitSync(ctx.env.topicDir, "rev-parse", "--verify", "MERGE_HEAD"),
    ).toBe(ctx.boltTip);

    const run = await integrate(ctx.env, ctx.env.topicDir, ["--continue"]);

    expect(ctx.probe.calls().map((call) => call.label)).toEqual(["topic"]);
    expect(run.code, run.err).toBe(0);
    const merge = headOf(ctx.env.topicDir);
    expect(parentsOf(ctx.env.topicDir, merge)).toEqual([
      ctx.preMerge,
      ctx.boltTip,
    ]);
    expect(ctx.probe.calls()[0]?.head).toBe(merge);
    expect(hasBranch(ctx.env.repo, WORK_BRANCH)).toBe(false);
  });

  it("continue-uses-topic-suite#AC-1 plain integrate uses topic commands when the bolt changes suite.commands", async () => {
    const ctx = suiteChangedByBolt();
    // EN: The command runs in the main work tree of the repository, whose checked out branch configures a third suite:
    // EN: neither that suite nor the one of the bolt may run.
    // RU: Команда запускается в основном рабочем дереве репозитория, выбранная ветка которого задает третий набор:
    // RU: не должен выполняться ни он, ни набор болта.
    writeAndCommit(
      ctx.env.repo,
      {
        [GIT_YAML]: replacedSuite(
          ctx.env.repo,
          ctx.probe.command("topic"),
          ctx.probe.command("checkout"),
        ),
      },
      "chore: change the suite of the checked out branch",
    );
    expect(headOf(ctx.env.topicDir)).toBe(ctx.preMerge);

    const run = await integrate(ctx.env, ctx.env.repo);

    expect(ctx.probe.calls().map((call) => call.label)).toEqual(["topic"]);
    expect(run.code, run.err).toBe(0);
    const merge = headOf(ctx.env.topicDir);
    expect(parentsOf(ctx.env.topicDir, merge)).toEqual([
      ctx.preMerge,
      ctx.boltTip,
    ]);
    expect(ctx.probe.calls()[0]?.head).toBe(merge);
    expect(hasBranch(ctx.env.repo, WORK_BRANCH)).toBe(false);
  });
});
