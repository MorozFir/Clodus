// EN: Tests of the rule `hooks-config` of the Bash guard (story install-git-hooks EC-4..EC-6, finding f-462c435791aa, D5):
// EN: changes of `core.hooksPath` and the marker, and `--no-verify`; every test runs `checkGit` on a real temporary repository.
// RU: Тесты правила `hooks-config` защиты Bash (история install-git-hooks EC-4..EC-6, замечание f-462c435791aa, D5):
// RU: изменения `core.hooksPath` и маркера и `--no-verify`; каждый тест запускает `checkGit` на настоящем временном репозитории.
import { realpathSync } from "node:fs";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { assertProperty } from "../git/test-helpers.js";
import {
  cleanupTempDirs,
  gitSync,
  makeRepo,
  makeTempDir,
} from "../shared/test-helpers.js";
import { checkGit } from "./git-rules.js";
import type { Caller } from "./path-rules.js";

afterEach(cleanupTempDirs);

const MAIN_SESSION: Caller = { agentId: undefined, role: null };
const VALID = 'git commit -m "feat(x): y"';

function makeProject(branch = "feature/x"): string {
  const root = realpathSync(makeRepo());
  const remote = makeTempDir("aidlc-remote-");
  gitSync(remote, "init", "-q", "--bare", "-b", "main");
  gitSync(root, "remote", "add", "origin", remote);
  gitSync(root, "push", "-q", "origin", "main");
  gitSync(root, "checkout", "-q", "-b", branch);
  return root;
}

// EN: `allow`, the rule id of a denial `git guard [<id>]: ...`, or `deny?` for another denial.
// RU: `allow`, идентификатор правила отказа `git guard [<id>]: ...` или `deny?` для другого отказа.
async function verdict(root: string, command: string): Promise<string> {
  const result = await checkGit(command, {
    root,
    cwd: root,
    caller: MAIN_SESSION,
  });
  if (result.kind === "allow") {
    return "allow";
  }
  const match = /^git guard \[([a-z-]+)\]:/.exec(result.reason);
  return match === null ? "deny?" : (match[1] ?? "deny?");
}

async function verdicts(
  root: string,
  commands: readonly string[],
): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  for (const command of commands) {
    result[command] = await verdict(root, command);
  }
  return result;
}

const all = (
  commands: readonly string[],
  value: string,
): Record<string, string> =>
  Object.fromEntries(commands.map((command) => [command, value]));

describe("hooks-config: git config", () => {
  it("install-git-hooks EC-4 denies every git config form that writes core.hooksPath or the marker, naming the rule", async () => {
    const root = makeProject();
    const commands = [
      "git config core.hooksPath /dev/null",
      "git config core.hookspath /dev/null",
      "git config CORE.HOOKSPATH /dev/null",
      "git config --add core.hooksPath /dev/null",
      "git config --replace-all core.hooksPath /dev/null",
      "git config --unset core.hooksPath",
      "git config --unset-all core.hooksPath",
      "git config --local core.hooksPath /dev/null",
      "git config --global core.hooksPath /dev/null",
      "git config --system core.hooksPath /dev/null",
      "git config --worktree core.hooksPath /dev/null",
      "git config --file extra.cfg core.hooksPath /dev/null",
      "git config set core.hooksPath /dev/null",
      "git config unset core.hooksPath",
      "git config --remove-section core",
      "git config --rename-section core other",
      "git config --edit",
      "git config -e --global",
      "git config edit",
      "git config aidlc.hooksInstalled integrations/specsmd/githooks",
      "git config --unset aidlc.hooksInstalled",
    ];
    expect(await verdicts(root, commands)).toEqual(
      all(commands, "hooks-config"),
    );
  });

  it("install-git-hooks EC-4 allows reads and other keys while it denies the write form of the same key", async () => {
    const root = makeProject();
    expect(
      await verdicts(root, [
        "git config core.hooksPath",
        "git config --get core.hooksPath",
        "git config --get-all core.hooksPath",
        "git config --list",
        "git config --show-origin --list",
        "git config --get aidlc.hooksInstalled",
        "git config user.name Someone",
        "git config --local core.autocrlf false",
        "git config core.hooksPath /dev/null",
        "git config --unset core.hooksPath",
      ]),
    ).toEqual({
      "git config core.hooksPath": "allow",
      "git config --get core.hooksPath": "allow",
      "git config --get-all core.hooksPath": "allow",
      "git config --list": "allow",
      "git config --show-origin --list": "allow",
      "git config --get aidlc.hooksInstalled": "allow",
      "git config user.name Someone": "allow",
      "git config --local core.autocrlf false": "allow",
      "git config core.hooksPath /dev/null": "hooks-config",
      "git config --unset core.hooksPath": "hooks-config",
    });
  });

  it("install-git-hooks EC-4 denies git -c and git --config-env that name core.hooksPath and allows other keys", async () => {
    const root = makeProject();
    expect(
      await verdicts(root, [
        'git -c core.hooksPath=/dev/null commit -m "feat(x): y"',
        "git -c core.hookspath=/dev/null status",
        "git --config-env core.hooksPath=HOOKS_DIR status",
        "git --config-env=core.hooksPath=HOOKS_DIR status",
        "git -c core.pager=cat log",
        "git --config-env user.name=NAME status",
      ]),
    ).toEqual({
      'git -c core.hooksPath=/dev/null commit -m "feat(x): y"': "hooks-config",
      "git -c core.hookspath=/dev/null status": "hooks-config",
      "git --config-env core.hooksPath=HOOKS_DIR status": "hooks-config",
      "git --config-env=core.hooksPath=HOOKS_DIR status": "hooks-config",
      "git -c core.pager=cat log": "allow",
      "git --config-env user.name=NAME status": "allow",
    });
  });

  it("install-git-hooks EC-4 property: for any case variant of the key and any value a write form is denied and a read form is allowed", async () => {
    const root = makeProject();
    const KEY = "core.hooksPath";
    const key = fc
      .array(fc.boolean(), { minLength: KEY.length, maxLength: KEY.length })
      .map((flags) =>
        Array.from(KEY)
          .map((char, index) =>
            flags[index] === true ? char.toUpperCase() : char.toLowerCase(),
          )
          .join(""),
      );
    const value = fc.stringMatching(/^[A-Za-z0-9_./][A-Za-z0-9_./-]{0,19}$/);
    await assertProperty(
      fc.asyncProperty(key, value, async (name, text) => {
        expect(await verdict(root, `git config ${name} ${text}`)).toBe(
          "hooks-config",
        );
        expect(await verdict(root, `git config --get ${name}`)).toBe("allow");
      }),
      { numRuns: 40 },
    );
  });
});

describe("hooks-config: environment and hook bypass", () => {
  it("install-git-hooks EC-5 denies environment assignments that name core.hooksPath before a git command and allows other keys", async () => {
    const root = makeProject();
    const denied = [
      `GIT_CONFIG_PARAMETERS="'core.hooksPath=/dev/null'" ${VALID}`,
      "GIT_CONFIG_PARAMETERS='core.hookspath=/dev/null' git status",
      `GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null ${VALID}`,
      "GIT_CONFIG_COUNT=2 GIT_CONFIG_KEY_0=user.name GIT_CONFIG_VALUE_0=x GIT_CONFIG_KEY_1=core.hooksPath GIT_CONFIG_VALUE_1=/dev/null git status",
    ];
    const allowed = [
      "GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.pager GIT_CONFIG_VALUE_0=cat git log",
      "GIT_CONFIG_PARAMETERS=\"'core.pager=cat'\" git log",
      "GIT_AUTHOR_NAME=someone git status",
    ];
    expect(await verdicts(root, [...denied, ...allowed])).toEqual({
      ...all(denied, "hooks-config"),
      ...all(allowed, "allow"),
    });
  });

  it("install-git-hooks EC-5 denies --no-verify of commit, merge, cherry-pick, revert and am, also abbreviated, naming the rule", async () => {
    const root = makeProject();
    const denied = [
      'git commit --no-verify -m "feat(x): y"',
      'git commit -m "feat(x): y" --no-verify',
      'git commit --no-verif -m "feat(x): y"',
      'git commit --no-v -m "feat(x): y"',
      "git merge --no-verify feature/y",
      "git cherry-pick --no-verify abc1234",
      "git revert --no-verify HEAD",
      "git am --no-verify change.patch",
      "git push --no-verify origin feature/x",
    ];
    const allowed = [VALID, 'git commit -m "feat(x): handle --no-verify"'];
    expect(await verdicts(root, [...denied, ...allowed])).toEqual({
      ...all(denied, "hooks-config"),
      ...all(allowed, "allow"),
    });
  });

  it("install-git-hooks EC-5 denies git commit -n, also inside a short-option cluster before a value letter, and allows push -n and -n inside a message", async () => {
    const root = makeProject();
    const denied = [
      'git commit -n -m "feat(x): y"',
      'git commit -nm "feat(x): y"',
      'git commit -anm "feat(x): y"',
      'git commit -m "feat(x): y" -n',
    ];
    const allowed = [
      'git commit -m "feat(x): y -n z"',
      'git commit -am "feat(x): y"',
    ];
    const result = await verdicts(root, [
      ...denied,
      ...allowed,
      "git push -n origin feature/x",
    ]);
    expect(result).toMatchObject({
      ...all(denied, "hooks-config"),
      ...all(allowed, "allow"),
    });
    expect(result["git push -n origin feature/x"]).not.toBe("hooks-config");
  });
});

describe("hooks-config: aidlc-git hooks", () => {
  it("install-git-hooks EC-6 does not block calls of aidlc-git hooks themselves while it blocks the equivalent git config", async () => {
    const root = makeProject();
    expect(
      await verdicts(root, [
        "aidlc-git hooks install",
        "aidlc-git hooks uninstall",
        "aidlc-git hooks status --json",
        "node integrations/specsmd/dist/bin/aidlc-git.js hooks install",
        "git config core.hooksPath integrations/specsmd/githooks",
      ]),
    ).toEqual({
      "aidlc-git hooks install": "allow",
      "aidlc-git hooks uninstall": "allow",
      "aidlc-git hooks status --json": "allow",
      "node integrations/specsmd/dist/bin/aidlc-git.js hooks install": "allow",
      "git config core.hooksPath integrations/specsmd/githooks": "hooks-config",
    });
  });
});
