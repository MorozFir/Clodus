// EN: Stop hook by session identity (story stop-hook-session-identity): the coordinator session is identified by
// EN: `CLAUDE_PROJECT_DIR` and the absence of the worker marker, not by the root of the hook cwd. Fixtures use the layout
// EN: that `aidlc-git bolt start --isolated` writes: the `git:` block and the verification state of an isolated bolt
// EN: exist only in its bolt worktree on `bolt/<bolt-id>`.
// RU: Хук остановки по идентичности сессии (история stop-hook-session-identity): сессия координатора определяется по
// RU: `CLAUDE_PROJECT_DIR` и отсутствию метки рабочего, а не по корню cwd хука. Фикстуры используют раскладку, которую
// RU: пишет `aidlc-git bolt start --isolated`: блок `git:` и состояние проверки изолированного болта есть только в его
// RU: рабочем дереве болта на `bolt/<bolt-id>`.
import { readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  makeTempDir,
} from "../shared/test-helpers.js";
import type { LoopState } from "../gate/loop/types.js";
import { mainStop } from "./session.js";
import {
  BOLT,
  hookState,
  input,
  makeEnv,
  makeHookRepo,
  writeFiles,
  writeState,
  type FakeEnv,
} from "./test-helpers.js";

afterEach(() => {
  vi.unstubAllEnvs();
  cleanupTempDirs();
});

const TOPIC_BRANCH = "fix/demo-topic";

interface Layout {
  readonly topic: string;
  readonly boltWorktree: string;
}

const statePath = (root: string): string =>
  join(root, "memory-bank", "bolts", BOLT, "verification", "state.json");

const stateText = (root: string): string =>
  readFileSync(statePath(root), "utf8");

function stopBlocks(root: string): number {
  return (JSON.parse(stateText(root)) as LoopState).history.filter(
    (entry) => entry.event === "stop-blocked",
  ).length;
}

// EN: `bolt.md` with the `git:` block of schema `aidlc-git-state/v2` that aidlc-git writes.
// RU: `bolt.md` с блоком `git:` схемы `aidlc-git-state/v2`, который пишет aidlc-git.
function boltRecord(branch: string, worktree: string): string {
  return [
    "---",
    `id: ${BOLT}`,
    "unit: demo-unit",
    "intent: demo-intent-1a2b3c4d",
    "type: tdd-verified-construction-bolt",
    "status: in-progress",
    "stories: []",
    "git:",
    "  schema: aidlc-git-state/v2",
    "  provider: orca",
    `  branch: ${branch}`,
    `  worktree: ${worktree}`,
    "  base_commit: 0000000000000000000000000000000000000000",
    "---",
    "",
    `# Bolt: ${BOLT}`,
    "",
  ].join("\n");
}

const writeRecord = (root: string, text: string): void => {
  writeFiles(root, { [`memory-bank/bolts/${BOLT}/bolt.md`]: text });
};

// EN: Topic worktree without bolt state and an isolated bolt worktree outside it that holds the `git:` block and the
// EN: verification state of the bolt in `phase`, as `aidlc-git bolt start --isolated` and `aidlc-run` leave them.
// RU: Тематическое рабочее дерево без состояния болта и изолированное рабочее дерево болта вне его, где лежат блок `git:`
// RU: и состояние проверки болта в фазе `phase`, как их оставляют `aidlc-git bolt start --isolated` и `aidlc-run`.
function isolatedLayout(phase: LoopState["phase"] = "implementing"): Layout {
  const topic = realpathSync(makeHookRepo({}));
  gitSync(topic, "branch", "-q", "-m", TOPIC_BRANCH);
  const boltWorktree = join(
    realpathSync(makeTempDir("aidlc-bolt-wt-")),
    "wt",
  );
  gitSync(topic, "worktree", "add", "-q", "-b", `bolt/${BOLT}`, boltWorktree);
  writeRecord(boltWorktree, boltRecord(`bolt/${BOLT}`, boltWorktree));
  writeState(boltWorktree, { ...hookState({ phase, round: 1 }), bolt: BOLT });
  return { topic, boltWorktree };
}

// EN: Hook environment of a session: `CLAUDE_PROJECT_DIR` and optionally the worker marker `AIDLC_ROLE=worker`.
// RU: Окружение хука сессии: `CLAUDE_PROJECT_DIR` и, при необходимости, метка рабочего `AIDLC_ROLE=worker`.
function sessionEnv(projectDir: string, worker: boolean): FakeEnv {
  vi.stubEnv("CLAUDE_PROJECT_DIR", projectDir);
  const vars: Record<string, string> = { CLAUDE_PROJECT_DIR: projectDir };
  if (worker) {
    vars["AIDLC_ROLE"] = "worker";
  }
  return { ...makeEnv(), vars };
}

const stopInput = (cwd: string) => input({ event: "Stop", cwd });

describe("coordinator stop with its cwd in an isolated bolt worktree (stop-hook-session-identity#AC-1)", () => {
  it.each(["implementing", "verifying", "triaging"] as const)(
    "allows the stop and mutates no state in phase %s (f-00e50c4bdeaa, f-8d5551e77831)",
    async (phase) => {
      // EN: Arrange: coordinator session of the topic worktree whose cwd lies in the bolt worktree.
      // RU: Подготовка: сессия координатора тематического рабочего дерева, cwd которой лежит в рабочем дереве болта.
      const { topic, boltWorktree } = isolatedLayout(phase);
      const before = stateText(boltWorktree);
      const env = sessionEnv(topic, false);

      // EN: Act: the coordinator stops twice.
      // RU: Действие: координатор останавливается дважды.
      const first = await mainStop(stopInput(boltWorktree), env);
      const second = await mainStop(stopInput(boltWorktree), env);

      // EN: Assert: both stops are allowed, the state of the worker is byte-identical, nothing is reported.
      // RU: Проверка: обе остановки разрешены, состояние рабочего побайтно совпадает, ничего не сообщается.
      expect(first).toEqual({ kind: "allow" });
      expect(second).toEqual({ kind: "allow" });
      expect(stateText(boltWorktree)).toBe(before);
      expect(env.lines).toEqual([]);
    },
  );
});

describe("a session that executes the bolt still blocks (stop-hook-session-identity#AC-2)", () => {
  it.each([
    ["the bolt worktree", "bolt"],
    ["the topic worktree", "topic"],
  ] as const)(
    "blocks a worker session with CLAUDE_PROJECT_DIR at %s once per phase entry",
    async (_label, projectDir) => {
      // EN: Arrange: worker session (`AIDLC_ROLE=worker`) in the bolt worktree.
      // RU: Подготовка: сессия рабочего (`AIDLC_ROLE=worker`) в рабочем дереве болта.
      const { topic, boltWorktree } = isolatedLayout("implementing");
      const env = sessionEnv(
        projectDir === "bolt" ? boltWorktree : topic,
        true,
      );

      // EN: Act.
      // RU: Действие.
      const first = await mainStop(stopInput(boltWorktree), env);
      const second = await mainStop(stopInput(boltWorktree), env);

      // EN: Assert: blocked once, then allowed; one stop-blocked entry.
      // RU: Проверка: блокировано один раз, затем разрешено; одна запись stop-blocked.
      expect(first.kind).toBe("block");
      expect(first.kind === "block" ? first.reason : "").toContain(
        `Bolt ${BOLT} is in phase implementing`,
      );
      expect(second).toEqual({ kind: "allow" });
      expect(stopBlocks(boltWorktree)).toBe(1);
    },
  );

  it("blocks a coordinator session that executes a sequential session bolt on the topic branch", async () => {
    // EN: Arrange: session bolt recorded by `aidlc-git bolt start` without --isolated: topic branch, topic worktree.
    // RU: Подготовка: болт сессии, записанный `aidlc-git bolt start` без --isolated: тематическая ветка и дерево.
    const topic = realpathSync(
      makeHookRepo({ [BOLT]: { phase: "verifying", round: 1 } }),
    );
    writeRecord(topic, boltRecord(TOPIC_BRANCH, topic));
    const env = sessionEnv(topic, false);

    // EN: Act.
    // RU: Действие.
    const first = await mainStop(stopInput(topic), env);
    const second = await mainStop(stopInput(topic), env);

    // EN: Assert.
    // RU: Проверка.
    expect(first.kind).toBe("block");
    expect(second).toEqual({ kind: "allow" });
    expect(stopBlocks(topic)).toBe(1);
  });
});

describe("unreadable records and failed isolation checks (stop-hook-session-identity#AC-3)", () => {
  it("reports an unreadable bolt record with one stderr line and still blocks (f-3c1e3410e83b, f-940c15822eea)", async () => {
    // EN: Arrange: the frontmatter of the bolt record is not valid YAML.
    // RU: Подготовка: frontmatter записи болта - невалидный YAML.
    const topic = realpathSync(
      makeHookRepo({ [BOLT]: { phase: "implementing" } }),
    );
    writeRecord(topic, `---\nid: [${BOLT}\ngit: {\n---\n\n# Bolt\n`);
    const env = sessionEnv(topic, false);

    // EN: Act.
    // RU: Действие.
    const result = await mainStop(stopInput(topic), env);

    // EN: Assert: blocked as before, exactly one diagnostic line naming the record.
    // RU: Проверка: блокировано, как раньше, ровно одна диагностическая строка с именем записи.
    expect(result.kind).toBe("block");
    expect(env.lines).toHaveLength(1);
    expect(env.lines[0]).toContain(`bolts/${BOLT}/bolt.md cannot be read`);
  });

  it("reports a recorded bolt worktree that does not resolve with one stderr line and still blocks", async () => {
    // EN: Arrange: the record names an isolated branch with a worktree path that does not exist.
    // RU: Подготовка: запись называет изолированную ветку с несуществующим путем рабочего дерева.
    const topic = realpathSync(
      makeHookRepo({ [BOLT]: { phase: "implementing" } }),
    );
    writeRecord(topic, boltRecord(`bolt/${BOLT}`, join(topic, "missing-wt")));
    const env = sessionEnv(topic, false);

    // EN: Act.
    // RU: Действие.
    const result = await mainStop(stopInput(topic), env);

    // EN: Assert.
    // RU: Проверка.
    expect(result.kind).toBe("block");
    expect(env.lines).toHaveLength(1);
    expect(env.lines[0]).toContain("cannot be checked");
  });

  it("does not treat another existing checkout recorded without the bolt/ prefix as isolated (f-98373506714c)", async () => {
    // EN: Arrange: session bolt continued in worktree B while the recorded worktree A of the topic still exists.
    // RU: Подготовка: болт сессии продолжается в дереве B, а записанное дерево A тематической ветки еще существует.
    const recordedCheckout = realpathSync(makeHookRepo({}));
    const topic = realpathSync(
      makeHookRepo({ [BOLT]: { phase: "triaging", round: 1 } }),
    );
    writeRecord(topic, boltRecord(TOPIC_BRANCH, recordedCheckout));
    const env = sessionEnv(topic, false);

    // EN: Act.
    // RU: Действие.
    const result = await mainStop(stopInput(topic), env);

    // EN: Assert: the bolt is run by this session and blocks; nothing is reported.
    // RU: Проверка: болт выполняется этой сессией и блокирует; ничего не сообщается.
    expect(result.kind).toBe("block");
    expect(stopBlocks(topic)).toBe(1);
    expect(env.lines).toEqual([]);
  });
});
