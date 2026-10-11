// EN: Tests of story prepare-and-publish-pr for `aidlc-git pr prepare` (AC-1, EC-1, EC-2): temporary repositories with
// EN: real git and a bare local remote.
// RU: Тесты истории prepare-and-publish-pr для `aidlc-git pr prepare` (AC-1, EC-1, EC-2): временные репозитории с
// RU: настоящим git и локальным bare-remote.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { FrontmatterDocument } from "../../shared/frontmatter.js";
import { cleanupTempDirs, gitSync } from "../../shared/test-helpers.js";
import {
  BOLT_ID,
  BOLT_PATH,
  INTENT_ID,
  MERGE_REQUEST_PATH,
  TOPIC,
  breakRemote,
  completeTopic,
  deliveryBoltMd,
  headOf,
  makeDeliveryEnv,
  parseSingleJson,
  porcelain,
  runGitCli,
  writeAndCommit,
  type CliRun,
  type DeliveryEnv,
} from "../test-helpers.js";
import { GENERATED } from "../test-helpers.js";

afterEach(cleanupTempDirs);

function runPrepare(
  env: DeliveryEnv,
  extra: readonly string[] = [],
  options: { cwd?: string; intent?: string | null } = {},
): Promise<CliRun> {
  const intent = options.intent === undefined ? INTENT_ID : options.intent;
  return runGitCli(
    options.cwd ?? env.topicDir,
    [
      "pr",
      "prepare",
      ...(intent === null ? [] : ["--intent", intent]),
      ...extra,
    ],
    {},
    env.deps,
  );
}

const fileOf = (env: DeliveryEnv): string =>
  join(env.topicDir, MERGE_REQUEST_PATH);

function resultOf(run: CliRun): Record<string, unknown> {
  return parseSingleJson(run.out)["result"] as Record<string, unknown>;
}

function bodyOf(env: DeliveryEnv): string {
  return FrontmatterDocument.parse(readFileSync(fileOf(env))).body.toString(
    "utf8",
  );
}

// EN: A topic that has one commit of work but is not complete: no unit brief, an in-progress bolt, a docs file in one language.
// RU: Topic с одним коммитом работы, но не завершенный: нет unit-brief, болт in-progress, файл docs в одном языке.
function workingEnv(): DeliveryEnv {
  const env = makeDeliveryEnv();
  writeAndCommit(env.topicDir, {
    "src/work.ts": "export const work = 1;\n",
    "docs/en/only.md": "# Only\n",
    [BOLT_PATH]: deliveryBoltMd(BOLT_ID, { status: "in-progress" }),
  });
  return env;
}

describe("pr prepare", () => {
  it("prepare-and-publish-pr AC-1 writes title and body to a file under the intent directory and reports them", async () => {
    const env = workingEnv();
    const tip = headOf(env.topicDir);
    const run = await runPrepare(env, ["--json"]);
    expect(run.code, run.err).toBe(0);
    expect(parseSingleJson(run.out)).toMatchObject({
      command: "pr prepare",
      ok: true,
      exit_code: 0,
    });
    const result = resultOf(run);
    expect(result).toMatchObject({
      intent: INTENT_ID,
      topic: TOPIC,
      base: "dev",
      file: fileOf(env),
      title: `merge(${INTENT_ID}): merge ${TOPIC} into dev`,
      warnings: [],
    });
    expect(existsSync(fileOf(env))).toBe(true);
    expect(result["body"]).toBe(bodyOf(env));
    expect(bodyOf(env)).toContain("  A src/work.ts");
    expect(headOf(env.topicDir)).toBe(tip);
    expect(porcelain(env.topicDir)).toBe(`?? ${MERGE_REQUEST_PATH}`);
  });

  it("prepare-and-publish-pr EC-1 the file has the frontmatter schema, source, target and title and no tag", async () => {
    const env = workingEnv();
    const run = await runPrepare(env, ["--json"]);
    expect(run.code, run.err).toBe(0);
    const document = FrontmatterDocument.parse(readFileSync(fileOf(env)));
    expect(document.get("schema")).toBe("aidlc-merge-request/v1");
    expect(document.get("source")).toBe(TOPIC);
    expect(document.get("target")).toBe("dev");
    expect(document.get("title")).toBe(resultOf(run)["title"]);
    expect(document.get("tag")).toBeUndefined();
  });

  it("prepare-and-publish-pr EC-1 the body has the four sections and lists the changes of origin/dev...topic", async () => {
    const env = workingEnv();
    const run = await runPrepare(env, ["--json"]);
    expect(run.code, run.err).toBe(0);
    const body = bodyOf(env);
    const headings = body.split("\n").filter((line) => line.startsWith("## "));
    expect(headings).toEqual([
      "## Summary",
      "## Changes per module",
      "## Breaking changes",
      "## Verification",
    ]);
    const listed = gitSync(
      env.topicDir,
      "diff",
      "--name-status",
      "--no-renames",
      "origin/dev...HEAD",
    )
      .split("\n")
      .map((line) => line.replace("\t", " "));
    for (const entry of listed) {
      expect(body).toContain(`  ${entry}`);
    }
  });

  it("prepare-and-publish-pr AC-1 the text output names the file and the title", async () => {
    const env = workingEnv();
    const run = await runPrepare(env);
    expect(run.code, run.err).toBe(0);
    expect(run.out).toContain(fileOf(env));
    expect(run.out).toContain(`merge(${INTENT_ID}): merge ${TOPIC} into dev`);
  });

  it("prepare-and-publish-pr EC-2 the completion checks do not run: an incomplete bolt, a missing unit and a docs file in one language pass", async () => {
    const env = workingEnv();
    const run = await runPrepare(env, ["--json"]);
    expect(run.code, run.err).toBe(0);
  });

  it("prepare-and-publish-pr EC-2 an existing file is overwritten", async () => {
    const env = workingEnv();
    writeFileSync(fileOf(env), "stale content\n");
    const first = await runPrepare(env, ["--json", "--summary", "First text."]);
    expect(first.code, first.err).toBe(0);
    expect(bodyOf(env)).toContain("First text.");
    const second = await runPrepare(env, [
      "--json",
      "--summary",
      "Second text.",
    ]);
    expect(second.code, second.err).toBe(0);
    const text = readFileSync(fileOf(env), "utf8");
    expect(text).not.toContain("stale content");
    expect(text).not.toContain("First text.");
    expect(text).toContain("Second text.");
  });

  it("prepare-and-publish-pr EC-2 --summary, --breaking and --verification fill their sections", async () => {
    const env = workingEnv();
    const run = await runPrepare(env, [
      "--json",
      "--summary",
      "Adds the work module.",
      "--breaking",
      "Removes the old flag",
      "--verification",
      "Ran the unit tests",
      "--verification",
      "Read the diff",
    ]);
    expect(run.code, run.err).toBe(0);
    const body = bodyOf(env);
    expect(body).toContain("## Summary\n\nAdds the work module.\n");
    expect(body).toContain("## Breaking changes\n\n- Removes the old flag\n");
    expect(body).toContain(
      "## Verification\n\n- Ran the unit tests\n- Read the diff\n",
    );
  });

  it("prepare-and-publish-pr EC-2 a summary with a forbidden pattern exits 3 and leaves an existing file unchanged", async () => {
    const env = workingEnv();
    writeFileSync(fileOf(env), "previous content\n");
    const run = await runPrepare(env, [
      "--json",
      "--summary",
      GENERATED + " by a tool",
    ]);
    expect(run.code, run.err).toBe(3);
    expect(readFileSync(fileOf(env), "utf8")).toBe("previous content\n");
  });

  it("prepare-and-publish-pr EC-2 an unknown intent exits 3 naming it and writes nothing", async () => {
    const env = workingEnv();
    const run = await runPrepare(env, ["--json"], { intent: "ghost-9f8e7d6c" });
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain("ghost-9f8e7d6c");
    expect(porcelain(env.topicDir)).toBe("");
  });

  it("prepare-and-publish-pr EC-2 a current branch other than the recorded topic exits 3 naming both", async () => {
    const env = workingEnv();
    const run = await runPrepare(env, ["--json"], { cwd: env.repo });
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain(TOPIC);
    expect(run.err).toContain("main");
    expect(existsSync(join(env.repo, MERGE_REQUEST_PATH))).toBe(false);
  });

  it("prepare-and-publish-pr EC-2 a detached HEAD exits 3 naming the cause", async () => {
    const env = workingEnv();
    gitSync(env.topicDir, "checkout", "-q", "--detach");
    const run = await runPrepare(env, ["--json"]);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toMatch(/detached/i);
    expect(existsSync(fileOf(env))).toBe(false);
  });

  it("prepare-and-publish-pr EC-2 a failing git fetch exits 5 and writes nothing, --no-fetch skips it", async () => {
    const env = workingEnv();
    breakRemote(env.repo);
    const failed = await runPrepare(env, ["--json"]);
    expect(failed.code, failed.err).toBe(5);
    expect(existsSync(fileOf(env))).toBe(false);
    const skipped = await runPrepare(env, ["--json", "--no-fetch"]);
    expect(skipped.code, skipped.err).toBe(0);
    expect(existsSync(fileOf(env))).toBe(true);
  });

  it("prepare-and-publish-pr EC-2 a missing origin/dev exits 3 naming it", async () => {
    const env = workingEnv();
    gitSync(env.repo, "update-ref", "-d", "refs/remotes/origin/dev");
    const run = await runPrepare(env, ["--json", "--no-fetch"]);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain("origin/dev");
  });

  it("prepare-and-publish-pr EC-2 a missing --intent exits 2 and an invalid one exits 2 naming it", async () => {
    const env = workingEnv();
    const missing = await runPrepare(env, [], { intent: null });
    expect(missing.code).toBe(2);
    expect(missing.err).toContain("--intent");
    const invalid = await runPrepare(env, [], { intent: "Bad_Id" });
    expect(invalid.code).toBe(2);
    expect(invalid.err).toContain("Bad_Id");
  });

  it("prepare-and-publish-pr EC-2 a complete intent gives the same file as intent finish", async () => {
    const env = makeDeliveryEnv();
    completeTopic(env);
    const prepared = await runPrepare(env, [
      "--json",
      "--summary",
      "Same text.",
    ]);
    expect(prepared.code, prepared.err).toBe(0);
    const preparedText = readFileSync(fileOf(env), "utf8");
    const finished = await runGitCli(
      env.topicDir,
      ["intent", "finish", INTENT_ID, "--json", "--summary", "Same text."],
      {},
      env.deps,
    );
    expect(finished.code, finished.err).toBe(0);
    expect(readFileSync(fileOf(env), "utf8")).toBe(preparedText);
  });
});
