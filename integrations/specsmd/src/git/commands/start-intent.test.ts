// EN: Tests of stories intent-start-on-current-branch (AC-1..AC-7, EC-1..EC-6) and configurable-target-branch (AC-1..AC-4,
// EN: EC-1..EC-3, EC-5): `aidlc-git intent start` adopts the branch of the current work tree or creates `<type>/<name>`
// EN: from a protected branch, and records the topic and the target branch. Temporary repositories with a bare local
// EN: remote; the commands run in process.
// RU: Тесты историй intent-start-on-current-branch (AC-1..AC-7, EC-1..EC-6) и configurable-target-branch (AC-1..AC-4,
// RU: EC-1..EC-3, EC-5): `aidlc-git intent start` принимает ветку текущего рабочего дерева или создает `<type>/<name>`
// RU: от защищенной ветки и записывает ветку topic и целевую ветку. Временные репозитории с локальным bare-remote;
// RU: команды выполняются в процессе.
import { readFileSync, realpathSync, symlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  makeTempDir,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  STATE_V2,
  assertProperty,
  gitBlockOf,
  hasBranch,
  headsAndWorktrees,
  intentRequirementsMd,
  makeRealTempDir,
  makeRepoWithRemote,
  porcelain,
  runGitCli,
  workTreeFiles,
  type CliRun,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const INTENT = "x-1234abcd";
const REQUIREMENTS = `memory-bank/intents/${INTENT}/requirements.md`;
const ACCEPTED_FORMS = ["feature/<name>", "fix/<name>", "hotfix/<name>"];

interface IntentRepo {
  readonly repo: string;
  readonly bare: string;
}

// EN: A repository with a bare `origin` (branch `dev`), checked out on `branch`: `dev` is created from `origin/dev`,
// EN: `detached` detaches `HEAD`, any other name is created from `main`. `memory-bank/git.yaml` holds `config`.
// RU: Репозиторий с bare `origin` (ветка `dev`), выбранный на `branch`: `dev` создается от `origin/dev`, `detached`
// RU: отсоединяет `HEAD`, любое другое имя создается от `main`. `memory-bank/git.yaml` содержит `config`.
function intentRepo(
  options: {
    branch?: string;
    config?: readonly string[];
    files?: Record<string, string>;
  } = {},
): IntentRepo {
  const made = makeRepoWithRemote({
    "memory-bank/git.yaml": [
      "schema: aidlc-git/v1",
      "worktree_provider: git",
      ...(options.config ?? []),
      "",
    ].join("\n"),
    ...options.files,
  });
  const repo = realpathSync(made.repo);
  gitSync(repo, "config", "user.name", "Test");
  gitSync(repo, "config", "user.email", "test@example.invalid");
  const branch = options.branch ?? "feature/x";
  if (branch === "dev") {
    gitSync(repo, "checkout", "-q", "-b", "dev", "origin/dev");
  } else if (branch === "detached") {
    gitSync(repo, "checkout", "-q", "--detach");
  } else if (branch !== "main") {
    gitSync(repo, "checkout", "-q", "-b", branch);
  }
  return { repo, bare: made.bare };
}

function intentStart(
  cwd: string,
  args: readonly string[] = [],
  env: NodeJS.ProcessEnv = {},
): Promise<CliRun> {
  return runGitCli(cwd, ["intent", "start", "--intent", INTENT, ...args], env);
}

interface Snapshot {
  readonly git: { heads: string; worktrees: string };
  readonly head: string;
  readonly files: Record<string, string>;
  readonly status: string;
}

// EN: Local refs, worktree list, `HEAD` and the bytes of the work tree; a refused command leaves all of them unchanged.
// RU: Локальные ссылки, список worktree, `HEAD` и байты рабочего дерева; отклоненная команда не меняет ничего из этого.
function snapshot(repo: string): Snapshot {
  return {
    git: headsAndWorktrees(repo),
    head: gitSync(repo, "rev-parse", "HEAD"),
    files: workTreeFiles(repo),
    status: porcelain(repo),
  };
}

const blockOf = (repo: string): Record<string, unknown> =>
  gitBlockOf(join(repo, REQUIREMENTS));

const symbolicHead = (repo: string): string =>
  gitSync(repo, "symbolic-ref", "HEAD");

// EN: A refusal is a reasoned answer of `intent start`, not the usage error of an unknown command.
// RU: Отказ - обоснованный ответ `intent start`, а не ошибка использования неизвестной команды.
function expectRefusal(run: CliRun, code: number): void {
  expect(run.code, run.err).toBe(code);
  expect(run.err).not.toContain("unknown command");
}

describe("intent start on a branch that is not protected", () => {
  it.each([
    {
      label: "an existing requirements.md without a git block",
      files: { [REQUIREMENTS]: intentRequirementsMd(undefined, INTENT) },
    },
    { label: "no requirements.md", files: {} },
  ])(
    "intent-start-on-current-branch#AC-1 with $label adopts feature/x, leaves refs and worktrees unchanged and records only the v2 keys",
    async ({ files }) => {
      const { repo } = intentRepo({ files });
      const before = headsAndWorktrees(repo);
      const run = await intentStart(repo);
      expect(run.code, run.err).toBe(0);
      expect(headsAndWorktrees(repo)).toEqual(before);
      expect(symbolicHead(repo)).toBe("refs/heads/feature/x");
      expect(blockOf(repo)).toEqual({
        schema: STATE_V2,
        topic_branch: "feature/x",
        target_branch: "dev",
        topic_worktree: repo,
      });
    },
  );

  it.each([
    { label: "--type", args: ["--type", "feature"] },
    { label: "--name", args: ["--name", "y"] },
    { label: "--type and --name", args: ["--type", "feature", "--name", "y"] },
  ])(
    "intent-start-on-current-branch#AC-4 $label on a branch that is not protected exits 2 saying the branch is adopted and nothing is written",
    async ({ args }) => {
      const { repo } = intentRepo();
      const before = snapshot(repo);
      const run = await intentStart(repo, args);
      expectRefusal(run, 2);
      expect(run.err).toMatch(/adopt/i);
      expect(run.err).toMatch(/protected branch/i);
      expect(snapshot(repo)).toEqual(before);
    },
  );

  it("intent-start-on-current-branch#EC-1 uncommitted changes of the adopted branch are allowed, nothing is committed and the block is written to the work tree", async () => {
    const { repo } = intentRepo();
    writeFiles(repo, { "README.md": "changed\n", "scratch.txt": "draft\n" });
    const head = gitSync(repo, "rev-parse", "HEAD");
    const run = await intentStart(repo);
    expect(run.code, run.err).toBe(0);
    expect(gitSync(repo, "rev-parse", "HEAD")).toBe(head);
    expect(readFileSync(join(repo, "README.md"), "utf8")).toBe("changed\n");
    expect(readFileSync(join(repo, "scratch.txt"), "utf8")).toBe("draft\n");
    expect(blockOf(repo)).toMatchObject({ topic_branch: "feature/x" });
    expect(porcelain(repo)).toContain(REQUIREMENTS);
  });

  it("intent-start-on-current-branch#EC-3 an old work branch as the current branch exits 3: a work branch cannot be a topic branch", async () => {
    const work = `feature/x--construction--a-b--${INTENT}`;
    const { repo } = intentRepo({ branch: work });
    const before = snapshot(repo);
    const run = await intentStart(repo);
    expectRefusal(run, 3);
    expect(run.err).toContain(work);
    expect(run.err).toMatch(/work branch/i);
    expect(snapshot(repo)).toEqual(before);
  });

  it("intent-start-on-current-branch#EC-6 a requirements.md that is a symbolic link is refused with exit 3 and nothing is written", async () => {
    const outside = makeTempDir("aidlc-outside-");
    const target = join(outside, "target.md");
    writeFiles(outside, { "target.md": "outside\n" });
    const { repo } = intentRepo();
    writeFiles(repo, { [`${dirname(REQUIREMENTS)}/.keep`]: "" });
    symlinkSync(target, join(repo, REQUIREMENTS));
    const before = snapshot(repo);
    const run = await intentStart(repo);
    expectRefusal(run, 3);
    expect(run.err).toContain("requirements.md");
    expect(snapshot(repo)).toEqual(before);
    expect(readFileSync(target, "utf8")).toBe("outside\n");
  });
});

describe("intent start on a protected branch", () => {
  it("intent-start-on-current-branch#AC-2 --type feature --name y on dev creates feature/y at the dev head, switches the current work tree to it and adds no worktree", async () => {
    const { repo } = intentRepo({ branch: "dev" });
    const dev = gitSync(repo, "rev-parse", "refs/heads/dev");
    const worktrees = gitSync(repo, "worktree", "list", "--porcelain").replace(
      /branch refs\/heads\/dev/,
      "branch refs/heads/feature/y",
    );
    const run = await intentStart(repo, ["--type", "feature", "--name", "y"]);
    expect(run.code, run.err).toBe(0);
    expect(gitSync(repo, "rev-parse", "refs/heads/feature/y")).toBe(dev);
    expect(gitSync(repo, "rev-parse", "refs/heads/dev")).toBe(dev);
    expect(symbolicHead(repo)).toBe("refs/heads/feature/y");
    expect(gitSync(repo, "worktree", "list", "--porcelain")).toBe(worktrees);
    expect(blockOf(repo)).toMatchObject({
      schema: STATE_V2,
      topic_branch: "feature/y",
    });
  });

  it("intent-start-on-current-branch#AC-3 dev without --type and --name exits 2 naming the options and creates no branch or file", async () => {
    const { repo } = intentRepo({ branch: "dev" });
    const before = snapshot(repo);
    const run = await intentStart(repo);
    expectRefusal(run, 2);
    expect(run.err).toContain("--type feature|fix|hotfix --name <kebab-name>");
    expect(snapshot(repo)).toEqual(before);
  });

  it.each([
    {
      label: "--type release",
      args: ["--type", "release", "--name", "y"],
      code: 2,
      named: "release",
    },
    {
      label: "an unknown --type",
      args: ["--type", "chore", "--name", "y"],
      code: 2,
      named: "chore",
    },
    {
      label: "a --name with upper case and an underscore",
      args: ["--type", "feature", "--name", "Bad_Name"],
      code: 2,
      named: "Bad_Name",
    },
    {
      label: "a --name with a double dash",
      args: ["--type", "feature", "--name", "y--z"],
      code: 2,
      named: "y--z",
    },
    {
      label: "a <type>/<name> that exists locally",
      args: ["--type", "feature", "--name", "taken"],
      code: 3,
      named: "feature/taken",
    },
  ])(
    "intent-start-on-current-branch#AC-5 $label on dev exits $code and creates no branch or file",
    async ({ args, code, named }) => {
      const { repo } = intentRepo({ branch: "dev" });
      gitSync(repo, "branch", "feature/taken", "main");
      const before = snapshot(repo);
      const run = await intentStart(repo, args);
      expectRefusal(run, code);
      expect(run.err).toContain(named);
      expect(snapshot(repo)).toEqual(before);
    },
  );

  it("intent-start-on-current-branch#EC-2 --type hotfix on dev exits 3 because hotfix branches start from main, while on main the hotfix branch is created", async () => {
    const onDev = intentRepo({ branch: "dev" });
    const before = snapshot(onDev.repo);
    const refused = await intentStart(onDev.repo, [
      "--type",
      "hotfix",
      "--name",
      "urgent",
    ]);
    expectRefusal(refused, 3);
    expect(refused.err).toContain("main");
    expect(snapshot(onDev.repo)).toEqual(before);

    const onMain = intentRepo({ branch: "main" });
    const main = gitSync(onMain.repo, "rev-parse", "refs/heads/main");
    const created = await intentStart(onMain.repo, [
      "--type",
      "hotfix",
      "--name",
      "urgent",
    ]);
    expect(created.code, created.err).toBe(0);
    expect(gitSync(onMain.repo, "rev-parse", "refs/heads/hotfix/urgent")).toBe(
      main,
    );
    expect(symbolicHead(onMain.repo)).toBe("refs/heads/hotfix/urgent");
  });
});

describe("intent start on a branch that cannot be a topic branch", () => {
  it.each([
    { label: "a detached HEAD", branch: "detached", reason: /detached/i },
    {
      label: "a bolt branch",
      branch: "bolt/core-naming-1234abcd",
      reason: /bolt\/core-naming-1234abcd/,
    },
    { label: "an invalid branch name", branch: "wip", reason: /wip/ },
  ])(
    "intent-start-on-current-branch#AC-6 $label exits 3 with the reason and the accepted forms and nothing is written",
    async ({ branch, reason }) => {
      const { repo } = intentRepo({ branch });
      const before = snapshot(repo);
      const run = await intentStart(repo);
      expectRefusal(run, 3);
      expect(run.err).toMatch(reason);
      for (const form of ACCEPTED_FORMS) {
        expect(run.err).toContain(form);
      }
      expect(snapshot(repo)).toEqual(before);
    },
  );
});

describe("intent start of an intent that is already started", () => {
  const STARTED = (repo: string): string =>
    intentRequirementsMd(
      {
        schema: STATE_V2,
        topic_branch: "feature/x",
        target_branch: "dev",
        topic_worktree: repo,
      },
      INTENT,
    );

  it("intent-start-on-current-branch#AC-7 a second run on the recorded topic branch reports already started and leaves requirements.md byte-identical; on another branch it exits 3 naming the recorded topic branch", async () => {
    const { repo } = intentRepo();
    writeFiles(repo, { [REQUIREMENTS]: STARTED(repo) });
    gitSync(repo, "add", "-A");
    gitSync(repo, "commit", "-q", "-m", "record the intent");
    const bytes = readFileSync(join(repo, REQUIREMENTS));
    const again = await intentStart(repo);
    expect(again.code, again.err).toBe(0);
    expect(again.out + again.err).toMatch(/already started/i);
    expect(readFileSync(join(repo, REQUIREMENTS)).equals(bytes)).toBe(true);

    gitSync(repo, "checkout", "-q", "-b", "feature/z");
    const before = snapshot(repo);
    const other = await intentStart(repo);
    expectRefusal(other, 3);
    expect(other.err).toContain("feature/x");
    expect(snapshot(repo)).toEqual(before);
  });

  it("intent-start-on-current-branch#EC-5 a second work tree whose tree holds the recorded block exits 3, a work tree on another branch without the block starts the intent", async () => {
    const { repo } = intentRepo({ branch: "feature/a" });
    const first = await intentStart(repo);
    expect(first.code, first.err).toBe(0);
    gitSync(repo, "add", "-A");
    gitSync(repo, "commit", "-q", "-m", "record the intent");
    const area = makeRealTempDir("aidlc-wt-");
    const seeing = join(area, "b");
    gitSync(
      repo,
      "worktree",
      "add",
      "-q",
      "-b",
      "feature/b",
      seeing,
      "feature/a",
    );
    const before = snapshot(seeing);
    const second = await intentStart(seeing);
    expectRefusal(second, 3);
    expect(second.err).toContain("feature/a");
    expect(snapshot(seeing)).toEqual(before);

    const blind = join(area, "c");
    gitSync(
      repo,
      "worktree",
      "add",
      "-q",
      "-b",
      "feature/c",
      blind,
      "origin/dev",
    );
    const third = await intentStart(blind);
    expect(third.code, third.err).toBe(0);
    expect(blockOf(blind)).toMatchObject({ topic_branch: "feature/c" });
  });

  it("intent-start-on-current-branch#AC-7 property: a repeated intent start on the recorded topic branch leaves requirements.md byte-identical", async () => {
    const kebab = fc.stringMatching(
      /^[a-z][a-z0-9]{0,5}(-[a-z0-9]{1,5}){0,2}$/,
    );
    const line = fc.stringMatching(/^[A-Za-z0-9 .,#()-]{0,30}$/);
    await assertProperty(
      fc.asyncProperty(
        fc.record({
          topic: kebab.map((name) => `feature/${name}`),
          target: fc.constantFrom("dev", "main"),
          phase: fc.constantFrom("inception", "construction", "operations"),
          body: fc.array(line, { maxLength: 4 }),
          commit: fc.boolean(),
        }),
        async ({ topic, target, phase, body, commit }) => {
          const { repo } = intentRepo({ branch: topic });
          const text = [
            "---",
            `intent: ${INTENT}`,
            `phase: ${phase}`,
            "# kept comment",
            "git:",
            `  schema: ${STATE_V2}`,
            `  topic_branch: ${topic}`,
            `  target_branch: ${target}`,
            `  topic_worktree: ${JSON.stringify(repo)}`,
            "---",
            "",
            "# Requirements",
            ...body,
            "",
          ].join("\n");
          writeFiles(repo, { [REQUIREMENTS]: text });
          if (commit) {
            gitSync(repo, "add", "-A");
            gitSync(repo, "commit", "-q", "-m", "record the intent");
          }
          const run = await intentStart(repo);
          expect(run.code, run.err).toBe(0);
          expect(run.out + run.err).toMatch(/already started/i);
          expect(readFileSync(join(repo, REQUIREMENTS), "utf8")).toBe(text);
        },
      ),
      { numRuns: 6 },
    );
  });
});

describe("intent start argument checks", () => {
  it.each([{ intent: "Bad_Id" }, { intent: "../x" }])(
    "intent-start-on-current-branch#EC-4 the intent id $intent exits 2 before any git call",
    async ({ intent }) => {
      const cwd = makeTempDir("aidlc-nogit-");
      const run = await runGitCli(
        cwd,
        ["intent", "start", "--intent", intent],
        {
          GIT_CEILING_DIRECTORIES: dirname(cwd),
        },
      );
      expectRefusal(run, 2);
      expect(run.err).toContain(intent);
    },
  );
});

describe("intent start property of refusals", () => {
  interface Refused {
    readonly branch: string;
    readonly args: readonly string[];
    readonly code: number;
    readonly arrange?: (repo: string) => void;
  }

  const kebab = fc.stringMatching(/^[a-z][a-z0-9]{0,5}(-[a-z0-9]{1,5}){0,2}$/);
  const refusals: fc.Arbitrary<Refused> = fc.oneof(
    fc.constant<Refused>({ branch: "dev", args: [], code: 2 }),
    fc.constant<Refused>({ branch: "detached", args: [], code: 3 }),
    fc.constantFrom("release", "chore", "Feature").map((type) => ({
      branch: "dev",
      args: ["--type", type, "--name", "y"],
      code: 2,
    })),
    fc.stringMatching(/^[A-Z_][A-Za-z_]{0,6}$/).map((name) => ({
      branch: "dev",
      args: ["--type", "fix", "--name", name],
      code: 2,
    })),
    fc.tuple(kebab, kebab).map(([left, right]) => ({
      branch: "dev",
      args: ["--type", "feature", "--name", `${left}--${right}`],
      code: 2,
    })),
    kebab.map((name) => ({
      branch: "dev",
      args: ["--type", "feature", "--name", name],
      code: 3,
      arrange: (repo: string) => {
        gitSync(repo, "branch", `feature/${name}`, "main");
      },
    })),
    kebab.map((name) => ({
      branch: `feature/${name}`,
      args: ["--name", name],
      code: 2,
    })),
    fc
      .stringMatching(/^[a-z]{1,8}$/)
      .filter((name) => name !== "main" && name !== "dev")
      .map((name) => ({ branch: name, args: [], code: 3 })),
    kebab.map((name) => ({ branch: `bolt/${name}`, args: [], code: 3 })),
  );

  it("intent-start-on-current-branch#AC-1 property: any refused intent start (exit 2 or 3) leaves the local refs, the worktree list and the bytes of the work tree unchanged", async () => {
    await assertProperty(
      fc.asyncProperty(refusals, async (refused) => {
        const { repo } = intentRepo({ branch: refused.branch });
        refused.arrange?.(repo);
        const before = snapshot(repo);
        const run = await intentStart(repo, refused.args);
        expectRefusal(run, refused.code);
        expect(snapshot(repo)).toEqual(before);
      }),
      { numRuns: 12 },
    );
  });
});

describe("the target branch of intent start", () => {
  it("configurable-target-branch#AC-1 without target_branch and base_branch in git.yaml the recorded target_branch is dev", async () => {
    const { repo } = intentRepo();
    const run = await intentStart(repo);
    expect(run.code, run.err).toBe(0);
    expect(blockOf(repo)["target_branch"]).toBe("dev");
  });

  it("configurable-target-branch#AC-2 target_branch main of git.yaml is recorded, and --target feature/other overrides it", async () => {
    const configured = intentRepo({ config: ["target_branch: main"] });
    const first = await intentStart(configured.repo);
    expect(first.code, first.err).toBe(0);
    expect(blockOf(configured.repo)["target_branch"]).toBe("main");

    const overridden = intentRepo({ config: ["target_branch: main"] });
    gitSync(overridden.repo, "branch", "feature/other", "main");
    const second = await intentStart(overridden.repo, [
      "--target",
      "feature/other",
    ]);
    expect(second.code, second.err).toBe(0);
    expect(blockOf(overridden.repo)["target_branch"]).toBe("feature/other");
  });

  it.each([
    {
      label: "--target feature/x",
      config: [],
      args: ["--target", "feature/x"],
    },
    {
      label: "target_branch feature/x in git.yaml",
      config: ["target_branch: feature/x"],
      args: [],
    },
  ])(
    "configurable-target-branch#AC-3 $label on feature/x exits 3: target branch equals the topic branch",
    async ({ config, args }) => {
      const { repo } = intentRepo({ config });
      const before = snapshot(repo);
      const run = await intentStart(repo, args);
      expectRefusal(run, 3);
      expect(run.err).toContain("target branch equals the topic branch");
      expect(snapshot(repo)).toEqual(before);
    },
  );

  it.each([
    {
      label: "--target feature/ghost",
      config: [],
      args: ["--target", "feature/ghost"],
    },
    {
      label: "target_branch feature/ghost in git.yaml",
      config: ["target_branch: feature/ghost"],
      args: [],
    },
  ])(
    "configurable-target-branch#AC-4 $label that exists neither locally nor on the remote exits 3 naming it",
    async ({ config, args }) => {
      const { repo } = intentRepo({ config });
      const before = snapshot(repo);
      const run = await intentStart(repo, args);
      expectRefusal(run, 3);
      expect(run.err).toContain("feature/ghost");
      expect(snapshot(repo)).toEqual(before);
    },
  );

  it("configurable-target-branch#EC-1 --target main, a protected branch other than the default, is accepted", async () => {
    const { repo } = intentRepo();
    const run = await intentStart(repo, ["--target", "main"]);
    expect(run.code, run.err).toBe(0);
    expect(blockOf(repo)["target_branch"]).toBe("main");
  });

  it("configurable-target-branch#EC-2 --target bolt/<bolt-id> exits 3: a bolt branch cannot be a target", async () => {
    const { repo } = intentRepo();
    gitSync(repo, "branch", "bolt/core-naming-1234abcd", "main");
    const before = snapshot(repo);
    const run = await intentStart(repo, [
      "--target",
      "bolt/core-naming-1234abcd",
    ]);
    expectRefusal(run, 3);
    expect(run.err).toContain("bolt/core-naming-1234abcd");
    expect(snapshot(repo)).toEqual(before);
  });

  it("configurable-target-branch#EC-3 --target that exists only on the remote is accepted and no local branch is created for it", async () => {
    const { repo } = intentRepo();
    gitSync(
      repo,
      "push",
      "-q",
      "origin",
      "origin/dev:refs/heads/feature/remote",
    );
    gitSync(repo, "fetch", "-q", "origin");
    expect(hasBranch(repo, "feature/remote")).toBe(false);
    const run = await intentStart(repo, ["--target", "feature/remote"]);
    expect(run.code, run.err).toBe(0);
    expect(blockOf(repo)["target_branch"]).toBe("feature/remote");
    expect(hasBranch(repo, "feature/remote")).toBe(false);
  });

  it.each([
    { label: "a leading dash", value: "-x" },
    { label: "a double dot", value: "a..b" },
  ])(
    "configurable-target-branch#EC-5 --target with $label exits 2 and nothing is written",
    async ({ value }) => {
      const { repo } = intentRepo();
      const before = snapshot(repo);
      const run = await intentStart(repo, [`--target=${value}`]);
      expectRefusal(run, 2);
      expect(run.err).toContain(value);
      expect(snapshot(repo)).toEqual(before);
    },
  );
});
