// EN: Story check-config-protected (AC-3): `aidlc-git integrate` of a session bolt refuses topic commits made since
// EN: `base_commit` that change check configuration outside `owned_paths` of the bolt record at `base_commit`.
// RU: История check-config-protected (AC-3): `aidlc-git integrate` болта сессии отклоняет коммиты topic после
// RU: `base_commit`, меняющие конфигурацию проверок вне `owned_paths` записи болта в `base_commit`.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, writeFiles } from "../../shared/test-helpers.js";
import {
  INTENT_ID,
  PLANNED_BOLT,
  STATE_V2,
  TOPIC_X,
  boltFileOf,
  commitAll,
  headOf,
  makeTopicEnv,
  plannedBoltMd,
  runGitCli,
  type CliRun,
  type TopicEnv,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

// EN: A topic whose pre-bolt record owns `owned`; its tip is the `base_commit` of the session bolt.
// RU: Topic, где запись болта до старта владеет `owned`; его вершина - `base_commit` болта сессии.
function sessionEnv(owned: readonly string[]): TopicEnv {
  return makeTopicEnv({
    files: {
      [boltFileOf(PLANNED_BOLT)]: plannedBoltMd(PLANNED_BOLT, {
        ownedPaths: owned,
      }),
    },
  });
}

// EN: Writes the complete session record (not committed) with the given owned_paths.
// RU: Записывает запись завершенного болта сессии (без коммита) с заданными owned_paths.
function completeSession(env: TopicEnv, owned: readonly string[]): void {
  writeFileSync(
    join(env.topicDir, boltFileOf(PLANNED_BOLT)),
    plannedBoltMd(PLANNED_BOLT, {
      status: "complete",
      ownedPaths: owned,
      git: {
        schema: STATE_V2,
        provider: null,
        branch: TOPIC_X,
        worktree: env.topicDir,
        base_commit: env.tip,
      },
    }),
  );
}

function integrate(env: TopicEnv): Promise<CliRun> {
  return runGitCli(
    env.topicDir,
    ["integrate", "--intent", INTENT_ID, "--bolt", PLANNED_BOLT],
    {},
    env.deps,
  );
}

describe("integrate of a session bolt and check configuration", () => {
  it("AC-3 refuses a topic commit that changes check configuration outside owned_paths at base_commit", async () => {
    const env = sessionEnv(["src/**"]);
    completeSession(env, ["src/**"]);
    writeFiles(env.topicDir, { "tsconfig.json": "{}\n" });
    commitAll(env.topicDir, "change configuration");
    const tip = headOf(env.topicDir);
    const run = await integrate(env);
    expect(run.code, run.err).toBe(3);
    expect(run.out + run.err).toContain("tsconfig.json");
    expect(headOf(env.topicDir)).toBe(tip);
  });

  it("AC-3 does not accept owned_paths widened after base_commit", async () => {
    const env = sessionEnv(["src/**"]);
    completeSession(env, ["src/**", ".golangci.yml"]);
    writeFiles(env.topicDir, { ".golangci.yml": "run: {}\n" });
    commitAll(env.topicDir, "widen and change");
    const run = await integrate(env);
    expect(run.code, run.err).toBe(3);
    expect(run.out + run.err).toContain(".golangci.yml");
  });

  it("AC-3 passes when owned_paths at base_commit covers the change or when no check configuration changed", async () => {
    const covered = sessionEnv(["src/**", "tsconfig*.json"]);
    completeSession(covered, ["src/**", "tsconfig*.json"]);
    writeFiles(covered.topicDir, { "tsconfig.json": "{}\n" });
    commitAll(covered.topicDir, "change configuration");
    const ok = await integrate(covered);
    expect(ok.code, ok.err).toBe(0);

    const plain = sessionEnv(["src/**"]);
    completeSession(plain, ["src/**"]);
    writeFiles(plain.topicDir, { "src/a.ts": "export const a = 1;\n" });
    commitAll(plain.topicDir, "feature");
    const none = await integrate(plain);
    expect(none.code, none.err).toBe(0);
  });
});
