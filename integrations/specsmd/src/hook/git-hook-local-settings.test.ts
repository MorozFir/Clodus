// EN: Tests of the `local-settings` rule of the `pre-commit` hook (story local-settings-pre-commit AC-1..AC-5):
// EN: `runGitHook("pre-commit")` in process against real temporary repositories, and the pure matcher `stagedLocalSettings`.
// RU: Тесты правила `local-settings` хука `pre-commit` (история local-settings-pre-commit AC-1..AC-5):
// RU: `runGitHook("pre-commit")` в процессе на настоящих временных репозиториях и чистая функция `stagedLocalSettings`.
import { mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { assertProperty } from "../git/test-helpers.js";
import {
  cleanupTempDirs,
  gitSync,
  gitSyncEnv,
  gitTestEnv,
  makeRepo,
  makeTempDir,
  writeFiles,
} from "../shared/test-helpers.js";
import { runGitHook, stagedLocalSettings } from "./git-hook.js";

afterEach(cleanupTempDirs);

const PERSONAL = "memory-bank/model-selection.local.yaml";
const VARIANT = "memory-bank/Model-Selection.local.yaml";
const LOOK_ALIKES = [
  "memory-bank/model-selection.local.yaml.bak",
  "other/memory-bank/model-selection.local.yaml",
  "memory-bank/model-selection.yaml",
];

interface HookRun {
  readonly code: number;
  readonly err: string;
  readonly lines: string[];
}

// EN: Runs the `pre-commit` hook in `cwd`; `extraEnv` is added to the isolated git environment.
// RU: Запускает хук `pre-commit` в `cwd`; `extraEnv` добавляется к изолированному окружению git.
async function preCommit(
  cwd: string,
  extraEnv: Record<string, string> = {},
): Promise<HookRun> {
  const chunks: string[] = [];
  const code = await runGitHook("pre-commit", [], {
    cwd,
    env: { ...gitTestEnv(), ...extraEnv },
    stdin: () => Promise.resolve(""),
    stderr: (text) => {
      chunks.push(text);
    },
  });
  const err = chunks.join("");
  return { code, err, lines: err.split("\n").filter((line) => line !== "") };
}

// EN: A repository with one commit on `branch` (created from `main`).
// RU: Репозиторий с одним коммитом на ветке `branch` (создается от `main`).
function makeProject(branch = "feature/x"): string {
  const repo = realpathSync(makeRepo());
  if (branch !== "main") {
    gitSync(repo, "checkout", "-q", "-b", branch);
  }
  return repo;
}

// EN: Writes the file at `path` and stages it with a forced add (the file may be git-ignored).
// RU: Записывает файл по `path` и индексирует его принудительным add (файл может быть в git-ignore).
function stage(repo: string, path: string, content = "model: a\n"): void {
  writeFiles(repo, { [path]: content });
  gitSync(repo, "add", "-f", "--", path);
}

function expectRefusedPersonal(result: HookRun, shown = PERSONAL): void {
  expect(result.code, result.err).toBe(1);
  expect(result.err).toContain("git hook [local-settings]:");
  expect(result.err).toContain(shown);
  expect(result.err).toContain(`git restore --staged ${shown}`);
}

// EN: A repository whose commit already holds the personal file (as after an accidental commit).
// RU: Репозиторий, коммит которого уже содержит личный файл (как после случайного коммита).
function makeProjectWithCommittedPersonal(): string {
  const repo = makeProject();
  stage(repo, PERSONAL);
  gitSync(repo, "commit", "-q", "-m", "chore(x): add the personal file");
  return repo;
}

// EN: The single notice of an accepted commit when the pinned optional scanner is not installed.
// RU: Единственное уведомление принятого коммита, когда закрепленный необязательный сканер не установлен.
const SCANNER_NOTICE =
  /^git hook \[secret\]: gitleaks [^\n]*is not available[^\n]*\n/;

// ---------------------------------------------------------------------------
// EN: AC-1, AC-2, AC-3, AC-4, AC-5 through the hook.
// RU: AC-1, AC-2, AC-3, AC-4, AC-5 через хук.
// ---------------------------------------------------------------------------
describe("pre-commit local-settings rule", () => {
  it("refuses an added personal file and names the file and git restore --staged", async () => {
    const repo = makeProject();
    stage(repo, PERSONAL);
    expectRefusedPersonal(await preCommit(repo));
  });

  it("refuses a modified personal file", async () => {
    const repo = makeProjectWithCommittedPersonal();
    stage(repo, PERSONAL, "model: b\n");
    expectRefusedPersonal(await preCommit(repo));
  });

  it("refuses a file renamed to the personal path", async () => {
    const repo = makeProject();
    writeFiles(repo, { "docs/p.yaml": "model: a\n" });
    gitSync(repo, "add", "docs/p.yaml");
    gitSync(repo, "commit", "-q", "-m", "docs(x): add p");
    mkdirSync(join(repo, "memory-bank"), { recursive: true });
    gitSync(repo, "mv", "-f", "docs/p.yaml", PERSONAL);
    expectRefusedPersonal(await preCommit(repo));
  });

  it("refuses on an unborn branch", async () => {
    const repo = realpathSync(makeTempDir("aidlc-unborn-"));
    gitSync(repo, "init", "-q", "-b", "feature/x");
    stage(repo, PERSONAL);
    expectRefusedPersonal(await preCommit(repo));
  });

  it("refuses on a detached HEAD", async () => {
    const repo = makeProject();
    gitSync(repo, "checkout", "-q", "--detach");
    stage(repo, PERSONAL);
    expectRefusedPersonal(await preCommit(repo));
  });

  it("refuses when the hook is started from a subdirectory", async () => {
    const repo = makeProject();
    stage(repo, PERSONAL);
    expectRefusedPersonal(await preCommit(join(repo, "memory-bank")));
  });

  it("refuses when GIT_INDEX_FILE names an alternate index holding the personal file", async () => {
    const repo = makeProject();
    writeFiles(repo, { [PERSONAL]: "model: a\n" });
    const index = join(makeTempDir("aidlc-index-"), "alt-index");
    gitSyncEnv(repo, { GIT_INDEX_FILE: index }, "add", "-f", "--", PERSONAL);
    expectRefusedPersonal(await preCommit(repo, { GIT_INDEX_FILE: index }));
  });

  it("names the local-settings rule first on a protected branch", async () => {
    const repo = makeProject("main");
    stage(repo, PERSONAL);
    const result = await preCommit(repo);
    expectRefusedPersonal(result);
    expect(result.lines[0]).toMatch(/^git hook \[local-settings\]: /);
  });

  it("refuses in a linked work tree", async () => {
    const repo = makeProject();
    const parent = realpathSync(makeTempDir("aidlc-linked-"));
    const linked = join(parent, "linked");
    gitSync(repo, "worktree", "add", "-q", "-b", "feature/y", linked);
    stage(linked, PERSONAL);
    expectRefusedPersonal(await preCommit(linked));
  });

  it("refuses a letter-case variant when core.ignorecase is true and names the staged path", async () => {
    const repo = makeProject();
    gitSync(repo, "config", "core.ignorecase", "true");
    stage(repo, VARIANT);
    const result = await preCommit(repo);
    expect(result.code, result.err).toBe(1);
    expect(result.err).toContain("git hook [local-settings]:");
    expect(result.err).toContain(`git restore --staged ${VARIANT}`);
  });

  it("allows a deletion-only staging of the personal file while an added one is refused", async () => {
    const repo = makeProjectWithCommittedPersonal();
    stage(repo, PERSONAL, "model: b\n");
    expectRefusedPersonal(await preCommit(repo));
    gitSync(repo, "restore", "--staged", "--", PERSONAL);
    gitSync(repo, "rm", "-q", "--cached", "--", PERSONAL);
    const result = await preCommit(repo);
    expect(result.code, result.err).toBe(0);
    expect(result.err).toBe("");
  });

  it("leaves look-alike paths to the branch rules while the exact path is refused", async () => {
    const repo = makeProject();
    stage(repo, PERSONAL);
    expectRefusedPersonal(await preCommit(repo));
    gitSync(repo, "restore", "--staged", "--", PERSONAL);
    for (const path of LOOK_ALIKES) {
      stage(repo, path);
    }
    const accepted = await preCommit(repo);
    expect(accepted.code, accepted.err).toBe(0);
    expect(accepted.err.replace(SCANNER_NOTICE, "")).toBe("");
    gitSync(repo, "checkout", "-q", "-b", "wip");
    const rejected = await preCommit(repo);
    expect(rejected.code).toBe(1);
    expect(rejected.err).toContain("[branch-name]");
    expect(rejected.err).not.toContain("[local-settings]");
  });

  it("does not match a letter-case variant on a case-sensitive tree", async () => {
    const repo = makeProject();
    gitSync(repo, "config", "core.ignorecase", "false");
    stage(repo, PERSONAL);
    expectRefusedPersonal(await preCommit(repo));
    gitSync(repo, "restore", "--staged", "--", PERSONAL);
    stage(repo, VARIANT);
    const result = await preCommit(repo);
    expect(result.code, result.err).toBe(0);
    expect(result.err.replace(SCANNER_NOTICE, "")).toBe("");
  });

  it("leaves the branch rules to decide when no staged path matches", async () => {
    const repo = makeProject("main");
    stage(repo, PERSONAL);
    expect((await preCommit(repo)).err).toContain("[local-settings]");
    gitSync(repo, "restore", "--staged", "--", PERSONAL);
    stage(repo, "docs/readme.md");
    const result = await preCommit(repo);
    expect(result.code).toBe(1);
    expect(result.err).toContain("[protected-branch]");
    expect(result.err).not.toContain("[local-settings]");
  });

  it("refuses when git diff --cached cannot read the index", async () => {
    const repo = makeProject();
    const index = join(makeTempDir("aidlc-index-"), "broken-index");
    writeFileSync(index, Buffer.from([0xff, 0x00, 0x13, 0x37, 0xde, 0xad]));
    const result = await preCommit(repo, { GIT_INDEX_FILE: index });
    expect(result.code, result.err).toBe(1);
    expect(result.err).toContain("git hook [local-settings]:");
  });
});

// ---------------------------------------------------------------------------
// EN: The pure matcher.
// RU: Чистая функция сопоставления.
// ---------------------------------------------------------------------------
describe("stagedLocalSettings", () => {
  it("returns the exact personal path", () => {
    expect(stagedLocalSettings(["a.txt", PERSONAL, "b.txt"], false)).toBe(
      PERSONAL,
    );
  });

  it("returns null for an empty list and for look-alike paths", () => {
    expect(stagedLocalSettings([], false)).toBeNull();
    expect(stagedLocalSettings(LOOK_ALIKES, false)).toBeNull();
    expect(stagedLocalSettings(LOOK_ALIKES, true)).toBeNull();
  });

  it("returns null for a letter-case variant without ignoreCase", () => {
    expect(stagedLocalSettings([VARIANT], false)).toBeNull();
  });

  it("returns the staged spelling of a letter-case variant with ignoreCase", () => {
    expect(stagedLocalSettings(["x", VARIANT], true)).toBe(VARIANT);
    expect(stagedLocalSettings([PERSONAL], true)).toBe(PERSONAL);
  });

  it("returns the first matching path", () => {
    expect(stagedLocalSettings([VARIANT, PERSONAL], true)).toBe(VARIANT);
  });

  it("property: with ignoreCase false the result is the personal path exactly when the list contains it", async () => {
    expect(stagedLocalSettings([PERSONAL], false)).toBe(PERSONAL);
    await assertProperty(
      fc.property(fc.array(pathArb()), (paths) => {
        const expected = paths.includes(PERSONAL) ? PERSONAL : null;
        expect(stagedLocalSettings(paths, false)).toBe(expected);
      }),
      { numRuns: 200 },
    );
  });

  it("property: with ignoreCase true the result is a case-folded match exactly when one exists", async () => {
    expect(stagedLocalSettings([VARIANT], true)).toBe(VARIANT);
    await assertProperty(
      fc.property(fc.array(pathArb()), (paths) => {
        const matches = paths.filter((p) => p.toLowerCase() === PERSONAL);
        const found = stagedLocalSettings(paths, true);
        if (matches.length === 0) {
          expect(found).toBeNull();
        } else {
          expect(found).toBe(matches[0]);
        }
      }),
      { numRuns: 200 },
    );
  });
});

// EN: Generator of repository-relative ASCII paths mixing arbitrary names, look-alikes and case variants of the file.
// RU: Генератор относительных ASCII-путей: произвольные имена, похожие пути и регистровые варианты файла.
function pathArb(): fc.Arbitrary<string> {
  const chars = "abcdefghijklmnopqrstuvwxyz-./_.ABC".split("");
  const arbitrary = fc
    .array(fc.constantFrom(...chars), { maxLength: 12 })
    .map((items) => items.join(""));
  const variant = fc
    .array(fc.boolean(), {
      minLength: PERSONAL.length,
      maxLength: PERSONAL.length,
    })
    .map((flags) =>
      PERSONAL.split("")
        .map((char, i) => (flags[i] === true ? char.toUpperCase() : char))
        .join(""),
    );
  return fc.oneof(
    arbitrary,
    variant,
    fc.constant(PERSONAL),
    fc.constantFrom(...LOOK_ALIKES),
  );
}
