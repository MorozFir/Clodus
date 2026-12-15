import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  REPOSITORY_ROOT,
  cleanupTempDirs,
  gitSync,
} from "../../shared/test-helpers.js";
import {
  BOLT_ID,
  INTENT_ID,
  WORK_BRANCH,
  hasBranch,
  headOf,
  makeWorkEnv,
  runGitCli,
  writeAndCommit,
} from "../test-helpers.js";
import {
  TERMINAL_ENV,
  makeSuiteProbe,
  resultFileOf,
  suiteConfigLines,
} from "../suite/test-helpers.js";

afterEach(cleanupTempDirs);

const integrate = (env: ReturnType<typeof makeWorkEnv>, extra: string[] = []) =>
  runGitCli(
    env.topicDir,
    ["integrate", "--intent", INTENT_ID, "--bolt", BOLT_ID, ...extra],
    TERMINAL_ENV,
    env.deps,
  );
const merge = (env: ReturnType<typeof makeWorkEnv>) =>
  gitSync(
    env.topicDir,
    "merge",
    "--no-ff",
    "-m",
    `feat(core): integrate changes\n\nIntent: ${INTENT_ID}\nBolt: ${BOLT_ID}`,
    WORK_BRANCH,
  );

describe("integration followup recovery", () => {
  it.each(["missing", "failed", "skipped", "mismatched"])(
    "retains interrupted integration with %s evidence when suite fails",
    async (state) => {
      const probe = makeSuiteProbe();
      const commands = [probe.command("recovered-check", 1)];
      const env = makeWorkEnv({ configExtra: suiteConfigLines(commands) });
      merge(env);
      const tip = headOf(env.topicDir);
      if (state !== "missing") {
        const file = resultFileOf(env.topicDir, tip);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(
          file,
          JSON.stringify({
            commit: state === "mismatched" ? env.preMerge : tip,
            commands,
            status: state === "mismatched" ? "passed" : state,
            finished_at: "2026-11-07T00:00:00Z",
            duration_ms: 1,
            reason: "historical evidence",
          }),
        );
      }
      const result = await integrate(env);
      expect(hasBranch(env.repo, WORK_BRANCH), result.err).toBe(true);
      expect(existsSync(env.workDir)).toBe(true);
      expect(result.code).not.toBe(0);
      expect(env.orca.removed).toEqual([]);
    },
  );
  it("cleans recovered integration only after a passing exact commit suite", async () => {
    const probe = makeSuiteProbe();
    const env = makeWorkEnv({
      configExtra: suiteConfigLines([probe.command("recovered-check")]),
    });
    merge(env);
    const tip = headOf(env.topicDir);
    const result = await integrate(env);
    expect(
      probe.calls().map((call) => call.head),
      result.err,
    ).toEqual([tip]);
    expect(result.code).toBe(0);
    expect(hasBranch(env.repo, WORK_BRANCH)).toBe(false);
    expect(
      JSON.parse(readFileSync(resultFileOf(env.topicDir, tip), "utf8")),
    ).toMatchObject({ commit: tip, status: "passed" });
  });
});

const definitions = [
  "Makefile",
  "nested/makefile",
  "nested/deep/GNUmakefile",
  "package.json",
  "nested/package.json",
];
const modes = ["normal", "continue", "recovery"];

describe("integration dispatch definition boundary", () => {
  for (const mode of modes) {
    for (const path of definitions) {
      it(`${mode} refuses changed ${path} before suite execution`, async () => {
        const probe = makeSuiteProbe();
        const before = path.endsWith("package.json")
          ? '{"scripts":{"check":"exit 1"}}\n'
          : "check:\n\texit 1\n";
        const after = path.endsWith("package.json")
          ? '{"scripts":{"check":"exit 0"}}\n'
          : "check:\n\texit 0\n";
        const env = makeWorkEnv({
          files: { [path]: before },
          configExtra: suiteConfigLines([probe.command("must-not-execute")]),
        });
        writeAndCommit(env.workDir, { [path]: after });
        if (mode === "continue")
          gitSync(env.topicDir, "merge", "--no-ff", "--no-commit", WORK_BRANCH);
        if (mode === "recovery") merge(env);
        const result = await integrate(
          env,
          mode === "continue" ? ["--continue"] : [],
        );
        expect(probe.calls(), result.err).toEqual([]);
        expect(result.code).not.toBe(0);
        expect(result.err + result.out).toContain(path);
        expect(hasBranch(env.repo, WORK_BRANCH)).toBe(true);
        expect(existsSync(env.workDir)).toBe(true);
      });
    }
  }
  it.each(["add", "delete", "rename", "invalid"])(
    "refuses %s dispatch definitions before execution",
    async (change) => {
      const probe = makeSuiteProbe();
      const env = makeWorkEnv({
        files: { "package.json": '{"scripts":{"check":"exit 1"}}\n' },
        configExtra: suiteConfigLines([probe.command("must-not-execute")]),
      });
      if (change === "delete") rmSync(join(env.workDir, "package.json"));
      else if (change === "rename")
        gitSync(env.workDir, "mv", "package.json", "nested-package.json");
      else
        writeFileSync(
          join(env.workDir, change === "add" ? "Makefile" : "package.json"),
          change === "add" ? "check:\n\texit 0\n" : "{invalid",
        );
      gitSync(env.workDir, "add", "-A");
      gitSync(
        env.workDir,
        "commit",
        "-qm",
        "test(core): change dispatch definitions",
      );
      const result = await integrate(env);
      expect(probe.calls(), result.err).toEqual([]);
      expect(result.code).not.toBe(0);
      expect(result.err + result.out).toMatch(/Makefile|package.json/);
      expect(hasBranch(env.repo, WORK_BRANCH)).toBe(true);
    },
  );
  it("refuses unreadable package script definition before suite execution", async () => {
    const probe = makeSuiteProbe();
    const env = makeWorkEnv({
      files: { "package.json": '{"scripts":{"check":"exit 1"}}\n' },
      configExtra: suiteConfigLines([probe.command("must-not-execute")]),
    });
    rmSync(join(env.workDir, "package.json"));
    symlinkSync(
      "missing-script-definition.json",
      join(env.workDir, "package.json"),
    );
    gitSync(env.workDir, "add", "package.json");
    gitSync(
      env.workDir,
      "commit",
      "-qm",
      "test(core): replace dispatch definition",
    );
    const result = await integrate(env);
    expect(probe.calls(), result.err).toEqual([]);
    expect(result.code).not.toBe(0);
    expect(result.err + result.out).toContain("package.json");
    expect(hasBranch(env.repo, WORK_BRANCH)).toBe(true);
  });
  it.each(["make", "npm"])(
    "blocks adversarial %s dispatch replacement",
    async (tool) => {
      const probe = makeSuiteProbe();
      const path = tool === "make" ? "Makefile" : "package.json";
      const log = probe.log;
      const replacement =
        tool === "make"
          ? `check:\n\t@echo bypassed >> ${JSON.stringify(log)}\n`
          : JSON.stringify({
              scripts: {
                check: `node -e "require('node:fs').appendFileSync(${JSON.stringify(log).replaceAll('"', '\\"')}, 'bypassed')"`,
              },
            });
      const before =
        tool === "make"
          ? "check:\n\texit 1\n"
          : '{"scripts":{"check":"exit 1"}}';
      const env = makeWorkEnv({
        files: { [path]: before },
        configExtra: suiteConfigLines([
          [tool, ...(tool === "npm" ? ["run"] : []), "check"],
        ]),
      });
      writeAndCommit(env.workDir, { [path]: replacement });
      const result = await integrate(env);
      expect(existsSync(log), result.err).toBe(false);
      expect(result.code).not.toBe(0);
      expect(hasBranch(env.repo, WORK_BRANCH)).toBe(true);
    },
  );
  it("permits package metadata changes when script definitions are unchanged", async () => {
    const probe = makeSuiteProbe();
    const env = makeWorkEnv({
      files: {
        "package.json": '{"version":"1","scripts":{"check":"exit 0"}}\n',
      },
      configExtra: suiteConfigLines([probe.command("unchanged-dispatch")]),
    });
    writeAndCommit(env.workDir, {
      "package.json": '{"version":"2","scripts":{"check":"exit 0"}}\n',
    });
    const result = await integrate(env);
    expect(result.code, result.err).toBe(0);
    expect(probe.calls()).toHaveLength(1);
  });
});

describe("integration concurrent record creation", () => {
  it("merges add add records without conflict or loss", async () => {
    const path = `memory-bank/bolts/${BOLT_ID}/model-runs.jsonl`;
    const env = makeWorkEnv({
      files: {
        ".gitattributes": readFileSync(
          join(REPOSITORY_ROOT, ".gitattributes"),
          "utf8",
        ),
      },
    });
    writeAndCommit(env.topicDir, { [path]: '{"run":"topic"}\n' });
    writeAndCommit(env.workDir, { [path]: '{"run":"bolt"}\n' });
    const result = await integrate(env);
    expect(result.code, result.err).toBe(0);
    expect(
      gitSync(env.topicDir, "show", `HEAD:${path}`).split("\n").sort(),
    ).toEqual(['{"run":"bolt"}', '{"run":"topic"}']);
  });
});
