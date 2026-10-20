// EN: Tests of story upstream-sync-policy (AC-8) for findings f-0b59373b9995 and f-01b343c2a7a4: on a `bolt/<bolt-id>`
// EN: branch the Bash guard allows only a bare `git merge --abort`, `--quit` or `--continue`; a merge of any ref is
// EN: denied whatever its options, also when an option value is one of those control words. Real temporary repositories.
// RU: Тесты истории upstream-sync-policy (AC-8) для замечаний f-0b59373b9995 и f-01b343c2a7a4: на ветке
// RU: `bolt/<bolt-id>` защита Bash разрешает только голые `git merge --abort`, `--quit` или `--continue`; слияние любой
// RU: ссылки запрещено при любых опциях, в том числе когда значение опции - одно из этих управляющих слов. Настоящие
// RU: временные репозитории.
import { realpathSync } from "node:fs";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { assertProperty } from "../git/test-helpers.js";
import { cleanupTempDirs, gitSync, makeRepo } from "../shared/test-helpers.js";
import { checkGit } from "./git-rules.js";
import type { Caller } from "./path-rules.js";

afterEach(cleanupTempDirs);

const MAIN_SESSION: Caller = { agentId: undefined, role: null };
const BOLT_BRANCH = "bolt/core-naming-1a2b3c4d";

// EN: A repository checked out on `branch`, created from `main`.
// RU: Репозиторий, выбранный на ветке `branch`, созданной от `main`.
function project(branch: string): string {
  const root = realpathSync(makeRepo());
  gitSync(root, "checkout", "-q", "-b", branch);
  return root;
}

async function decide(root: string, command: string): Promise<string> {
  const result = await checkGit(command, {
    root,
    cwd: root,
    caller: MAIN_SESSION,
  });
  return result.kind === "allow" ? "allow" : `deny: ${result.reason}`;
}

describe("merges into a bolt branch with a control word as an option value", () => {
  it.each([
    "git merge -m --abort feature/x",
    "git merge -m --quit feature/x",
    "git merge -m --continue origin/dev",
    "git merge --no-ff -m --abort origin/dev",
    "git merge -F --continue feature/x",
  ])(
    "upstream-sync-policy#AC-8 f-0b59373b9995 %s on a bolt branch is denied like any merge of a ref",
    async (command) => {
      const root = project(BOLT_BRANCH);
      const decision = await decide(root, command);
      expect(decision).toMatch(/^deny: /);
      expect(decision).toMatch(/bolt branch/i);
      expect(decision).toMatch(/topic branch/i);
    },
  );
});

describe("merges into a bolt branch property", () => {
  // EN: Options of `git merge`, among them options whose value is a control word, and shapes of `git pull`.
  // RU: Опции `git merge`, среди них опции со значением - управляющим словом, и формы `git pull`.
  const MERGE_OPTIONS = [
    "",
    "--no-ff",
    "--ff-only",
    "--squash",
    "--no-commit",
    "-s ours",
    "-X theirs",
    "-m msg",
    "-m --abort",
    "-m --quit",
    "-m --continue",
    "-F --abort",
    "--no-ff -m --continue",
  ];
  const PULL_OPTIONS = ["", "--rebase", "--no-rebase", "--ff-only", "--squash"];
  const REF = fc.oneof(
    fc.constantFrom("feature/x", "origin/dev", "main", "HEAD~1", "FETCH_HEAD"),
    fc.stringMatching(/^[a-z][a-z0-9-]{0,7}(\/[a-z][a-z0-9-]{0,7})?$/),
  );

  it("upstream-sync-policy#AC-8 f-01b343c2a7a4 property: on a bolt branch every git merge of a ref and every git pull is denied, whatever the options", async () => {
    const root = project(BOLT_BRANCH);
    const command = fc.oneof(
      fc
        .tuple(fc.constantFrom(...MERGE_OPTIONS), REF)
        .map(([option, ref]) =>
          ["git merge", option, ref].filter((part) => part !== "").join(" "),
        ),
      fc
        .tuple(
          fc.constantFrom(...PULL_OPTIONS),
          fc.option(fc.constantFrom("origin", "upstream"), { nil: undefined }),
          fc.option(REF, { nil: undefined }),
        )
        .map(([option, remote, ref]) =>
          ["git pull", option, remote ?? "", remote === undefined ? "" : ref]
            .filter((part) => part !== undefined && part !== "")
            .join(" "),
        ),
    );
    await assertProperty(
      fc.asyncProperty(command, async (text) => {
        const decision = await decide(root, text);
        expect({
          command: text,
          denied: decision.startsWith("deny: "),
        }).toEqual({ command: text, denied: true });
      }),
      {
        numRuns: 40,
        examples: [
          ["git merge -m --abort feature/x"],
          ["git merge -m --continue origin/dev"],
          ["git merge --squash feature/x"],
          ["git pull --rebase origin dev"],
        ],
      },
    );
  }, 120_000);
});
