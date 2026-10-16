// EN: Tests of the deferred findings of the rule `hooks-config` (bolt bash-guard-hardening-parsing, story
// EN: guard-parsing-deferred-findings, EC-1 for `git config`, EC-2, EC-3, EC-16): abbreviated `git config` options, renames
// EN: of sections into `include`, command-scope configuration through the environment and the hook bypass backstop.
// RU: Тесты отложенных замечаний правила `hooks-config` (болт bash-guard-hardening-parsing, история
// RU: guard-parsing-deferred-findings, EC-1 для `git config`, EC-2, EC-3, EC-16): сокращенные опции `git config`,
// RU: переименование секций в `include`, конфигурация уровня команды через окружение и страховка обхода хуков.
import { realpathSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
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

// ---------------------------------------------------------------------------
// EN: EC-1: abbreviations of the options of `git config`.
// RU: EC-1: сокращения опций `git config`.
// ---------------------------------------------------------------------------

describe("EC-1 abbreviated git config options", () => {
  it("f-27375a093bcc abbreviated long options of git config that touch core.hooksPath are denied by the hooks-config rule", async () => {
    const root = makeProject();
    const commands = [
      "git config --unset-a core.hooksPath",
      "git config --remove-sec core",
      "git config --rename-sec foo core",
      "git config --fil .git/config core.hooksPath /dev/null",
      "git config --ty path core.hooksPath /dev/null",
      "git config --comm note core.hooksPath /dev/null",
    ];
    expect(await verdicts(root, commands)).toEqual(
      all(commands, "hooks-config"),
    );
  });

  it("f-27375a093bcc abbreviated long options of git config on unrelated keys and sections stay allowed", async () => {
    const root = makeProject();
    const commands = [
      "git config --unset-a user.name",
      "git config --remove-sec foo",
      "git config --rename-sec foo bar",
      "git config --fil .git/config user.name x",
      "git config --ty bool --get color.ui",
    ];
    expect(await verdicts(root, commands)).toEqual(all(commands, "allow"));
  });
});

// ---------------------------------------------------------------------------
// EN: EC-2: renames of sections into `include`.
// RU: EC-2: переименование секций в `include`.
// ---------------------------------------------------------------------------

describe("EC-2 git config section renames", () => {
  it("f-124fcc11e120 renaming a section into include or includeIf in every spelling is denied by the hooks-config rule", async () => {
    const root = makeProject();
    const commands = [
      "git config rename-section foo include",
      "git config --rename-section foo include",
      "git config rename-section foo INCLUDE",
      "git config rename-section foo includeIf.onbranch:feature/x",
      "git config --rename-section foo includeif.gitdir:/tmp/",
    ];
    expect(await verdicts(root, commands)).toEqual(
      all(commands, "hooks-config"),
    );
  });

  it("f-8f0912731756 a section holding a path cannot be renamed into include or includeIf.<condition>", async () => {
    const root = makeProject();
    const commands = [
      "git config rename-section foo include",
      "git config --rename-section foo include",
      "git config rename-section foo includeIf.onbranch:feature/x",
      "git config --rename-section foo includeif.gitdir:/tmp/",
      "git config --rename-section foo.bar IncludeIf.gitdir/i:/tmp/",
    ];
    expect(await verdicts(root, commands)).toEqual(
      all(commands, "hooks-config"),
    );
  });

  it("f-8f0912731756 renaming away from core or aidlc stays denied and other renames stay allowed", async () => {
    const root = makeProject();
    const denied = [
      "git config rename-section core other",
      "git config --rename-section aidlc other",
    ];
    const allowed = [
      "git config rename-section foo bar",
      "git config --rename-section foo.bar baz.qux",
      "git config --rename-section remote.origin remote.upstream",
      "git config --remove-section foo",
    ];
    expect(await verdicts(root, denied)).toEqual(all(denied, "hooks-config"));
    expect(await verdicts(root, allowed)).toEqual(all(allowed, "allow"));
  });
});

// ---------------------------------------------------------------------------
// EN: EC-3: command-scope configuration through the environment.
// RU: EC-3: конфигурация уровня команды через окружение.
// ---------------------------------------------------------------------------

describe("EC-3 environment forms of command-scope configuration", () => {
  it("f-f84eb06f57e3 include.path and includeIf.<condition>.path set through the GIT_CONFIG_* environment are denied by the hooks-config rule", async () => {
    const root = makeProject();
    const commands = [
      `GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=include.path GIT_CONFIG_VALUE_0=/tmp/x.cfg ${VALID}`,
      "GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=includeIf.onbranch:feature/x.path GIT_CONFIG_VALUE_0=/tmp/x.cfg git status",
      "GIT_CONFIG_PARAMETERS=\"'include.path'='/tmp/x.cfg'\" git status",
      "GIT_CONFIG_PARAMETERS=\"'includeif.gitdir:/x/.path'='/tmp/x.cfg'\" git status",
      "GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=aidlc.hooksInstalled GIT_CONFIG_VALUE_0=x git status",
    ];
    expect(await verdicts(root, commands)).toEqual(
      all(commands, "hooks-config"),
    );
  });

  it("f-67367c024222 command-scope configuration reaching core.hooksPath through include.path, a variable or an earlier export is denied by the hooks-config rule", async () => {
    const root = makeProject();
    const commands = [
      `GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=include.path GIT_CONFIG_VALUE_0=/tmp/x.cfg ${VALID}`,
      "GIT_CONFIG_PARAMETERS=\"'include.path'='/tmp/x.cfg'\" git status",
      `K=core.hooksPath; GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=$K GIT_CONFIG_VALUE_0=/dev/null ${VALID}`,
      `export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null; ${VALID}`,
      `export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=include.path GIT_CONFIG_VALUE_0=/tmp/x.cfg; ${VALID}`,
      `GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/dev/null; ${VALID}`,
      `export GIT_CONFIG_PARAMETERS="'core.hooksPath=/dev/null'"; ${VALID}`,
    ];
    expect(await verdicts(root, commands)).toEqual(
      all(commands, "hooks-config"),
    );
  });

  it("f-67367c024222 a GIT_CONFIG_* key or value that is not statically known is denied by the hooks-config rule", async () => {
    const root = makeProject();
    const commands = [
      `GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0="$KEY" GIT_CONFIG_VALUE_0=x ${VALID}`,
      `GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=$(cat key.txt) GIT_CONFIG_VALUE_0=x git status`,
      `GIT_CONFIG_PARAMETERS="$PARAMS" git status`,
      `GIT_CONFIG_GLOBAL="$CFG" git status`,
      `GIT_CONFIG_SYSTEM=$CFG git status`,
    ];
    expect(await verdicts(root, commands)).toEqual(
      all(commands, "hooks-config"),
    );
  });

  it("f-67367c024222 unrelated GIT_CONFIG_* values stay allowed in every form", async () => {
    const root = makeProject();
    const commands = [
      "GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.pager GIT_CONFIG_VALUE_0=cat git log",
      "GIT_CONFIG_PARAMETERS=\"'core.pager=cat'\" git log",
      "export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.pager GIT_CONFIG_VALUE_0=cat; git log",
      "GIT_CONFIG_COUNT=1; GIT_CONFIG_KEY_0=color.ui; GIT_CONFIG_VALUE_0=never; git log",
      `export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=user.name GIT_CONFIG_VALUE_0=x; ${VALID}`,
      "export LC_ALL=C; git status",
    ];
    expect(await verdicts(root, commands)).toEqual(all(commands, "allow"));
  });
});

// ---------------------------------------------------------------------------
// EN: EC-16: the bypass of the repository hooks is denied by the guard.
// RU: EC-16: обход хуков репозитория запрещается защитой.
// ---------------------------------------------------------------------------

describe("EC-16 hook bypass backstop", () => {
  it("f-462c435791aa --no-verify together with -c core.hooksPath on commit is denied by the hooks-config rule", async () => {
    const root = makeProject();
    const commands = [
      'git -c core.hooksPath=/dev/null commit --no-verify -m "feat(x): y" -m "- M a.md"',
      'git commit --no-verify -m "feat(x): y" -m "- M a.md"',
      'git -c core.hooksPath=/dev/null commit -m "feat(x): y" -m "- M a.md"',
    ];
    expect(await verdicts(root, commands)).toEqual(
      all(commands, "hooks-config"),
    );
  });
});
