// EN: Wiring of the vendored construction skills and of `bolt-complete.cjs` to `aidlc-git` (wire-construction-skills).
// RU: Подключение вендоренных навыков construction и `bolt-complete.cjs` к `aidlc-git` (wire-construction-skills).
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import {
  REPOSITORY_ROOT,
  cleanupTempDirs,
  makeExecutable,
  makeTempDir,
} from "../src/shared/test-helpers.js";

const FLOW = join(REPOSITORY_ROOT, ".specsmd", "aidlc");
const SCRIPT = join(FLOW, "scripts", "bolt-complete.cjs");
const GLOBAL_OPTIONS = new Set(["json", "log-level", "help"]);
const INTENT = "rag-indexing-0a1b2c3d";
const UNIT = "indexer-core";
const STORY = "chunk-markdown-files";
const BOLT = "indexer-core-chunking-0a1b2c3d";
const BRANCH =
  "feature/rag-indexer--construction--indexer-core-chunking--rag-indexing-0a1b2c3d";

afterEach(() => {
  cleanupTempDirs();
});

function readFlow(relative: string): string {
  return readFileSync(join(FLOW, relative), "utf8").replace(/\\\r?\n\s*/g, " ");
}

// EN: Text between two markers; empty when the start marker is absent.
// RU: Текст между двумя маркерами; пусто, когда начальный маркер отсутствует.
function between(text: string, start: string, end: string): string {
  const from = text.indexOf(start);
  if (from < 0) {
    return "";
  }
  const to = text.indexOf(end, from + start.length);
  return to < 0 ? text.slice(from) : text.slice(from, to);
}

function callsOf(text: string, prefix: string): string[] {
  const found: string[] = [];
  for (const line of text.split("\n")) {
    const at = line.indexOf(`aidlc-git ${prefix}`);
    if (at >= 0) {
      found.push(line.slice(at));
    }
  }
  return found;
}

function acceptedOptions(command: string[]): Set<string> {
  const result = spawnSync(
    join(REPOSITORY_ROOT, "integrations", "specsmd", "bin", "aidlc-git"),
    [...command, "--help"],
    { cwd: REPOSITORY_ROOT, encoding: "utf8" },
  );
  const names = new Set<string>(GLOBAL_OPTIONS);
  for (const match of result.stdout.matchAll(/^\s+--([a-z][a-z-]*)/gm)) {
    names.add(match[1] ?? "");
  }
  return names;
}

function expectAccepted(calls: string[], command: string[], label: string) {
  expect(
    calls.length,
    `${label}: calls of ${command.join(" ")}`,
  ).toBeGreaterThan(0);
  const accepted = acceptedOptions(command);
  for (const call of calls) {
    for (const match of call.matchAll(/(?:^|[\s[])--([a-z][a-z-]*)/g)) {
      const option = match[1] ?? "";
      expect(accepted.has(option), `${label}: --${option} in "${call}"`).toBe(
        true,
      );
    }
  }
}

function put(root: string, relative: string, content: string): void {
  const full = join(root, relative);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}

interface BoltOptions {
  readonly id?: string;
  readonly git?: string;
  readonly stories?: readonly string[];
}

function writeBolt(root: string, options: BoltOptions = {}): string {
  const id = options.id ?? BOLT;
  const stories = options.stories ?? [STORY];
  const storyLines = stories.map((story) => `  - ${story}\n`).join("");
  const storyBlock =
    stories.length === 0 ? "stories: []\n" : `stories:\n${storyLines}`;
  put(
    root,
    `memory-bank/bolts/${id}/bolt.md`,
    `---\nid: ${id}\nunit: ${UNIT}\nintent: ${INTENT}\nstatus: in-progress\n${storyBlock}${options.git ?? ""}---\n\n# Bolt\n`,
  );
  return join(root, `memory-bank/bolts/${id}/bolt.md`);
}

const GIT_BLOCK = `git:\n  branch: ${BRANCH}\n  worktree: /tmp/worktree-of-the-bolt\n`;

function makeProject(options: BoltOptions = {}): {
  root: string;
  bolt: string;
} {
  const root = makeTempDir("aidlc-wiring-");
  const bolt = writeBolt(root, options);
  // EN: integrate runs in the topic worktree recorded in requirements.md; it must be an existing directory.
  // RU: integrate запускается в worktree topic, записанном в requirements.md; это должен быть существующий каталог.
  const topic = join(root, "topic-worktree");
  mkdirSync(topic, { recursive: true });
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
  put(
    root,
    `memory-bank/intents/${INTENT}/requirements.md`,
    `---\nintent: ${INTENT}\nstatus: in-progress\ngit:\n  topic_branch: feature/rag-indexer\n  topic_worktree: ${JSON.stringify(topic)}\n---\n\n# Requirements\n`,
  );
  return { root, bolt };
}

// EN: A stand-in `aidlc-git` that records its argv (one JSON array per line) and exits with a configured code.
// RU: Заменитель `aidlc-git`, записывающий свой argv (массив JSON на строку) и завершающийся с заданным кодом.
function installFakeGit(root: string): { bin: string; log: string } {
  const bin = join(root, "fake-bin", "aidlc-git");
  put(
    root,
    "fake-bin/aidlc-git",
    [
      "#!/usr/bin/env node",
      'const fs = require("node:fs");',
      "const argv = process.argv.slice(2);",
      'fs.appendFileSync(process.env.FAKE_GIT_LOG, JSON.stringify(argv) + "\\n");',
      'const code = Number(process.env["FAKE_EXIT_" + String(argv[0]).toUpperCase()] ?? "0");',
      "process.exit(code);",
      "",
    ].join("\n"),
  );
  makeExecutable(bin);
  return { bin, log: join(root, "fake-bin", "calls.log") };
}

function recordedCalls(log: string): string[][] {
  if (!existsSync(log)) {
    return [];
  }
  return readFileSync(log, "utf8")
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => JSON.parse(line) as string[]);
}

function runComplete(
  root: string,
  fake: { bin: string; log: string },
  args: string[],
  env: Record<string, string> = {},
): { status: number | null; output: string } {
  const result = spawnSync("node", [SCRIPT, ...args], {
    cwd: root,
    encoding: "utf8",
    env: {
      ...process.env,
      AIDLC_GIT_BIN: fake.bin,
      FAKE_GIT_LOG: fake.log,
      ...env,
    },
  });
  return { status: result.status, output: result.stdout + result.stderr };
}

function optionValue(argv: string[], option: string): string | undefined {
  const at = argv.indexOf(option);
  return at < 0 ? undefined : argv[at + 1];
}

describe("construction skills call aidlc-git", () => {
  test("bolt-start step 6, 9 and 10 name the aidlc-git calls", () => {
    const text = readFlow("skills/construction/bolt-start.md");
    const step6 = between(text, "### 6. ", "### 7. ");
    expect(step6).toMatch(/aidlc-git bolt start \S+/);
    expect(step6).toMatch(/worktree/i);

    // EN: Step 9 stages the artifacts, reads the staged diff, then commits.
    // RU: Шаг 9 индексирует артефакты, читает индексированный diff, затем делает коммит.
    const step9 = between(text, "### 9. ", "### 10. ");
    const add = step9.search(/git add\b/);
    const diff = step9.search(/git diff --cached/);
    const commit = step9.search(
      /aidlc-git commit --intent \S+ --bolt \S+ --stage \S+ --summary "[^"\n]+"/,
    );
    expect(add, "git add in step 9").toBeGreaterThanOrEqual(0);
    expect(diff, "git diff --cached after git add").toBeGreaterThan(add);
    expect(commit, "aidlc-git commit after the diff").toBeGreaterThan(diff);

    const step10 = between(text, "### 10. ", "## Update Construction Log");
    expect(step10).toMatch(/bolt-complete\.cjs/);
    expect(step10).toMatch(
      /aidlc-git commit --intent \S+ --bolt \S+ --stage complete --summary "[^"\n]+"/,
    );
    expect(step10).toMatch(
      /aidlc-git integrate --intent \S+ --bolt \S+ --summary "[^"\n]+"/,
    );
    expect(step10).toMatch(/exit (codes?|status)/i);
    expect(step10).toMatch(/without a `?git:`? block/i);

    expectAccepted(callsOf(text, "commit"), ["commit"], "bolt-start commit");
    expectAccepted(
      callsOf(text, "integrate"),
      ["integrate"],
      "bolt-start integrate",
    );
  });

  test("bolt-complete runs the completion commit and integrate and reports their exit codes", () => {
    for (const summary of [undefined, "done; touch pwned $(id) \"q\" 'r'"]) {
      const { root, bolt } = makeProject({ git: GIT_BLOCK });
      const fake = installFakeGit(root);
      const args =
        summary === undefined ? [BOLT] : [BOLT, "--summary", summary];
      const result = runComplete(root, fake, args);
      const label = summary ?? "default summary";

      expect(result.status, label).toBe(0);
      expect(readFileSync(bolt, "utf8"), label).toMatch(/^status: complete$/m);
      const calls = recordedCalls(fake.log);
      expect(calls.length, `${label}: number of calls`).toBe(2);
      const [commit, integrate] = calls as [string[], string[]];

      expect(commit[0], label).toBe("commit");
      expect(optionValue(commit, "--intent"), label).toBe(INTENT);
      expect(optionValue(commit, "--bolt"), label).toBe(BOLT);
      expect(optionValue(commit, "--stage"), label).toBe("complete");
      expect(integrate[0], label).toBe("integrate");
      expect(optionValue(integrate, "--intent"), label).toBe(INTENT);
      expect(optionValue(integrate, "--bolt"), label).toBe(BOLT);
      expect(integrate.includes("--stage"), label).toBe(false);

      const commitSummary = optionValue(commit, "--summary");
      const integrateSummary = optionValue(integrate, "--summary");
      expect(commitSummary, label).toBeDefined();
      expect(integrateSummary, label).toBeDefined();
      if (summary === undefined) {
        expect(commitSummary, label).toContain(BOLT);
      } else {
        // EN: The text is one argv element: no shell expands it.
        // RU: Текст остается одним элементом argv: оболочка его не раскрывает.
        expect(commitSummary, label).toBe(summary);
        expect(integrateSummary, label).toBe(summary);
        expect(existsSync(join(root, "pwned")), label).toBe(false);
      }
      expect(result.output, label).toContain("aidlc-git commit exit 0");
      expect(result.output, label).toContain("aidlc-git integrate exit 0");
    }
  });

  test("bolt-complete skips both calls without a git block and with a git block that has no branch", () => {
    const { root, bolt } = makeProject({ git: GIT_BLOCK });
    const fake = installFakeGit(root);
    const first = runComplete(root, fake, [BOLT]);
    expect(first.status).toBe(0);
    expect(recordedCalls(fake.log).length, "bolt with a git block").toBe(2);
    expect(readFileSync(bolt, "utf8")).toMatch(/^status: complete$/m);

    const noBlockId = "indexer-core-noblock-0a1b2c3d";
    const noBlock = writeBolt(root, { id: noBlockId, stories: [] });
    const noBlockRun = runComplete(root, fake, [noBlockId]);
    expect(noBlockRun.status).toBe(0);
    expect(readFileSync(noBlock, "utf8")).toMatch(/^status: complete$/m);
    expect(noBlockRun.output).not.toContain("aidlc-git commit exit");
    expect(noBlockRun.output).not.toContain("aidlc-git integrate exit");

    const noBranchId = "indexer-core-nobranch-0a1b2c3d";
    const noBranch = writeBolt(root, {
      id: noBranchId,
      stories: [],
      git: "git:\n  worktree: /tmp/worktree-of-the-bolt\n",
    });
    const noBranchRun = runComplete(root, fake, [noBranchId]);
    expect(noBranchRun.status).toBe(0);
    expect(readFileSync(noBranch, "utf8")).toMatch(/^status: complete$/m);
    expect(noBranchRun.output).not.toContain("aidlc-git commit exit");

    expect(
      recordedCalls(fake.log).length,
      "calls after the two skipped bolts",
    ).toBe(2);
  });

  test("bolt-complete exits 1 after the status updates when a call fails", () => {
    const cases = [
      { env: { FAKE_EXIT_COMMIT: "3" }, report: "aidlc-git commit exit 3" },
      {
        env: { FAKE_EXIT_INTEGRATE: "4" },
        report: "aidlc-git integrate exit 4",
      },
    ];
    for (const { env, report } of cases) {
      const { root, bolt } = makeProject({ git: GIT_BLOCK });
      const fake = installFakeGit(root);
      const result = runComplete(root, fake, [BOLT], env);
      expect(result.status, report).toBe(1);
      expect(result.output, report).toContain(report);
      expect(readFileSync(bolt, "utf8"), report).toMatch(/^status: complete$/m);
      expect(
        readFileSync(
          join(
            root,
            `memory-bank/intents/${INTENT}/units/${UNIT}/stories/${STORY}.md`,
          ),
          "utf8",
        ),
        report,
      ).toMatch(/^status: complete$/m);
    }

    // EN: A missing executable is a failed call as well.
    // RU: Отсутствующий исполняемый файл тоже считается неудачным вызовом.
    const { root, bolt } = makeProject({ git: GIT_BLOCK });
    const fake = installFakeGit(root);
    const missing = runComplete(
      root,
      { bin: join(root, "fake-bin", "absent"), log: fake.log },
      [BOLT],
    );
    expect(missing.status).toBe(1);
    expect(readFileSync(bolt, "utf8")).toMatch(/^status: complete$/m);
  });

  test("bolt-replan keeps the branch of a split or renamed bolt and takes new ids from id new and id check", () => {
    const text = readFlow("skills/construction/bolt-replan.md");
    const append = between(
      text,
      "## Action: Append New Bolts",
      "## Action: Split Bolt",
    );
    const split = between(
      text,
      "## Action: Split Bolt",
      "## Action: Reorder Bolts",
    );
    expect(split.length, "Split Bolt section").toBeGreaterThan(0);

    for (const [label, section] of [
      ["append", append],
      ["split", split],
    ] as const) {
      expect(section, label).toMatch(
        /aidlc-git id new --kind bolt --slug \S+ --unit \S+ --intent \S+/,
      );
      expect(section, label).toMatch(
        /aidlc-git id check --kind bolt --id \S+ --intent \S+/,
      );
    }
    expect(text).not.toContain(
      "git ls-tree -r --name-only dev memory-bank/bolts/",
    );

    // EN: An old bolt with a recorded branch keeps it until it is integrated or abandoned with confirmation.
    // RU: Старый болт с записанной веткой сохраняет ее, пока он не интегрирован или не отброшен с подтверждением.
    expect(split).toMatch(/git\.branch|`git:` block/);
    expect(split).toMatch(/keep/i);
    expect(split).toMatch(/until[^.\n]*integrated/i);
    expect(split).toMatch(/abandon/i);
    expect(split).toMatch(/confirmation/i);
    expect(split).toMatch(/never[^.\n]*(delet|renam)/i);

    expectAccepted(
      callsOf(text, "id new"),
      ["id", "new"],
      "bolt-replan id new",
    );
    expectAccepted(
      callsOf(text, "id check"),
      ["id", "check"],
      "bolt-replan id check",
    );
  });
});
