// EN: Tests of the runner name list (stories runner-listed-lock-names AC-2, EC-1, EC-2; lock-names-source-fallback AC-1).
// RU: Тесты перечня имен тестов от средства запуска (истории runner-listed-lock-names AC-2, EC-1, EC-2; lock-names-source-fallback AC-1).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  makeTempDir,
  PACKAGE_ROOT,
} from "../../shared/test-helpers.js";
import { listTestNames, parseVitestList } from "./list-tests.js";
import { makeProfile } from "./test-helpers.js";
import type { ProfileConfig } from "./types.js";

afterEach(cleanupTempDirs);

const FAKE_LIST = join(
  PACKAGE_ROOT,
  "testdata",
  "lock-test-names",
  "fake-list.mjs",
);
const ROOT = "/work/repo";

function listing(
  entries: readonly { name: string; file: string; projectName?: string }[],
): string {
  return JSON.stringify(entries);
}

describe("parseVitestList", () => {
  it("groups names by repository-relative POSIX path for absolute and relative files", () => {
    const parsed = parseVitestList(
      listing([
        { name: "b > two", file: `${ROOT}/src/a.test.ts` },
        { name: "a > one", file: "src/a.test.ts", projectName: "unit" },
        { name: "solo", file: `${ROOT}/src/deep/b.test.ts` },
      ]),
      ROOT,
    );
    expect([...parsed.keys()].sort()).toEqual([
      "src/a.test.ts",
      "src/deep/b.test.ts",
    ]);
    expect(parsed.get("src/a.test.ts")).toEqual(["a > one", "b > two"]);
    expect(parsed.get("src/deep/b.test.ts")).toEqual(["solo"]);
  });

  it("drops files outside the root", () => {
    const parsed = parseVitestList(
      listing([
        { name: "inside", file: `${ROOT}/a.test.ts` },
        { name: "absolute outside", file: "/elsewhere/b.test.ts" },
        { name: "relative outside", file: "../outside.test.ts" },
        { name: "sibling prefix", file: `${ROOT}-other/c.test.ts` },
      ]),
      ROOT,
    );
    expect([...parsed.keys()]).toEqual(["a.test.ts"]);
    expect(parsed.get("a.test.ts")).toEqual(["inside"]);
  });

  it("deduplicates repeated names", () => {
    const parsed = parseVitestList(
      listing([
        { name: "same", file: `${ROOT}/a.test.ts` },
        { name: "other", file: `${ROOT}/a.test.ts` },
        { name: "same", file: `${ROOT}/a.test.ts` },
      ]),
      ROOT,
    );
    expect(parsed.get("a.test.ts")).toEqual(["other", "same"]);
  });

  it("throws on invalid JSON and on a wrong shape", () => {
    const valid = parseVitestList(
      listing([{ name: "ok", file: `${ROOT}/a.test.ts` }]),
      ROOT,
    );
    expect(valid.get("a.test.ts")).toEqual(["ok"]);
    expect(() => parseVitestList("not json", ROOT)).toThrow(/json|JSON/);
    expect(() => parseVitestList('{"name":"x"}', ROOT)).toThrow(/array|list/i);
    expect(() => parseVitestList('[{"file":"a.test.ts"}]', ROOT)).toThrow(
      /name/,
    );
    expect(() => parseVitestList('[{"name":"x"}]', ROOT)).toThrow(/file/);
  });
});

interface Setup {
  readonly cwd: string;
  readonly calls: string;
  readonly profile: ProfileConfig;
}

function setup(
  mode: string,
  entries: (
    cwd: string,
  ) => readonly { name: string; file: string }[] = () => [],
  overrides: Partial<ProfileConfig> = {},
): Setup {
  const cwd = makeTempDir("aidlc-list-");
  const aux = makeTempDir("aidlc-list-aux-");
  const calls = join(aux, "calls.log");
  const source = join(aux, "list.json");
  writeFileSync(source, listing(entries(cwd)));
  const base = makeProfile();
  const profile = makeProfile({
    commands: {
      ...base.commands,
      list: [
        process.execPath,
        FAKE_LIST,
        "{out}",
        mode,
        calls,
        source,
        "tag with space;and $HOME",
      ],
    },
    ...overrides,
  });
  return { cwd, calls, profile };
}

function callLines(path: string): string[][] {
  return existsSync(path)
    ? readFileSync(path, "utf8")
        .split("\n")
        .filter((line) => line !== "")
        .map((line) => JSON.parse(line) as string[])
    : [];
}

describe("listTestNames", () => {
  it("runs the list command once as an argument array and returns the names per file", async () => {
    const { cwd, calls, profile } = setup("ok", (root) => [
      { name: "g > t", file: join(root, "a.test.ts") },
      { name: "adds 1", file: join(root, "a.test.ts") },
    ]);
    const outcome = await listTestNames({ cwd, profile, timeoutMs: 10_000 });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) {
      throw new Error(outcome.reason);
    }
    expect(outcome.files.get("a.test.ts")).toEqual(["adds 1", "g > t"]);
    const runs = callLines(calls);
    expect(runs).toHaveLength(1);
    const argv = runs[0] ?? [];
    expect(argv[0]).not.toBe("{out}");
    expect(argv[0]).toMatch(/^\//);
    expect(argv[1]).toBe("ok");
    expect(argv.at(-1)).toBe("tag with space;and $HOME");
  });

  it("stops a command that exceeds the timeout and reports it", async () => {
    const { cwd, profile } = setup("slow");
    const started = Date.now();
    const outcome = await listTestNames({ cwd, profile, timeoutMs: 300 });
    expect(Date.now() - started).toBeLessThan(3500);
    expect(outcome.ok).toBe(false);
    if (outcome.ok) {
      throw new Error("expected a timeout");
    }
    expect(outcome.reason).toMatch(/time/i);
  });

  it("reports a null list command and names commands.list", async () => {
    const base = makeProfile();
    const profile = makeProfile({
      commands: { ...base.commands, list: null },
    });
    const outcome = await listTestNames({
      cwd: makeTempDir("aidlc-list-"),
      profile,
    });
    expect(outcome.ok).toBe(false);
    if (outcome.ok) {
      throw new Error("expected a failure");
    }
    expect(outcome.reason).toContain("commands.list");
  });

  it("reports an absent list command key the same way as null", async () => {
    const outcome = await listTestNames({
      cwd: makeTempDir("aidlc-list-"),
      profile: makeProfile(),
    });
    expect(outcome.ok).toBe(false);
    if (outcome.ok) {
      throw new Error("expected a failure");
    }
    expect(outcome.reason).toContain("commands.list");
  });

  it("reports a non-zero exit, missing output and invalid output without throwing", async () => {
    for (const mode of ["fail", "nofile", "garbage"]) {
      const { cwd, calls, profile } = setup(mode);
      const outcome = await listTestNames({ cwd, profile, timeoutMs: 10_000 });
      expect(outcome.ok, mode).toBe(false);
      if (outcome.ok) {
        throw new Error(`expected a failure for ${mode}`);
      }
      expect(outcome.reason.length, mode).toBeGreaterThan(0);
      expect(callLines(calls), mode).toHaveLength(1);
    }
  });

  it("reports a command that cannot start without throwing", async () => {
    const base = makeProfile();
    const profile = makeProfile({
      commands: {
        ...base.commands,
        list: ["/nonexistent/list-binary", "{out}"],
      },
    });
    const outcome = await listTestNames({
      cwd: makeTempDir("aidlc-list-"),
      profile,
      timeoutMs: 5000,
    });
    expect(outcome.ok).toBe(false);
    if (outcome.ok) {
      throw new Error("expected a failure");
    }
    expect(outcome.reason.length).toBeGreaterThan(0);
  });

  it("does not run the command when the report format is not vitest-json", async () => {
    const { cwd, calls, profile } = setup("ok", () => [], {
      report_format: "go-test-json",
    });
    const outcome = await listTestNames({ cwd, profile, timeoutMs: 10_000 });
    expect(outcome.ok).toBe(false);
    if (outcome.ok) {
      throw new Error("expected a failure");
    }
    expect(outcome.reason).toMatch(/go-test-json|vitest-json|format/);
    expect(callLines(calls)).toHaveLength(0);
  });

  it("drops listed files outside the working directory", async () => {
    const { cwd, profile } = setup("ok", (root) => [
      { name: "inside", file: join(root, "a.test.ts") },
      { name: "outside", file: "/elsewhere/x.test.ts" },
    ]);
    const outcome = await listTestNames({ cwd, profile, timeoutMs: 10_000 });
    if (!outcome.ok) {
      throw new Error(outcome.reason);
    }
    expect([...outcome.files.keys()]).toEqual(["a.test.ts"]);
  });
});

// EN: Profile whose list command is an inline node script, the output path argument is ignored.
// RU: Профиль, где команда перечня является встроенным скриптом node, аргумент пути вывода игнорируется.
function inlineListProfile(script: string): ProfileConfig {
  const base = makeProfile();
  return makeProfile({
    commands: {
      ...base.commands,
      list: [process.execPath, "-e", script, "{out}"],
    },
  });
}

describe("listTestNames fallback reason with the command output", () => {
  it("includes the output tail of a command that exits non-zero", async () => {
    const { cwd, profile } = setup("fail");
    const outcome = await listTestNames({ cwd, profile, timeoutMs: 10_000 });
    expect(outcome.ok).toBe(false);
    if (outcome.ok) {
      throw new Error("expected a failure");
    }
    expect(outcome.reason).toContain("list failed");
  });

  it("includes the output tail of a command that writes no output file", async () => {
    const { cwd } = setup("nofile");
    const profile = inlineListProfile(
      'process.stderr.write("collect-marker-7f3a\\n")',
    );
    const outcome = await listTestNames({ cwd, profile, timeoutMs: 10_000 });
    expect(outcome.ok).toBe(false);
    if (outcome.ok) {
      throw new Error("expected a failure");
    }
    expect(outcome.reason).toContain("collect-marker-7f3a");
  });

  it("includes the output tail of a command killed by a signal", async () => {
    const { cwd } = setup("nofile");
    const profile = inlineListProfile(
      'process.stderr.write("kill-marker-2b9c\\n"); process.kill(process.pid, "SIGKILL")',
    );
    const outcome = await listTestNames({ cwd, profile, timeoutMs: 10_000 });
    expect(outcome.ok).toBe(false);
    if (outcome.ok) {
      throw new Error("expected a failure");
    }
    expect(outcome.reason).toContain("kill-marker-2b9c");
  });
});
