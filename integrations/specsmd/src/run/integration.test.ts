// EN: Tests of the integration of a finished run (`integrateRun`) with injected steps: completion of the bolt record,
// EN: `aidlc-git integrate` from the topic worktree, the statuses finished, integrated and failed in `run-state.json`, the
// EN: commit of the coordinator events, the conflict procedure and session bolts (story aidlc-run-wiring AC-4, EC-3,
// EN: EC-4, EC-5).
// RU: Тесты интеграции завершенного запуска (`integrateRun`) с подставленными шагами: завершение записи болта,
// RU: `aidlc-git integrate` из worktree topic, статусы finished, integrated и failed в `run-state.json`, коммит событий
// RU: координатора, процедура конфликта и болты сессии (история aidlc-run-wiring AC-4, EC-3, EC-4, EC-5).
import { afterEach, describe, expect, it } from "vitest";
import { makeTempDir, writeFiles } from "../shared/test-helpers.js";
import { integrateRun } from "./integration.js";
import {
  B,
  INTENT,
  NOW,
  cleanupTempDirs,
  recordedSteps,
  schedulerRun,
  schedulerRuns,
  writeSchedulerRuns,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const BOLT = B.short;
const BRANCH = `bolt/${BOLT}`;
const WORKTREE = "/work/trees/bolt-core-short-1a2b3c4d";
const TOPIC_ROOT = "/work/trees/feature-x";
const STARTED = "2026-10-20T13:00:00Z";
const clock = (): Date => new Date(NOW);

// EN: Text `aidlc-git integrate` prints for a conflicting merge (the procedure of the topic branch).
// RU: Текст, который `aidlc-git integrate` печатает при конфликтующем слиянии (процедура в ветке topic).
const CONFLICT_TEXT = [
  `error: merge of ${BRANCH} into feature/x conflicts in: src/short/a.ts; the merge was aborted and ${TOPIC_ROOT} is on 0123abc`,
  `resolve the conflicts on the topic branch feature/x, in the topic worktree ${TOPIC_ROOT}:`,
  `  1. git merge --no-ff --no-commit ${BRANCH}`,
  "  2. resolve the conflicting files and stage them with git add",
  `  3. aidlc-git integrate --intent ${INTENT} --bolt ${BOLT} --continue`,
  "",
].join("\n");

// EN: A coordinator root with the bolt record and one open run of the bolt.
// RU: Корень координатора с записью болта и одним открытым запуском болта.
function rootWithRun(
  overrides: Parameters<typeof schedulerRun>[1] = {},
): string {
  const root = makeTempDir("aidlc-run-integration-");
  writeFiles(root, {
    [`memory-bank/intents/${INTENT}/requirements.md`]: `---\nintent: ${INTENT}\n---\n\n# Requirements\n`,
    [`memory-bank/bolts/${BOLT}/bolt.md`]: `---\nid: ${BOLT}\nunit: core\nintent: ${INTENT}\ntype: simple-construction-bolt\nstatus: planned\nstories: []\n---\n\n# Bolt\n`,
  });
  writeSchedulerRuns(root, [
    schedulerRun(BOLT, {
      backend: "subagent",
      worktree: WORKTREE,
      branch: BRANCH,
      handle: "agent-1",
      status: "running",
      started: STARTED,
      ...overrides,
    }),
  ]);
  return root;
}

describe("integration of a finished run", () => {
  it("aidlc-run-wiring#AC-4 a completed run is completed in its worktree, integrated from the topic worktree, marked integrated and its events are committed", async () => {
    const root = rootWithRun();
    const recorded = recordedSteps({
      topicRoot: TOPIC_ROOT,
      eventsCommitted: true,
    });

    const result = await integrateRun(
      { root, intent: INTENT, bolt: BOLT, outcome: "completed", now: clock },
      { steps: recorded.steps },
    );

    expect(recorded.order.filter((step) => step !== "topicRoot")).toEqual([
      "complete",
      "integrate",
      "commitEvents",
    ]);
    expect(recorded.completeInputs).toEqual([
      expect.objectContaining({
        bolt: BOLT,
        intent: INTENT,
        worktree: WORKTREE,
        branch: BRANCH,
      }),
    ]);
    expect(recorded.integrateInputs).toEqual([
      { topicRoot: TOPIC_ROOT, intent: INTENT, bolt: BOLT },
    ]);
    expect(recorded.eventsInputs).toEqual([[TOPIC_ROOT, INTENT]]);
    expect(result).toMatchObject({
      status: "integrated",
      exitCode: 0,
      topicRoot: TOPIC_ROOT,
      procedure: null,
      events: { committed: true },
    });
    const runs = await schedulerRuns(root);
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({
      bolt: BOLT,
      status: "integrated",
      ended: NOW,
      started: STARTED,
      worktree: WORKTREE,
      branch: BRANCH,
    });
    expect(result.run).toEqual(runs[0]);
  });

  it("aidlc-run-wiring#AC-4 an integration conflict leaves the run finished and not integrated, commits no events and returns the integrate code with the --continue procedure", async () => {
    const root = rootWithRun();
    const recorded = recordedSteps({
      topicRoot: TOPIC_ROOT,
      integrateExit: 6,
      integrateStderr: CONFLICT_TEXT,
      eventsCommitted: true,
    });

    const result = await integrateRun(
      { root, intent: INTENT, bolt: BOLT, outcome: "completed", now: clock },
      { steps: recorded.steps },
    );

    expect(recorded.order).toContain("integrate");
    expect(recorded.eventsInputs).toEqual([]);
    expect(result.status).toBe("finished");
    expect(result.exitCode).toBe(6);
    expect(result.events).toBeNull();
    expect(result.procedure).toContain(
      `aidlc-git integrate --intent ${INTENT} --bolt ${BOLT} --continue`,
    );
    const runs = await schedulerRuns(root);
    expect(runs[0]).toMatchObject({ status: "finished", ended: NOW });
  });

  it("aidlc-run-wiring#EC-3 a failed run is marked failed without completion, integration or events commit", async () => {
    const root = rootWithRun();
    const recorded = recordedSteps({ topicRoot: TOPIC_ROOT });

    const result = await integrateRun(
      { root, intent: INTENT, bolt: BOLT, outcome: "failed", now: clock },
      { steps: recorded.steps },
    );

    expect(recorded.order.filter((step) => step !== "topicRoot")).toEqual([]);
    expect(result).toMatchObject({
      status: "failed",
      exitCode: 0,
      integrate: null,
      events: null,
    });
    const runs = await schedulerRuns(root);
    expect(runs[0]).toMatchObject({ status: "failed", ended: NOW });
  });

  it("aidlc-run-wiring#EC-4 a session bolt without a bolt branch is marked integrated without aidlc-git integrate", async () => {
    const root = rootWithRun({
      backend: "session",
      worktree: TOPIC_ROOT,
      branch: "feature/x",
      handle: null,
    });
    const recorded = recordedSteps({
      topicRoot: TOPIC_ROOT,
      eventsCommitted: true,
    });

    const result = await integrateRun(
      { root, intent: INTENT, bolt: BOLT, outcome: "completed", now: clock },
      { steps: recorded.steps },
    );

    expect(recorded.integrateInputs).toEqual([]);
    expect(recorded.eventsInputs).toEqual([[TOPIC_ROOT, INTENT]]);
    expect(result).toMatchObject({
      status: "integrated",
      exitCode: 0,
      integrate: null,
    });
    const runs = await schedulerRuns(root);
    expect(runs[0]).toMatchObject({ status: "integrated", ended: NOW });
  });

  it("aidlc-run-wiring#EC-5 without uncommitted event lines the run is integrated and no events commit is reported", async () => {
    const root = rootWithRun();
    const recorded = recordedSteps({
      topicRoot: TOPIC_ROOT,
      eventsCommitted: false,
    });

    const result = await integrateRun(
      { root, intent: INTENT, bolt: BOLT, outcome: "completed", now: clock },
      { steps: recorded.steps },
    );

    expect(result.status).toBe("integrated");
    expect(result.exitCode).toBe(0);
    expect(result.events).toEqual({ committed: false, sha: null });
    const runs = await schedulerRuns(root);
    expect(runs[0]).toMatchObject({ status: "integrated", ended: NOW });
  });
});
