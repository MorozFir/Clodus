import { mkdirSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../shared/test-helpers.js";
import { Project } from "../gate/loop/test-helpers.js";
import { discoverActive } from "./active.js";
import { checkBash, type BashContext } from "./bash-rules.js";
import type { Caller } from "./path-rules.js";
import { roleOfAgentType } from "./types.js";
import {
  AGENT_TYPES,
  BOLT,
  makeHookRepo,
  tempRoot,
  V,
  view,
  type StateOptions,
} from "./test-helpers.js";

// EN: Signature text is built at run time so this file holds no literal attribution text.
// RU: Текст подписи собирается во время выполнения, поэтому файл не содержит буквального текста атрибуции.
const TRAILER_UC = ["Co", "Authored", "By"].join("-");

afterEach(cleanupTempDirs);

interface Setup {
  root: string;
  warnings: string[];
  ctx: (caller?: Caller, cwd?: string, options?: StateOptions) => BashContext;
}

function setup(options: StateOptions = { phase: "implementing" }): Setup {
  const root = realpathSync(
    makeHookRepo(
      {},
      {
        "src/old.ts": "o\n",
        "src/old2.ts": "o\n",
        "testdata/a.json": "{}\n",
      },
    ),
  );
  const warnings: string[] = [];
  return {
    root,
    warnings,
    ctx: (
      caller = { agentId: undefined, role: null },
      cwd = root,
      o = options,
    ) => ({
      root,
      cwd,
      views: [view(root, o)],
      caller,
      warn: (message) => warnings.push(message),
    }),
  };
}

const MAIN: Caller = { agentId: undefined, role: null };
const sub = (type: keyof typeof AGENT_TYPES, agentId = "a-1"): Caller => ({
  agentId,
  role: roleOfAgentType(AGENT_TYPES[type]),
});

async function verdict(
  s: Setup,
  command: string,
  caller: Caller = MAIN,
  options?: StateOptions,
): Promise<string> {
  const result = await checkBash(command, s.ctx(caller, s.root, options));
  return result.kind === "allow" ? "allow" : `deny: ${result.reason}`;
}

describe("write-like commands against tests (AC-3)", () => {
  const DENIED = [
    "echo x > src/x.test.ts",
    "echo x >> src/x.test.ts",
    "echo x >| src/x.test.ts",
    "cat a | tee src/x.test.ts",
    "echo x | tee -a src/x.test.ts",
    "sed -i s/a/b/ src/x.test.ts",
    "sed -i'' s/a/b/ src/x.test.ts",
    "sed --in-place s/a/b/ src/x.test.ts",
    "sed -n -i -e s/a/b/ src/x.test.ts",
    "perl -pi -e 's/a/b/' src/x.test.ts",
    "perl -i.bak -pe 's/a/b/' src/x.test.ts",
    "rm src/x.test.ts",
    "rm -rf testdata",
    "mv src/x.test.ts /tmp/gone",
    "mv /tmp/new.test.ts src/x.test.ts",
    "cp /tmp/y src/x.test.ts",
    "cp -t testdata /tmp/f.json",
    "truncate -s 0 src/x.test.ts",
    "git checkout -- src/x.test.ts",
    "git checkout HEAD~1 -- src/x.test.ts",
    "git restore src/x.test.ts",
    "git restore --source=HEAD~1 src/x.test.ts",
    "git restore --worktree src/x.test.ts",
    "rm src/*.test.ts",
    "rm src/*.ts",
    "cd src && rm x.test.ts",
    "cd src; echo x > x.test.ts",
    "echo ok && rm src/x.test.ts",
    "ls | rm src/x.test.ts",
    "bash -c 'rm src/x.test.ts'",
    `bash -lc "echo x > src/x.test.ts"`,
    "eval 'rm src/x.test.ts'",
    "echo $(rm src/x.test.ts)",
    "rm src/../src/x.test.ts",
    "FOO=1 rm src/x.test.ts",
    `rm "src/x.test.ts"`,
    "git -C . checkout -- src/x.test.ts",
    "git -c core.quotepath=off restore src/x.test.ts",
    "git --no-pager checkout -- src/x.test.ts",
    "git rm src/x.test.ts",
    "git mv src/x.test.ts src/y.test.ts",
    "ln -sf /tmp/evil src/x.test.ts",
    "install -m 644 /tmp/new src/x.test.ts",
    "rsync -a /tmp/new/ testdata/",
    "dd if=/dev/zero of=src/x.test.ts",
    "find . -name '*.test.ts' -delete",
    "find src -name '*.test.ts' -exec rm {} ;",
    "ls src | xargs rm",
    "ls src | xargs -I{} rm {}",
  ];

  it.each(DENIED)("denies %s in implementing", async (command) => {
    const s = setup();
    const result = await verdict(s, command);
    expect(result).toMatch(/^deny/);
  });

  it("explains the denial with the conflict command", async () => {
    const result = await verdict(setup(), "rm src/x.test.ts");
    expect(result).toContain(`aidlc-gate conflict --bolt ${BOLT}`);
  });

  const TREE_WIDE = [
    "git stash",
    "git stash push",
    "git stash -u",
    "git stash pop",
    "git reset --hard",
    "git reset --hard HEAD~1",
    "git apply fix.patch",
    "patch -p1 < fix.patch",
    "git checkout .",
    "git restore .",
    "git clean -fd",
  ];

  it.each(TREE_WIDE)("denies the tree-wide command %s", async (command) => {
    const result = await verdict(setup(), command);
    expect(result).toMatch(/^deny/);
  });

  it.each(["test-authoring", "locking", "verifying", "reporting"] as const)(
    "denies a tree-wide command in phase %s as well",
    async (phase) => {
      expect(
        await verdict(setup({ phase }), "git stash", MAIN, { phase }),
      ).toMatch(/^deny/);
    },
  );

  const ALLOWED = [
    "echo x > src/x.ts",
    "sed -i s/a/b/ src/x.ts",
    "rm src/old.ts",
    "rm src/old*.ts",
    "mv src/old.ts src/new.ts",
    "cp src/x.test.ts /tmp/copy.ts",
    "cat src/x.test.ts",
    "cat src/x.test.ts > /tmp/copy",
    "echo x > /dev/null",
    "npm test 2>&1",
    "npm run build > /dev/null 2>&1",
    "git status",
    "git diff > /tmp/p.diff",
    "git stash list",
    "git stash show -p",
    "git apply --check fix.patch",
    "git apply --stat fix.patch",
    "git restore --staged src/x.test.ts",
    "git checkout main",
    "git checkout -b feature/topic",
    "git log --oneline",
    "sed s/a/b/ src/x.test.ts",
    "grep -rn rm src",
    "echo 'rm src/x.test.ts'",
    `echo "x > src/x.test.ts"`,
    "cd src && rm old.ts",
    "cat <<EOF > /tmp/note\nrm src/x.test.ts\nEOF",
    'node -e "1"',
    "git -C . diff",
    "git rm --cached src/old.ts",
    "ln -s src/old.ts /tmp/link",
    "find src -name '*.ts'",
    "find . -name '*.test.ts' -print",
    "ls src | xargs wc -l",
    "dd if=src/x.test.ts of=/tmp/backup",
  ];

  it.each(ALLOWED)("allows %s in implementing", async (command) => {
    const s = setup();
    expect(await verdict(s, command)).toBe("allow");
  });

  it("allows test writes in the test phases", async () => {
    for (const phase of ["test-authoring", "extending-tests"] as const) {
      const s = setup({ phase });
      expect(await verdict(s, "echo x > src/x.test.ts", MAIN, { phase })).toBe(
        "allow",
      );
      expect(await verdict(s, "rm src/x.test.ts", MAIN, { phase })).toBe(
        "allow",
      );
    }
  });

  it("denies production writes in a test phase", async () => {
    const s = setup({ phase: "test-authoring" });
    expect(
      await verdict(s, "echo x > src/x.ts", MAIN, { phase: "test-authoring" }),
    ).toMatch(/^deny/);
  });
});

describe("managed verification files", () => {
  it.each([
    `echo {} > ${V}/state.json`,
    `rm ${V}/findings.json`,
    `rm -rf ${V}`,
    `rm -rf memory-bank/bolts/${BOLT}`,
    `sed -i s/a/b/ ${V}/test-lock.json`,
    `cp /tmp/x ${V}/gates/green-1-1.json`,
  ])("denies %s in every phase", async (command) => {
    for (const phase of ["implementing", "verifying", "reporting"] as const) {
      const s = setup({ phase });
      expect(await verdict(s, command, MAIN, { phase }), phase).toMatch(
        /^deny.*managed by aidlc-gate/,
      );
    }
  });

  it("allows reading them", async () => {
    expect(await verdict(setup(), `cat ${V}/state.json`)).toBe("allow");
  });

  it("allows aidlc-gate itself, which writes them", async () => {
    expect(
      await verdict(setup(), `aidlc-gate decide --bolt ${BOLT} --json`),
    ).toBe("allow");
  });
});

describe("human-only gate commands inside a role run (AC-2)", () => {
  const HUMAN = [
    `aidlc-gate checkpoint --bolt ${BOLT} --name tests --approved-by me`,
    `aidlc-gate finding accept --bolt ${BOLT} --finding f-0123456789ab --kind accepted --rationale r --approved-by me`,
    `aidlc-gate resume --bolt ${BOLT} --approved-by me`,
    `aidlc-gate abort --bolt ${BOLT} --reason r --approved-by me`,
    `aidlc-gate conflict resolve --bolt ${BOLT} --conflict c-1 --as test-wrong --approved-by me`,
    `integrations/specsmd/bin/aidlc-gate checkpoint --bolt ${BOLT} --name plan --approved-by me`,
    `"$CLAUDE_PROJECT_DIR"/integrations/specsmd/bin/aidlc-gate resume --bolt ${BOLT} --approved-by me`,
    `node integrations/specsmd/dist/bin/aidlc-gate.js abort --bolt ${BOLT} --reason r --approved-by me`,
    `aidlc-gate --json --log-level debug checkpoint --bolt ${BOLT} --name plan --approved-by me`,
    `echo ok && aidlc-gate resume --bolt ${BOLT} --approved-by me`,
    `bash -c 'aidlc-gate abort --bolt ${BOLT} --reason r --approved-by me'`,
  ];

  it.each(HUMAN)("denies %s", async (command) => {
    for (const type of ["implementer", "author", "security"] as const) {
      expect(await verdict(setup(), command, sub(type))).toMatch(
        /^deny.*human/,
      );
    }
  });

  it.each(HUMAN)("allows %s in the main session", async (command) => {
    expect(await verdict(setup(), command, MAIN)).toBe("allow");
  });

  it("allows a role run to run the other gate commands, including raising a conflict", async () => {
    for (const command of [
      `aidlc-gate status --bolt ${BOLT} --json`,
      `aidlc-gate conflict --bolt ${BOLT} --test t --ref s#AC-1 --reason r`,
      `aidlc-gate expect --bolt ${BOLT} --round 1 --role security --agent-id a-1`,
      `aidlc-gate red --bolt ${BOLT} --findings`,
      `aidlc-gate green --bolt ${BOLT}`,
    ]) {
      expect(await verdict(setup(), command, sub("implementer")), command).toBe(
        "allow",
      );
    }
  });
});

describe("read-only roles (AC-4)", () => {
  const READ_ONLY_OK = [
    "git diff",
    "git diff base..HEAD -- src",
    "git log --oneline -n 5",
    "git show HEAD:src/x.ts",
    "git blame src/x.ts",
    "git grep needle",
    "git rev-parse HEAD",
    "rg needle src",
    "grep -rn needle src",
    "ls -la src",
    "cat src/x.ts",
    "head -n 5 src/x.ts",
    "tail -n 5 src/x.ts",
    "wc -l src/x.ts",
    `aidlc-gate status --bolt ${BOLT}`,
    `aidlc-gate status --bolt ${BOLT} --json`,
    "git diff | head -50",
    "git diff 2>&1 | wc -l",
    "git diff > /dev/null",
    "cat src/x.ts; ls",
    "bash -c 'git diff'",
    `eval "git diff"`,
    "git diff # comment",
  ];

  it.each(READ_ONLY_OK)("allows %s for a verifier", async (command) => {
    const s = setup({ phase: "verifying", round: 1 });
    expect(
      await verdict(s, command, sub("edge-case"), {
        phase: "verifying",
        round: 1,
      }),
    ).toBe("allow");
  });

  const READ_ONLY_DENIED = [
    "npm install",
    "npm ci",
    "git commit -m x",
    "git status",
    "git checkout main",
    "git add -A",
    `aidlc-gate decide --bolt ${BOLT}`,
    `aidlc-gate render --bolt ${BOLT}`,
    "rm src/x.ts",
    "touch f",
    "curl https://example.invalid",
    "node script.js",
    "cat src/x.ts > copy.ts",
    "git diff | tee out.txt",
    "git diff; npm install",
    "git diff && rm x",
    "FOO=1 git diff",
    "GIT_EXTERNAL_DIFF=/tmp/x git diff",
    "rg --pre ./hook needle",
    "rg --pre=./hook needle",
    "git diff --output=out.patch",
    "git grep -O needle",
    "git grep --open-files-in-pager=vi needle",
    "bash -c 'npm install'",
    `bash -c "bash -c 'git diff'"`,
    `bash -c 'echo "a'`,
    "bash script.sh",
    "python3 -c 1",
    "/usr/bin/git diff",
    "./git diff",
    `aidlc-gate`,
  ];

  it.each(READ_ONLY_DENIED)("denies %s for a verifier", async (command) => {
    const s = setup({ phase: "verifying", round: 1 });
    const result = await verdict(s, command, sub("edge-case"), {
      phase: "verifying",
      round: 1,
    });
    expect(result).toMatch(/^deny/);
  });

  it.each(["security", "functional", "refuter"] as const)(
    "applies the same list to %s",
    async (type) => {
      const s = setup({ phase: "verifying", round: 1 });
      expect(
        await verdict(s, "npm install", sub(type), {
          phase: "verifying",
          round: 1,
        }),
      ).toMatch(/^deny/);
      expect(
        await verdict(s, "git diff", sub(type), {
          phase: "verifying",
          round: 1,
        }),
      ).toBe("allow");
    },
  );

  it("allows the profile test and test_selected commands", async () => {
    const options: StateOptions = {
      phase: "verifying",
      round: 1,
      profile: {
        commands: {
          build: null,
          typecheck: null,
          lint: null,
          test: [
            "npx",
            "vitest",
            "run",
            "--reporter=json",
            "--outputFile={out}",
          ],
          test_selected: [
            "npx",
            "vitest",
            "run",
            "--reporter=json",
            "--outputFile={out}",
            "-t",
            "{regex}",
          ],
          coverage: null,
          mutation: null,
        },
      },
    };
    const s = setup(options);
    for (const command of [
      "npx vitest run --reporter=json --outputFile=/tmp/out.json",
      "npx vitest run --reporter=json --outputFile=/tmp/o.json -t splits",
    ]) {
      expect(await verdict(s, command, sub("security"), options), command).toBe(
        "allow",
      );
    }
    for (const command of [
      "npx vitest watch",
      "npx prettier --write src",
      "npx",
    ]) {
      expect(
        await verdict(s, command, sub("security"), options),
        command,
      ).toMatch(/^deny/);
    }
  });

  it("allows a profile test command whose first word is an absolute path", async () => {
    const options: StateOptions = { phase: "verifying", round: 1 };
    const s = setup(options);
    const command = `${process.execPath} tools/test.mjs /tmp/out.json`;
    expect(await verdict(s, command, sub("security"), options)).toBe("allow");
  });

  it("does not restrict workers or the main session", async () => {
    const s = setup({ phase: "implementing" });
    for (const caller of [MAIN, sub("implementer"), sub("author")]) {
      expect(await verdict(s, "npm install", caller)).toBe("allow");
    }
  });

  it("treats an unparsable command as allowed with a warning for a worker", async () => {
    const s = setup();
    expect(await verdict(s, `echo "abc`, sub("implementer"))).toBe("allow");
    expect(s.warnings.join("\n")).toMatch(/cannot be parsed|unparsable/);
  });

  it("does not warn for a command that parses", async () => {
    const s = setup();
    await verdict(s, "ls", sub("implementer"));
    expect(s.warnings).toEqual([]);
  });
});

describe("no active bolt (AC-5) and unrelated commands", () => {
  it("denies tree-wide control replacement when no view is active", async () => {
    const root = realpathSync(tempRoot());
    const result = await checkBash("rm -rf src/x.test.ts; git stash", {
      root,
      cwd: root,
      views: [],
      caller: MAIN,
      warn: () => undefined,
    });
    expect(result.kind).toBe("deny");
    if (result.kind === "deny") {
      expect(result.reason).toMatch(/protected/i);
      expect(result.reason).toMatch(/control|policy/i);
    }
  });

  it("allows unrelated file removal when no view is active", async () => {
    const root = realpathSync(tempRoot());
    const result = await checkBash("rm -rf src/x.test.ts", {
      root,
      cwd: root,
      views: [],
      caller: MAIN,
      warn: () => undefined,
    });
    expect(result.kind).toBe("allow");
  });

  it("allows interpreter one-liners, which are not detected (documented limit)", async () => {
    const s = setup();
    expect(
      await verdict(
        s,
        `node -e "require('fs').writeFileSync('src/x.test.ts','')"`,
      ),
    ).toBe("allow");
    expect(await verdict(s, `python3 -c "open('src/x.test.ts','w')"`)).toBe(
      "allow",
    );
  });

  it("resolves relative operands against the input cwd", async () => {
    const s = setup();
    const cwd = join(s.root, "src");
    const result = await checkBash("rm x.test.ts", s.ctx(MAIN, cwd));
    expect(result.kind).toBe("deny");
    expect((await checkBash("rm old.ts", s.ctx(MAIN, cwd))).kind).toBe("allow");
  });

  it("does not deny a path outside the work tree", async () => {
    const s = setup();
    expect(await verdict(s, "rm /tmp/some/x.test.ts")).toBe("allow");
  });

  it("follows a symlink into the tests", async () => {
    const s = setup();
    mkdirSync(join(s.root, "docs"), { recursive: true });
    writeFileSync(join(s.root, "docs", "keep"), "");
    symlinkSync(join(s.root, "src"), join(s.root, "docs", "alias"));
    expect(await verdict(s, "rm docs/alias/x.test.ts")).toMatch(/^deny/);
  });

  it("applies the most restrictive of several active bolts", async () => {
    const s = setup();
    const views = [
      view(s.root, { bolt: "alpha-bolt", phase: "implementing" }),
      view(s.root, { bolt: "beta-bolt", phase: "test-authoring" }),
    ];
    const run = (command: string) =>
      checkBash(command, {
        root: s.root,
        cwd: s.root,
        views,
        caller: MAIN,
        warn: () => undefined,
      });
    expect((await run("rm src/x.test.ts")).kind).toBe("deny");
    expect((await run("rm src/x.ts")).kind).toBe("deny");
    expect((await run("rm docs/readme.md")).kind).toBe("allow");
  });
});

describe("completion gate for bolt-complete.cjs (AC-1)", () => {
  const COMPLETE = (id: string, extra = "") =>
    `node .specsmd/aidlc/scripts/bolt-complete.cjs ${id}${extra}`;

  async function run(project: Project, command: string, caller: Caller = MAIN) {
    const views = discoverActive(realpathSync(project.root));
    return checkBash(command, {
      root: realpathSync(project.root),
      cwd: realpathSync(project.root),
      views,
      caller,
      warn: () => undefined,
    });
  }

  it("denies the upstream completion script while complete-check fails and lists the conditions", async () => {
    const project = new Project();
    await project.toVerifying();
    const result = await run(project, COMPLETE(BOLT));
    expect(result.kind).toBe("deny");
    if (result.kind === "deny") {
      expect(result.reason).toContain("complete-check");
      expect(result.reason).toContain("phase");
      expect(result.reason).toContain("checkpoint-report");
    }
  });

  it.each([
    [`node ./.specsmd/aidlc/scripts/bolt-complete.cjs ${BOLT} --last-stage`],
    [`cd . && node .specsmd/aidlc/scripts/bolt-complete.cjs ${BOLT}`],
    [`node /abs/path/.specsmd/aidlc/scripts/bolt-complete.cjs ${BOLT}`],
    [
      `echo go; node .specsmd/aidlc/scripts/bolt-complete.cjs ${BOLT} && echo done`,
    ],
    [`bash -c 'node .specsmd/aidlc/scripts/bolt-complete.cjs ${BOLT}'`],
    [
      `node "$CLAUDE_PROJECT_DIR/.specsmd/aidlc/scripts/bolt-complete.cjs" ${BOLT}`,
    ],
  ])("denies the variant %s", async (command) => {
    const project = new Project();
    await project.toVerifying();
    expect((await run(project, command)).kind).toBe("deny");
  });

  it("allows the script for a bolt that has no verified state (upstream bolt types)", async () => {
    const project = new Project();
    await project.toVerifying();
    expect((await run(project, COMPLETE("other-bolt"))).kind).toBe("allow");
  });

  it("allows the script without a bolt id", async () => {
    const project = new Project();
    await project.toVerifying();
    expect(
      (await run(project, "node .specsmd/aidlc/scripts/bolt-complete.cjs"))
        .kind,
    ).toBe("allow");
  });

  it("allows the script once every completion condition holds", async () => {
    const project = new Project();
    await project.toVerifying();
    project.writeAllRoles(1);
    await project.must("ingest", "--bolt", BOLT, "--round", "1");
    await project.must("tally", "--bolt", BOLT, "--round", "1");
    await project.must("decide", "--bolt", BOLT);
    await project.must("render", "--bolt", BOLT);
    await project.must(
      "checkpoint",
      "--bolt",
      BOLT,
      "--name",
      "report",
      "--approved-by",
      "hana",
    );
    expect(project.state().phase).toBe("reporting");
    expect((await run(project, COMPLETE(BOLT))).kind).toBe("allow");
  });

  it("denies when the state of the bolt cannot be read", async () => {
    const project = new Project();
    await project.toVerifying();
    writeFileSync(project.paths.statePath, "{ broken");
    const result = await run(project, COMPLETE(BOLT));
    expect(result.kind).toBe("deny");
  });

  it("does not consult complete-check for other commands", async () => {
    const project = new Project();
    await project.toVerifying();
    expect((await run(project, "echo bolt-complete.cjs")).kind).toBe("allow");
  });
});

// EN: Review fixes of the final review (bolt verification-gates-review-fixes).
// RU: Исправления по итогам финального ревью (болт verification-gates-review-fixes).
describe("redirect operators that create files (bash-redirect-write-operators)", () => {
  const OPERATORS = [
    ">",
    ">>",
    ">|",
    "&>",
    "&>>",
    "2>",
    "2>>",
    ">&",
    "2>&",
    "1>&",
    "<>",
    "3<>",
  ];

  it.each(OPERATORS)(
    "denies a worker `cat a %s <locked test>` like `>`",
    async (operator) => {
      const s = setup();
      expect(await verdict(s, `cat a ${operator} src/x.test.ts`)).toMatch(
        /^deny/,
      );
      expect(await verdict(s, `cat a ${operator}src/x.test.ts`)).toMatch(
        /^deny/,
      );
    },
  );

  it.each(OPERATORS)(
    "denies a verifier `cat a %s <state file>`",
    async (operator) => {
      const options: StateOptions = { phase: "verifying", round: 1 };
      const s = setup(options);
      expect(
        await verdict(
          s,
          `cat README.md ${operator} ${V}/state.json`,
          sub("security"),
          options,
        ),
      ).toMatch(/^deny/);
    },
  );

  it("denies the exact form of the finding for the main session", async () => {
    const options: StateOptions = { phase: "verifying", round: 1 };
    const s = setup(options);
    expect(
      await verdict(
        s,
        `cat README.md >& memory-bank/bolts/${BOLT}/verification/state.json`,
        MAIN,
        options,
      ),
    ).toMatch(/managed by aidlc-gate/);
  });

  it.each([
    "git diff 2>&1",
    "git diff >&2",
    "git diff >&-",
    "git diff 2>&-",
    "git diff 3>&2-",
    "git diff >& /dev/null",
    "git diff 2>& /dev/null",
    "cat src/x.ts <> /dev/null",
    "cat src/x.ts <&0",
  ])("does not take %s for a file write", async (command) => {
    const options: StateOptions = { phase: "verifying", round: 1 };
    const s = setup(options);
    expect(await verdict(s, command, sub("security"), options)).toBe("allow");
    expect(await verdict(s, command, MAIN, options)).toBe("allow");
  });

  it("still treats &> and &>> as writes", async () => {
    const s = setup();
    expect(await verdict(s, "echo x &> src/x.test.ts")).toMatch(/^deny/);
    expect(await verdict(s, "echo x &>> src/x.test.ts")).toMatch(/^deny/);
  });

  it("denies a read-only role any file redirect and names the target", async () => {
    const options: StateOptions = { phase: "verifying", round: 1 };
    const s = setup(options);
    for (const command of ["cat a >& copy.txt", "cat a <> copy.txt"]) {
      const result = await verdict(s, command, sub("edge-case"), options);
      expect(result, command).toMatch(/^deny/);
      expect(result, command).toContain("copy.txt");
    }
  });
});

describe("test commands of the profile need the exact argument list (test-command-profile-argv-match)", () => {
  const VITEST: StateOptions = {
    phase: "verifying",
    round: 1,
    profile: {
      commands: {
        build: null,
        typecheck: null,
        lint: null,
        test: ["npx", "vitest", "run", "--reporter=json", "--outputFile={out}"],
        test_selected: [
          "npx",
          "vitest",
          "run",
          "--reporter=json",
          "--outputFile={out}",
          "-t",
          "{regex}",
        ],
        coverage: null,
        mutation: null,
      },
    },
  };
  const GO: StateOptions = {
    phase: "verifying",
    round: 1,
    profile: {
      commands: {
        build: null,
        typecheck: null,
        lint: null,
        test: ["go", "test", "-json", "-race", "./..."],
        test_selected: [
          "go",
          "test",
          "-json",
          "-race",
          "-run",
          "{regex}",
          "{packages}",
        ],
        coverage: null,
        mutation: null,
      },
    },
  };

  const run = async (command: string, options: StateOptions) =>
    verdict(setup(options), command, sub("security"), options);

  it.each([
    `npx vitest run --reporter=json --outputFile=${V}/state.json`,
    `npx vitest run --reporter=json --outputFile=memory-bank/bolts/${BOLT}/verification/findings.json`,
    "npx vitest run --reporter=json --outputFile=src/x.ts",
    "npx vitest run --reporter=json --outputFile=src/../src/x.ts",
  ])("denies %s: the output file lies in the work tree", async (command) => {
    expect(await run(command, VITEST)).toMatch(/^deny/);
  });

  it.each([
    "npx vitest run --reporter=json --outputFile=/tmp/o.json --coverage.reportsDirectory=memory-bank/x",
    "npx vitest run --reporter=json --outputFile=/tmp/o.json --config evil.config.ts",
    "npx vitest run --reporter=json --outputFile=/tmp/o.json -t splits extra",
    "npx vitest run --reporter=json --outputFile=/tmp/o.json -t splits --update",
    "npx vitest run --reporter=json --outputFile=/tmp/o.json --outputFile=src/x.ts",
    "npx vitest run --reporter=json",
    "npx vitest run --outputFile=/tmp/o.json --reporter=json",
  ])("denies %s: arguments differ from the template", async (command) => {
    expect(await run(command, VITEST)).toMatch(/^deny/);
  });

  it.each([
    "npx vitest run --reporter=json --outputFile=/tmp/o.json",
    "npx vitest run --reporter=json --outputFile=/tmp/o.json -t splits",
    "npx vitest run --reporter=json --outputFile=../outside.json",
    "npx vitest run --reporter=json --outputFile=/tmp/o.json -t '^a|b$'",
  ])("allows %s", async (command) => {
    expect(await run(command, VITEST)).toBe("allow");
  });

  it("denies a standalone placeholder that starts with a dash", async () => {
    expect(
      await run(
        "npx vitest run --reporter=json --outputFile=/tmp/o.json -t -u",
        VITEST,
      ),
    ).toMatch(/^deny/);
  });

  it.each([
    "go test -json -race -exec /tmp/prog ./...",
    "go test -json -race -o /tmp/bin ./...",
    "go test -json -race ./... -exec /tmp/prog",
    "go test -json -race -run TestA -exec /tmp/prog ./pkg",
    "go test -json -race -run TestA ./pkg -o out",
    "go test -json -race -run -exec ./pkg",
  ])("denies %s", async (command) => {
    expect(await run(command, GO)).toMatch(/^deny/);
  });

  it.each([
    "go test -json -race ./...",
    "go test -json -race -run TestA ./pkg",
    "go test -json -race -run TestA ./pkg ./other",
    "go test -json -race -run TestA",
  ])("allows %s", async (command) => {
    expect(await run(command, GO)).toBe("allow");
  });
});

describe("cd with options and with a target that is not static (cd-tracking-unknown-cwd)", () => {
  it.each([
    ["cd -P src && echo x > x.test.ts", "implementing"],
    ["cd -L src && echo x > x.test.ts", "implementing"],
    ["cd -- src && echo x > x.test.ts", "implementing"],
    ["cd -P -- src && rm x.test.ts", "implementing"],
    ["pushd -n src && echo x > x.test.ts", "implementing"],
  ])("follows the flags of `%s`", async (command) => {
    expect(await verdict(setup(), command)).toMatch(/^deny/);
  });

  it("denies the managed state file after a cd with a flag", async () => {
    const options: StateOptions = { phase: "verifying", round: 1 };
    const s = setup(options);
    expect(
      await verdict(
        s,
        `cd -P memory-bank/bolts/${BOLT}/verification && echo x > state.json`,
        MAIN,
        options,
      ),
    ).toMatch(/^deny/);
  });

  it("denies the managed state file after a cd to a computed directory", async () => {
    const options: StateOptions = { phase: "verifying", round: 1 };
    const s = setup(options);
    for (const target of [
      `"$PWD/memory-bank/bolts/${BOLT}/verification"`,
      `$(pwd)/memory-bank/bolts/${BOLT}/verification`,
      `"\`pwd\`/memory-bank/bolts/${BOLT}/verification"`,
      `~/x`,
      "-",
      "$HOME",
    ]) {
      expect(
        await verdict(s, `cd ${target} && echo x > state.json`, MAIN, options),
        target,
      ).toMatch(/^deny/);
    }
  });

  it("fails closed for a bare cd, popd and a glob target", async () => {
    const options: StateOptions = { phase: "verifying", round: 1 };
    const s = setup(options);
    for (const prefix of ["cd", "popd", "cd *", "cd ?rification"]) {
      expect(
        await verdict(s, `${prefix} && echo x > state.json`, MAIN, options),
        prefix,
      ).toMatch(/^deny/);
    }
  });

  it("fails closed for a guarded glob in some directory", async () => {
    const s = setup();
    expect(await verdict(s, `cd "$DIR" && echo 1 > a.json`)).toMatch(/^deny/);
    expect(await verdict(s, `cd "$DIR" && rm x.test.ts`)).toMatch(/^deny/);
    expect(await verdict(s, `cd "$DIR" && sed -i s/a/b/ a.json`)).toMatch(
      /^deny/,
    );
  });

  it("allows a relative write to a name that is not guarded anywhere", async () => {
    const options: StateOptions = {
      phase: "implementing",
      profile: { test_globs: ["**/*.test.ts"] },
    };
    const s = setup(options);
    expect(
      await verdict(s, `cd "$DIR" && echo 1 > notes.txt`, MAIN, options),
    ).toBe("allow");
    expect(await verdict(s, `cd "$DIR" && ls > /dev/null`, MAIN, options)).toBe(
      "allow",
    );
    // EN: with `testdata/**` guarded, the same name is refused: it could be written in testdata.
    // RU: при охраняемом `testdata/**` то же имя отклоняется: оно могло бы быть записано в testdata.
    expect(await verdict(setup(), `cd "$DIR" && echo 1 > notes.txt`)).toMatch(
      /^deny/,
    );
  });

  it("checks absolute targets as usual after an unknown cd", async () => {
    const s = setup();
    expect(await verdict(s, `cd "$DIR" && echo 1 > /tmp/zz`)).toBe("allow");
    expect(
      await verdict(s, `cd "$DIR" && echo 1 > ${s.root}/src/x.test.ts`),
    ).toMatch(/^deny/);
  });

  it("keeps following a static target and allows unguarded writes there", async () => {
    const s = setup();
    expect(await verdict(s, "cd -P docs && echo x > notes.txt")).toBe("allow");
    expect(await verdict(s, "cd docs && cd .. && echo x > src/y.ts")).toBe(
      "allow",
    );
  });

  it("does not guard a directory outside the work tree", async () => {
    const s = setup();
    expect(await verdict(s, "cd /tmp && echo x > a.json")).toBe("allow");
  });

  it("denies relative role writes after an unknown cd as for any other write", async () => {
    const options: StateOptions = { phase: "verifying", round: 1 };
    const s = setup(options);
    expect(
      await verdict(
        s,
        `cd "$DIR" && cat a > copy.txt`,
        sub("security"),
        options,
      ),
    ).toMatch(/^deny/);
  });
});

describe("git rules are reachable through checkBash (git-guards wiring)", () => {
  const CHEAP = 'git commit -m "docs(x): y"';

  async function git(
    s: Setup,
    command: string,
    caller: Caller = MAIN,
    views: boolean = true,
  ): Promise<string> {
    const ctx = s.ctx(caller);
    const result = await checkBash(
      command,
      views ? ctx : { ...ctx, views: [] },
    );
    return result.kind === "allow" ? "allow" : `deny: ${result.reason}`;
  }

  it("protected-branch-guard AC-1 a commit on a protected branch is denied through checkBash", async () => {
    const s = setup();
    expect(await git(s, CHEAP)).toMatch(
      /^deny: git guard \[protected-branch\]/,
    );
  });

  it("protected-branch-guard AC-1 the git rules apply with an empty list of views", async () => {
    const s = setup();
    expect(await git(s, CHEAP, MAIN, false)).toMatch(
      /^deny: git guard \[protected-branch\]/,
    );
    expect(await git(s, "git push origin dev", MAIN, false)).toMatch(
      /^deny: git guard \[protected-branch\]/,
    );
  });

  it("commit-message-guard AC-1 a non-conventional message is denied through checkBash with and without views", async () => {
    const s = setup();
    gitSync(s.root, "checkout", "-q", "-b", "feature/x");
    expect(await git(s, 'git commit -m "fix stuff"')).toMatch(
      /^deny: git guard \[commit-message\]/,
    );
    expect(await git(s, 'git commit -m "fix stuff"', MAIN, false)).toMatch(
      /^deny: git guard \[commit-message\]/,
    );
    expect(await git(s, CHEAP, MAIN, false)).toBe("allow");
  });

  it("human-only-publish-guard AC-1 a role run cannot push through checkBash", async () => {
    const s = setup();
    gitSync(s.root, "checkout", "-q", "-b", "feature/x");
    expect(
      await git(s, "git push origin feature/x", sub("implementer"), false),
    ).toMatch(/^deny: git guard \[human-only\]/);
  });

  it("human-only-publish-guard AC-2 the main session is told to run the command itself", async () => {
    const s = setup();
    gitSync(s.root, "checkout", "-q", "-b", "feature/x");
    expect(await git(s, "gh pr create --title x")).toContain(
      "! gh pr create --title x",
    );
  });

  it("protected-branch-guard AC-4 regression: aidlc-git and aidlc-gate calls are not blocked on a protected branch", async () => {
    const s = setup();
    const commands = [
      "aidlc-git integrate --bolt some-bolt-87d7fac1",
      "node dist/bin/aidlc-git.js integrate --bolt some-bolt-87d7fac1",
      "aidlc-gate status --bolt some-bolt-87d7fac1",
    ];
    for (const command of commands) {
      expect(await git(s, command)).toBe("allow");
      expect(await git(s, command, MAIN, false)).toBe("allow");
    }
  });

  it("commit-message-cleanup-modes AC-1 the guard keeps # body lines as body text end to end", async () => {
    const s = setup();
    gitSync(s.root, "checkout", "-q", "-b", "feature/x");
    writeFiles(s.root, {
      "memory-bank/git.yaml":
        "schema: aidlc-git/v1\ncommit:\n  body_required: true\n",
      "note.txt": "docs(x): y\n\n# detail\n",
      "trailer.txt": "docs(x): y\n\n# " + TRAILER_UC + ": Bot\n",
    });
    expect(
      await git(s, 'git commit -m "docs(x): y" -m "# detail"', MAIN, false),
    ).toBe("allow");
    expect(await git(s, "git commit -F note.txt", MAIN, false)).toBe("allow");
    expect(await git(s, "git commit -F trailer.txt", MAIN, false)).toMatch(
      /^deny: git guard \[commit-message\]/,
    );
  });

  it("protected-branch-guard AC-1 the existing read-only role allowlist still applies after the git rules", async () => {
    const s = setup({ phase: "verifying", round: 1 });
    gitSync(s.root, "checkout", "-q", "-b", "feature/x");
    expect(await git(s, "git diff", sub("security"))).toBe("allow");
    // EN: A command outside the allowlist is still refused by the role rule after the git rules passed (f-93bc4bbb23aa).
    // RU: Команда вне списка разрешенных по-прежнему отклоняется правилом роли после прохода правил git (f-93bc4bbb23aa).
    expect(await git(s, "touch notes.txt", sub("security"))).toMatch(
      /^deny: the security role may run only allowlisted read-only commands/,
    );
  });

  it("f-0bdb62973b13 git reset --soft HEAD~1 on a topic branch is allowed by the write guard", async () => {
    const s = setup();
    gitSync(s.root, "checkout", "-q", "-b", "feature/x");
    expect(await git(s, "git reset --soft HEAD~1")).toBe("allow");
    // EN: A hard reset stays tree-wide and denied in the same setup.
    // RU: Жесткий сброс остается операцией над всем деревом и запрещается в той же настройке.
    expect(await git(s, "git reset --hard HEAD~1")).toMatch(/^deny/);
  });
});
