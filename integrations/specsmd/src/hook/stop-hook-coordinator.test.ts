// EN: Stop hook of a coordinator session (story stop-hook-coordinator-session): a bolt run by a worker in its own bolt
// EN: worktree does not block the stop of the session in the topic worktree; a bolt that the session executes itself
// EN: still blocks once per phase entry. A bolt is isolated when the `git:` block of its `bolt.md` names a worktree whose
// EN: real path differs from the real path of the work tree root of the session.
// RU: Хук остановки сессии координатора (история stop-hook-coordinator-session): болт, который рабочий выполняет в своем
// RU: рабочем дереве болта, не блокирует остановку сессии в тематическом рабочем дереве; болт, который выполняет сама
// RU: сессия, по-прежнему блокирует один раз на вход в фазу. Болт изолирован, если блок `git:` его `bolt.md` называет
// RU: рабочее дерево, реальный путь которого отличается от реального пути корня рабочего дерева сессии.
import { readFileSync, readdirSync, realpathSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";
import { withLock } from "../shared/fs-atomic.js";
import {
  cleanupTempDirs,
  gitSync,
  makeTempDir,
} from "../shared/test-helpers.js";
import type { LoopState } from "../gate/loop/types.js";
import { discoverActive } from "./active.js";
import { mainStop } from "./session.js";
import {
  BOLT,
  hookState,
  input,
  link,
  makeEnv,
  makeHookRepo,
  NOW,
  writeFiles,
  writeState,
  type StateOptions,
} from "./test-helpers.js";

afterEach(() => {
  vi.unstubAllEnvs();
  cleanupTempDirs();
});

const AUTOMATIC = [
  "implementing",
  "verifying",
  "triaging",
  "deciding",
  "extending-tests",
] as const;

// EN: Two bolts of one coordinator session; the isolated one sorts first, so it is discovered before the session bolt.
// RU: Два болта одной сессии координатора; изолированный идет первым по сортировке и обнаруживается раньше болта сессии.
const WORKER_BOLT = "alpha-worker-bolt";
const SESSION_BOLT = "beta-session-bolt";

const verificationDir = (bolt: string): string =>
  `memory-bank/bolts/${bolt}/verification`;

function stateText(root: string, bolt: string): string {
  return readFileSync(join(root, verificationDir(bolt), "state.json"), "utf8");
}

function stateOf(root: string, bolt: string): LoopState {
  return JSON.parse(stateText(root, bolt)) as LoopState;
}

function listing(root: string, bolt: string): string[] {
  return readdirSync(join(root, verificationDir(bolt))).sort();
}

function stopBlocks(root: string, bolt: string): number {
  return stateOf(root, bolt).history.filter(
    (entry) => entry.event === "stop-blocked",
  ).length;
}

// EN: `bolt.md` with a `git:` block of schema `aidlc-git-state/v2` that records `worktree`.
// RU: `bolt.md` с блоком `git:` схемы `aidlc-git-state/v2`, в котором записан `worktree`.
function boltRecord(bolt: string, worktree: string): string {
  return [
    "---",
    `id: ${bolt}`,
    "unit: demo-unit",
    "intent: demo-intent-1a2b3c4d",
    "type: tdd-verified-construction-bolt",
    "status: in-progress",
    "stories: []",
    "git:",
    "  schema: aidlc-git-state/v2",
    "  provider: orca",
    `  branch: bolt/${bolt}`,
    `  worktree: ${worktree}`,
    "  base_commit: 0000000000000000000000000000000000000000",
    "---",
    "",
    `# Bolt: ${bolt}`,
    "",
  ].join("\n");
}

function writeRecord(root: string, bolt: string, text: string): void {
  writeFiles(root, { [`memory-bank/bolts/${bolt}/bolt.md`]: text });
}

// EN: Coordinator repository (topic worktree) with one state per bolt; the session runs in it (`CLAUDE_PROJECT_DIR`).
// RU: Репозиторий координатора (тематическое рабочее дерево) с состоянием на каждый болт; сессия работает в нем.
function makeCoordinator(bolts: Record<string, StateOptions>): string {
  const root = realpathSync(makeHookRepo(bolts));
  vi.stubEnv("CLAUDE_PROJECT_DIR", root);
  return root;
}

// EN: A linked worktree of the coordinator repository on `bolt/<bolt>`, outside the coordinator root; real path.
// RU: Связанное рабочее дерево репозитория координатора на `bolt/<bolt>` вне корня координатора; реальный путь.
function addBoltWorktree(root: string, bolt: string): string {
  const worktree = join(realpathSync(makeTempDir("aidlc-bolt-wt-")), "wt");
  gitSync(root, "worktree", "add", "-q", "-b", `bolt/${bolt}`, worktree);
  return worktree;
}

// EN: Records `bolt` as isolated: its own bolt worktree, run by a worker.
// RU: Записывает `bolt` как изолированный: собственное рабочее дерево болта, выполняется рабочим.
function recordIsolated(root: string, bolt: string): string {
  const worktree = addBoltWorktree(root, bolt);
  writeRecord(root, bolt, boltRecord(bolt, worktree));
  return worktree;
}

// EN: Records `bolt` as a session bolt: its worktree is the session root.
// RU: Записывает `bolt` как болт сессии: его рабочее дерево - корень сессии.
function recordSession(root: string, bolt: string): void {
  writeRecord(root, bolt, boltRecord(bolt, root));
}

const stopInput = (cwd: string) => input({ event: "Stop", cwd });

describe("coordinator stop with an isolated bolt (stop-hook-coordinator-session#AC-1)", () => {
  it.each(AUTOMATIC)(
    "allows the stop and mutates no state for an isolated bolt in phase %s",
    async (phase) => {
      // EN: Arrange: the only active bolt runs in its own worktree.
      // RU: Подготовка: единственный активный болт работает в своем рабочем дереве.
      const root = makeCoordinator({ [BOLT]: { phase, round: 1 } });
      recordIsolated(root, BOLT);
      const before = stateText(root, BOLT);
      const files = listing(root, BOLT);

      // EN: Act: the coordinator session stops twice.
      // RU: Действие: сессия координатора останавливается дважды.
      const first = await mainStop(stopInput(root), makeEnv());
      const second = await mainStop(stopInput(root), makeEnv());

      // EN: Assert: both stops are allowed, the state and the verification directory are unchanged.
      // RU: Проверка: обе остановки разрешены, состояние и каталог проверки не изменились.
      expect(first).toEqual({ kind: "allow" });
      expect(second).toEqual({ kind: "allow" });
      expect(stateText(root, BOLT)).toBe(before);
      expect(listing(root, BOLT)).toEqual(files);
    },
  );

  it("allows the stop of the coordinator when the isolated bolt worktree path is a symlink to a different directory", async () => {
    // EN: Arrange: the recorded worktree is a symlink outside the root whose target is the bolt worktree.
    // RU: Подготовка: записанное рабочее дерево - симлинк вне корня, указывающий на рабочее дерево болта.
    const root = makeCoordinator({ [BOLT]: { phase: "verifying", round: 1 } });
    const worktree = addBoltWorktree(root, BOLT);
    const links = realpathSync(makeTempDir("aidlc-bolt-link-"));
    link(links, "bolt-wt", worktree);
    writeRecord(root, BOLT, boltRecord(BOLT, join(links, "bolt-wt")));
    const before = stateText(root, BOLT);

    // EN: Act.
    // RU: Действие.
    const result = await mainStop(stopInput(root), makeEnv());

    // EN: Assert: allowed, state byte-identical.
    // RU: Проверка: разрешено, состояние побайтно совпадает.
    expect(result).toEqual({ kind: "allow" });
    expect(stateText(root, BOLT)).toBe(before);
  });

  it("allows the stop without taking the verification lock of the isolated bolt", async () => {
    // EN: Arrange: a gate command of the worker holds the verification lock of the isolated bolt.
    // RU: Подготовка: команда ворот рабочего держит блокировку проверки изолированного болта.
    const root = makeCoordinator({ [BOLT]: { phase: "implementing" } });
    recordIsolated(root, BOLT);
    const env = makeEnv(100);

    // EN: Act: the coordinator stops while the lock is held.
    // RU: Действие: координатор останавливается, пока блокировка удерживается.
    const result = await withLock(join(root, verificationDir(BOLT)), () =>
      mainStop(stopInput(root), env),
    );

    // EN: Assert: allowed with no attempt to take the lock, so nothing about it is reported.
    // RU: Проверка: разрешено без попытки взять блокировку, поэтому о ней ничего не сообщается.
    expect(result).toEqual({ kind: "allow" });
    expect(env.lines.join("")).not.toContain(
      "cannot take the verification lock",
    );
  });

  it("allows the stop and leaves the state byte-identical for any automatic phase and any round of an isolated bolt", async () => {
    // EN: Arrange once: a coordinator and an isolated bolt; every sample rewrites the state of the bolt.
    // RU: Подготовка один раз: координатор и изолированный болт; каждый образец переписывает состояние болта.
    const root = makeCoordinator({ [BOLT]: { phase: "implementing" } });
    recordIsolated(root, BOLT);

    // EN: The outcome is checked with `expect`, so a counterexample is reported as an assertion failure.
    // RU: Результат проверяется через `expect`, поэтому контрпример сообщается как отказ утверждения.
    const outcome = await fc.check(
      fc.asyncProperty(
        fc.constantFrom(...AUTOMATIC),
        fc.integer({ min: 0, max: 50 }),
        async (phase, round) => {
          writeState(root, { ...hookState({ phase, round }), bolt: BOLT });
          // EN: Precondition: the sample is a valid active state in an automatic phase.
          // RU: Предусловие: образец - корректное активное состояние в автоматической фазе.
          const active = discoverActive(root).find((v) => v.bolt === BOLT);
          expect(active?.state?.phase).toBe(phase);
          const before = stateText(root, BOLT);

          const result = await mainStop(stopInput(root), makeEnv());

          expect(result).toEqual({ kind: "allow" });
          expect(stateText(root, BOLT)).toBe(before);
        },
      ),
      { numRuns: 25 },
    );
    expect(outcome.failed, fc.defaultReportMessage(outcome)).toBe(false);
  });
});

describe("coordinator stop with a session bolt (stop-hook-coordinator-session#AC-2)", () => {
  it("blocks once per phase entry for a session bolt whose recorded worktree is the session root", async () => {
    // EN: Arrange: a session bolt and an isolated bolt, both in phase verifying.
    // RU: Подготовка: болт сессии и изолированный болт, оба в фазе verifying.
    const root = makeCoordinator({
      [WORKER_BOLT]: { phase: "verifying", round: 1 },
      [SESSION_BOLT]: { phase: "verifying", round: 1 },
    });
    recordIsolated(root, WORKER_BOLT);
    recordSession(root, SESSION_BOLT);
    const worker = stateText(root, WORKER_BOLT);

    // EN: Act and assert: the first stop blocks on the session bolt, the second is allowed.
    // RU: Действие и проверка: первая остановка блокируется болтом сессии, вторая разрешена.
    const first = await mainStop(stopInput(root), makeEnv());
    expect(first.kind).toBe("block");
    expect(first.kind === "block" ? first.reason : "").toContain(
      `Bolt ${SESSION_BOLT} is in phase verifying`,
    );
    expect(await mainStop(stopInput(root), makeEnv())).toEqual({
      kind: "allow",
    });
    expect(stopBlocks(root, SESSION_BOLT)).toBe(1);

    // EN: The loop enters phase verifying anew: one more block, then allow.
    // RU: Цикл заново входит в фазу verifying: еще одна блокировка, затем разрешение.
    const state = stateOf(root, SESSION_BOLT);
    writeState(root, {
      ...state,
      history: [
        ...state.history,
        { at: NOW, event: "green", from: "implementing", to: "verifying" },
      ],
    });
    const again = await mainStop(stopInput(root), makeEnv());
    expect(again.kind).toBe("block");
    expect(again.kind === "block" ? again.reason : "").toContain(SESSION_BOLT);
    expect(await mainStop(stopInput(root), makeEnv())).toEqual({
      kind: "allow",
    });
    expect(stopBlocks(root, SESSION_BOLT)).toBe(2);
    expect(stateText(root, WORKER_BOLT)).toBe(worker);
  });

  // EN: Records of the session bolt that name no worktree: label, `bolt.md` text (`null`: no file).
  // RU: Записи болта сессии, не называющие рабочее дерево: метка, текст `bolt.md` (`null`: файла нет).
  const UNREADABLE: readonly (readonly [string, string | null])[] = [
    ["no bolt file", null],
    [
      "a bolt file without a git block",
      `---\nid: ${SESSION_BOLT}\nstatus: in-progress\n---\n\n# Bolt\n`,
    ],
    [
      "a git block without a worktree",
      `---\nid: ${SESSION_BOLT}\ngit:\n  schema: aidlc-git-state/v2\n  provider: orca\n  branch: bolt/${SESSION_BOLT}\n---\n\n# Bolt\n`,
    ],
    [
      "a frontmatter that is not valid YAML",
      `---\nid: [${SESSION_BOLT}\ngit: {\n---\n\n# Bolt\n`,
    ],
  ];

  it.each(UNREADABLE)(
    "still blocks for a bolt without a git block: %s",
    async (_label, text) => {
      // EN: Arrange: an isolated bolt and a bolt whose record names no worktree.
      // RU: Подготовка: изолированный болт и болт, запись которого не называет рабочее дерево.
      const root = makeCoordinator({
        [WORKER_BOLT]: { phase: "implementing" },
        [SESSION_BOLT]: { phase: "triaging", round: 1 },
      });
      recordIsolated(root, WORKER_BOLT);
      if (text !== null) {
        writeRecord(root, SESSION_BOLT, text);
      }
      const worker = stateText(root, WORKER_BOLT);

      // EN: Act.
      // RU: Действие.
      const result = await mainStop(stopInput(root), makeEnv());

      // EN: Assert: the bolt without a readable record is treated as executed by the session and blocks.
      // RU: Проверка: болт без читаемой записи считается выполняемым сессией и блокирует.
      expect(result.kind).toBe("block");
      expect(result.kind === "block" ? result.reason : "").toContain(
        `Bolt ${SESSION_BOLT} is in phase triaging`,
      );
      expect(stopBlocks(root, SESSION_BOLT)).toBe(1);
      expect(stateText(root, WORKER_BOLT)).toBe(worker);
    },
  );

  it("blocks for the session bolt when an isolated bolt of the same session is also active", async () => {
    // EN: Arrange: the session stops from a subdirectory of its root; the session bolt records the root.
    // RU: Подготовка: сессия останавливается из подкаталога своего корня; болт сессии записывает корень.
    const root = makeCoordinator({
      [WORKER_BOLT]: { phase: "implementing" },
      [SESSION_BOLT]: { phase: "deciding", round: 2 },
    });
    recordIsolated(root, WORKER_BOLT);
    recordSession(root, SESSION_BOLT);
    const worker = stateText(root, WORKER_BOLT);

    // EN: Act.
    // RU: Действие.
    const result = await mainStop(stopInput(join(root, "docs")), makeEnv());

    // EN: Assert: the isolated bolt is skipped and untouched, the session bolt blocks.
    // RU: Проверка: изолированный болт пропущен и не тронут, болт сессии блокирует.
    expect(result.kind).toBe("block");
    const reason = result.kind === "block" ? result.reason : "";
    expect(reason).toContain(`Bolt ${SESSION_BOLT} is in phase deciding`);
    expect(reason).not.toContain(WORKER_BOLT);
    expect(stateText(root, WORKER_BOLT)).toBe(worker);
    expect(stopBlocks(root, SESSION_BOLT)).toBe(1);
  });

  it("blocks for a session bolt whose recorded worktree is a symlink to the session root", async () => {
    // EN: Arrange: the session bolt records a symlink whose target is the session root.
    // RU: Подготовка: болт сессии записывает симлинк, цель которого - корень сессии.
    const root = makeCoordinator({
      [WORKER_BOLT]: { phase: "verifying", round: 1 },
      [SESSION_BOLT]: { phase: "extending-tests", round: 1 },
    });
    recordIsolated(root, WORKER_BOLT);
    const links = realpathSync(makeTempDir("aidlc-session-link-"));
    link(links, "topic", root);
    writeRecord(
      root,
      SESSION_BOLT,
      boltRecord(SESSION_BOLT, join(links, "topic")),
    );
    const worker = stateText(root, WORKER_BOLT);

    // EN: Act.
    // RU: Действие.
    const result = await mainStop(stopInput(root), makeEnv());

    // EN: Assert: same real path as the root, so the session bolt blocks.
    // RU: Проверка: тот же реальный путь, что у корня, поэтому болт сессии блокирует.
    expect(result.kind).toBe("block");
    expect(result.kind === "block" ? result.reason : "").toContain(
      `Bolt ${SESSION_BOLT} is in phase extending-tests`,
    );
    expect(stateText(root, WORKER_BOLT)).toBe(worker);
  });
});
