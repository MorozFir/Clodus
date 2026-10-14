// EN: Tests of the rules of the repository git hooks (FR-17, stories repository-git-hooks AC-1..AC-4, EC-1..EC-5, EC-7):
// EN: `runGitHook` in process against real temporary repositories with the isolated git environment.
// RU: Тесты правил хуков git репозитория (FR-17, история repository-git-hooks AC-1..AC-4, EC-1..EC-5, EC-7):
// RU: `runGitHook` в процессе на настоящих временных репозиториях с изолированным окружением git.
import { spawnSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { loadGitConfig } from "../git/config/config.js";
import { classifyBranchName } from "../git/rules/branch-names.js";
import { validateCommitMessage } from "../git/rules/commit-message.js";
import { assertProperty } from "../git/test-helpers.js";
import {
  cleanupTempDirs,
  gitSync,
  gitTestEnv,
  makeRepo,
  makeTempDir,
  writeFiles,
} from "../shared/test-helpers.js";
import { runGitHook } from "./git-hook.js";

// EN: Signature text is built at run time so this file holds no literal attribution text.
// RU: Текст подписи собирается во время выполнения, поэтому файл не содержит буквального текста атрибуции.
const TRAILER_UC = ["Co", "Authored", "By"].join("-");
const TRAILER_LC = ["Co", "authored", "by"].join("-");

afterEach(cleanupTempDirs);

const ZERO = "0".repeat(40);
const MISSING = "1234567890abcdef1234567890abcdef12345678";
const TEMPLATE =
  "# Please enter the commit message for your changes. Lines starting\n# with '#' will be ignored, and an empty message aborts the commit.\n";
const SCISSORS = "# ------------------------ >8 ------------------------";
const GOOD = "feat(x): y\n";
const WORK_BRANCH = "feature/x--construction--core-work--demo-1a2b3c4d";

interface HookRun {
  readonly code: number;
  readonly err: string;
  readonly lines: string[];
}

async function run(
  repo: string,
  name: string,
  args: readonly string[],
  stdin = "",
): Promise<HookRun> {
  const chunks: string[] = [];
  const code = await runGitHook(name, args, {
    cwd: repo,
    env: gitTestEnv(),
    stdin: () => Promise.resolve(stdin),
    stderr: (text) => {
      chunks.push(text);
    },
  });
  const err = chunks.join("");
  return { code, err, lines: err.split("\n").filter((line) => line !== "") };
}

function yamlOf(...lines: string[]): string {
  return `schema: aidlc-git/v1\n${lines.join("\n")}\n`;
}

// EN: A repository on `branch` (created from `main`); `yaml` becomes `memory-bank/git.yaml` when given.
// RU: Репозиторий на ветке `branch` (создается от `main`); `yaml` становится `memory-bank/git.yaml`, если задан.
function makeProject(branch = "feature/x", yaml?: string): string {
  const repo = realpathSync(
    makeRepo(yaml === undefined ? {} : { "memory-bank/git.yaml": yaml }),
  );
  if (branch !== "main") {
    gitSync(repo, "checkout", "-q", "-b", branch);
  }
  return repo;
}

function messageFile(text: string): string {
  const dir = makeTempDir("aidlc-msg-");
  writeFiles(dir, { COMMIT_EDITMSG: text });
  return join(dir, "COMMIT_EDITMSG");
}

async function commitMsg(repo: string, text: string): Promise<HookRun> {
  return run(repo, "commit-msg", [messageFile(text)]);
}

const isCommitMessageLine = (line: string): boolean =>
  /^git hook \[commit-message\]: .+/.test(line);

// ---------------------------------------------------------------------------
// EN: repository-git-hooks AC-1: `commit-msg`.
// RU: repository-git-hooks AC-1: `commit-msg`.
// ---------------------------------------------------------------------------
describe("commit-msg hook", () => {
  it("accepts a conforming message", async () => {
    const repo = makeProject();
    const result = await commitMsg(
      repo,
      "feat(hooks): add the commit-msg rule\n\nBody line.\n",
    );
    expect(result.code, result.err).toBe(0);
    expect(result.err).toBe("");
  });

  it("refuses a subject that is not a conventional commit header and names the commit-message rule", async () => {
    const repo = makeProject();
    const result = await commitMsg(repo, "added some things\n");
    expect(result.code).toBe(1);
    expect(result.lines.length).toBeGreaterThan(0);
    expect(result.lines.every(isCommitMessageLine)).toBe(true);
  });

  it("refuses a type outside commit.types", async () => {
    const repo = makeProject();
    const result = await commitMsg(repo, "wip(x): y\n");
    expect(result.code).toBe(1);
    expect(result.err).toContain("[commit-message]");
    expect(result.err).toContain("wip");
  });

  it("refuses a missing scope when the scope is required", async () => {
    const repo = makeProject();
    const result = await commitMsg(repo, "feat: y\n");
    expect(result.code).toBe(1);
    expect(result.err).toContain("[commit-message]");
    expect(result.err).toContain("scope");
  });

  it("refuses an attribution trailer in the body", async () => {
    const repo = makeProject();
    const result = await commitMsg(
      repo,
      "feat(x): y\n\n" + TRAILER_UC + ": Someone <someone@example.invalid>\n",
    );
    expect(result.code).toBe(1);
    expect(result.err).toContain("[commit-message]");
    expect(result.err).toContain("forbidden pattern");
  });

  it("refuses a default git merge message", async () => {
    const repo = makeProject();
    const result = await commitMsg(repo, "Merge branch 'feature/y' into dev\n");
    expect(result.code).toBe(1);
    expect(result.err).toContain("[commit-message]");
  });

  it("accepts the generated merge messages of aidlc-git integrate for a bolt and for a stage", async () => {
    const repo = makeProject();
    const bolt = await commitMsg(
      repo,
      "merge(alpha-1a2b3c4d): integrate bolt core-work-1a2b3c4d\n\nA integrations/x/src/a.ts\nM docs/en/a.md\n",
    );
    const stage = await commitMsg(
      repo,
      "merge(alpha-1a2b3c4d): integrate stage inception\n\nA memory-bank/intents/alpha-1a2b3c4d/stories/s1.md\n",
    );
    expect(bolt.code, bolt.err).toBe(0);
    expect(stage.code, stage.err).toBe(0);
  });

  it("prints one line per problem in the form git hook [commit-message]: text", async () => {
    const repo = makeProject();
    const text = "wip: y\n\n" + TRAILER_LC + ": A\n";
    const expected = validateCommitMessage(
      text,
      await loadGitConfig(repo),
    ).problems;
    const result = await commitMsg(repo, text);
    expect(expected.length).toBeGreaterThanOrEqual(3);
    expect(result.code).toBe(1);
    expect(result.lines).toHaveLength(expected.length);
    expect(result.lines.every(isCommitMessageLine)).toBe(true);
  });

  it("property: accepts the file exactly when validateCommitMessage with the resolved cleanup mode accepts its text", async () => {
    const repo = makeProject();
    const fragments = [
      "feat(x): y",
      "fix: z",
      "wip(x): y",
      "Merge branch 'a'",
      TRAILER_LC + ": A",
      "# note",
      "body text",
      "TICKET-12",
      "",
      "  ",
    ];
    const variants = [
      { cleanup: "strip", mode: "strip" },
      { cleanup: "whitespace", mode: "message" },
      { cleanup: "verbatim", mode: "message" },
    ] as const;
    const yamls = [
      "",
      "commit:\n  scope: optional\n",
      "commit:\n  body_required: true\n",
      "commit:\n  types: [wip]\n  forbidden_patterns: ['TICKET-\\d+']\n",
    ];
    await assertProperty(
      fc.asyncProperty(
        fc.array(fc.constantFrom(...fragments), { minLength: 0, maxLength: 6 }),
        fc.constantFrom(...variants),
        fc.constantFrom(...yamls),
        async (lines, variant, extra) => {
          writeFiles(repo, {
            "memory-bank/git.yaml": `schema: aidlc-git/v1\n${extra}`,
          });
          gitSync(repo, "config", "commit.cleanup", variant.cleanup);
          const text = lines.join("\n");
          const config = await loadGitConfig(repo);
          const expected = validateCommitMessage(text, config, {
            cleanup: variant.mode,
          }).ok;
          const result = await commitMsg(repo, text);
          expect(result.code === 0).toBe(expected);
        },
      ),
      { numRuns: 30 },
    );
  });
});

// ---------------------------------------------------------------------------
// EN: repository-git-hooks EC-1: cleanup resolution of the message file.
// RU: repository-git-hooks EC-1: определение режима очистки файла сообщения.
// ---------------------------------------------------------------------------
describe("commit-msg cleanup resolution", () => {
  const withTrailerComment = `${GOOD}\n# ${TRAILER_LC}: A\n`;

  async function withConfig(
    settings: Record<string, string>,
    text: string,
  ): Promise<HookRun> {
    const repo = makeProject();
    for (const [key, value] of Object.entries(settings)) {
      gitSync(repo, "config", key, value);
    }
    return commitMsg(repo, text);
  }

  it("commit.cleanup strip ignores a forbidden pattern in a comment line and finds it on a kept line", async () => {
    const ignored = await withConfig(
      { "commit.cleanup": "strip" },
      withTrailerComment,
    );
    const found = await withConfig(
      { "commit.cleanup": "strip" },
      `${GOOD}\n${TRAILER_LC}: A\n`,
    );
    expect(ignored.code, ignored.err).toBe(0);
    expect(found.code).toBe(1);
  });

  it("commit.cleanup strip takes the first remaining non-blank line as the subject", async () => {
    const result = await withConfig(
      { "commit.cleanup": "strip" },
      "# note\n\n   \nfeat(x): y\n",
    );
    expect(result.code, result.err).toBe(0);
  });

  it("commit.cleanup strip removes the scissors tail", async () => {
    const result = await withConfig(
      { "commit.cleanup": "strip" },
      `${GOOD}\n${SCISSORS}\n${TRAILER_LC}: A\ndiff --git a/f b/f\n`,
    );
    expect(result.code, result.err).toBe(0);
  });

  it("commit.cleanup scissors removes only the scissors tail and keeps comment lines", async () => {
    const tail = await withConfig(
      { "commit.cleanup": "scissors" },
      `${GOOD}\n${SCISSORS}\n${TRAILER_LC}: A\ndiff --git a/f b/f\n`,
    );
    const comment = await withConfig(
      { "commit.cleanup": "scissors" },
      `${withTrailerComment}\n${SCISSORS}\nx\n`,
    );
    expect(tail.code, tail.err).toBe(0);
    expect(comment.code).toBe(1);
  });

  it("commit.cleanup whitespace removes nothing", async () => {
    const comment = await withConfig(
      { "commit.cleanup": "whitespace" },
      withTrailerComment,
    );
    const subject = await withConfig(
      { "commit.cleanup": "whitespace" },
      "# note\nfeat(x): y\n",
    );
    expect(comment.code).toBe(1);
    expect(subject.code).toBe(1);
  });

  it("commit.cleanup verbatim removes nothing, not even the scissors tail", async () => {
    const comment = await withConfig(
      { "commit.cleanup": "verbatim" },
      withTrailerComment,
    );
    const tail = await withConfig(
      { "commit.cleanup": "verbatim" },
      `${GOOD}\n${SCISSORS}\n${TRAILER_LC}: A\n`,
    );
    expect(comment.code).toBe(1);
    expect(tail.code).toBe(1);
  });

  it("without commit.cleanup a file with the editor template line is validated as strip and any other file as message", async () => {
    const templated = await withConfig(
      {},
      `${withTrailerComment}\n${TEMPLATE}`,
    );
    const plain = await withConfig({}, withTrailerComment);
    expect(templated.code, templated.err).toBe(0);
    expect(plain.code).toBe(1);
  });

  it("core.commentChar replaces the comment character under strip", async () => {
    const custom = await withConfig(
      { "commit.cleanup": "strip", "core.commentChar": ";" },
      `${GOOD}\n; ${TRAILER_LC}: A\n`,
    );
    const kept = await withConfig(
      { "commit.cleanup": "strip", "core.commentChar": ";" },
      withTrailerComment,
    );
    expect(custom.code, custom.err).toBe(0);
    expect(kept.code).toBe(1);
  });

  it("core.commentString replaces the comment string under strip", async () => {
    const custom = await withConfig(
      { "commit.cleanup": "strip", "core.commentString": "//" },
      `${GOOD}\n// ${TRAILER_LC}: A\n`,
    );
    const kept = await withConfig(
      { "commit.cleanup": "strip", "core.commentString": "//" },
      withTrailerComment,
    );
    expect(custom.code, custom.err).toBe(0);
    expect(kept.code).toBe(1);
  });

  it("core.commentChar auto takes the character of the template line", async () => {
    const template = TEMPLATE.replace(/^#/gm, ";");
    const custom = await withConfig(
      { "core.commentChar": "auto" },
      `${GOOD}\n; ${TRAILER_LC}: A\n\n${template}`,
    );
    const kept = await withConfig(
      { "core.commentChar": "auto" },
      `${withTrailerComment}\n${template}`,
    );
    expect(custom.code, custom.err).toBe(0);
    expect(kept.code).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// EN: repository-git-hooks AC-2, EC-2: `pre-commit`.
// RU: repository-git-hooks AC-2, EC-2: `pre-commit`.
// ---------------------------------------------------------------------------
describe("pre-commit hook", () => {
  it("refuses a commit on main and names the protected-branch rule", async () => {
    const repo = makeProject("main");
    const result = await run(repo, "pre-commit", []);
    expect(result.code).toBe(1);
    expect(result.lines).toHaveLength(1);
    expect(result.lines[0]).toMatch(/^git hook \[protected-branch\]: .*main/);
  });

  it("refuses a commit on dev", async () => {
    const repo = makeProject("dev");
    const result = await run(repo, "pre-commit", []);
    expect(result.code).toBe(1);
    expect(result.err).toContain("[protected-branch]");
  });

  it("refuses a commit on a branch listed in protected_branches of git.yaml", async () => {
    const repo = makeProject(
      "release/1.0.0",
      yamlOf("protected_branches: [main, dev, release/1.0.0]"),
    );
    const result = await run(repo, "pre-commit", []);
    expect(result.code).toBe(1);
    expect(result.err).toContain("[protected-branch]");
  });

  it("accepts a commit on a topic branch and on a work branch", async () => {
    const topic = await run(makeProject("feature/x"), "pre-commit", []);
    const work = await run(makeProject(WORK_BRANCH), "pre-commit", []);
    expect(topic.code, topic.err).toBe(0);
    expect(work.code, work.err).toBe(0);
  });

  it("refuses a branch whose name does not match FR-4 and prints the expected names", async () => {
    const repo = makeProject("my-branch");
    const result = await run(repo, "pre-commit", []);
    expect(result.code).toBe(1);
    expect(result.lines).toHaveLength(1);
    expect(result.lines[0]).toMatch(/^git hook \[branch-name\]: /);
    expect(result.err).toContain("feature/<name>");
  });

  it("accepts a detached HEAD while it refuses the protected branch it was detached from", async () => {
    const repo = makeProject("main");
    const onMain = await run(repo, "pre-commit", []);
    gitSync(repo, "checkout", "-q", "--detach");
    const detached = await run(repo, "pre-commit", []);
    expect(onMain.code).toBe(1);
    expect(detached.code, detached.err).toBe(0);
  });

  it("property: refuses exactly when the branch is protected or its name classifies as invalid", async () => {
    const repo = makeProject("main");
    const config = await loadGitConfig(repo);
    const word = fc.stringMatching(/^[a-z][a-z0-9]{0,6}(-[a-z0-9]{1,5}){0,2}$/);
    const names = fc.oneof(
      fc.constantFrom("main", "dev", "feature/x", WORK_BRANCH, "release/1.2.3"),
      word.map((value) => `feature/${value}`),
      word.map((value) => `fix/${value}`),
      word,
      word.map((value) => `team/${value}`),
      word.map((value) => `feature/${value}--build--${value}`),
    );
    let current = "main";
    await assertProperty(
      fc.asyncProperty(names, async (name) => {
        gitSync(repo, "checkout", "-q", "--detach");
        gitSync(repo, "branch", "-q", "-D", current);
        gitSync(repo, "checkout", "-q", "-b", name);
        current = name;
        const protectedOrInvalid =
          config.protected_branches.includes(name) ||
          classifyBranchName(name, config).kind === "invalid";
        const result = await run(repo, "pre-commit", []);
        expect(result.code !== 0).toBe(protectedOrInvalid);
      }),
      { numRuns: 25 },
    );
  });
});

// ---------------------------------------------------------------------------
// EN: repository-git-hooks AC-3, EC-3: `pre-push`.
// RU: repository-git-hooks AC-3, EC-3: `pre-push`.
// ---------------------------------------------------------------------------
interface PushProject {
  readonly repo: string;
  readonly c0: string;
  readonly c1: string;
  readonly c2: string;
  readonly side: string;
}

// EN: `main` at c0; `feature/x` holds c1, c2; `side` is a commit on c0 that is not an ancestor of c2.
// RU: `main` указывает на c0; `feature/x` содержит c1, c2; `side` - коммит на c0, не являющийся предком c2.
function makePushProject(yaml?: string): PushProject {
  const repo = makeProject("main", yaml);
  const c0 = gitSync(repo, "rev-parse", "HEAD");
  gitSync(repo, "checkout", "-q", "-b", "feature/x");
  gitSync(repo, "commit", "-q", "--allow-empty", "-m", "c1");
  const c1 = gitSync(repo, "rev-parse", "HEAD");
  gitSync(repo, "commit", "-q", "--allow-empty", "-m", "c2");
  const c2 = gitSync(repo, "rev-parse", "HEAD");
  gitSync(repo, "checkout", "-q", "--detach", c0);
  gitSync(repo, "commit", "-q", "--allow-empty", "-m", "side");
  const side = gitSync(repo, "rev-parse", "HEAD");
  gitSync(repo, "checkout", "-q", "feature/x");
  return { repo, c0, c1, c2, side };
}

const pushLine = (
  localRef: string,
  localId: string,
  remoteRef: string,
  remoteId: string,
): string => `${localRef} ${localId} ${remoteRef} ${remoteId}\n`;

async function push(project: PushProject, stdin: string): Promise<HookRun> {
  return run(
    project.repo,
    "pre-push",
    ["origin", "/nonexistent/remote.git"],
    stdin,
  );
}

function isAncestor(repo: string, ancestor: string, id: string): boolean {
  return (
    spawnSync("git", ["merge-base", "--is-ancestor", ancestor, id], {
      cwd: repo,
      env: gitTestEnv(),
    }).status === 0
  );
}

describe("pre-push hook", () => {
  it("refuses the update of a protected remote ref and names the protected-branch rule", async () => {
    const p = makePushProject();
    const result = await push(
      p,
      pushLine("refs/heads/feature/x", p.c2, "refs/heads/main", p.c0),
    );
    expect(result.code).toBe(1);
    expect(result.lines).toHaveLength(1);
    expect(result.lines[0]).toMatch(/^git hook \[protected-branch\]: .*main/);
  });

  it("refuses the deletion of a protected remote ref", async () => {
    const p = makePushProject();
    const result = await push(
      p,
      pushLine("(delete)", ZERO, "refs/heads/dev", p.c0),
    );
    expect(result.code).toBe(1);
    expect(result.err).toContain("[protected-branch]");
  });

  it("accepts a tag ref", async () => {
    const p = makePushProject();
    const result = await push(
      p,
      pushLine("refs/tags/v1.0.0", p.c2, "refs/tags/v1.0.0", ZERO),
    );
    expect(result.code, result.err).toBe(0);
  });

  it("accepts the deletion of a topic branch and of a branch with a non-conforming name", async () => {
    const p = makePushProject();
    const topic = await push(
      p,
      pushLine("(delete)", ZERO, "refs/heads/feature/x", p.c1),
    );
    const odd = await push(
      p,
      pushLine("(delete)", ZERO, "refs/heads/my-branch", p.c1),
    );
    expect(topic.code, topic.err).toBe(0);
    expect(odd.code, odd.err).toBe(0);
  });

  it("accepts a new branch whose remote id is all zeros", async () => {
    const p = makePushProject();
    const result = await push(
      p,
      pushLine("refs/heads/feature/x", p.c2, "refs/heads/feature/x", ZERO),
    );
    expect(result.code, result.err).toBe(0);
  });

  it("refuses a remote ref whose name does not match FR-4", async () => {
    const p = makePushProject();
    const result = await push(
      p,
      pushLine("refs/heads/feature/x", p.c2, "refs/heads/my-branch", ZERO),
    );
    expect(result.code).toBe(1);
    expect(result.lines[0]).toMatch(/^git hook \[branch-name\]: /);
    expect(result.err).toContain("feature/<name>");
  });

  it("refuses a remote id that is not present locally and advises to fetch first", async () => {
    const p = makePushProject();
    const result = await push(
      p,
      pushLine("refs/heads/feature/x", p.c2, "refs/heads/feature/x", MISSING),
    );
    expect(result.code).toBe(1);
    expect(result.lines[0]).toMatch(/^git hook \[force-push\]: /);
    expect(result.err).toContain("fetch first");
  });

  it("accepts a fast-forward update of a topic branch and of a work branch", async () => {
    const p = makePushProject();
    const topic = await push(
      p,
      pushLine("refs/heads/feature/x", p.c2, "refs/heads/feature/x", p.c1),
    );
    const work = await push(
      p,
      pushLine("refs/heads/feature/x", p.c2, `refs/heads/${WORK_BRANCH}`, p.c0),
    );
    expect(topic.code, topic.err).toBe(0);
    expect(work.code, work.err).toBe(0);
  });

  it("refuses a non-fast-forward update of a topic branch and names the force-push rule", async () => {
    const p = makePushProject();
    const result = await push(
      p,
      pushLine("refs/heads/feature/x", p.c2, "refs/heads/feature/x", p.side),
    );
    expect(result.code).toBe(1);
    expect(result.lines).toHaveLength(1);
    expect(result.lines[0]).toMatch(/^git hook \[force-push\]: .*feature\/x/);
  });

  it("checks every line and reports every problem", async () => {
    const p = makePushProject();
    const stdin = [
      pushLine("refs/heads/feature/x", p.c2, "refs/heads/main", p.c0),
      pushLine("refs/heads/feature/x", p.c2, "refs/heads/my-branch", ZERO),
      pushLine("refs/heads/feature/x", p.c2, "refs/heads/feature/x", p.side),
      pushLine("refs/tags/v1", p.c2, "refs/tags/v1", ZERO),
    ].join("");
    const result = await push(p, stdin);
    expect(result.code).toBe(1);
    expect(result.lines).toHaveLength(3);
    expect(result.err).toContain("[protected-branch]");
    expect(result.err).toContain("[branch-name]");
    expect(result.err).toContain("[force-push]");
  });

  it("refuses a malformed object id and accepts empty input", async () => {
    const p = makePushProject();
    const malformed = await push(
      p,
      pushLine(
        "refs/heads/feature/x",
        p.c2,
        "refs/heads/feature/x",
        "--output=pwned",
      ),
    );
    const empty = await push(p, "");
    expect(malformed.code).toBe(1);
    expect(existsSync(join(p.repo, "pwned"))).toBe(false);
    expect(empty.code, empty.err).toBe(0);
  });

  it("property: a topic or work ref update is accepted exactly when the remote id is all zeros or an ancestor of the local id", async () => {
    const p = makePushProject();
    const locals = [p.c0, p.c1, p.c2, p.side];
    const remotes = [...locals, ZERO, MISSING];
    const refs = [
      "refs/heads/feature/x",
      "refs/heads/fix/y",
      `refs/heads/${WORK_BRANCH}`,
    ];
    await assertProperty(
      fc.asyncProperty(
        fc.constantFrom(...refs),
        fc.constantFrom(...locals),
        fc.constantFrom(...remotes),
        async (ref, local, remote) => {
          const expected = remote === ZERO || isAncestor(p.repo, remote, local);
          const result = await push(p, pushLine(ref, local, ref, remote));
          expect(result.code === 0).toBe(expected);
        },
      ),
      { numRuns: 40 },
    );
  });

  it("property: protected heads are refused and tags are accepted for any ids", async () => {
    const p = makePushProject();
    const ids = [p.c0, p.c1, p.c2, p.side, ZERO, MISSING];
    await assertProperty(
      fc.asyncProperty(
        fc.constantFrom("refs/heads/main", "refs/heads/dev"),
        fc.constantFrom("refs/tags/v1", "refs/tags/release-2"),
        fc.constantFrom(...ids),
        fc.constantFrom(...ids),
        async (head, tag, local, remote) => {
          const refused = await push(p, pushLine(head, local, head, remote));
          const accepted = await push(p, pushLine(tag, local, tag, remote));
          expect(refused.code).toBe(1);
          expect(accepted.code).toBe(0);
        },
      ),
      { numRuns: 30 },
    );
  });
});

// ---------------------------------------------------------------------------
// EN: repository-git-hooks EC-4: invalid and missing `memory-bank/git.yaml`.
// RU: repository-git-hooks EC-4: некорректный и отсутствующий `memory-bank/git.yaml`.
// ---------------------------------------------------------------------------
describe("hooks and memory-bank/git.yaml", () => {
  const INVALID = yamlOf("base_branch: 5", "commit:", "  scope: sometimes");

  function expectConfigRefusal(result: HookRun): void {
    expect(result.code).toBe(1);
    expect(result.err).toContain("base_branch");
    expect(result.err).toContain("commit.scope");
  }

  it("commit-msg refuses with an invalid git.yaml and names the path of each error", async () => {
    const repo = makeProject("feature/x", INVALID);
    expectConfigRefusal(await commitMsg(repo, GOOD));
  });

  it("pre-commit refuses with an invalid git.yaml and names the path of each error", async () => {
    const repo = makeProject("feature/x", INVALID);
    expectConfigRefusal(await run(repo, "pre-commit", []));
  });

  it("pre-push refuses with an invalid git.yaml and names the path of each error", async () => {
    const p = makePushProject(INVALID);
    expectConfigRefusal(
      await push(
        p,
        pushLine("refs/heads/feature/x", p.c2, "refs/heads/feature/x", p.c1),
      ),
    );
  });

  it("applies the defaults without git.yaml", async () => {
    const repo = makeProject("main");
    const protectedBranch = await run(repo, "pre-commit", []);
    const wip = await commitMsg(repo, "wip(x): y\n");
    const good = await commitMsg(repo, GOOD);
    expect(protectedBranch.code).toBe(1);
    expect(wip.code).toBe(1);
    expect(good.code, good.err).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// EN: repository-git-hooks EC-5 (FR-21): the configuration drives the result.
// RU: repository-git-hooks EC-5 (FR-21): конфигурация определяет результат.
// ---------------------------------------------------------------------------
describe("hooks and the commit and branch rules of git.yaml", () => {
  async function both(
    text: string,
    yaml: string,
  ): Promise<{ plain: HookRun; configured: HookRun }> {
    const plain = await commitMsg(makeProject(), text);
    const configured = await commitMsg(makeProject("feature/x", yaml), text);
    return { plain, configured };
  }

  it("commit.types changes the accepted types", async () => {
    const wip = await both("wip(x): y\n", yamlOf("commit:", "  types: [wip]"));
    const feat = await both(GOOD, yamlOf("commit:", "  types: [wip]"));
    expect(wip.plain.code).toBe(1);
    expect(wip.configured.code, wip.configured.err).toBe(0);
    expect(feat.plain.code).toBe(0);
    expect(feat.configured.code).toBe(1);
  });

  it("commit.scope optional accepts a header without scope", async () => {
    const result = await both(
      "feat: y\n",
      yamlOf("commit:", "  scope: optional"),
    );
    expect(result.plain.code).toBe(1);
    expect(result.configured.code, result.configured.err).toBe(0);
  });

  it("commit.body_required refuses a message without a body", async () => {
    const result = await both(GOOD, yamlOf("commit:", "  body_required: true"));
    expect(result.plain.code).toBe(0);
    expect(result.configured.code).toBe(1);
  });

  it("commit.forbidden_patterns refuses a message that matches a configured pattern", async () => {
    const result = await both(
      "feat(x): y\n\nTICKET-12\n",
      yamlOf("commit:", "  forbidden_patterns: ['TICKET-\\d+']"),
    );
    expect(result.plain.code).toBe(0);
    expect(result.configured.code).toBe(1);
  });

  it("protected_branches changes the result of pre-commit and of pre-push", async () => {
    const yaml = yamlOf("protected_branches: [main, dev, feature/x]");
    const plainCommit = await run(makeProject(), "pre-commit", []);
    const configuredCommit = await run(
      makeProject("feature/x", yaml),
      "pre-commit",
      [],
    );
    const line = (p: PushProject): string =>
      pushLine("refs/heads/feature/x", p.c2, "refs/heads/feature/x", p.c1);
    const plain = makePushProject();
    const configured = makePushProject(yaml);
    const plainPush = await push(plain, line(plain));
    const configuredPush = await push(configured, line(configured));
    expect(plainCommit.code).toBe(0);
    expect(configuredCommit.code).toBe(1);
    expect(plainPush.code).toBe(0);
    expect(configuredPush.code).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// EN: repository-git-hooks EC-7: usage and output format.
// RU: repository-git-hooks EC-7: использование и формат вывода.
// ---------------------------------------------------------------------------
describe("aidlc-hook git-hook usage", () => {
  it("exits 2 with usage on stderr for an unknown hook name", async () => {
    const result = await run(makeProject(), "post-commit", []);
    expect(result.code).toBe(2);
    expect(result.err).toContain("commit-msg");
  });

  it("exits 2 with usage on stderr when commit-msg gets no message file", async () => {
    const result = await run(makeProject(), "commit-msg", []);
    expect(result.code).toBe(2);
    // EN: The usage text itself, not just any text, is on stderr (finding f-2896a1461918).
    // RU: В stderr именно текст использования, а не произвольный текст (замечание f-2896a1461918).
    expect(result.err).toContain(
      "usage: aidlc-hook git-hook <commit-msg|pre-commit|pre-push>",
    );
  });

  it("refuses with exit 1 when the message file cannot be read", async () => {
    const repo = makeProject();
    const result = await run(repo, "commit-msg", [
      join(repo, "absent-message"),
    ]);
    expect(result.code).toBe(1);
    expect(result.err).toContain("absent-message");
  });
});
