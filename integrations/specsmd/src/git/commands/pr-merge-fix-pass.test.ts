// EN: Repro test of finding f-002a8c2c0d41 (story publish-merge-failure-report, AC-1): when `aidlc-git pr merge --confirm`
// EN: found the one open MR/PR and a later read of `pr_tool` fails, the stop report names the URL of that MR/PR.
// RU: Тест воспроизведения находки f-002a8c2c0d41 (история publish-merge-failure-report, AC-1): если
// RU: `aidlc-git pr merge --confirm` нашел единственный открытый MR/PR, а последующее чтение через `pr_tool` падает, отчет
// RU: об остановке называет URL этого MR/PR.
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import {
  PR_NUMBER,
  PR_URL,
  harnessFor,
  makeMergeEnv,
  reportLine,
  runPrMerge,
  withSeams,
  type PrRunner,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const AUTH_ERROR = "HTTP 401: Bad credentials (https://api.github.com/graphql)";

// EN: Wraps `inner` so that every `pr checks` call exits 4 with an authentication error and empty stdout.
// RU: Оборачивает `inner` так, что каждый вызов `pr checks` завершается с кодом 4, ошибкой авторизации и пустым stdout.
function failingChecks(inner: PrRunner): PrRunner {
  return (argv, options) => {
    if (argv[1] === "pr" && argv[2] === "checks") {
      return Promise.resolve({
        argv: [...argv],
        status: 4,
        signal: null,
        stdout: "",
        stderr: `${AUTH_ERROR}\n`,
        stdoutBytes: Buffer.from(""),
        durationMs: 0,
      });
    }
    return inner(argv, options);
  };
}

// EN: The report line that itself starts with `MR/PR:`; the `finished:` line may also mention the MR/PR condition, so it
// EN: does not count.
// RU: Строка отчета, которая сама начинается с `MR/PR:`; строка `finished:` тоже может упоминать условие MR/PR, поэтому
// RU: она не учитывается.
function mrPrLine(err: string): string | undefined {
  return err.split("\n").find((line) => line.trim().startsWith("MR/PR:"));
}

describe("pr merge --confirm read failure report", () => {
  it("f-002a8c2c0d41 publish-merge-failure-report#AC-1 a failed pr checks read after the list call found #7 exits 1 and the report names the URL of #7", async () => {
    // EN: Arrange: one open MR/PR #7 whose head is the topic tip; the checks read fails with HTTP 401.
    // RU: Подготовка: один открытый MR/PR #7 с вершиной topic; чтение проверок падает с HTTP 401.
    const merge = await makeMergeEnv();
    const harness = harnessFor(merge);
    const deps = withSeams(harness.deps, {
      prRunner: failingChecks(harness.runner.run),
    });

    // EN: Act.
    // RU: Действие.
    const run = await runPrMerge(merge.env.repo, deps, { confirm: true });

    // EN: Assert: exit 1, the failed read is named and the report carries the URL of the MR/PR found by the list call.
    // RU: Проверка: код 1, упавшее чтение названо, а отчет содержит URL MR/PR, найденного вызовом списка.
    expect(run.code, run.err).toBe(1);
    expect(reportLine(run.err, "failed")).toContain(
      `pr checks ${String(PR_NUMBER)}`,
    );
    expect(run.err).toContain("HTTP 401");
    expect(mrPrLine(run.err)).toContain(PR_URL);
    expect(harness.runner.callsOf("merge")).toEqual([]);
  });
});
