// EN: Trusted topic worktree compared with the bolt worktree by real path (story topic-level-symlink-in-bolt-worktree):
// EN: a `git.topic_worktree` at the base commit whose real path equals or lies below the bolt worktree is refused,
// EN: whatever its lexical form; a topic worktree outside the bolt worktree resolves as before.
// RU: Доверенное тематическое рабочее дерево сравнивается с рабочим деревом болта по реальному пути (история
// RU: topic-level-symlink-in-bolt-worktree): `git.topic_worktree` на базовом коммите, реальный путь которого совпадает с
// RU: рабочим деревом болта или лежит внутри него, отклоняется при любой лексической форме; тематическое рабочее дерево
// RU: вне рабочего дерева болта разрешается как прежде.
import {
  mkdirSync,
  readFileSync,
  realpathSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { runCli } from "../shared/cli.js";
import {
  SELECTION_BLOCK,
  cleanupTempDirs,
  gitSync,
  makeTempDir,
  writeFiles,
} from "../shared/test-helpers.js";
import { createGateCli } from "../gate/loop/gate-cli.js";
import { BOLT, Project } from "../gate/loop/test-helpers.js";
import { resolveTrustedLevel, type TrustedLevel } from "./trusted-root.js";

afterEach(cleanupTempDirs);

const INTENT = "demo-intent-1a2b3c4d";
const BOLT_MD = `memory-bank/bolts/${BOLT}/bolt.md`;
const REQUIREMENTS = `memory-bank/intents/${INTENT}/requirements.md`;
const STATE = `memory-bank/bolts/${BOLT}/verification/state.json`;
const BOLT_DIR = "wt";
const PROPERTY_TIMEOUT_MS = 120_000;

function requirements(
  level: string,
  topicBranch: string,
  topicWorktree: string,
): string {
  return `---\nintent: ${INTENT}\nstatus: construction\nautonomy: ${level}\ngit:\n  topic_branch: ${topicBranch}\n  base_branch: dev\n  topic_worktree: ${topicWorktree}\n---\n\n# Requirements\n`;
}

interface Bench {
  readonly project: Project;
  // EN: Main work tree on branch `main`, the topic worktree recorded at the first base commit.
  // RU: Главное рабочее дерево на ветке `main`, тематическое дерево, записанное на первом базовом коммите.
  readonly topic: string;
  // EN: Directory that holds the bolt worktree `wt`. RU: Каталог, содержащий рабочее дерево болта `wt`.
  readonly parent: string;
  readonly worktree: string;
  // EN: Directory outside both work trees for symlinks. RU: Каталог вне обоих рабочих деревьев для символических ссылок.
  readonly links: string;
}

async function gateIn(
  cwd: string,
  ...argv: string[]
): Promise<{ code: number; output: string }> {
  let output = "";
  const code = await runCli(createGateCli(), [...argv, "--json"], {
    stdout: (text) => {
      output += text;
    },
    stderr: (text) => {
      output += text;
    },
    env: { AIDLC_GATE_LOCK_TIMEOUT_MS: "400" },
    cwd,
  });
  return { code, output };
}

// EN: A topic work tree on `main` (level `supervised`) and an initialised bolt worktree `<parent>/wt` on `bolt/<bolt>`.
// RU: Тематическое рабочее дерево на `main` (уровень `supervised`) и инициализированное рабочее дерево болта
// RU: `<parent>/wt` на `bolt/<bolt>`.
async function bench(): Promise<Bench> {
  const project = new Project();
  const topic = realpathSync(project.root);
  project.write({
    [BOLT_MD]: `---\nid: ${BOLT}\nunit: demo-unit\nintent: ${INTENT}\nstatus: in-progress\ntype: tdd-verified-construction-bolt\n${SELECTION_BLOCK}---\n\n# Bolt\n`,
    [REQUIREMENTS]: requirements("supervised", "main", topic),
  });
  project.commitAll("attach the bolt to the intent");
  const parent = realpathSync(makeTempDir("aidlc-bolt-wt-"));
  const worktree = join(parent, BOLT_DIR);
  project.git("worktree", "add", "-q", "-b", `bolt/${BOLT}`, worktree);
  const run = await gateIn(worktree, "init", "--bolt", BOLT);
  expect(run.code, run.output).toBe(0);
  const links = realpathSync(makeTempDir("aidlc-links-"));
  return { project, topic, parent, worktree, links };
}

// EN: Commits `requirements.md` naming `topicWorktree` in the bolt worktree and makes that commit the base commit.
// RU: Фиксирует в рабочем дереве болта `requirements.md`, называющий `topicWorktree`, и делает этот коммит базовым.
function recordTopicWorktree(
  b: Bench,
  topicWorktree: string,
  topicBranch = "main",
): void {
  writeFiles(b.worktree, {
    [REQUIREMENTS]: requirements("supervised", topicBranch, topicWorktree),
  });
  gitSync(b.worktree, "add", REQUIREMENTS);
  gitSync(
    b.worktree,
    "commit",
    "-q",
    "--allow-empty",
    "-m",
    "record the topic worktree",
  );
  const base = gitSync(b.worktree, "rev-parse", "HEAD");
  const statePath = join(b.worktree, STATE);
  const state = JSON.parse(readFileSync(statePath, "utf8")) as Record<
    string,
    unknown
  >;
  writeFileSync(
    statePath,
    `${JSON.stringify({ ...state, base_commit: base }, null, 2)}\n`,
  );
}

function makeDir(path: string): string {
  mkdirSync(path, { recursive: true });
  return path;
}

function link(target: string, path: string): string {
  symlinkSync(target, path, "dir");
  return path;
}

// EN: The outcome must be a refusal whose reason names the bolt worktree.
// RU: Исход должен быть отказом, причина которого называет рабочее дерево болта.
function expectRefused(result: TrustedLevel, worktree: string): void {
  expect(result.status, JSON.stringify(result)).toBe("fail-closed");
  expect(result.status === "fail-closed" ? result.reason : "").toContain(
    worktree,
  );
}

// EN: The outcome must be trusted with `coordinatorRoot` equal to `root`.
// RU: Исход должен быть доверенным с `coordinatorRoot`, равным `root`.
function expectTrustedAt(result: TrustedLevel, root: string): void {
  expect(result.status, JSON.stringify(result)).toBe("trusted");
  expect(result.status === "trusted" ? result.coordinatorRoot : null).toBe(
    root,
  );
}

// EN: `fc.check` returns the run details instead of throwing, so a counterexample is reported by an assertion.
// RU: `fc.check` возвращает сведения о прогоне вместо исключения, поэтому контрпример сообщается проверкой.
function expectNoCounterexample<Ts>(details: fc.RunDetails<Ts>): void {
  const failure =
    details.errorInstance instanceof Error
      ? details.errorInstance.message
      : String(details.errorInstance);
  expect(
    details.failed,
    `counterexample ${JSON.stringify(details.counterexample)}: ${failure}`,
  ).toBe(false);
}

// EN: Records the `git.topic_worktree` that `prepare` returns and expects `resolveTrustedLevel` to refuse it.
// RU: Записывает `git.topic_worktree`, возвращенный `prepare`, и ожидает, что `resolveTrustedLevel` его отклонит.
async function expectTopicWorktreeRefused(
  prepare: (b: Bench) => string,
): Promise<void> {
  const b = await bench();
  recordTopicWorktree(b, prepare(b));

  const result = await resolveTrustedLevel(b.worktree, INTENT);

  expectRefused(result, b.worktree);
}

describe("topic-level-symlink-in-bolt-worktree#AC-1: a topic worktree resolving to or inside the bolt worktree is refused", () => {
  it("resolveTrustedLevel fails closed when git.topic_worktree is a symlink outside the bolt worktree that points to the bolt worktree", async () => {
    await expectTopicWorktreeRefused((b) =>
      link(b.worktree, join(b.links, "topic")),
    );
  });

  it("resolveTrustedLevel fails closed when git.topic_worktree is a symlink that points to a directory inside the bolt worktree", async () => {
    await expectTopicWorktreeRefused((b) =>
      link(
        makeDir(join(b.worktree, "nested", "topic")),
        join(b.links, "topic"),
      ),
    );
  });

  it("resolveTrustedLevel fails closed when a parent component of git.topic_worktree is a symlink to the directory holding the bolt worktree", async () => {
    await expectTopicWorktreeRefused(
      (b) => `${link(b.parent, join(b.links, "up"))}/${BOLT_DIR}`,
    );
  });

  it("resolveTrustedLevel fails closed when a parent component of git.topic_worktree is a symlink to the bolt worktree and the path ends inside it", async () => {
    await expectTopicWorktreeRefused((b) => {
      makeDir(join(b.worktree, "nested", "topic"));
      return `${link(b.worktree, join(b.links, "into"))}/nested/topic`;
    });
  });

  it("resolveTrustedLevel fails closed when git.topic_worktree is the bolt worktree itself", async () => {
    await expectTopicWorktreeRefused((b) => b.worktree);
  });

  it("resolveTrustedLevel fails closed when git.topic_worktree is a relative path that names a directory of the bolt worktree", async () => {
    await expectTopicWorktreeRefused((b) => {
      makeDir(join(b.worktree, "nested", "topic"));
      return "nested/topic";
    });
  });

  it(
    "property: for any lexical form of git.topic_worktree whose real path equals or lies below the bolt worktree resolveTrustedLevel fails closed",
    async () => {
      const b = await bench();
      const toWorktree = link(b.worktree, join(b.links, "to-worktree"));
      const toParent = link(b.parent, join(b.links, "to-parent"));
      const forms = fc.record({
        anchor: fc.constantFrom(
          "real",
          "link-to-worktree",
          "link-to-parent",
          "relative",
        ),
        segments: fc.array(fc.constantFrom("a", "b", "c"), { maxLength: 2 }),
        isDotted: fc.boolean(),
      });

      const details = await fc.check(
        fc.asyncProperty(forms, async ({ anchor, segments, isDotted }) => {
          makeDir(join(b.worktree, ...segments));
          const tail = [...(isDotted ? ["x", ".."] : []), ...segments];
          const base =
            anchor === "real"
              ? b.worktree
              : anchor === "link-to-worktree"
                ? toWorktree
                : anchor === "link-to-parent"
                  ? `${toParent}/${BOLT_DIR}`
                  : ".";
          recordTopicWorktree(b, [base, ...tail].join("/"));

          const result = await resolveTrustedLevel(b.worktree, INTENT);

          expectRefused(result, b.worktree);
        }),
        { numRuns: 12 },
      );

      expectNoCounterexample(details);
    },
    PROPERTY_TIMEOUT_MS,
  );
});

describe("topic-level-symlink-in-bolt-worktree#AC-2: a topic worktree outside the bolt worktree resolves as before", () => {
  it("a topic worktree named by its real path outside the bolt worktree stays trusted with the topic worktree as coordinatorRoot while a symlink to the bolt worktree is refused", async () => {
    const b = await bench();
    writeFiles(b.topic, {
      [REQUIREMENTS]: requirements("autonomous", "main", b.topic),
    });
    recordTopicWorktree(b, b.topic);

    const outside = await resolveTrustedLevel(b.worktree, INTENT);
    recordTopicWorktree(b, link(b.worktree, join(b.links, "topic")));
    const inside = await resolveTrustedLevel(b.worktree, INTENT);

    expect(outside).toEqual({
      status: "trusted",
      level: "autonomous",
      source: b.topic,
      coordinatorRoot: b.topic,
    });
    expectRefused(inside, b.worktree);
  });

  it("a topic worktree named through a symlink that resolves outside the bolt worktree stays trusted with the real topic worktree as coordinatorRoot while a symlink to the bolt worktree is refused", async () => {
    const b = await bench();
    writeFiles(b.topic, {
      [REQUIREMENTS]: requirements("autonomous", "main", b.topic),
    });
    recordTopicWorktree(b, link(b.topic, join(b.links, "topic")));

    const outside = await resolveTrustedLevel(b.worktree, INTENT);
    recordTopicWorktree(b, link(b.worktree, join(b.links, "bolt")));
    const inside = await resolveTrustedLevel(b.worktree, INTENT);

    expect(outside).toEqual({
      status: "trusted",
      level: "autonomous",
      source: b.topic,
      coordinatorRoot: b.topic,
    });
    expectRefused(inside, b.worktree);
  });

  it("a topic worktree in a sibling directory whose name starts with the bolt worktree name stays trusted while a directory inside the bolt worktree is refused", async () => {
    const b = await bench();
    const sibling = join(b.parent, `${BOLT_DIR}-other`);
    b.project.git("worktree", "add", "-q", "-b", "topic", sibling);
    recordTopicWorktree(b, sibling, "topic");

    const outside = await resolveTrustedLevel(b.worktree, INTENT);
    recordTopicWorktree(
      b,
      makeDir(join(b.worktree, `${BOLT_DIR}-other`)),
      "topic",
    );
    const inside = await resolveTrustedLevel(b.worktree, INTENT);

    expect(outside).toEqual({
      status: "trusted",
      level: "supervised",
      source: sibling,
      coordinatorRoot: sibling,
    });
    expectRefused(inside, b.worktree);
  });

  it(
    "property: for any lexical form of git.topic_worktree whose real path lies outside the bolt worktree resolveTrustedLevel stays trusted with that real path as coordinatorRoot while the same form inside the bolt worktree fails closed",
    async () => {
      const b = await bench();
      const sibling = makeDir(join(b.parent, `${BOLT_DIR}-other`));
      const toTopic = link(b.topic, join(b.links, "to-topic"));
      const toWorktree = link(b.worktree, join(b.links, "to-worktree"));
      const forms = fc.record({
        anchor: fc.constantFrom("real", "link", "name-prefix"),
        segments: fc.array(fc.constantFrom("a", "b", "c"), { maxLength: 2 }),
        isDotted: fc.boolean(),
      });

      const details = await fc.check(
        fc.asyncProperty(forms, async ({ anchor, segments, isDotted }) => {
          const tail = [...(isDotted ? ["x", ".."] : []), ...segments];
          const outsideRoot = anchor === "name-prefix" ? sibling : b.topic;
          const outsideBase = anchor === "link" ? toTopic : outsideRoot;
          const insideRoot =
            anchor === "name-prefix"
              ? join(b.worktree, `${BOLT_DIR}-other`)
              : b.worktree;
          const insideBase = anchor === "link" ? toWorktree : insideRoot;
          const outsideTarget = makeDir(join(outsideRoot, ...segments));
          makeDir(join(insideRoot, ...segments));

          recordTopicWorktree(b, [outsideBase, ...tail].join("/"));
          const outside = await resolveTrustedLevel(b.worktree, INTENT);
          recordTopicWorktree(b, [insideBase, ...tail].join("/"));
          const inside = await resolveTrustedLevel(b.worktree, INTENT);

          expectTrustedAt(outside, realpathSync(outsideTarget));
          expectRefused(inside, b.worktree);
        }),
        { numRuns: 12 },
      );

      expectNoCounterexample(details);
    },
    PROPERTY_TIMEOUT_MS,
  );
});
