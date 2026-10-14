// EN: Tests of the deferred findings of the `commit-msg` hook that concern the editor template of a merge (bolt
// EN: bash-guard-hardening-parsing, story guard-parsing-deferred-findings, EC-4): `runGitHook` in process against real
// EN: temporary repositories with the isolated git environment, as the tests of the other hook rules.
// RU: Тесты отложенных замечаний хука `commit-msg`, связанных с шаблоном редактора слияния (болт
// RU: bash-guard-hardening-parsing, история guard-parsing-deferred-findings, EC-4): `runGitHook` в процессе на настоящих
// RU: временных репозиториях с изолированным окружением git, как в тестах прочих правил хуков.
import { realpathSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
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
const TRAILER_LC = ["Co", "authored", "by"].join("-");

afterEach(cleanupTempDirs);

const SCISSORS = "# ------------------------ >8 ------------------------";
const MERGE_TEMPLATE = [
  "# Please enter a commit message to explain why this merge is necessary,",
  "# especially if it merges an updated upstream into a topic branch.",
  "#",
  "# Lines starting with '#' will be ignored, and an empty message aborts",
  "# the commit.",
  "",
].join("\n");
const BODY_REQUIRED = "body is required by commit.body_required: true";

interface HookRun {
  readonly code: number;
  readonly err: string;
  readonly lines: string[];
}

async function commitMsg(repo: string, text: string): Promise<HookRun> {
  const dir = makeTempDir("aidlc-msg-");
  writeFiles(dir, { COMMIT_EDITMSG: text });
  const chunks: string[] = [];
  const code = await runGitHook("commit-msg", [join(dir, "COMMIT_EDITMSG")], {
    cwd: repo,
    env: gitTestEnv(),
    stdin: () => Promise.resolve(""),
    stderr: (chunk) => {
      chunks.push(chunk);
    },
  });
  const err = chunks.join("");
  return { code, err, lines: err.split("\n").filter((line) => line !== "") };
}

// EN: A repository on `feature/x` whose `memory-bank/git.yaml` holds `commit:` lines.
// RU: Репозиторий на `feature/x`, чей `memory-bank/git.yaml` содержит строки `commit:`.
function makeProject(...commitLines: string[]): string {
  const yaml =
    commitLines.length === 0
      ? undefined
      : `schema: aidlc-git/v1\ncommit:\n${commitLines.join("\n")}\n`;
  const repo = realpathSync(
    makeRepo(yaml === undefined ? {} : { "memory-bank/git.yaml": yaml }),
  );
  gitSync(repo, "checkout", "-q", "-b", "feature/x");
  return repo;
}

describe("EC-4 commit-msg and the editor template of a merge", () => {
  it("f-7bc97a60a695 commit-msg strips the comment lines of the merge editor template and finds no body", async () => {
    const repo = makeProject("  body_required: true");
    const result = await commitMsg(
      repo,
      `merge(x): integrate y\n\n${MERGE_TEMPLATE}`,
    );
    expect(result.code).toBe(1);
    expect(result.lines).toContain(
      `git hook [commit-message]: ${BODY_REQUIRED}`,
    );
  });

  it("f-7bc97a60a695 commit-msg accepts a merge message whose body stands above the template", async () => {
    const repo = makeProject("  body_required: true");
    const result = await commitMsg(
      repo,
      `merge(x): integrate y\n\n- M a.md\n\n${MERGE_TEMPLATE}`,
    );
    expect(result.code, result.err).toBe(0);
  });

  it("f-89600ed36b46 without commit.cleanup a merge editor file is validated as strip", async () => {
    const repo = makeProject("  body_required: true");
    const result = await commitMsg(repo, `merge(a): b\n\n${MERGE_TEMPLATE}`);
    expect(result.code).toBe(1);
    expect(result.err).toContain(BODY_REQUIRED);
  });

  it("f-89600ed36b46 without commit.cleanup a merge editor file loses its comment lines and the scissors tail", async () => {
    const repo = makeProject();
    const comment = await commitMsg(
      repo,
      `merge(a): b\n\n# ${TRAILER_LC}: Someone\n\n${MERGE_TEMPLATE}`,
    );
    const tail = await commitMsg(
      repo,
      `merge(a): b\n\n${MERGE_TEMPLATE}${SCISSORS}\n${TRAILER_LC}: Someone\ndiff --git a/f b/f\n`,
    );
    expect(comment.code, comment.err).toBe(0);
    expect(tail.code, tail.err).toBe(0);
  });

  it("f-89600ed36b46 a file without any template line keeps its comment lines", async () => {
    const repo = makeProject("  body_required: true");
    const bodyless = await commitMsg(
      repo,
      "merge(a): b\n\n# detail of the merge\n",
    );
    const forbidden = await commitMsg(
      makeProject(),
      `merge(a): b\n\n# ${TRAILER_LC}: Someone\n`,
    );
    expect(bodyless.code, bodyless.err).toBe(0);
    expect(forbidden.code).toBe(1);
    expect(forbidden.err).toContain("[commit-message]");
  });

  it("f-89600ed36b46 an explicit commit.cleanup still decides over the merge editor template", async () => {
    const repo = makeProject("  body_required: true");
    gitSync(repo, "config", "commit.cleanup", "verbatim");
    const result = await commitMsg(repo, `merge(a): b\n\n${MERGE_TEMPLATE}`);
    expect(result.code, result.err).toBe(0);
  });
});
