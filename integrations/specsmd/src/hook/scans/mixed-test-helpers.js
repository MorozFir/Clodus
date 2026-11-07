import { posix } from "node:path";

// EN: Converts actual Go terminal events, keeping dynamic names and package failures.
// RU: Преобразует реальные конечные события Go, сохраняя динамические имена и сбои пакета.
export function goReport(text, files, regex, expected = []) {
  const events = text
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
  if (
    !events.some(
      (event) => !event.Test && ["pass", "fail", "skip"].includes(event.Action),
    )
  )
    throw new Error("Go report has no package terminal outcome");
  const unfinished = new Set();
  for (const event of events) {
    if (typeof event.Action !== "string") throw new Error("invalid Go event");
    if (event.Action === "run" && event.Test) unfinished.add(event.Test);
    if (["pass", "fail", "skip"].includes(event.Action) && event.Test)
      unfinished.delete(event.Test);
  }
  if (unfinished.size)
    throw new Error(
      `Go tests missing terminal outcome: ${[...unfinished].join(", ")}`,
    );
  const tests = new Map();
  const output = new Map();
  const suites = new Map();
  for (const event of events) {
    if (event.Output) {
      const key = event.Test ?? "<package>";
      output.set(key, (output.get(key) ?? "") + event.Output);
    }
    if (event.Test && ["pass", "fail", "skip"].includes(event.Action)) {
      const file = files.get(event.Test.split("/")[0]);
      if (!file)
        throw new Error(`Go test has no declaration mapping: ${event.Test}`);
      tests.set(event.Test, {
        file,
        status: { pass: "passed", fail: "failed", skip: "skipped" }[
          event.Action
        ],
      });
    }
    if (!event.Test && event.Action === "fail") {
      suites.set("internal/research/guard", {
        name: "internal/research/guard",
        status: "failed",
        message: output.get("<package>") || "Go package failed",
        assertionResults: [],
      });
    }
  }
  const missing = expected.filter((name) => !tests.has(name));
  if (missing.length) {
    const failure = suites.get("internal/research/guard");
    if (!failure)
      throw new Error(
        `Go expected test missing terminal outcome: ${missing.join(", ")}`,
      );
    failure.message += `\nMissing terminal outcomes: ${missing.join(", ")}`;
  }
  for (const [name, test] of tests) {
    if (regex && !regex.test(name)) continue;
    const suite = suites.get(test.file) ?? {
      name: test.file,
      status: "passed",
      message: "",
      assertionResults: [],
    };
    suite.assertionResults.push({
      ancestorTitles: [],
      title: name,
      status: test.status,
      failureMessages:
        test.status === "failed"
          ? [goFailureMessage(output.get(name) ?? "Go test failed")]
          : [],
    });
    if (test.status === "failed") suite.status = "failed";
    suites.set(test.file, suite);
  }
  if (
    [...suites.values()].some(
      (suite) =>
        suite.name !== "internal/research/guard" &&
        suite.assertionResults.some((test) => test.status === "failed"),
    )
  ) {
    const diagnostics = [
      output.get("<package>"),
      missing.length
        ? `Missing terminal outcomes: ${missing.join(", ")}`
        : undefined,
    ]
      .filter(Boolean)
      .join("\n");
    if (diagnostics)
      for (const suite of suites.values())
        for (const test of suite.assertionResults)
          if (test.status === "failed") test.failureMessages.push(diagnostics);
    suites.delete("internal/research/guard");
  }
  return [...suites.values()];
}

// EN: Expands measured basic blocks using the project line approximation; no branch counters are inferred.
// RU: Раскрывает измеренные базовые блоки по принятой в проекте аппроксимации строк; счетчики ветвей не выводятся.
export function coverProfileLcov(text, moduleName) {
  if (!/^mode: (set|count|atomic)\r?\n/.test(text))
    throw new Error("invalid Go coverprofile mode");
  const files = new Map();
  for (const line of text.trim().split("\n").slice(1)) {
    const match = /^(.*):(\d+)\.\d+,(\d+)\.\d+ (\d+) (\d+)$/.exec(line);
    if (!match) throw new Error(`invalid Go coverprofile block: ${line}`);
    const [, source, start, end, statements, count] = match;
    if (
      ![start, end, statements, count].every((value) =>
        Number.isSafeInteger(Number(value)),
      ) ||
      Number(start) < 1 ||
      Number(end) < Number(start) ||
      Number(end) - Number(start) > 1_000_000
    )
      throw new Error("invalid Go coverprofile range or count");
    const file = posix.normalize(
      source.startsWith(`${moduleName}/`)
        ? source.slice(moduleName.length + 1)
        : source,
    );
    if (!file.startsWith("internal/research/guard/") || file.includes(".."))
      throw new Error(`unexpected coverage source: ${source}`);
    const blocks = files.get(file) ?? new Map();
    for (let line = Number(start); line <= Number(end); line += 1) {
      blocks.set(line, Math.max(blocks.get(line) ?? 0, Number(count)));
    }
    files.set(file, blocks);
  }
  if (!files.size) throw new Error("Go coverprofile has no source blocks");
  return [...files]
    .map(
      ([file, blocks]) =>
        `SF:${file}\n${[...blocks]
          .sort((a, b) => a[0] - b[0])
          .map(([line, count]) => `DA:${line},${count}`)
          .join("\n")}\nend_of_record\n`,
    )
    .join("");
}

// EN: Rejects incomplete reporter shapes and returns the observed failure state.
// RU: Отклоняет неполную структуру отчета и возвращает наблюдаемое состояние сбоя.
export function validateVitest(report) {
  if (
    !report ||
    !Array.isArray(report.testResults) ||
    typeof report.success !== "boolean"
  )
    throw new Error("invalid Vitest report");
  let failed = !report.success;
  for (const suite of report.testResults) {
    if (
      typeof suite.name !== "string" ||
      !Array.isArray(suite.assertionResults) ||
      !["passed", "failed", "pending", "skipped"].includes(suite.status)
    )
      throw new Error("invalid Vitest suite");
    if (suite.status === "failed") failed = true;
    for (const assertion of suite.assertionResults) {
      if (
        typeof assertion.title !== "string" ||
        ![
          "passed",
          "failed",
          "pending",
          "skipped",
          "todo",
          "disabled",
        ].includes(assertion.status)
      )
        throw new Error("invalid Vitest assertion");
      if (assertion.status === "failed") failed = true;
    }
  }
  return failed;
}

// EN: Tags ordinary Go terminal failures for the mixed reporter, preserving panic and timeout text.
// RU: Помечает обычные конечные сбои Go для смешанного отчета, сохраняя текст паники и таймаута.
export function goFailureMessage(output) {
  if (
    /(^|\n)\s*(?:panic: |fatal error: )/.test(output) ||
    /timed out|STACK_TRACE_ERROR/.test(output)
  )
    return output;
  return `AssertionError: converted Go terminal failure\n${output}`;
}

// EN: Recomputes merged counters from observed suites and assertions, preserving command failure.
// RU: Пересчитывает смешанные счетчики по наблюдаемым наборам и проверкам, сохраняя сбой команды.
export function recomputeReportCounters(report, commandFailed = false) {
  const failed = validateVitest(report) || commandFailed;
  const assertions = report.testResults.flatMap(
    (suite) => suite.assertionResults,
  );
  report.numTotalTests = assertions.length;
  report.numPassedTests = assertions.filter(
    (test) => test.status === "passed",
  ).length;
  report.numFailedTests = assertions.filter(
    (test) => test.status === "failed",
  ).length;
  report.numPendingTests = assertions.filter((test) =>
    ["pending", "skipped", "disabled"].includes(test.status),
  ).length;
  report.numTodoTests = assertions.filter(
    (test) => test.status === "todo",
  ).length;
  report.numTotalTestSuites = report.testResults.length;
  report.numPassedTestSuites = report.testResults.filter(
    (suite) => suite.status === "passed",
  ).length;
  report.numFailedTestSuites = report.testResults.filter(
    (suite) => suite.status === "failed",
  ).length;
  report.numPendingTestSuites = report.testResults.filter((suite) =>
    ["pending", "skipped"].includes(suite.status),
  ).length;
  report.success = !failed;
  return report;
}
