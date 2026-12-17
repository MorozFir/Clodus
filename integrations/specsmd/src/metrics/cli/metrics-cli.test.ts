// EN: Command line contract of `aidlc-metrics`: help, exit codes, read-only runs and the plain table.
// RU: Контракт командной строки `aidlc-metrics`: справка, коды завершения, запуск только для чтения и обычная таблица.
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import {
  FX_INTENT,
  FX_LEGACY,
  FX_OTHER,
  cleanupTempDirs,
  gitSync,
  makeFixtureRepo,
  makeTempDir,
  repositoryState,
  runJson,
  runMetrics,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

// EN: Cells of a table line: split on whitespace and column bars, backticks removed.
// RU: Ячейки строки таблицы: разбиение по пробелам и вертикальным чертам, обратные кавычки удалены.
const tokensOf = (line: string): string[] =>
  line
    .replaceAll("`", "")
    .split(/[\s|]+/)
    .filter((token) => token !== "");

describe("aidlc-metrics help", () => {
  it("exits 0 and lists the commands intent, range, report and the global option json", async () => {
    const root = makeTempDir("aidlc-metrics-help-");

    const run = await runMetrics(root, ["--help"]);

    expect(run.code).toBe(0);
    for (const command of ["intent", "range", "report"]) {
      expect(run.stdout, command).toMatch(
        new RegExp(`^\\s+${command}\\s+\\S`, "m"),
      );
    }
    expect(run.stdout).toContain("--json");
  });
});

describe("aidlc-metrics exit codes", () => {
  it("exits 3 for an unknown intent or an unresolved revision and prints nothing on stdout", async () => {
    const { root, head } = makeFixtureRepo();
    const missingCommit = "0123456789abcdef0123456789abcdef01234567";
    const cases: readonly { argv: readonly string[]; named: string }[] = [
      { argv: ["intent", "fx-missing-0000ffff"], named: "fx-missing-0000ffff" },
      { argv: ["range", `${missingCommit}..${head}`], named: missingCommit },
      { argv: ["range", `${head}..no-such-branch`], named: "no-such-branch" },
    ];
    for (const { argv, named } of cases) {
      for (const json of [false, true]) {
        const label = `${argv.join(" ")} json=${String(json)}`;

        const run = await runMetrics(root, json ? [...argv, "--json"] : argv);

        expect(run.code, label).toBe(3);
        expect(run.stderr, label).toContain(named);
        expect(run.stdout, label).toBe("");
      }
    }
  });

  it("exits 2 with a usage message for a missing argument, an unknown option or a range without two dots", async () => {
    const { root, head } = makeFixtureRepo();
    const cases: readonly (readonly string[])[] = [
      ["intent"],
      ["range"],
      ["intent", FX_INTENT, "--no-such-option"],
      ["range", head],
      ["range", head, "--json"],
    ];
    for (const argv of cases) {
      const label = argv.join(" ");

      const run = await runMetrics(root, argv);

      expect(run.code, label).toBe(2);
      expect(run.stderr, label).toMatch(/usage/i);
    }
  });

  it("exits 3 naming the revision when a shallow clone misses part of the range", async () => {
    const { root, inceptionRecord } = makeFixtureRepo();
    const parent = makeTempDir("aidlc-metrics-shallow-");
    gitSync(
      parent,
      "clone",
      "-q",
      "--depth",
      "1",
      "--branch",
      "dev",
      `file://${root}`,
      "clone",
    );
    const clone = join(parent, "clone");
    const cases = [`${inceptionRecord}..HEAD`, "HEAD~3..HEAD"];
    for (const range of cases) {
      const missing = range.slice(0, range.indexOf(".."));

      const run = await runMetrics(clone, ["range", range, "--json"]);

      expect(run.code, range).toBe(3);
      expect(run.stderr, range).toContain(missing);
      expect(run.stdout, range).toBe("");
    }
  });
});

describe("aidlc-metrics read-only runs", () => {
  it("leaves git status, refs and worktrees unchanged after intent and range runs", async () => {
    const { root, inceptionRecord, head } = makeFixtureRepo({
      keepBoltBranches: true,
    });
    const runs: readonly (readonly string[])[] = [
      ["intent", FX_INTENT, "--json"],
      ["intent", FX_INTENT],
      ["range", `${inceptionRecord}..${head}`, "--json"],
      ["range", `${inceptionRecord}..${head}`],
    ];
    for (const argv of runs) {
      const label = argv.join(" ");
      const before = repositoryState(root);

      const run = await runMetrics(root, argv);

      expect(run.code, `${label}: ${run.stderr}`).toBe(0);
      expect(repositoryState(root), label).toEqual(before);
    }
  });
});

describe("aidlc-metrics plain output", () => {
  it("prints one table row per metric with the values of the JSON output", async () => {
    const { root } = makeFixtureRepo();
    const set = await runJson(root, ["intent", FX_INTENT]);

    const run = await runMetrics(root, ["intent", FX_INTENT]);

    expect(run.code, run.stderr).toBe(0);
    const lines = run.stdout.split("\n");
    const header = lines.find((line) => {
      const words = tokensOf(line.toLowerCase());
      return ["name", "value", "unit", "status", "reason"].every((word) =>
        words.includes(word),
      );
    });
    expect(header, "table header").toBeDefined();
    expect(set.metrics.length).toBeGreaterThan(0);
    for (const metric of set.metrics) {
      const rows = lines.filter((line) => tokensOf(line).includes(metric.name));
      expect(rows, metric.name).toHaveLength(1);
      const row = rows[0] ?? "";
      const tokens = tokensOf(row);
      expect(tokens, metric.name).toContain(metric.status);
      if (metric.unit !== "") {
        expect(row, metric.name).toContain(metric.unit);
      }
      if (typeof metric.value === "number") {
        expect(tokens, metric.name).toContain(String(metric.value));
      }
      if (metric.reason !== null) {
        expect(row, metric.name).toContain(metric.reason);
      }
    }
  });
});

describe("aidlc-metrics shallow history", () => {
  it("exits 3 naming the shallow clone for an intent run and prints nothing on stdout", async () => {
    // EN: Every revision resolves in a depth 1 clone, but the history behind HEAD is missing.
    // RU: В клоне глубины 1 каждая ревизия разрешается, но история за HEAD отсутствует.
    const { root } = makeFixtureRepo();
    const parent = makeTempDir("aidlc-metrics-shallow-intent-");
    gitSync(
      parent,
      "clone",
      "-q",
      "--depth",
      "1",
      "--branch",
      "dev",
      `file://${root}`,
      "clone",
    );
    const clone = join(parent, "clone");
    for (const json of [false, true]) {
      const argv = ["intent", FX_INTENT, ...(json ? ["--json"] : [])];
      const label = argv.join(" ");

      const run = await runMetrics(clone, argv);

      expect(run.code, label).toBe(3);
      expect(run.stderr, label).toMatch(/shallow/i);
      expect(run.stderr, label).toContain("HEAD");
      expect(run.stdout, label).toBe("");
    }
  });
});

describe("aidlc-metrics read-only runs property", () => {
  it("property: any intent or range run, successful or refused, leaves git status, refs and worktrees unchanged", async () => {
    const { root, inceptionRecord, betaRecord, head } = makeFixtureRepo({
      keepBoltBranches: true,
    });
    // EN: Known and unknown intents with an optional ref, and ranges of resolvable and unresolvable revisions.
    // RU: Известные и неизвестные интенты с необязательным ref и диапазоны разрешимых и неразрешимых ревизий.
    const intentArgs = fc
      .tuple(
        fc.constantFrom(FX_INTENT, FX_LEGACY, FX_OTHER, "fx-missing-0000ffff"),
        fc.option(fc.constantFrom(betaRecord, head, "no-such-branch"), {
          nil: undefined,
        }),
      )
      .map(([id, ref]) => [
        "intent",
        id,
        ...(ref === undefined ? [] : ["--ref", ref]),
      ]);
    const rangeArgs = fc
      .tuple(
        fc.constantFrom(
          inceptionRecord,
          betaRecord,
          "HEAD~2",
          "no-such-branch",
        ),
        fc.constantFrom(head, "HEAD", "no-such-branch"),
      )
      .map(([from, to]) => ["range", `${from}..${to}`]);

    await fc.assert(
      fc.asyncProperty(
        fc.oneof(intentArgs, rangeArgs),
        fc.boolean(),
        async (args, json) => {
          const argv = json ? [...args, "--json"] : args;
          const before = repositoryState(root);

          const run = await runMetrics(root, argv);

          expect([0, 3], `${argv.join(" ")}: ${run.stderr}`).toContain(
            run.code,
          );
          expect(repositoryState(root), argv.join(" ")).toEqual(before);
        },
      ),
      { numRuns: 20, includeErrorInReport: true },
    );
  });
});
