import process from "node:process";
import { exec } from "../../../dist/shared/exec.js";
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  mkdirSync,
  existsSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  goReport,
  coverProfileLcov,
  validateVitest,
  recomputeReportCounters,
} from "./mixed-test-helpers.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../..");
const pkg = join(root, "integrations/specsmd");
const [mode, ...argv] = process.argv.slice(2);
function option(name) {
  const i = argv.indexOf(name);
  return i < 0 ? undefined : argv[i + 1];
}
const out =
  option("--out") ??
  (mode === "coverage" && option("--dir")
    ? join(resolve(option("--dir")), "tests.json")
    : undefined);
if (mode === "coverage" && option("--dir"))
  mkdirSync(resolve(option("--dir")), { recursive: true });
if (!out || !["list", "test", "selected", "coverage"].includes(mode))
  throw new Error("usage: MODE --out FILE [--dir DIR] [--regex REGEX]");
if (mode === "selected" && !option("--regex"))
  throw new Error("selected requires --regex");
const work = mkdtempSync(join(tmpdir(), "mixed-tests-"));
let failed = false;
const started = Date.now();
const { resolveCommandTimeout } =
  await import("../../../dist/gate/tests/command-timeout.js");
const effectiveTimeout = await resolveCommandTimeout({
  root,
  boltFile: join(
    root,
    "memory-bank/bolts/commit-scans-secrets-6d7e2dab/bolt.md",
  ),
  env: process.env,
});
const deadline = started + Math.floor(effectiveTimeout * 0.8);
async function run(command, args, cwd = root) {
  const remaining = deadline - Date.now();
  if (remaining <= 0)
    throw new Error("mixed test command budget exhausted before child launch");
  const result = await exec([command, ...args], {
    cwd,
    timeoutMs: remaining,
    maxBufferBytes: 128 * 1024 * 1024,
  });
  if (result.status !== 0) failed = true;
  if (result.stderr) process.stderr.write(result.stderr);
  return result;
}
function declarationMap() {
  const files = new Map();
  const directory = join(root, "internal/research/guard");
  for (const file of readdirSync(directory).filter((file) =>
    file.endsWith("_test.go"),
  )) {
    const source = readFileSync(join(directory, file), "utf8");
    for (const match of source.matchAll(
      /^func\s+(Test\w+)\s*\(\s*\w+\s+\*testing\.T\s*\)/gm,
    )) {
      if (files.has(match[1]))
        throw new Error(`duplicate Go declaration: ${match[1]}`);
      files.set(match[1], `internal/research/guard/${file}`);
    }
  }
  return files;
}
async function execute() {
  const files = declarationMap();
  const vitest = join(root, "node_modules/vitest/vitest.mjs");
  const tsOut = join(work, "vitest.json");
  const goList = await run("go", [
    "test",
    "-list",
    "^Test",
    "./internal/research/guard",
  ]);
  writeFileSync(`${out}.go-list.txt`, goList.stdout);
  writeFileSync(`${out}.go-list.stderr.txt`, goList.stderr);
  if (goList.status !== 0) throw new Error("Go listing failed");
  const expected = goList.stdout
    .split("\n")
    .filter((name) => /^Test\w+$/.test(name));
  if (!expected.length) throw new Error("Go listing has no tests");
  for (const name of expected)
    if (!files.has(name))
      throw new Error(`listed Go test missing source mapping: ${name}`);
  if (mode === "list") {
    const ts = await run(
      process.execPath,
      [vitest, "list", `--json=${tsOut}`],
      pkg,
    );
    if (ts.status !== 0) throw new Error("test listing failed");
    const entries = JSON.parse(readFileSync(tsOut, "utf8"));
    if (
      !Array.isArray(entries) ||
      !entries.length ||
      entries.some(
        (entry) =>
          typeof entry.name !== "string" || typeof entry.file !== "string",
      )
    )
      throw new Error("invalid or empty Vitest list");
    for (const name of expected) {
      const file = files.get(name);
      if (!file)
        throw new Error(`listed Go test missing source mapping: ${name}`);
      entries.push({ name, file: join(root, file) });
    }
    writeFileSync(out, JSON.stringify(entries));
    return;
  }
  if (!existsSync(join(pkg, "dist/hook/git-hook.js")))
    throw new Error(
      "build prerequisite missing: npm run build -w integrations/specsmd",
    );
  const { loadExecutionLimits } =
    await import("../../../dist/run/scheduler/limits.js");
  const { limits } = await loadExecutionLimits(root);
  const workers =
    argv.find((arg) => arg.startsWith("--maxWorkers=")) ??
    `--maxWorkers=${option("--maxWorkers") ?? limits.tests.max_workers}`;
  const args = [
    vitest,
    "run",
    workers,
    "--reporter=json",
    `--outputFile=${tsOut}`,
  ];
  if (mode === "selected") args.push("--testNamePattern", option("--regex"));
  const coverageDir =
    mode === "coverage"
      ? resolve(
          option("--dir") ??
            (() => {
              throw new Error("coverage requires --dir");
            })(),
        )
      : undefined;
  if (coverageDir)
    args.push(
      "--coverage",
      `--coverage.reportsDirectory=${join(work, "ts-coverage")}`,
    );
  const ts = await run(process.execPath, args, pkg);
  if (existsSync(tsOut))
    writeFileSync(`${out}.vitest.json`, readFileSync(tsOut));
  writeFileSync(`${out}.vitest.stderr.txt`, ts.stderr);
  const goArgs = ["test", "-json", "-race", "-count=1"];
  const profile = join(work, "go.cover");
  if (coverageDir) goArgs.push("-covermode=atomic", `-coverprofile=${profile}`);
  goArgs.push("./internal/research/guard");
  const go = await run("go", goArgs);
  writeFileSync(`${out}.go.jsonl`, go.stdout);
  writeFileSync(`${out}.go.stderr.txt`, go.stderr);
  if (!existsSync(tsOut))
    throw new Error(`Vitest wrote no report (exit ${ts.status})`);
  const report = JSON.parse(readFileSync(tsOut, "utf8"));
  if (validateVitest(report)) failed = true;
  for (const suite of report.testResults) {
    if (suite.name && !suite.name.startsWith("/"))
      suite.name = join(pkg, suite.name);
  }
  report.testResults.push(
    ...goReport(
      go.stdout,
      files,
      mode === "selected" ? new RegExp(option("--regex")) : undefined,
      expected,
    ),
  );
  if (
    go.status !== 0 &&
    !report.testResults.some(
      (suite) => suite.name === "internal/research/guard",
    )
  )
    report.testResults.push({
      name: "internal/research/guard",
      status: "failed",
      message: go.stderr || `Go exited ${go.status}`,
      assertionResults: [],
    });
  recomputeReportCounters(report, failed);
  writeFileSync(out, JSON.stringify(report));
  if (coverageDir) {
    mkdirSync(coverageDir, { recursive: true });
    const moduleName = /^module\s+(\S+)/m.exec(
      readFileSync(join(root, "go.mod"), "utf8"),
    )?.[1];
    if (!moduleName) throw new Error("missing Go module name");
    const tsLcov = readFileSync(
      join(work, "ts-coverage/lcov.info"),
      "utf8",
    ).replace(
      /^SF:(?!\/)(.*)$/gm,
      (_, file) => `SF:integrations/specsmd/${file}`,
    );
    if (!/^SF:/m.test(tsLcov))
      throw new Error("TypeScript lcov contains no sources");
    const goLcov = coverProfileLcov(readFileSync(profile, "utf8"), moduleName);
    for (const match of goLcov.matchAll(/^SF:(.*)$/gm)) {
      if (!existsSync(join(root, match[1])))
        throw new Error(`coverage source missing: ${match[1]}`);
    }
    writeFileSync(join(coverageDir, "lcov.info"), tsLcov + goLcov);
    writeFileSync(join(coverageDir, "go.cover"), readFileSync(profile));
  }
}
try {
  await execute();
  process.exitCode = failed ? 1 : 0;
} finally {
  rmSync(work, { recursive: true, force: true });
}
