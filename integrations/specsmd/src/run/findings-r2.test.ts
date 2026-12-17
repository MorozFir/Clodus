// EN: Tests of the run-module findings of verification round 2: read-only search commands in the worker profile
// EN: (f-a8792930b644, decision f-57c74242810c) and `aidlc-run finish` of its own bolt by a subagent worker
// EN: (f-f2f5b5b7d843, f-17db53f730a2).
// RU: Тесты замечаний модуля исполнителя раунда проверки 2: команды поиска только для чтения в профиле рабочего
// RU: (f-a8792930b644, решение f-57c74242810c) и `aidlc-run finish` своего болта субагентом-рабочим
// RU: (f-f2f5b5b7d843, f-17db53f730a2).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { preToolUse } from "../hook/pre-tool-use.js";
import { bashTool, makeEnv } from "../hook/test-helpers.js";
import type { HookDecision } from "../hook/types.js";
import {
  B,
  INTENT,
  cleanEnv,
  cleanupTempDirs,
  jsonLines,
  makeRunFixture,
  recordedSteps,
  runEntryOf,
  runRun,
  runsLog,
  startBolt,
  type RunFixture,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const READ_ONLY = [
  "grep -rn parse src",
  "rg -n parse src",
  "ls -la src",
  "cat src/index.ts",
  "head -n 5 src/index.ts",
  "tail -n 5 src/index.ts",
  "wc -l src/index.ts",
  "sed -n 1,20p src/index.ts",
  "find src -name '*.ts'",
  "git grep -n parse",
];

const WRITING = [
  "find src -name '*.ts' -delete",
  "find src -exec rm {} ;",
  "find src -execdir touch x ;",
  "sed -i s/a/b/ src/index.ts",
];

function escalationCount(fixture: RunFixture): number {
  const file = join(
    fixture.root,
    "memory-bank",
    "intents",
    INTENT,
    "events.jsonl",
  );
  return existsSync(file)
    ? jsonLines(file).filter((line) => line["kind"] === "escalation").length
    : 0;
}

function reasonOf(decision: HookDecision): string {
  return decision.kind === "deny" ? decision.reason : "";
}

function allowRules(profilePath: unknown): string[] {
  const profile = JSON.parse(readFileSync(String(profilePath), "utf8")) as {
    permissions?: { allow?: string[] };
  };
  return profile.permissions?.allow ?? [];
}

describe("round 2: read-only search commands of the worker profile", () => {
  it("f-a8792930b644 an Orca worker may run the read-only search commands and is denied their writing forms", async () => {
    const fixture = makeRunFixture();
    const result = await startBolt(fixture, B.long, "orca");
    const worktree = String(result["worktree"]);
    const vars = {
      AIDLC_ROLE: "worker",
      AIDLC_BACKEND: "orca",
      AIDLC_BOLT: B.long,
      AIDLC_COORDINATOR_ROOT: fixture.root,
    };
    const rules = allowRules(result["permission_profile"]);
    for (const program of ["grep", "rg", "sed -n", "find", "git grep"]) {
      expect(
        rules.some((rule) => rule.startsWith(`Bash(${program}`)),
        program,
      ).toBe(true);
    }
    for (const command of READ_ONLY) {
      const decision = await preToolUse(bashTool(worktree, command), {
        ...makeEnv(),
        vars,
      });
      expect(decision.kind, `${command}: ${reasonOf(decision)}`).toBe("allow");
    }
    expect(escalationCount(fixture)).toBe(0);
    for (const command of WRITING) {
      const decision = await preToolUse(bashTool(worktree, command), {
        ...makeEnv(),
        vars,
      });
      expect(decision.kind, command).toBe("deny");
    }
  });

  it("f-a8792930b644 a verifier role bound to a running subagent bolt may search its worktree without an escalation", async () => {
    const fixture = makeRunFixture();
    const result = await startBolt(fixture, B.short, "subagent");
    const worktree = String(result["worktree"]);
    const role = {
      agentId: "a0123456789verifier",
      agentType: "aidlc-functional-verifier",
    };
    for (const command of [
      `cd ${worktree} && rg -n parse src`,
      `cd ${worktree} && grep -rn parse src`,
      `cd ${worktree} && git grep -n parse`,
      `cd ${worktree} && sed -n 1,20p src/index.ts`,
    ]) {
      const decision = await preToolUse(bashTool(fixture.root, command, role), {
        ...makeEnv(),
        vars: {},
      });
      expect(decision.kind, `${command}: ${reasonOf(decision)}`).toBe("allow");
    }
    expect(escalationCount(fixture)).toBe(0);
  });
});

describe("round 2: aidlc-run finish by a subagent worker", () => {
  it("f-f2f5b5b7d843 a subagent worker in its worktree is refused aidlc-run finish for its own run and for another one", async () => {
    const fixture = makeRunFixture();
    const own = await startBolt(fixture, B.short, "subagent");
    await startBolt(fixture, B.simple, "subagent");
    const worktree = String(own["worktree"]);
    const env = cleanEnv({ AIDLC_ROLE: "worker", AIDLC_BACKEND: "subagent" });
    // EN: The integration of the finished run is replaced by recorded steps; this test covers the binding only.
    // RU: Интеграция завершенного запуска заменена записываемыми шагами; тест проверяет только привязку.
    const ports = {
      integration: recordedSteps({ topicRoot: fixture.root }).steps,
    };
    const other = await runRun(
      fixture,
      ["finish", B.simple, "--outcome", "completed", "--json"],
      { env, cwd: worktree, ports },
    );
    expect(other.code).toBe(3);
    expect(runEntryOf(fixture.root, B.simple)?.["ended"] ?? null).toBeNull();
    const mine = await runRun(
      fixture,
      ["finish", B.short, "--outcome", "completed", "--json"],
      { env, cwd: worktree, ports },
    );
    // EN: A worker is refused for its own run as well, before any write: no run record, the run stays active.
    // RU: Рабочему отказано и для собственного запуска, до любой записи: записи запуска нет, запуск остается активным.
    expect(mine.code, mine.stderr).toBe(3);
    expect(jsonLines(runsLog(fixture.root, B.short))).toHaveLength(0);
    expect(runEntryOf(fixture.root, B.short)?.["ended"] ?? null).toBeNull();
  });
});
