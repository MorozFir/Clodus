// EN: Repro tests of review round 1 for the rule `hooks-config` (findings f-c941fb3d7a3a, f-e57f04fc4503, f-b6a373cdfe55);
// EN: every test runs `checkGit` on a real temporary repository.
// RU: Repro-тесты раунда 1 ревью для правила `hooks-config` (замечания f-c941fb3d7a3a, f-e57f04fc4503, f-b6a373cdfe55);
// RU: каждый тест запускает `checkGit` на настоящем временном репозитории.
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

function makeProject(): string {
  const root = realpathSync(makeRepo());
  const remote = makeTempDir("aidlc-remote-");
  gitSync(remote, "init", "-q", "--bare", "-b", "main");
  gitSync(root, "remote", "add", "origin", remote);
  gitSync(root, "push", "-q", "origin", "main");
  gitSync(root, "checkout", "-q", "-b", "feature/x");
  return root;
}

// EN: `allow`, the rule id of a denial `git guard [<id>]: ...`, or `deny?` for another denial.
// RU: `allow`, идентификатор правила отказа `git guard [<id>]: ...` или `deny?` для другого отказа.
async function verdicts(
  root: string,
  commands: readonly string[],
): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  for (const command of commands) {
    const checked = await checkGit(command, {
      root,
      cwd: root,
      caller: MAIN_SESSION,
    });
    const match =
      checked.kind === "allow"
        ? null
        : /^git guard \[([a-z-]+)\]:/.exec(checked.reason);
    result[command] =
      checked.kind === "allow" ? "allow" : (match?.[1] ?? "deny?");
  }
  return result;
}

const all = (
  commands: readonly string[],
  value: string,
): Record<string, string> =>
  Object.fromEntries(commands.map((command) => [command, value]));

describe("hooks-config review round 1", () => {
  it("review-r1 f-c941fb3d7a3a denies remove-section and rename-section of core and aidlc in every spelling", async () => {
    const root = makeProject();
    const commands = [
      "git config remove-section core",
      "git config remove-section aidlc",
      "git config rename-section foo core",
      "git config rename-section foo aidlc",
      "git config --rename-section foo core",
      "git config --rename-section foo aidlc",
      "git config --remove-section core",
      "git config --rename-section core foo",
    ];
    expect(await verdicts(root, commands)).toEqual(
      all(commands, "hooks-config"),
    );
  });

  it("review-r1 f-e57f04fc4503 denies git config unset with --value and other options before the key", async () => {
    const root = makeProject();
    const commands = [
      "git config unset --value . core.hooksPath",
      "git config unset --all core.hooksPath",
      "git config unset --value=. core.hooksPath",
      "git config set --value . core.hooksPath /dev/null",
      "git config unset --local core.hooksPath",
      "git config unset --value . aidlc.hooksInstalled",
    ];
    expect(await verdicts(root, commands)).toEqual(
      all(commands, "hooks-config"),
    );
  });

  it("review-r1 f-b6a373cdfe55 denies writes of include.path and includeIf.*.path, also through git -c", async () => {
    const root = makeProject();
    const commands = [
      "git config include.path /tmp/x.cfg",
      "git config --local include.path /tmp/x.cfg",
      "git config --add include.path /tmp/x.cfg",
      "git config includeIf.gitdir:/tmp/.path /tmp/x.cfg",
      "git config includeif.onbranch:feature/x.path /tmp/x.cfg",
      "git config set include.path /tmp/x.cfg",
      "git -c include.path=/tmp/x.cfg commit -m 'feat(x): y'",
      "git -c includeIf.gitdir:/tmp/.path=/tmp/x.cfg status",
    ];
    expect(await verdicts(root, commands)).toEqual(
      all(commands, "hooks-config"),
    );
  });

  it("review-r1 f-b6a373cdfe55 keeps reads of include.path allowed while the write is denied", async () => {
    const root = makeProject();
    expect(
      await verdicts(root, [
        "git config include.path",
        "git config --get include.path",
        "git config --get-regexp include",
        "git config include.path /tmp/x.cfg",
      ]),
    ).toEqual({
      "git config include.path": "allow",
      "git config --get include.path": "allow",
      "git config --get-regexp include": "allow",
      "git config include.path /tmp/x.cfg": "hooks-config",
    });
  });
});
