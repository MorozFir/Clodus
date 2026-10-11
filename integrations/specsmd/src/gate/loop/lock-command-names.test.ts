// EN: Tests of `aidlc-gate lock` with the runner name list and of old locks read by green, complete-check and conflict
// EN: (stories lock-names-source-fallback AC-1, AC-4; runner-listed-lock-names AC-2).
// RU: Тесты `aidlc-gate lock` со списком имен от средства запуска и старых блокировок, читаемых green, complete-check и conflict
// RU: (истории lock-names-source-fallback AC-1, AC-4; runner-listed-lock-names AC-2).
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { parse, stringify } from "yaml";
import {
  cleanupTempDirs,
  makeTempDir,
  PACKAGE_ROOT,
} from "../../shared/test-helpers.js";
import {
  BOLT,
  failing,
  passing,
  Project,
  T_ONE,
  T_TWO,
  TEST_FILE,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const V = `memory-bank/bolts/${BOLT}/verification`;
const LOCK = `${V}/test-lock.json`;
const FAKE_LIST = join(
  PACKAGE_ROOT,
  "testdata",
  "lock-test-names",
  "fake-list.mjs",
);
const RED_OK = [
  failing("splits by heading", "AssertionError: expected 1 to be 2"),
  failing("joins parts", "NotImplementedError: joins"),
];

interface FakeList {
  readonly command: string[];
  readonly calls: string;
}

// EN: A list command backed by the fixture script that reports `names` for the test file of the project.
// RU: Команда перечня на основе сценария фикстуры, сообщающая `names` для файла тестов проекта.
function fakeList(
  project: Project,
  mode: string,
  names: readonly string[],
): FakeList {
  const aux = makeTempDir("aidlc-lock-cmd-");
  const calls = join(aux, "calls.log");
  const source = join(aux, "list.json");
  writeFileSync(
    source,
    JSON.stringify(
      names.map((name) => ({ name, file: join(project.root, TEST_FILE) })),
    ),
  );
  return {
    command: [process.execPath, FAKE_LIST, "{out}", mode, calls, source],
    calls,
  };
}

function setCommandTimeout(project: Project, milliseconds: number): void {
  const path = "memory-bank/verification.yaml";
  const config = parse(project.read(path)) as Record<string, unknown>;
  config["timeouts"] = { command_ms: milliseconds };
  project.write({ [path]: stringify(config) });
  project.commitAll("command timeout");
}

// EN: Brings the project to a passed red gate with the given list command in the state snapshot.
// RU: Доводит проект до пройденных красных ворот с заданной командой перечня в снимке состояния.
async function redPassed(
  project: Project,
  list: readonly string[] | null,
): Promise<void> {
  await project.must("init", "--bolt", BOLT);
  await project.must(
    "checkpoint",
    "--bolt",
    BOLT,
    "--name",
    "plan",
    "--approved-by",
    "hana",
  );
  await project.must("phase", "--bolt", BOLT, "--set", "test-authoring");
  project.writeTests(["splits by heading", "joins parts"]);
  project.writePlan(
    `criteria:\n  "s#AC-1": { tests: ["${T_ONE}"] }\n  "s#AC-2": { tests: ["${T_TWO}"] }`,
  );
  project.setTests(RED_OK, 1);
  project.commitAll("tests and plan");
  await project.must("red", "--bolt", BOLT);
  project.patchState((state) => {
    const commands = state.config.profile_config.commands as Record<
      string,
      unknown
    >;
    commands["list"] = list;
  });
}

interface LockFileJson {
  files: Record<string, Record<string, unknown>>;
}

function lockJson(project: Project): LockFileJson {
  return project.readJson(LOCK) as unknown as LockFileJson;
}

describe("lock command name sources", () => {
  it("null, failing and timed-out list commands write the lock with scan names and a warning", async () => {
    const cases = [
      { label: "null", mode: null, reason: /commands\.list/ },
      { label: "failing", mode: "fail", reason: /exit|fail/i },
      { label: "timeout", mode: "slow", reason: /time/i },
    ];
    for (const item of cases) {
      const project = new Project();
      await redPassed(project, null);
      if (item.mode !== null) {
        const fake = fakeList(project, item.mode, ["splits by heading"]);
        project.patchState((state) => {
          (state.config.profile_config.commands as Record<string, unknown>)[
            "list"
          ] = fake.command;
        });
      }
      if (item.mode === "slow") {
        setCommandTimeout(project, 300);
      }
      const result = await project.run("lock", "--bolt", BOLT);
      expect(result.code, item.label).toBe(0);
      const lock = lockJson(project);
      expect(lock.files[TEST_FILE]?.["names_source"], item.label).toBe("scan");
      expect(lock.files[TEST_FILE]?.["tests"], item.label).toEqual([
        "joins parts",
        "splits by heading",
      ]);
      const warnings = result.json["warnings"] as string[] | undefined;
      expect(warnings?.length, item.label).toBeGreaterThan(0);
      expect(
        warnings?.some((message) => item.reason.test(message)),
        item.label,
      ).toBe(true);
      expect(result.json["names_sources"], item.label).toEqual({
        runner: 0,
        scan: 1,
      });
    }
  });

  it("prints each warning as a text line", async () => {
    const project = new Project();
    await redPassed(project, null);
    const result = await project.runPlain("lock", "--bolt", BOLT);
    expect(result.code).toBe(0);
    expect(result.stdout).toMatch(/^warning: .*commands\.list/m);
  });

  it("records runner names once and reports the name sources without warnings", async () => {
    const project = new Project();
    await redPassed(project, null);
    const fake = fakeList(project, "ok", [
      "splits by heading",
      "joins parts",
      "adds 1",
    ]);
    project.patchState((state) => {
      (state.config.profile_config.commands as Record<string, unknown>)[
        "list"
      ] = fake.command;
    });
    const result = await project.run("lock", "--bolt", BOLT);
    expect(result.code).toBe(0);
    const entry = lockJson(project).files[TEST_FILE];
    expect(entry?.["names_source"]).toBe("runner");
    expect(entry?.["tests"]).toEqual([
      "adds 1",
      "joins parts",
      "splits by heading",
    ]);
    expect(result.json["warnings"]).toEqual([]);
    expect(result.json["names_sources"]).toEqual({ runner: 1, scan: 0 });
    expect(readFileSync(fake.calls, "utf8").trim().split("\n")).toHaveLength(1);
  });
});

function stripNameSources(project: Project): void {
  const lock = project.readJson(LOCK) as unknown as LockFileJson;
  for (const entry of Object.values(lock.files)) {
    delete entry["names_source"];
    delete entry["unresolved_titles"];
  }
  writeFileSync(project.paths.lockPath, `${JSON.stringify(lock, null, 2)}\n`);
}

async function lockedWithOldLock(project: Project): Promise<void> {
  await project.toLocked();
  const written = lockJson(project).files[TEST_FILE];
  expect(written?.["names_source"]).toBe("scan");
  expect(written?.["unresolved_titles"]).toBe(0);
  stripNameSources(project);
  expect(lockJson(project).files[TEST_FILE]?.["names_source"]).toBeUndefined();
}

const approveTests = (project: Project) =>
  project.must(
    "checkpoint",
    "--bolt",
    BOLT,
    "--name",
    "tests",
    "--approved-by",
    "hana",
  );

describe("old lock without name sources", () => {
  it("green, complete-check and conflict accept an old lock", async () => {
    const verifying = new Project();
    await lockedWithOldLock(verifying);
    await approveTests(verifying);
    verifying.setTests(
      [passing("splits by heading"), passing("joins parts")],
      0,
    );
    const green = await verifying.run("green", "--bolt", BOLT);
    expect(green.code).toBe(0);
    expect(verifying.state().phase).toBe("verifying");
    verifying.writeAllRoles(1);
    await verifying.must("ingest", "--bolt", BOLT, "--round", "1");
    await verifying.must("tally", "--bolt", BOLT, "--round", "1");
    await verifying.must("decide", "--bolt", BOLT);
    await verifying.must("render", "--bolt", BOLT);
    await verifying.must(
      "checkpoint",
      "--bolt",
      BOLT,
      "--name",
      "report",
      "--approved-by",
      "hana",
    );
    const check = await verifying.run("complete-check", "--bolt", BOLT);
    expect(check.code).toBe(0);

    const conflicting = new Project();
    await lockedWithOldLock(conflicting);
    await approveTests(conflicting);
    const conflict = await conflicting.run(
      "conflict",
      "--bolt",
      BOLT,
      "--test",
      T_ONE,
      "--ref",
      "s#AC-1",
      "--reason",
      "the test expects 2, the story says 1",
    );
    expect(conflict.code).toBe(0);
  });

  it("still detects a modified test file against an old lock", async () => {
    const project = new Project();
    await lockedWithOldLock(project);
    await approveTests(project);
    writeFileSync(
      join(project.root, TEST_FILE),
      'it("splits by heading", () => {\n  expect(1).toBe(1);\n});\n',
    );
    project.setTests([passing("splits by heading"), passing("joins parts")], 0);
    const result = await project.run("green", "--bolt", BOLT);
    expect(result.code).toBe(4);
  });
});
