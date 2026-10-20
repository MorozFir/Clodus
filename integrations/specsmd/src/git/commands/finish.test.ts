// EN: Tests of story finish-intent-gate (AC-1..AC-4, EC-2..EC-5, EC-7, EC-8): `aidlc-git intent finish` on temporary
// EN: repositories with real git and a bare local remote; the real `orca` and `gh` are never started.
// RU: Тесты истории finish-intent-gate (AC-1..AC-4, EC-2..EC-5, EC-7, EC-8): `aidlc-git intent finish` во временных
// RU: репозиториях с настоящим git и локальным bare-remote; настоящие `orca` и `gh` не запускаются.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { FrontmatterDocument } from "../../shared/frontmatter.js";
import { cleanupTempDirs, gitSync } from "../../shared/test-helpers.js";
import {
  assertProperty,
  BOLT_ID,
  BOLT_PATH,
  INCEPTION_BRANCH,
  INTENT_ID,
  MERGE_REQUEST_PATH,
  OPERATIONS_BRANCH,
  REQUIREMENTS_PATH,
  TOPIC,
  UNIT,
  UNIT_BRIEF_PATH,
  WORK_BRANCH,
  advanceRemote,
  breakRemote,
  completeTopic,
  deliveryBoltMd,
  headOf,
  makeDeliveryEnv,
  parseSingleJson,
  porcelain,
  pushToRemote,
  requirementsMd,
  runGitCli,
  unitBriefMd,
  writeAndCommit,
  type CliRun,
  type DeliveryEnv,
  type DeliveryOptions,
} from "../test-helpers.js";
import { CO_AUTHORED, GENERATED } from "../test-helpers.js";

afterEach(cleanupTempDirs);

interface Failure {
  readonly check: string;
  readonly message: string;
  readonly path?: string;
  readonly line?: number;
  readonly pattern?: string;
  readonly branch?: string;
  readonly bolt?: string;
  readonly unit?: string;
}

function runFinish(
  env: DeliveryEnv,
  extra: readonly string[] = [],
  options: { cwd?: string; intent?: string | null } = {},
): Promise<CliRun> {
  const intent = options.intent === undefined ? INTENT_ID : options.intent;
  return runGitCli(
    options.cwd ?? env.topicDir,
    ["intent", "finish", ...(intent === null ? [] : [intent]), ...extra],
    {},
    env.deps,
  );
}

function jsonOf(run: CliRun): Record<string, unknown> {
  return parseSingleJson(run.out);
}

function failuresOf(run: CliRun): Failure[] {
  return jsonOf(run)["failures"] as Failure[];
}

function problemsOf(run: CliRun): string[] {
  return jsonOf(run)["problems"] as string[];
}

function resultOf(run: CliRun): Record<string, unknown> {
  return jsonOf(run)["result"] as Record<string, unknown>;
}

const mergeRequestFile = (env: DeliveryEnv): string =>
  join(env.topicDir, MERGE_REQUEST_PATH);

function completeEnv(options: DeliveryOptions = {}): {
  env: DeliveryEnv;
  integrated: string;
} {
  const env = makeDeliveryEnv(options);
  return { env, integrated: completeTopic(env) };
}

// EN: A refused run: exit 3, nothing written, the tip and the tree unchanged.
// RU: Отклоненный запуск: код 3, ничего не записано, вершина и дерево не изменены.
async function expectRefused(
  env: DeliveryEnv,
  extra: readonly string[] = [],
): Promise<CliRun> {
  const tip = headOf(env.topicDir);
  const status = porcelain(env.topicDir);
  const run = await runFinish(env, ["--json", ...extra]);
  expect(run.code, run.err).toBe(3);
  expect(jsonOf(run)).toMatchObject({ ok: false, exit_code: 3 });
  expect(existsSync(mergeRequestFile(env))).toBe(false);
  expect(headOf(env.topicDir)).toBe(tip);
  expect(porcelain(env.topicDir)).toBe(status);
  return run;
}

// EN: A commit that no branch of the fixture contains.
// RU: Коммит, которого не содержит ни одна ветка фикстуры.
function foreignCommit(env: DeliveryEnv, message = "foreign"): string {
  return gitSync(
    env.repo,
    "commit-tree",
    "-p",
    "origin/dev",
    "-m",
    message,
    "origin/dev^{tree}",
  );
}

// EN: A second bolt of the intent; the fixture bolt records the old-form work branch `WORK_BRANCH`.
// RU: Второй болт интента; болт фикстуры записывает рабочую ветку старой формы `WORK_BRANCH`.
const MORE_BOLT = "core-more-1a2b3c4d";
const MORE_PATH = `memory-bank/bolts/${MORE_BOLT}/bolt.md`;

const WORK_OF_INTENT = `${TOPIC}--construction--core-more--${INTENT_ID}`;
const OTHER_INTENT_WORK = `${TOPIC}--construction--core-more--beta-9f8e7d6c`;

describe("intent finish of a complete intent", () => {
  it("finish-intent-gate AC-1 exits 0, writes the MR/PR file under the intent directory and reports intent, topic, base, file, title and warnings", async () => {
    const { env } = completeEnv();
    const tip = headOf(env.topicDir);
    const run = await runFinish(env, ["--json"]);
    expect(run.code, run.err).toBe(0);
    expect(jsonOf(run)).toMatchObject({
      command: "intent finish",
      ok: true,
      exit_code: 0,
    });
    expect(resultOf(run)).toEqual({
      intent: INTENT_ID,
      topic: TOPIC,
      base: "dev",
      file: mergeRequestFile(env),
      title: `merge(${INTENT_ID}): merge ${TOPIC} into dev`,
      warnings: [],
    });
    expect(existsSync(mergeRequestFile(env))).toBe(true);
    expect(headOf(env.topicDir)).toBe(tip);
    expect(porcelain(env.topicDir)).toBe(`?? ${MERGE_REQUEST_PATH}`);
  });

  it("finish-intent-gate AC-1 the file names source and target, carries the title and lists the changes against origin/dev", async () => {
    const { env } = completeEnv();
    const run = await runFinish(env, ["--json"]);
    expect(run.code, run.err).toBe(0);
    const text = readFileSync(mergeRequestFile(env), "utf8");
    const document = FrontmatterDocument.parse(text);
    expect(document.get("schema")).toBe("aidlc-merge-request/v1");
    expect(document.get("source")).toBe(TOPIC);
    expect(document.get("target")).toBe("dev");
    expect(document.get("title")).toBe(resultOf(run)["title"]);
    const body = document.body.toString("utf8");
    for (const heading of [
      "## Summary",
      "## Changes per module",
      "## Breaking changes",
      "## Verification",
    ]) {
      expect(body).toContain(heading);
    }
    expect(body).toContain("  A src/feature.ts");
    expect(body).toContain("  A docs/en/feature.md");
    expect(body).toContain("  A docs/ru/feature.md");
    expect(body).toContain(`  A ${BOLT_PATH}`);
  });

  it("finish-intent-gate AC-1 the text output names the file", async () => {
    const { env } = completeEnv();
    const run = await runFinish(env);
    expect(run.code, run.err).toBe(0);
    expect(run.out).toContain(mergeRequestFile(env));
  });

  it("finish-intent-gate EC-3 bolts and units of another intent are ignored", async () => {
    const { env } = completeEnv();
    writeAndCommit(env.topicDir, {
      "memory-bank/bolts/other-work-9f8e7d6c/bolt.md": deliveryBoltMd(
        "other-work-9f8e7d6c",
        { status: "in-progress", intent: "beta-9f8e7d6c" },
      ),
      "memory-bank/intents/beta-9f8e7d6c/units/other/unit-brief.md":
        unitBriefMd("other", "in-progress"),
    });
    const run = await runFinish(env, ["--json"]);
    expect(run.code, run.err).toBe(0);
  });

  it("finish-intent-gate EC-3 a legacy bolt without a git block needs only status complete and is listed in warnings", async () => {
    const { env } = completeEnv();
    writeAndCommit(env.topicDir, {
      "memory-bank/bolts/core-legacy-1a2b3c4d/bolt.md": deliveryBoltMd(
        "core-legacy-1a2b3c4d",
        { status: "complete" },
      ),
    });
    const run = await runFinish(env, ["--json"]);
    expect(run.code, run.err).toBe(0);
    const warnings = resultOf(run)["warnings"] as string[];
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("core-legacy-1a2b3c4d");
  });

  it("finish-intent-gate EC-4 a recorded stage with its integrated commit passes", async () => {
    const { env, integrated } = completeEnv();
    writeAndCommit(env.topicDir, {
      [REQUIREMENTS_PATH]: requirementsMd({
        topic_branch: TOPIC,
        base_branch: "dev",
        topic_worktree: env.topicDir,
        inception_branch: INCEPTION_BRANCH,
        inception_worktree: join(env.root, "gone"),
        inception_integrated_commit: integrated,
        operations_branch: null,
        provider: "git",
      }),
    });
    const run = await runFinish(env, ["--json"]);
    expect(run.code, run.err).toBe(0);
  });

  it("finish-intent-gate EC-5 a work branch of the intent that HEAD contains and branches of other intents are ignored", async () => {
    const { env, integrated } = completeEnv();
    gitSync(env.repo, "branch", WORK_OF_INTENT, integrated);
    gitSync(env.repo, "branch", OTHER_INTENT_WORK, foreignCommit(env));
    gitSync(env.repo, "branch", "feature/other", foreignCommit(env));
    const run = await runFinish(env, ["--json"]);
    expect(run.code, run.err).toBe(0);
  });
});

describe("intent finish completeness", () => {
  it("finish-intent-gate AC-2 an incomplete bolt exits 3 and is listed with its id", async () => {
    const { env, integrated } = completeEnv();
    writeAndCommit(env.topicDir, {
      [BOLT_PATH]: deliveryBoltMd(BOLT_ID, {
        status: "in-progress",
        git: { integrated_commit: integrated },
      }),
    });
    const run = await expectRefused(env);
    expect(failuresOf(run)).toEqual([
      expect.objectContaining({ check: "bolt", bolt: BOLT_ID }),
    ]);
    expect(problemsOf(run)).toHaveLength(1);
    expect(problemsOf(run)[0]).toContain(BOLT_ID);
  });

  it("finish-intent-gate AC-2 a bolt without an integration commit exits 3 and is listed as unintegrated", async () => {
    const { env } = completeEnv();
    writeAndCommit(env.topicDir, {
      [MORE_PATH]: deliveryBoltMd(MORE_BOLT, {
        status: "complete",
        git: { provider: "git", integrated_commit: null },
      }),
    });
    const run = await expectRefused(env);
    expect(failuresOf(run)).toEqual([
      expect.objectContaining({ check: "integration", bolt: MORE_BOLT }),
    ]);
    expect(problemsOf(run)[0]).toContain(MORE_BOLT);
  });

  it("finish-intent-gate EC-3 a bolt whose only commit with its trailer Bolt is not an ancestor of HEAD is listed as unintegrated", async () => {
    const { env } = completeEnv();
    foreignCommit(
      env,
      `feat(core): more\n\nBolt: ${MORE_BOLT}\nIntent: ${INTENT_ID}`,
    );
    writeAndCommit(env.topicDir, {
      [MORE_PATH]: deliveryBoltMd(MORE_BOLT, {
        status: "complete",
        git: { provider: "git" },
      }),
    });
    const run = await expectRefused(env);
    expect(failuresOf(run)).toEqual([
      expect.objectContaining({ check: "integration", bolt: MORE_BOLT }),
    ]);
  });

  it("finish-intent-gate EC-3 an incomplete legacy bolt without a git block is listed as incomplete", async () => {
    const { env } = completeEnv();
    writeAndCommit(env.topicDir, {
      [BOLT_PATH]: deliveryBoltMd(BOLT_ID, { status: "in-progress" }),
    });
    const run = await expectRefused(env);
    expect(failuresOf(run)).toEqual([
      expect.objectContaining({ check: "bolt", bolt: BOLT_ID }),
    ]);
  });

  it("finish-intent-gate AC-2 an unmerged local work branch recorded by a bolt of the intent exits 3 and is listed by name", async () => {
    const { env } = completeEnv();
    gitSync(env.repo, "branch", WORK_BRANCH, foreignCommit(env));
    const run = await expectRefused(env);
    expect(failuresOf(run)).toEqual([
      expect.objectContaining({ check: "branch", branch: WORK_BRANCH }),
    ]);
    expect(problemsOf(run)[0]).toContain(WORK_BRANCH);
  });

  it("finish-intent-gate EC-5 an unmerged remote-tracking work branch recorded by a bolt of the intent is listed by name", async () => {
    const { env } = completeEnv();
    pushToRemote(env.bare, WORK_BRANCH, { "x.txt": "x\n" });
    const run = await expectRefused(env);
    expect(failuresOf(run)).toEqual([
      expect.objectContaining({
        check: "branch",
        branch: expect.stringContaining(WORK_BRANCH) as string,
      }),
    ]);
  });

  it("finish-intent-gate AC-2 an incomplete unit exits 3 and is listed with its slug", async () => {
    const { env } = completeEnv();
    writeAndCommit(env.topicDir, {
      [UNIT_BRIEF_PATH]: unitBriefMd(UNIT, "in-progress"),
    });
    const run = await expectRefused(env);
    expect(failuresOf(run)).toEqual([
      expect.objectContaining({ check: "unit", unit: UNIT }),
    ]);
    expect(problemsOf(run)[0]).toContain(UNIT);
  });

  it("finish-intent-gate EC-3 an intent without any bolt is refused", async () => {
    const { env } = completeEnv();
    gitSync(env.topicDir, "rm", "-q", BOLT_PATH);
    gitSync(env.topicDir, "commit", "-q", "-m", "remove the bolt");
    const run = await expectRefused(env);
    expect(problemsOf(run).join("\n")).toMatch(/no bolt/i);
  });

  it("finish-intent-gate AC-2 every failed condition is listed: two bolts, a unit and a branch give four entries", async () => {
    const { env, integrated } = completeEnv();
    writeAndCommit(env.topicDir, {
      [BOLT_PATH]: deliveryBoltMd(BOLT_ID, {
        status: "in-progress",
        git: { branch: WORK_BRANCH, integrated_commit: integrated },
      }),
      "memory-bank/bolts/core-more-1a2b3c4d/bolt.md": deliveryBoltMd(
        "core-more-1a2b3c4d",
        { status: "complete", git: { integrated_commit: null } },
      ),
      [UNIT_BRIEF_PATH]: unitBriefMd(UNIT, "in-progress"),
    });
    gitSync(env.repo, "branch", WORK_BRANCH, foreignCommit(env));
    const run = await expectRefused(env);
    expect(
      failuresOf(run)
        .map((failure) => failure.check)
        .sort(),
    ).toEqual(["bolt", "branch", "integration", "unit"]);
    expect(problemsOf(run)).toHaveLength(4);
    const problems = problemsOf(run).join("\n");
    for (const name of [BOLT_ID, "core-more-1a2b3c4d", UNIT, WORK_BRANCH]) {
      expect(problems).toContain(name);
    }
  });

  it("remove-stage-branches a recorded inception branch without an integrated commit no longer blocks intent finish", async () => {
    const { env } = completeEnv();
    writeAndCommit(env.topicDir, {
      [REQUIREMENTS_PATH]: requirementsMd({
        topic_branch: TOPIC,
        base_branch: "dev",
        topic_worktree: env.topicDir,
        inception_branch: INCEPTION_BRANCH,
        inception_worktree: join(env.root, "gone"),
        operations_branch: null,
        provider: "git",
      }),
    });
    const run = await runFinish(env, ["--json"]);
    expect(run.code, run.err).toBe(0);
  });

  it("remove-stage-branches an operations integrated commit that is not an ancestor of HEAD no longer blocks intent finish", async () => {
    const { env } = completeEnv();
    writeAndCommit(env.topicDir, {
      [REQUIREMENTS_PATH]: requirementsMd({
        topic_branch: TOPIC,
        base_branch: "dev",
        topic_worktree: env.topicDir,
        inception_branch: null,
        operations_branch: OPERATIONS_BRANCH,
        operations_worktree: join(env.root, "gone"),
        operations_integrated_commit: foreignCommit(env),
        provider: "git",
      }),
    });
    const run = await runFinish(env, ["--json"]);
    expect(run.code, run.err).toBe(0);
  });

  it("finish-intent-gate EC-2 property: every failing condition is reported, a failure never hides another and no file is written", async () => {
    const faults = fc
      .record({
        bolt: fc.boolean(),
        integration: fc.boolean(),
        branch: fc.boolean(),
        unit: fc.boolean(),
        docs: fc.boolean(),
        pattern: fc.boolean(),
      })
      .filter((item) => Object.values(item).some(Boolean));
    await assertProperty(
      fc.asyncProperty(faults, async (fault) => {
        const { env, integrated } = completeEnv();
        const files: Record<string, string> = {};
        if (fault.bolt) {
          files[BOLT_PATH] = deliveryBoltMd(BOLT_ID, {
            status: "in-progress",
            git: { branch: WORK_BRANCH, integrated_commit: integrated },
          });
        }
        if (fault.integration) {
          files["memory-bank/bolts/core-more-1a2b3c4d/bolt.md"] =
            deliveryBoltMd("core-more-1a2b3c4d", {
              status: "complete",
              git: { integrated_commit: null },
            });
        }
        if (fault.unit) {
          files[UNIT_BRIEF_PATH] = unitBriefMd(UNIT, "in-progress");
        }
        if (fault.docs) {
          files["docs/en/only.md"] = "# Only\n";
        }
        if (fault.pattern) {
          files["src/leak.ts"] = "// " + GENERATED + " by a tool\n";
        }
        if (Object.keys(files).length > 0) {
          writeAndCommit(env.topicDir, files);
        }
        if (fault.branch) {
          gitSync(env.repo, "branch", WORK_BRANCH, foreignCommit(env));
        }
        const run = await expectRefused(env);
        const expected = [
          ...(fault.bolt ? ["bolt"] : []),
          ...(fault.integration ? ["integration"] : []),
          ...(fault.branch ? ["branch"] : []),
          ...(fault.unit ? ["unit"] : []),
          ...(fault.docs ? ["docs"] : []),
          ...(fault.pattern ? ["pattern"] : []),
        ];
        expect(
          [...new Set(failuresOf(run).map((failure) => failure.check))].sort(),
        ).toEqual(expected.sort());
        expect(problemsOf(run)).toHaveLength(failuresOf(run).length);
      }),
      { numRuns: 8 },
    );
  });
});

describe("intent finish docs mirror", () => {
  it("finish-intent-gate AC-3 a file changed in docs/en without the same name in docs/ru exits 3 naming the file", async () => {
    const { env } = completeEnv();
    writeAndCommit(env.topicDir, { "docs/en/guide.md": "# Guide\n" });
    const run = await expectRefused(env);
    expect(failuresOf(run)).toEqual([
      expect.objectContaining({ check: "docs", path: "docs/en/guide.md" }),
    ]);
    expect(problemsOf(run)[0]).toContain("docs/en/guide.md");
  });

  it("finish-intent-gate AC-3 a file changed in docs/ru without the same name in docs/en exits 3 naming the file", async () => {
    const { env } = completeEnv();
    writeAndCommit(env.topicDir, { "docs/ru/guide.md": "# Руководство\n" });
    const run = await expectRefused(env);
    expect(failuresOf(run)).toEqual([
      expect.objectContaining({ check: "docs", path: "docs/ru/guide.md" }),
    ]);
  });

  it("finish-intent-gate EC-6 README.md changed without README.ru.md exits 3 naming README.md", async () => {
    const { env } = completeEnv();
    writeAndCommit(env.topicDir, { "README.md": "changed\n" });
    const run = await expectRefused(env);
    expect(failuresOf(run)).toEqual([
      expect.objectContaining({ check: "docs", path: "README.md" }),
    ]);
  });

  it("finish-intent-gate EC-6 README.md and README.ru.md changed together pass", async () => {
    const { env } = completeEnv();
    writeAndCommit(env.topicDir, {
      "README.md": "changed\n",
      "README.ru.md": "изменено\n",
    });
    const run = await runFinish(env, ["--json"]);
    expect(run.code, run.err).toBe(0);
  });

  it("finish-intent-gate EC-6 a docs file deleted in one language and kept in the other exits 3", async () => {
    const { env, integrated } = completeEnv({
      files: { "docs/en/old.md": "old\n", "docs/ru/old.md": "старое\n" },
    });
    expect(integrated).not.toBe("");
    gitSync(env.topicDir, "rm", "-q", "docs/ru/old.md");
    gitSync(env.topicDir, "commit", "-q", "-m", "delete one language");
    const run = await expectRefused(env);
    expect(failuresOf(run)).toEqual([
      expect.objectContaining({ check: "docs", path: "docs/ru/old.md" }),
    ]);
  });

  it("finish-intent-gate EC-6 a file changed in one language in an earlier commit and in the other in a later one passes", async () => {
    const { env } = completeEnv({
      files: { "docs/en/old.md": "old\n", "docs/ru/old.md": "старое\n" },
    });
    writeAndCommit(env.topicDir, { "docs/en/old.md": "new\n" });
    writeAndCommit(env.topicDir, { "docs/ru/old.md": "новое\n" });
    const run = await runFinish(env, ["--json"]);
    expect(run.code, run.err).toBe(0);
  });
});

describe("intent finish forbidden patterns", () => {
  it("finish-intent-gate AC-4 a match in the diff outside the allowed paths exits 3 with file, line and pattern", async () => {
    const { env } = completeEnv();
    writeAndCommit(env.topicDir, {
      "src/leak.ts": "one\ntwo\n// " + GENERATED + " by a tool\nfour\n",
    });
    const run = await expectRefused(env);
    expect(failuresOf(run)).toEqual([
      expect.objectContaining({
        check: "pattern",
        path: "src/leak.ts",
        line: 3,
        pattern: "[Gg]enerated (with|by)",
      }),
    ]);
    expect(problemsOf(run)[0]).toContain("src/leak.ts:3");
    expect(problemsOf(run)[0]).toContain("[Gg]enerated (with|by)");
  });

  it("finish-intent-gate EC-1 the reported line is the line of the new file of a modified file", async () => {
    const lines = Array.from(
      { length: 10 },
      (_, index) => `line ${String(index + 1)}`,
    );
    const { env } = completeEnv({
      files: { "src/ten.txt": `${lines.join("\n")}\n` },
    });
    const changed = [...lines];
    changed[6] = CO_AUTHORED + ": someone";
    writeAndCommit(env.topicDir, { "src/ten.txt": `${changed.join("\n")}\n` });
    const run = await expectRefused(env);
    expect(failuresOf(run)).toEqual([
      expect.objectContaining({
        check: "pattern",
        path: "src/ten.txt",
        line: 7,
        pattern: "Co-[Aa]uthored-[Bb]y:",
      }),
    ]);
  });

  it("finish-intent-gate EC-1 a match on a line that the diff does not add is not reported", async () => {
    const { env } = completeEnv({
      files: { "src/old.txt": GENERATED + " by the old tool\nsecond\nthird\n" },
    });
    writeAndCommit(env.topicDir, {
      "src/old.txt": GENERATED + " by the old tool\nchanged\nthird\n",
    });
    const run = await runFinish(env, ["--json"]);
    expect(run.code, run.err).toBe(0);
  });

  it("finish-intent-gate EC-1 a match on a removed line is not reported", async () => {
    const { env } = completeEnv({
      files: { "src/old.txt": GENERATED + " by the old tool\nsecond\n" },
    });
    writeAndCommit(env.topicDir, { "src/old.txt": "clean\nsecond\n" });
    const run = await runFinish(env, ["--json"]);
    expect(run.code, run.err).toBe(0);
  });

  it("finish-intent-gate EC-1 matches in the allowed paths are not reported", async () => {
    const { env } = completeEnv();
    writeAndCommit(env.topicDir, {
      "CLAUDE.md": GENERATED + " by a tool\n",
      "CLAUDE.local.md": CO_AUTHORED + ": x\n",
      ".claude/agents/a.md": GENERATED + " with a tool\n",
      ".specsmd/x.md": GENERATED + " by a tool\n",
      "memory-bank/notes.md": CO_AUTHORED + ": x\n",
    });
    const run = await runFinish(env, ["--json"]);
    expect(run.code, run.err).toBe(0);
  });

  it("finish-intent-gate EC-1 a binary file is skipped", async () => {
    const { env } = completeEnv();
    writeFileSync(
      join(env.topicDir, "blob.bin"),
      Buffer.from(GENERATED + " by a tool\0\u0001\u0002", "latin1"),
    );
    gitSync(env.topicDir, "add", "-A");
    gitSync(env.topicDir, "commit", "-q", "-m", "binary");
    const run = await runFinish(env, ["--json"]);
    expect(run.code, run.err).toBe(0);
  });

  it("finish-intent-gate AC-4 the pattern list is commit.forbidden_patterns of git.yaml", async () => {
    const { env } = completeEnv({
      configExtra: ["commit:", '  forbidden_patterns: ["TODO"]'],
    });
    writeAndCommit(env.topicDir, {
      "src/a.ts": "// " + GENERATED + " by a tool\n",
      "src/b.ts": "ok\n// TODO later\n",
    });
    const run = await expectRefused(env);
    expect(failuresOf(run)).toEqual([
      expect.objectContaining({
        check: "pattern",
        path: "src/b.ts",
        line: 2,
        pattern: "TODO",
      }),
    ]);
  });
});

describe("intent finish repository and branch checks", () => {
  it("finish-intent-gate EC-7 an unknown intent exits 3 naming it and writes nothing", async () => {
    const { env } = completeEnv();
    const run = await runFinish(env, ["--json"], { intent: "ghost-9f8e7d6c" });
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain("ghost-9f8e7d6c");
    expect(porcelain(env.topicDir)).toBe("");
  });

  it("finish-intent-gate EC-7 a legacy intent without a git block exits 3 naming the cause", async () => {
    const { env } = completeEnv({
      files: {
        "memory-bank/intents/old-intent/requirements.md":
          "---\nintent: old-intent\nphase: inception\n---\n\n# Old\n",
      },
    });
    const run = await runFinish(env, ["--json"], { intent: "old-intent" });
    expect(run.code, run.err).toBe(3);
    expect(run.err).toMatch(/legacy/i);
    expect(
      existsSync(
        join(env.topicDir, "memory-bank/intents/old-intent/merge-request.md"),
      ),
    ).toBe(false);
  });

  it("finish-intent-gate EC-7 a current branch other than the recorded topic exits 3 naming both", async () => {
    const { env } = completeEnv();
    const run = await runFinish(env, ["--json"], { cwd: env.repo });
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain(TOPIC);
    expect(run.err).toContain("main");
    expect(existsSync(join(env.repo, MERGE_REQUEST_PATH))).toBe(false);
  });

  it("finish-intent-gate EC-7 a detached HEAD exits 3 naming the cause", async () => {
    const { env } = completeEnv();
    gitSync(env.topicDir, "checkout", "-q", "--detach");
    const run = await runFinish(env, ["--json"]);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toMatch(/detached/i);
    expect(existsSync(mergeRequestFile(env))).toBe(false);
  });

  it("finish-intent-gate EC-7 a failing git fetch exits 5 and writes nothing", async () => {
    const { env } = completeEnv();
    breakRemote(env.repo);
    const run = await runFinish(env, ["--json"]);
    expect(run.code, run.err).toBe(5);
    expect(run.err).toContain("fetch");
    expect(existsSync(mergeRequestFile(env))).toBe(false);
  });

  it("finish-intent-gate EC-7 --no-fetch skips the fetch", async () => {
    const { env } = completeEnv();
    breakRemote(env.repo);
    const run = await runFinish(env, ["--json", "--no-fetch"]);
    expect(run.code, run.err).toBe(0);
    expect(existsSync(mergeRequestFile(env))).toBe(true);
  });

  it("finish-intent-gate EC-7 the fetch runs first: origin/dev is updated before the diff is taken", async () => {
    const { env } = completeEnv();
    const advanced = advanceRemote(env.bare, "dev", { "elsewhere.txt": "e\n" });
    const run = await runFinish(env, ["--json"]);
    expect(run.code, run.err).toBe(0);
    expect(gitSync(env.repo, "rev-parse", "refs/remotes/origin/dev")).toBe(
      advanced,
    );
  });

  it("finish-intent-gate EC-7 a missing origin/dev exits 3 naming it", async () => {
    const { env } = completeEnv();
    gitSync(env.repo, "update-ref", "-d", "refs/remotes/origin/dev");
    const run = await runFinish(env, ["--json", "--no-fetch"]);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain("origin/dev");
    expect(existsSync(mergeRequestFile(env))).toBe(false);
  });

  it("finish-intent-gate EC-8 a missing intent id exits 2", async () => {
    const { env } = completeEnv();
    const run = await runFinish(env, [], { intent: null });
    expect(run.code).toBe(2);
    expect(run.err).toContain("intent-id");
  });

  it("finish-intent-gate EC-8 an invalid intent id exits 2 naming it", async () => {
    const { env } = completeEnv();
    const run = await runFinish(env, [], { intent: "Bad_Id" });
    expect(run.code).toBe(2);
    expect(run.err).toContain("Bad_Id");
  });
});

describe("intent finish MR/PR text", () => {
  it("finish-intent-gate EC-8 --summary, --breaking and --verification fill their sections", async () => {
    const { env } = completeEnv();
    const run = await runFinish(env, [
      "--json",
      "--summary",
      "Adds the feature module.",
      "--breaking",
      "Option --old is removed",
      "--breaking",
      "Config key a is renamed",
      "--verification",
      "Ran the unit tests",
      "--verification",
      "Checked the docs",
    ]);
    expect(run.code, run.err).toBe(0);
    const body = FrontmatterDocument.parse(
      readFileSync(mergeRequestFile(env)),
    ).body.toString("utf8");
    expect(body).toContain("## Summary\n\nAdds the feature module.\n");
    expect(body).toContain(
      "## Breaking changes\n\n- Option --old is removed\n- Config key a is renamed\n",
    );
    expect(body).toContain(
      "## Verification\n\n- Ran the unit tests\n- Checked the docs\n",
    );
  });

  it("finish-intent-gate EC-8 without options the breaking and verification sections state None.", async () => {
    const { env } = completeEnv();
    const run = await runFinish(env, ["--json"]);
    expect(run.code, run.err).toBe(0);
    const body = FrontmatterDocument.parse(
      readFileSync(mergeRequestFile(env)),
    ).body.toString("utf8");
    expect(body).toContain("## Breaking changes\n\nNone.\n");
    expect(body).toContain("## Verification\n\nNone.\n");
  });

  it("finish-intent-gate EC-8 a summary with a forbidden pattern exits 3 and leaves an existing file unchanged", async () => {
    const { env } = completeEnv();
    writeFileSync(mergeRequestFile(env), "previous content\n");
    const tip = headOf(env.topicDir);
    const run = await runFinish(env, [
      "--json",
      "--summary",
      GENERATED + " by a tool",
    ]);
    expect(run.code, run.err).toBe(3);
    expect(readFileSync(mergeRequestFile(env), "utf8")).toBe(
      "previous content\n",
    );
    expect(headOf(env.topicDir)).toBe(tip);
  });

  it("finish-intent-gate EC-8 a run that passes replaces an existing file", async () => {
    const { env } = completeEnv();
    writeFileSync(mergeRequestFile(env), "previous content\n");
    const run = await runFinish(env, ["--json", "--summary", "Fresh text."]);
    expect(run.code, run.err).toBe(0);
    const text = readFileSync(mergeRequestFile(env), "utf8");
    expect(text).not.toContain("previous content");
    expect(text).toContain("Fresh text.");
  });
});
