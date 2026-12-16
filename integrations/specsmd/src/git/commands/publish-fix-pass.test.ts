// EN: Repro test of finding f-99349ae0ef29 (story publish-merge-failure-report, AC-1): a re-run of
// EN: `aidlc-git publish --confirm` that stops at the push of a diverged remote topic branch names the URL of the MR/PR
// EN: that is already open from the topic branch to the target. Git runs for real against a bare remote; the `pr_tool`
// EN: is the in-memory runner.
// RU: Тест воспроизведения находки f-99349ae0ef29 (история publish-merge-failure-report, AC-1): повторный запуск
// RU: `aidlc-git publish --confirm`, остановленный на отправке разошедшейся ветки topic на remote, называет URL MR/PR,
// RU: уже открытого из ветки topic в целевую ветку. Git выполняется по-настоящему с bare-remote; `pr_tool` -
// RU: исполнитель в памяти.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, gitSync } from "../../shared/test-helpers.js";
import {
  DEVELOPER_ENV,
  INTENT_ID,
  MERGE_REQUEST_PATH,
  PR_URL,
  TOPIC,
  completeTopic,
  headOf,
  makeDeliveryEnv,
  makeFakePrTool,
  mergeHarness,
  mergeRequestText,
  mrChangingCalls,
  openPullRequest,
  pushToRemote,
  refsOf,
  reportLine,
  runGitCli,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const BODY = "## Summary\n\nPrepared text.\n\n## Breaking changes\n\nNone.\n";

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

// EN: The report line that itself starts with `MR/PR:`; a `finished:` line that mentions an MR/PR does not count.
// RU: Строка отчета, которая сама начинается с `MR/PR:`; строка `finished:`, упоминающая MR/PR, не учитывается.
function mrPrLine(err: string): string | undefined {
  return err.split("\n").find((line) => line.trim().startsWith("MR/PR:"));
}

describe("publish --confirm failure report with an open MR/PR", () => {
  it("f-99349ae0ef29 publish-merge-failure-report#AC-1 a re-run stopped at the push of a diverged topic branch prints the URL of the open MR/PR", async () => {
    // EN: Arrange: a complete topic branch with its prepared MR/PR file, pushed once; the remote branch then diverges
    // EN: and MR/PR #7 from the topic to dev is open at the remote tip.
    // RU: Подготовка: завершенная ветка topic с подготовленным файлом MR/PR, однажды отправленная; затем ветка на
    // RU: remote расходится, и MR/PR #7 из topic в dev открыт на вершине remote.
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
    gitSync(
      env.topicDir,
      "push",
      "-q",
      "origin",
      `refs/heads/${TOPIC}:refs/heads/${TOPIC}`,
    );
    pushToRemote(env.bare, TOPIC, { "elsewhere.txt": "elsewhere\n" });
    const diverged = remoteTip(env.bare, TOPIC);
    expect(diverged).toBeDefined();
    expect(diverged).not.toBe(headOf(env.topicDir));
    const harness = mergeHarness(env.deps, {
      program: tool.path,
      bare: env.bare,
      pullRequests: [openPullRequest(diverged ?? "")],
    });
    const before = refsOf(env.bare);

    // EN: Act.
    // RU: Действие.
    const run = await runGitCli(
      env.repo,
      ["publish", "--intent", INTENT_ID, "--confirm"],
      DEVELOPER_ENV,
      harness.deps,
    );

    // EN: Assert: the run stops at the push, leaves the remote and the MR/PR unchanged, and the report names the open
    // EN: MR/PR instead of `none`.
    // RU: Проверка: запуск останавливается на отправке, не меняет remote и MR/PR, а отчет называет открытый MR/PR
    // RU: вместо `none`.
    expect(run.code, run.err).not.toBe(0);
    expect(reportLine(run.err, "failed")).toContain("git push");
    expect(refsOf(env.bare)).toBe(before);
    expect(harness.runner.callsOf("create")).toEqual([]);
    expect(mrChangingCalls(harness.runner)).toEqual([]);
    expect(mrPrLine(run.err)).toContain(PR_URL);
  });
});
