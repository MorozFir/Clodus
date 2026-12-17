// EN: Tests of the paths of `aidlc-git commit --stage inception` (inception-commit-paths AC-1, AC-2, EC-1..EC-3): the
// EN: bolt.md files of the intent and the story index belong to the inception commit; other bolts, unreadable records,
// EN: invalid directory names and other files of a bolt directory are left out and listed in the warnings.
// EN: Temporary repositories with real git and a bare local remote; the commit runs on the topic branch
// EN: (remove-stage-branches).
// RU: Тесты путей `aidlc-git commit --stage inception` (inception-commit-paths AC-1, AC-2, EC-1..EC-3): файлы bolt.md
// RU: интента и индекс историй входят в коммит inception; другие болты, нечитаемые записи, недопустимые имена
// RU: каталогов и прочие файлы каталога болта не коммитятся и перечисляются в предупреждениях.
// RU: Временные репозитории с настоящим git и локальным bare-remote; коммит выполняется в ветке topic
// RU: (remove-stage-branches).
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  BOLT_PATH,
  INTENT_ID,
  assertProperty,
  boltMd,
  makeWorkEnv,
  parseSingleJson,
  porcelain,
  runGitCli,
  type CliRun,
  type WorkEnv,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const LOG = `memory-bank/intents/${INTENT_ID}/inception-log.md`;
const STORY_INDEX = "memory-bank/story-index.md";
const boltFile = (id: string): string => `memory-bank/bolts/${id}/bolt.md`;

function inceptionEnv(): WorkEnv {
  return makeWorkEnv({ changes: false, block: "committed" });
}

function runInception(env: WorkEnv): Promise<CliRun> {
  return runGitCli(
    env.topicDir,
    [
      "commit",
      "--intent",
      INTENT_ID,
      "--stage",
      "inception",
      "--summary",
      "Inception recorded.",
      "--json",
    ],
    {},
    env.deps,
  );
}

function warningsOf(run: CliRun): string[] {
  const result = parseSingleJson(run.out)["result"] as {
    warnings: string[];
  };
  return result.warnings;
}

// EN: Paths of the last commit (`git diff-tree`), sorted, without the status letters.
// RU: Пути последнего коммита (`git diff-tree`) по порядку, без букв статуса.
function committedPaths(dir: string): string[] {
  return gitSync(
    dir,
    "diff-tree",
    "--no-commit-id",
    "--name-only",
    "-r",
    "--no-renames",
    "HEAD",
  )
    .split("\n")
    .filter((line) => line !== "")
    .sort();
}

const bolt = (id: string, intent = INTENT_ID): string =>
  boltMd(undefined, { id, intent });

describe("the inception commit with bolts and the story index", () => {
  it("inception-commit-paths#AC-1 commits the bolt.md files of the intent and the story index without a warning", async () => {
    const env = inceptionEnv();
    writeFiles(env.topicDir, {
      [LOG]: "# Log\n",
      [boltFile("core-first-1a2b3c4d")]: bolt("core-first-1a2b3c4d"),
      [boltFile("core-second-1a2b3c4d")]: bolt("core-second-1a2b3c4d"),
      [STORY_INDEX]: "# Story index\n",
      // EN: A tracked bolt record of the intent that changed too.
      // RU: Отслеживаемая запись болта интента, которая тоже изменилась.
      [BOLT_PATH]: boltMd(undefined, { ownedPaths: ["integrations/y/src/**"] }),
    });
    const result = await runInception(env);
    expect(result.code, result.err).toBe(0);
    expect(committedPaths(env.topicDir)).toEqual(
      [
        LOG,
        boltFile("core-first-1a2b3c4d"),
        boltFile("core-second-1a2b3c4d"),
        STORY_INDEX,
        BOLT_PATH,
      ].sort(),
    );
    expect(porcelain(env.topicDir)).toBe("");
    expect(warningsOf(result)).toEqual([]);
  });

  it("inception-commit-paths#AC-2 leaves the bolt directory of another intent uncommitted and lists it in the warning", async () => {
    const env = inceptionEnv();
    const other = "other-work-9f9f9f9f";
    writeFiles(env.topicDir, {
      [LOG]: "# Log\n",
      [boltFile("core-first-1a2b3c4d")]: bolt("core-first-1a2b3c4d"),
      [boltFile(other)]: bolt(other, "other-9f9f9f9f"),
    });
    const result = await runInception(env);
    expect(result.code, result.err).toBe(0);
    expect(committedPaths(env.topicDir)).toEqual(
      [LOG, boltFile("core-first-1a2b3c4d")].sort(),
    );
    expect(porcelain(env.topicDir)).toBe(`?? ${boltFile(other)}`);
    const warnings = warningsOf(result);
    expect(warnings.filter((text) => text.includes(other))).not.toEqual([]);
    expect(warnings.some((text) => text.includes("core-first-1a2b3c4d"))).toBe(
      false,
    );
  });

  it("inception-commit-paths#EC-1 skips a bolt.md without an intent and an invalid bolt directory name and lists them", async () => {
    const env = inceptionEnv();
    writeFiles(env.topicDir, {
      [LOG]: "# Log\n",
      [boltFile("core-first-1a2b3c4d")]: bolt("core-first-1a2b3c4d"),
      [boltFile("core-nofront-1a2b3c4d")]: "# a record without frontmatter\n",
      [boltFile("core-nointent-1a2b3c4d")]:
        "---\nid: core-nointent-1a2b3c4d\nunit: core\n---\n\n# Bolt\n",
      [boltFile("Bad_Name")]: bolt("Bad_Name"),
    });
    const result = await runInception(env);
    expect(result.code, result.err).toBe(0);
    expect(committedPaths(env.topicDir)).toEqual(
      [LOG, boltFile("core-first-1a2b3c4d")].sort(),
    );
    const warnings = warningsOf(result).join("\n");
    for (const name of [
      "core-nofront-1a2b3c4d",
      "core-nointent-1a2b3c4d",
      "Bad_Name",
    ]) {
      expect(warnings).toContain(name);
    }
    expect(porcelain(env.topicDir).split("\n")).toHaveLength(3);
  });

  it("inception-commit-paths#EC-2 commits only the intent directory when the story index and the bolts are unchanged", async () => {
    const env = inceptionEnv();
    writeFiles(env.topicDir, { [LOG]: "# Log\n" });
    const result = await runInception(env);
    expect(result.code, result.err).toBe(0);
    expect(committedPaths(env.topicDir)).toEqual([LOG]);
    expect(warningsOf(result)).toEqual([]);
    expect(porcelain(env.topicDir)).toBe("");
  });

  it("inception-commit-paths#EC-3 does not commit other files of the bolt directory", async () => {
    const env = inceptionEnv();
    const id = "core-first-1a2b3c4d";
    const plan = `memory-bank/bolts/${id}/vc-01-plan.md`;
    writeFiles(env.topicDir, {
      [LOG]: "# Log\n",
      [boltFile(id)]: bolt(id),
      [plan]: "plan\n",
    });
    const result = await runInception(env);
    expect(result.code, result.err).toBe(0);
    expect(committedPaths(env.topicDir)).toEqual([LOG, boltFile(id)].sort());
    expect(porcelain(env.topicDir)).toBe(`?? ${plan}`);
    expect(warningsOf(result).some((text) => text.includes(plan))).toBe(true);
  });

  it("inception-commit-paths#AC-2 property: the bolt files of any other intent are never part of the inception commit", async () => {
    const slug = fc.stringMatching(/^[a-z]{3,8}$/);
    const hash = fc.stringMatching(/^[0-9a-f]{8}$/);
    await assertProperty(
      fc.asyncProperty(
        fc.record({
          intent: fc.tuple(slug, hash).map(([a, b]) => `${a}-${b}`),
          name: fc.tuple(slug, slug).map(([a, b]) => `${a}-${b}`),
        }),
        async ({ intent, name }) => {
          fc.pre(intent !== INTENT_ID);
          const env = inceptionEnv();
          const id = `${name}-${intent.slice(-8)}`;
          writeFiles(env.topicDir, {
            [LOG]: "# Log\n",
            [boltFile("core-first-1a2b3c4d")]: bolt("core-first-1a2b3c4d"),
            [boltFile(id)]: bolt(id, intent),
            [`memory-bank/bolts/${id}/notes.md`]: "notes\n",
          });
          const result = await runInception(env);
          expect(result.code, result.err).toBe(0);
          expect(committedPaths(env.topicDir)).toEqual(
            [LOG, boltFile("core-first-1a2b3c4d")].sort(),
          );
        },
      ),
      { numRuns: 4 },
    );
  });
});
