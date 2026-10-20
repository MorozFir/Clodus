// EN: Tests of story legacy-path-removal (AC-1, AC-2): an intent whose `requirements.md` has no `git:` block, or a block
// EN: without `schema: aidlc-git-state/v2` (v1 blocks with `base_branch` or `inception_branch`, v2 keys without the
// EN: marker, another schema), is refused by `status --intent`, `bolt start`, `integrate`, `commit`, `sync`,
// EN: `pr prepare` and `intent finish` with exit 3 and the instruction to convert its git block to schema
// EN: `aidlc-git-state/v2`; nothing is written.
// EN: Temporary repositories with a bare remote; the commands run in process.
// RU: Тесты истории legacy-path-removal (AC-1, AC-2): интент, чей `requirements.md` не имеет блока `git:` или имеет
// RU: блок без `schema: aidlc-git-state/v2` (блоки v1 с `base_branch` или `inception_branch`, ключи v2 без метки,
// RU: другая схема), отклоняется командами `status --intent`, `bolt start`, `integrate`, `commit`, `sync`,
// RU: `pr prepare` и `intent finish` с кодом 3 и указанием преобразовать его блок git к схеме `aidlc-git-state/v2`;
// RU: ничего не записывается.
// RU: Временные репозитории с bare-remote; команды выполняются в процессе.
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, writeFiles } from "../../shared/test-helpers.js";
import {
  INTENT_ID,
  PLANNED_BOLT,
  REQUIREMENTS_PATH,
  TOPIC_X,
  assertProperty,
  commitAll,
  headsAndWorktrees,
  intentRequirementsMd,
  makeTopicEnv,
  runGitCli,
  workTreeFiles,
  type TopicEnv,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const MESSAGE = `intent ${INTENT_ID} has no git block of schema aidlc-git-state/v2; convert its git block to schema aidlc-git-state/v2`;

type Block = Record<string, string | null> | null;

// EN: The unconverted blocks of AC-2, each built for the main work tree of the fixture.
// RU: Непреобразованные блоки AC-2, каждый построен для основного рабочего дерева фикстуры.
const UNCONVERTED: readonly ((repo: string) => Block)[] = [
  // EN: Shape of parallelisation-44ef99e2: base_branch and inception_branch null.
  // RU: Форма parallelisation-44ef99e2: base_branch и inception_branch null.
  (repo) => ({
    topic_branch: TOPIC_X,
    base_branch: "dev",
    topic_worktree: repo,
    inception_branch: null,
    operations_branch: null,
  }),
  // EN: Shape of gate-stability-scope-e4146226: stage branches and providers.
  // RU: Форма gate-stability-scope-e4146226: ветки стадий и провайдеры.
  (repo) => ({
    topic_branch: TOPIC_X,
    base_branch: "dev",
    topic_worktree: repo,
    inception_branch: `${TOPIC_X}--inception--${INTENT_ID}`,
    inception_worktree: "/gone/inception",
    operations_branch: null,
    provider: "git",
    inception_provider: "git",
  }),
  // EN: The keys of v2 without the schema marker.
  // RU: Ключи v2 без метки схемы.
  (repo) => ({
    topic_branch: TOPIC_X,
    target_branch: "dev",
    topic_worktree: repo,
  }),
  // EN: Another schema value.
  // RU: Другое значение схемы.
  (repo) => ({
    schema: "aidlc-git-state/v1",
    topic_branch: TOPIC_X,
    target_branch: "dev",
    topic_worktree: repo,
  }),
];

// EN: The branch model fixture with the intent block replaced by `block` (`null`: no block) and committed; with `story`
// EN: an uncommitted inception story is added so that a commit of the stage would have something to commit.
// RU: Фикстура модели веток с блоком интента, замененным на `block` (`null`: без блока) и закоммиченным; со `story`
// RU: добавляется незакоммиченная история inception, чтобы коммиту стадии было что коммитить.
function unconvertedEnv(
  block: (repo: string) => Block,
  story: boolean,
): TopicEnv {
  const env = makeTopicEnv();
  const value = block(env.repo);
  writeFiles(env.repo, {
    [REQUIREMENTS_PATH]: intentRequirementsMd(value ?? undefined),
  });
  commitAll(env.repo, "docs(memory-bank): record the intent");
  if (story) {
    writeFiles(env.repo, {
      [`memory-bank/intents/${INTENT_ID}/stories/s1.md`]: "# Story 1\n",
    });
  }
  return env;
}

const COMMANDS = {
  status: ["status", "--intent", INTENT_ID],
  boltStart: ["bolt", "start", PLANNED_BOLT],
  integrate: ["integrate", "--intent", INTENT_ID, "--bolt", PLANNED_BOLT],
  commit: [
    "commit",
    "--intent",
    INTENT_ID,
    "--stage",
    "inception",
    "--summary",
    "Stories recorded.",
  ],
  sync: ["sync", "--intent", INTENT_ID, "--no-fetch"],
  prPrepare: ["pr", "prepare", "--intent", INTENT_ID, "--no-fetch"],
  finish: ["intent", "finish", INTENT_ID, "--no-fetch"],
} as const;

// EN: Runs `argv` on the fixture with `block` and expects exit 3 with the instruction and an unchanged repository.
// RU: Запускает `argv` на фикстуре с `block` и ожидает код 3 с указанием и неизмененный репозиторий.
async function expectInstruction(
  block: (repo: string) => Block,
  argv: readonly string[],
): Promise<void> {
  const env = unconvertedEnv(block, argv[0] === "commit");
  const refs = headsAndWorktrees(env.repo);
  const files = workTreeFiles(env.repo);
  const run = await runGitCli(env.topicDir, argv, {}, env.deps);
  expect(run.code, `${argv.join(" ")}: ${run.err}`).toBe(3);
  expect(run.err).toContain(MESSAGE);
  expect(headsAndWorktrees(env.repo)).toEqual(refs);
  expect(workTreeFiles(env.repo)).toEqual(files);
}

async function expectInstructionForEvery(
  argv: readonly string[],
): Promise<void> {
  for (const block of UNCONVERTED) {
    await expectInstruction(block, argv);
  }
}

const NO_BLOCK = (): Block => null;

describe("commands on an intent without a git block", () => {
  it("legacy-path-removal#AC-1 status --intent exits 3 with the instruction to convert its git block", async () => {
    await expectInstruction(NO_BLOCK, COMMANDS.status);
  });

  it("legacy-path-removal#AC-1 bolt start exits 3 with the instruction to convert its git block and creates nothing", async () => {
    await expectInstruction(NO_BLOCK, COMMANDS.boltStart);
  });

  it("legacy-path-removal#AC-1 integrate exits 3 with the instruction to convert its git block and merges nothing", async () => {
    await expectInstruction(NO_BLOCK, COMMANDS.integrate);
  });

  it("legacy-path-removal#AC-1 commit of the inception stage exits 3 with the instruction to convert its git block and commits nothing", async () => {
    await expectInstruction(NO_BLOCK, COMMANDS.commit);
  });

  it("legacy-path-removal#AC-1 sync exits 3 with the instruction to convert its git block and merges nothing", async () => {
    await expectInstruction(NO_BLOCK, COMMANDS.sync);
  });

  it("legacy-path-removal#AC-1 pr prepare exits 3 with the instruction to convert its git block and writes no file", async () => {
    await expectInstruction(NO_BLOCK, COMMANDS.prPrepare);
  });

  it("legacy-path-removal#AC-1 intent finish exits 3 with the instruction to convert its git block and writes no file", async () => {
    await expectInstruction(NO_BLOCK, COMMANDS.finish);
  });
});

describe("commands on an intent with a block that is not of schema aidlc-git-state/v2", () => {
  it("legacy-path-removal#AC-2 status --intent exits 3 with the instruction for a v1 block with base_branch, a v1 block with inception_branch, v2 keys without the marker and another schema", async () => {
    await expectInstructionForEvery(COMMANDS.status);
  });

  it("legacy-path-removal#AC-2 bolt start exits 3 with the instruction for every unconverted block and creates nothing", async () => {
    await expectInstructionForEvery(COMMANDS.boltStart);
  });

  it("legacy-path-removal#AC-2 integrate exits 3 with the instruction for every unconverted block and merges nothing", async () => {
    await expectInstructionForEvery(COMMANDS.integrate);
  });

  it("legacy-path-removal#AC-2 commit of the inception stage exits 3 with the instruction for every unconverted block and commits nothing", async () => {
    await expectInstructionForEvery(COMMANDS.commit);
  });

  it("legacy-path-removal#AC-2 sync exits 3 with the instruction for every unconverted block and merges nothing", async () => {
    await expectInstructionForEvery(COMMANDS.sync);
  });

  it("legacy-path-removal#AC-2 pr prepare exits 3 with the instruction for every unconverted block and writes no file", async () => {
    await expectInstructionForEvery(COMMANDS.prPrepare);
  });

  it("legacy-path-removal#AC-2 intent finish exits 3 with the instruction for every unconverted block and writes no file", async () => {
    await expectInstructionForEvery(COMMANDS.finish);
  });
});

// EN: Keys that the blocks of the intents of this project hold, with the values of the fixture.
// RU: Ключи, которые содержат блоки интентов этого проекта, со значениями фикстуры.
const BLOCK_KEYS: readonly ((repo: string) => [string, string | null])[] = [
  () => ["topic_branch", TOPIC_X],
  () => ["base_branch", "dev"],
  () => ["target_branch", "dev"],
  (repo) => ["topic_worktree", repo],
  () => ["inception_branch", `${TOPIC_X}--inception--${INTENT_ID}`],
  () => ["inception_worktree", "/gone/inception"],
  () => ["operations_branch", null],
  () => ["provider", "git"],
  () => ["inception_provider", "git"],
];

// EN: Values of `schema` other than `aidlc-git-state/v2`; undefined writes no `schema` key.
// RU: Значения `schema`, отличные от `aidlc-git-state/v2`; undefined не пишет ключ `schema`.
const OTHER_SCHEMAS: readonly (string | undefined)[] = [
  undefined,
  "aidlc-git-state/v1",
  "aidlc-git-state/v3",
  "",
  "v2",
];

describe("properties of the refusal", () => {
  it("legacy-path-removal#AC-1 legacy-path-removal#AC-2 property: for any intent block that is missing or lacks schema aidlc-git-state/v2, every command that reads it exits 3 with the instruction and leaves refs, worktrees and files unchanged", async () => {
    const commands = Object.values(COMMANDS);
    const once = async (
      missing: boolean,
      keys: readonly number[],
      schema: string | undefined,
      command: number,
    ): Promise<void> => {
      const block = (repo: string): Block => {
        if (missing) {
          return null;
        }
        const entries = keys.map((index) => {
          const key = BLOCK_KEYS[index];
          if (key === undefined) {
            throw new Error(`no block key ${String(index)}`);
          }
          return key(repo);
        });
        return Object.fromEntries(
          schema === undefined ? entries : [["schema", schema], ...entries],
        );
      };
      await expectInstruction(block, commands[command] ?? COMMANDS.status);
    };
    // EN: A plain example first, so a missing refusal is reported as itself.
    // RU: Сначала простой пример, чтобы отсутствующий отказ сообщался как есть.
    await once(false, [0, 1, 3], undefined, 0);
    await assertProperty(
      fc.asyncProperty(
        fc.boolean(),
        fc.subarray(BLOCK_KEYS.map((_, index) => index)),
        fc.constantFrom(...OTHER_SCHEMAS),
        fc.integer({ min: 0, max: commands.length - 1 }),
        once,
      ),
      { numRuns: 10 },
    );
  });
});
