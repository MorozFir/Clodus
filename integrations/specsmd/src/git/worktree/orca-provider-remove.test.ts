// EN: Tests of the removal of the Orca provider with an asynchronous runtime (orca-provider-live-smoke EC-1): `remove`
// EN: waits until `git worktree list` no longer registers the worktree, deletes the branch only when it still exists and
// EN: refuses when the worktree stays registered after the bound. The fake client answers like the live runtime
// EN: (`removed: true, removing: true`) and removes the worktree later.
// RU: Тесты удаления провайдера Orca при асинхронной среде (orca-provider-live-smoke EC-1): `remove` ждет, пока
// RU: `git worktree list` перестанет регистрировать worktree, удаляет ветку, только если она еще есть, и отказывает,
// RU: если worktree остается зарегистрированным после предела. Двойник отвечает как настоящая среда
// RU: (`removed: true, removing: true`) и удаляет worktree позже.
import { existsSync } from "node:fs";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import { RefusalError } from "../errors.js";
import {
  assertProperty,
  hasBranch,
  makeRealTempDir,
  makeRepoWithRemote,
  worktreeList,
} from "../test-helpers.js";
import { createOrcaProvider } from "./orca-provider.js";
import {
  FakeOrca,
  recordingGit,
  type FakeOrcaOptions,
} from "./test-helpers.js";
import type { WorktreeRecord } from "./types.js";

afterEach(cleanupTempDirs);

const BRANCH = "fix/slow-removal";
const REMOVAL = { timeoutMs: 2000, intervalMs: 20 };

interface Setup {
  readonly repo: string;
  readonly fake: FakeOrca;
  readonly calls: string[][];
  readonly record: WorktreeRecord;
  readonly remove: (bounds?: {
    timeoutMs?: number;
    intervalMs?: number;
  }) => Promise<unknown>;
}

// EN: Creates a worktree through the provider and returns a `remove` that reports the error instead of throwing it.
// RU: Создает worktree через провайдер и возвращает `remove`, который возвращает ошибку вместо выброса.
async function setup(options: Partial<FakeOrcaOptions>): Promise<Setup> {
  const { repo } = makeRepoWithRemote();
  const orcaRoot = makeRealTempDir("aidlc-orca-");
  const fake = new FakeOrca({ repo, root: orcaRoot, ...options });
  const { run, calls } = recordingGit();
  // EN: `removal` is a new option; the object is built loosely so that the type of the present code does not matter.
  // RU: `removal` - новая опция; объект собирается свободно, чтобы тип текущего кода не имел значения.
  const make = (bounds: object): ReturnType<typeof createOrcaProvider> =>
    createOrcaProvider({
      root: repo,
      orca: fake,
      git: run,
      removal: bounds,
    } as Parameters<typeof createOrcaProvider>[0]);
  const record = await make(REMOVAL).create({ branch: BRANCH, base: "main" });
  calls.length = 0;
  return {
    repo,
    fake,
    calls,
    record,
    remove: (bounds = REMOVAL) =>
      make(bounds)
        .remove(record, { target: "main" })
        .then(
          () => undefined,
          (error: unknown) => error,
        ),
  };
}

function registered(repo: string, path: string): boolean {
  return worktreeList(repo).some((entry) => entry.path === path);
}

function branchDeletions(calls: readonly string[][]): string[][] {
  return calls.filter((args) => args[0] === "branch" && args[1] === "-D");
}

describe("orca provider remove with an asynchronous runtime", () => {
  it("orca-provider-live-smoke#EC-1 waits for a delayed worktree removal and deletes the branch", async () => {
    const { repo, fake, calls, record, remove } = await setup({
      removal: { delayMs: 250, keepsBranch: true },
    });
    const outcome = await remove();
    expect(outcome).toBeUndefined();
    expect(fake.removed).toEqual([record.worktree]);
    expect(registered(repo, record.worktree)).toBe(false);
    expect(existsSync(record.worktree)).toBe(false);
    expect(hasBranch(repo, BRANCH)).toBe(false);
    expect(branchDeletions(calls)).toEqual([["branch", "-D", BRANCH]]);
  });

  it("orca-provider-live-smoke#EC-1 does not fail when the runtime deleted the branch itself", async () => {
    const { repo, fake, calls, record, remove } = await setup({
      removal: { delayMs: 250 },
    });
    const outcome = await remove();
    expect(outcome).toBeUndefined();
    await fake.settled();
    expect(registered(repo, record.worktree)).toBe(false);
    expect(hasBranch(repo, BRANCH)).toBe(false);
    expect(branchDeletions(calls)).toEqual([]);
  });

  it("orca-provider-live-smoke#EC-1 refuses when the worktree stays registered after the bound and keeps the branch", async () => {
    const { repo, calls, record, remove } = await setup({
      removal: { never: true },
    });
    const started = Date.now();
    const outcome = await remove({ timeoutMs: 300, intervalMs: 20 });
    const elapsed = Date.now() - started;
    expect(outcome).toBeInstanceOf(RefusalError);
    expect(outcome).toMatchObject({ exitCode: 3 });
    expect((outcome as Error).message).toContain(record.worktree);
    // EN: The provider polled `git worktree list` until the bound instead of giving up at once.
    // RU: Провайдер опрашивал `git worktree list` до предела, а не сдался сразу.
    expect(elapsed).toBeGreaterThanOrEqual(250);
    expect(
      calls.filter((args) => args[0] === "worktree").length,
    ).toBeGreaterThanOrEqual(5);
    expect(branchDeletions(calls)).toEqual([]);
    expect(hasBranch(repo, BRANCH)).toBe(true);
    expect(registered(repo, record.worktree)).toBe(true);
  });

  it("orca-provider-live-smoke#EC-1 property: any removal delay shorter than the bound ends with an unregistered worktree and no branch", async () => {
    await assertProperty(
      fc.asyncProperty(
        fc.record({
          delayMs: fc.integer({ min: 0, max: 200 }),
          keepsBranch: fc.boolean(),
        }),
        async ({ delayMs, keepsBranch }) => {
          const { repo, fake, record, remove } = await setup({
            removal: { delayMs, keepsBranch },
          });
          const outcome = await remove();
          await fake.settled();
          expect(outcome).toBeUndefined();
          expect(registered(repo, record.worktree)).toBe(false);
          expect(existsSync(record.worktree)).toBe(false);
          expect(hasBranch(repo, BRANCH)).toBe(false);
        },
      ),
      { numRuns: 6 },
    );
  });
});
