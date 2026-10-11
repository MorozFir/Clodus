// EN: Repro of the round 1 findings f-28143bc2e40a and f-bb2cc428cc01: the working directories of the `aidlc-git` calls of `bolt-complete.cjs`.
// RU: Воспроизведение находок раунда 1 f-28143bc2e40a и f-bb2cc428cc01: рабочие каталоги вызовов `aidlc-git` в `bolt-complete.cjs`.
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import {
  REPOSITORY_ROOT,
  cleanupTempDirs,
  makeExecutable,
  makeTempDir,
} from "../src/shared/test-helpers.js";

const SCRIPT = join(
  REPOSITORY_ROOT,
  ".specsmd",
  "aidlc",
  "scripts",
  "bolt-complete.cjs",
);
const INTENT = "rag-indexing-0a1b2c3d";
const UNIT = "indexer-core";
const STORY = "chunk-markdown-files";
const BOLT = "indexer-core-chunking-0a1b2c3d";
const BRANCH =
  "feature/rag-indexer--construction--indexer-core-chunking--rag-indexing-0a1b2c3d";

afterEach(() => {
  cleanupTempDirs();
});

function put(root: string, relative: string, content: string): void {
  const full = join(root, relative);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}

interface Call {
  readonly argv: string[];
  readonly cwd: string;
}

// EN: A project whose requirements.md carries the given lines inside its `git:` block (none when null).
// RU: Проект, чей requirements.md содержит заданные строки в блоке `git:` (ни одной при null).
function makeProject(topicLines: string | null): string {
  const root = makeTempDir("aidlc-fix1-");
  put(
    root,
    `memory-bank/bolts/${BOLT}/bolt.md`,
    `---\nid: ${BOLT}\nunit: ${UNIT}\nintent: ${INTENT}\nstatus: in-progress\nstories:\n  - ${STORY}\ngit:\n  branch: ${BRANCH}\n  worktree: ${root}\n---\n\n# Bolt\n`,
  );
  put(
    root,
    `memory-bank/intents/${INTENT}/units/${UNIT}/stories/${STORY}.md`,
    `---\nid: ${STORY}\nunit: ${UNIT}\nintent: ${INTENT}\nstatus: draft\nimplemented: false\n---\n\n# Story\n`,
  );
  put(
    root,
    `memory-bank/intents/${INTENT}/units/${UNIT}/unit-brief.md`,
    `---\nunit: ${UNIT}\nintent: ${INTENT}\nstatus: in-progress\n---\n\n# Unit\n`,
  );
  const gitBlock =
    topicLines === null
      ? ""
      : `git:\n  topic_branch: feature/rag-indexer\n${topicLines}`;
  put(
    root,
    `memory-bank/intents/${INTENT}/requirements.md`,
    `---\nintent: ${INTENT}\nstatus: in-progress\n${gitBlock}---\n\n# Requirements\n`,
  );
  return root;
}

// EN: A stand-in `aidlc-git` that records its argv and its working directory.
// RU: Заменитель `aidlc-git`, записывающий свой argv и рабочий каталог.
function installFakeGit(root: string): { bin: string; log: string } {
  const bin = join(root, "fake-bin", "aidlc-git");
  put(
    root,
    "fake-bin/aidlc-git",
    [
      "#!/usr/bin/env node",
      'const fs = require("node:fs");',
      "const argv = process.argv.slice(2);",
      'fs.appendFileSync(process.env.FAKE_GIT_LOG, JSON.stringify({ argv, cwd: process.cwd() }) + "\\n");',
      "process.exit(0);",
      "",
    ].join("\n"),
  );
  makeExecutable(bin);
  return { bin, log: join(root, "fake-bin", "calls.log") };
}

function recordedCalls(log: string): Call[] {
  if (!existsSync(log)) {
    return [];
  }
  return readFileSync(log, "utf8")
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => JSON.parse(line) as Call);
}

function run(root: string): {
  status: number | null;
  output: string;
  calls: Call[];
} {
  const fake = installFakeGit(root);
  const result = spawnSync("node", [SCRIPT, BOLT], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, AIDLC_GIT_BIN: fake.bin, FAKE_GIT_LOG: fake.log },
  });
  return {
    status: result.status,
    output: result.stdout + result.stderr,
    calls: recordedCalls(fake.log),
  };
}

describe("bolt-complete working directories of the aidlc-git calls", () => {
  test("f-28143bc2e40a f-bb2cc428cc01 commit runs in the bolt directory and integrate in the recorded topic worktree", () => {
    const root = makeProject("");
    const topic = makeTempDir("aidlc-fix1-topic-");
    put(
      root,
      `memory-bank/intents/${INTENT}/requirements.md`,
      `---\nintent: ${INTENT}\nstatus: in-progress\ngit:\n  topic_branch: feature/rag-indexer\n  topic_worktree: ${JSON.stringify(topic)}\n---\n\n# Requirements\n`,
    );
    const result = run(root);

    expect(result.status).toBe(0);
    const commit = result.calls.find((call) => call.argv[0] === "commit");
    const integrate = result.calls.find((call) => call.argv[0] === "integrate");
    expect(commit, "commit call").toBeDefined();
    expect(integrate, "integrate call").toBeDefined();
    expect(realpathSync(commit?.cwd ?? "")).toBe(realpathSync(root));
    expect(realpathSync(integrate?.cwd ?? "")).toBe(realpathSync(topic));
    expect(integrate?.cwd).not.toBe(commit?.cwd);
  });

  test("f-28143bc2e40a f-bb2cc428cc01 integrate is not called and the run fails when git.topic_worktree is not recorded", () => {
    const root = makeProject(null);
    const result = run(root);

    expect(result.calls.some((call) => call.argv[0] === "integrate")).toBe(
      false,
    );
    expect(result.status).toBe(1);
    expect(result.output).toContain("topic_worktree");
    expect(
      readFileSync(join(root, `memory-bank/bolts/${BOLT}/bolt.md`), "utf8"),
    ).toMatch(/^status: complete$/m);
  });

  test("f-28143bc2e40a f-bb2cc428cc01 integrate is not called and the run fails when git.topic_worktree is not a directory", () => {
    const root = makeProject(
      `  topic_worktree: ${JSON.stringify(join(makeTempDir("aidlc-fix1-gone-"), "absent"))}\n`,
    );
    const result = run(root);

    expect(result.calls.some((call) => call.argv[0] === "integrate")).toBe(
      false,
    );
    expect(result.status).toBe(1);
    expect(result.output).toContain("topic_worktree");
  });
});
