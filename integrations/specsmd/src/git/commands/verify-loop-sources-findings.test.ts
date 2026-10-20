// EN: Tests of story upstream-sync-policy (AC-3, EC-2, EC-3) for findings f-04cb6f4c050e, f-78b728db55a6, f-e3cd6f6a1f75
// EN: and f-3e78bdd288e6: `sync` and `integrate` read the verify loop state of a bolt from the tip of its branch when
// EN: its registered worktree directory is gone, and refuse with exit 3 naming the file when a `bolt.md` of the intent
// EN: cannot be read or parsed (fail closed), leaving the topic unchanged. Temporary repositories with a bare remote.
// RU: Тесты истории upstream-sync-policy (AC-3, EC-2, EC-3) для замечаний f-04cb6f4c050e, f-78b728db55a6,
// RU: f-e3cd6f6a1f75 и f-3e78bdd288e6: `sync` и `integrate` читают состояние цикла проверки болта с вершины его ветки,
// RU: если каталог его зарегистрированного worktree исчез, и отказывают с кодом 3 с указанием файла, если `bolt.md`
// RU: интента нельзя прочитать или разобрать (отказ при сомнении), не меняя topic. Временные репозитории с bare-remote.
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  INTENT_ID,
  OTHER_BOLT,
  PLANNED_BOLT,
  TOPIC_X,
  advanceRemote,
  boltFileOf,
  boltRefs,
  commitAll,
  completeIsolatedBolt,
  makeTopicEnv,
  mergeHeadOf,
  porcelain,
  runGitCli,
  verifyStateJson,
  verifyStatePath,
  worktreeList,
  type CliRun,
  type TopicEnv,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

function sync(env: TopicEnv): Promise<CliRun> {
  return runGitCli(env.topicDir, ["sync", "--intent", INTENT_ID], {}, env.deps);
}

function integrate(env: TopicEnv, bolt: string): Promise<CliRun> {
  return runGitCli(
    env.topicDir,
    ["integrate", "--intent", INTENT_ID, "--bolt", bolt],
    {},
    env.deps,
  );
}

function shapeOf(env: TopicEnv): Record<string, unknown> {
  return {
    topic: gitSync(env.repo, "rev-parse", `refs/heads/${TOPIC_X}`),
    bolts: boltRefs(env.repo),
    status: porcelain(env.topicDir),
    mergeHead: mergeHeadOf(env.topicDir),
  };
}

// EN: The topic fixture with `origin/dev` advanced on the remote by one commit that the topic lacks.
// RU: Фикстура topic, где `origin/dev` на remote продвинута одним коммитом, которого нет в topic.
function upstreamEnv(): TopicEnv {
  const env = makeTopicEnv();
  advanceRemote(env.bare, "dev", { "upstream.txt": "from dev\n" });
  return env;
}

describe("sync and a bolt worktree whose directory is gone", () => {
  it.each([
    {
      finding: "f-04cb6f4c050e",
      record: "worktree" as const,
      label: "only in the bolt worktree",
    },
    {
      finding: "f-78b728db55a6",
      record: "topic" as const,
      label: "also on the topic branch",
    },
  ])(
    "upstream-sync-policy#EC-3 $finding with the bolt record $label, a deleted but still registered bolt worktree has its state.json read from the branch tip: exit 3 naming the bolt and its phase",
    async ({ record }) => {
      const env = upstreamEnv();
      const bolt = await completeIsolatedBolt(env, PLANNED_BOLT, {
        phase: "implementing",
        record,
      });
      rmSync(bolt.dir, { recursive: true, force: true });
      // EN: Precondition: git still lists the worktree of the bolt branch (no prune).
      // RU: Предусловие: git по-прежнему перечисляет worktree ветки болта (без prune).
      expect(
        worktreeList(env.repo).some(
          (entry) => entry.branch === bolt.branch && entry.path === bolt.dir,
        ),
      ).toBe(true);
      const before = shapeOf(env);
      const run = await sync(env);
      expect(run.code, run.err).toBe(3);
      expect(run.err).toContain(PLANNED_BOLT);
      expect(run.err).toContain("implementing");
      expect(shapeOf(env)).toEqual(before);
    },
  );
});

// EN: Records of a bolt of the intent that cannot be read or parsed, written into the topic worktree.
// RU: Записи болта интента, которые нельзя прочитать или разобрать, записываемые в worktree topic.
const BROKEN_RECORDS = [
  {
    finding: "f-e3cd6f6a1f75",
    label: "an unclosed flow in the intent key",
    phase: "implementing",
    write: (dir: string) => {
      writeFiles(dir, {
        [boltFileOf(PLANNED_BOLT)]: [
          "---",
          `id: ${PLANNED_BOLT}`,
          `intent: [${INTENT_ID}`,
          "status: in-progress",
          "---",
          "",
        ].join("\n"),
      });
    },
  },
  {
    finding: "f-e3cd6f6a1f75",
    label: "a directory in place of bolt.md",
    phase: "verifying",
    write: (dir: string) => {
      rmSync(join(dir, boltFileOf(PLANNED_BOLT)), { force: true });
      mkdirSync(join(dir, boltFileOf(PLANNED_BOLT)), { recursive: true });
      writeFiles(dir, { [`${boltFileOf(PLANNED_BOLT)}/note.txt`]: "x\n" });
    },
  },
  {
    finding: "f-3e78bdd288e6",
    label: "an unclosed flow in the id key",
    phase: "locking",
    write: (dir: string) => {
      writeFiles(dir, {
        [boltFileOf(PLANNED_BOLT)]: [
          "---",
          "id: [unclosed",
          `intent: ${INTENT_ID}`,
          "status: in-progress",
          "git:",
          `  branch: ${TOPIC_X}`,
          "---",
          "",
        ].join("\n"),
      });
    },
  },
];

describe("sync and a bolt record of the intent that cannot be parsed", () => {
  it.each(BROKEN_RECORDS)(
    "upstream-sync-policy#AC-3 $finding a bolt.md with $label and an active state.json exits 3 naming the file and nothing is merged",
    async ({ phase, write }) => {
      const env = upstreamEnv();
      write(env.topicDir);
      writeFiles(env.topicDir, {
        [verifyStatePath(PLANNED_BOLT)]: verifyStateJson(PLANNED_BOLT, phase),
      });
      commitAll(env.topicDir, "docs(core): record a broken bolt record");
      const before = shapeOf(env);
      const run = await sync(env);
      expect(run.code, run.err).toBe(3);
      expect(run.err).toContain(boltFileOf(PLANNED_BOLT));
      expect(shapeOf(env)).toEqual(before);
    },
  );
});

describe("integrate and a bolt record of the intent that cannot be parsed", () => {
  it("upstream-sync-policy#AC-3 f-3e78bdd288e6 integrate of a complete bolt while another bolt.md of the intent cannot be parsed and has an active state.json exits 3 naming the file and nothing is merged", async () => {
    const env = makeTopicEnv();
    const other = await completeIsolatedBolt(env, OTHER_BOLT);
    const broken = BROKEN_RECORDS[2];
    expect(broken).toBeDefined();
    broken?.write(env.topicDir);
    writeFiles(env.topicDir, {
      [verifyStatePath(PLANNED_BOLT)]: verifyStateJson(PLANNED_BOLT, "locking"),
    });
    commitAll(env.topicDir, "docs(core): record a broken bolt record");
    const before = shapeOf(env);
    const run = await integrate(env, OTHER_BOLT);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain(boltFileOf(PLANNED_BOLT));
    expect(shapeOf(env)).toEqual(before);
    expect(gitSync(env.repo, "rev-parse", other.branch)).toBe(other.tip);
  });
});
