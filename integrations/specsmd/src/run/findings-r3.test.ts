// EN: Tests of the run-module findings of verification round 3: the read-only `git grep` and `sed -n` allow rules of the
// EN: worker profile must not let a worker run a pager command, run a sed script command or write a file
// EN: (f-10acc0d75a31, f-4e8995ec6956 and the twins f-aee53529ba76, f-c06a0b819a9f).
// RU: Тесты замечаний модуля исполнителя раунда проверки 3: правила разрешения `git grep` и `sed -n` только для чтения в
// RU: профиле рабочего не должны позволять рабочему запускать команду пейджера, команду скрипта sed или записывать файл
// RU: (f-10acc0d75a31, f-4e8995ec6956 и двойники f-aee53529ba76, f-c06a0b819a9f).
import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { preToolUse } from "../hook/pre-tool-use.js";
import { bashTool, makeEnv } from "../hook/test-helpers.js";
import type { HookDecision, HookInput } from "../hook/types.js";
import {
  B,
  INTENT,
  cleanupTempDirs,
  jsonLines,
  makeRunFixture,
  startBolt,
  type RunFixture,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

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

interface Worker {
  readonly fixture: RunFixture;
  readonly worktree: string;
  call(command: string): Promise<HookDecision>;
}

// EN: An Orca bolt worker of the long bolt: Bash calls in its worktree with the worker environment.
// RU: Рабочий Orca длинного болта: вызовы Bash в его worktree с окружением рабочего.
async function orcaWorker(): Promise<Worker> {
  const fixture = makeRunFixture();
  const result = await startBolt(fixture, B.long, "orca");
  const worktree = String(result["worktree"]);
  const vars = {
    AIDLC_ROLE: "worker",
    AIDLC_BACKEND: "orca",
    AIDLC_BOLT: B.long,
    AIDLC_COORDINATOR_ROOT: fixture.root,
  };
  return {
    fixture,
    worktree,
    call: (command) =>
      preToolUse(bashTool(worktree, command), { ...makeEnv(), vars }),
  };
}

// EN: A subagent bolt worker of the short bolt: Bash calls from the coordinator root with the D2 prefix.
// RU: Субагент-рабочий короткого болта: вызовы Bash из корня координатора с префиксом D2.
async function subagentWorker(): Promise<Worker> {
  const fixture = makeRunFixture();
  const result = await startBolt(fixture, B.short, "subagent");
  const worktree = String(result["worktree"]);
  const caller: Partial<HookInput> = {
    agentId: "a0123456789worker",
    agentType: "aidlc-bolt-worker",
  };
  return {
    fixture,
    worktree,
    call: (command) =>
      preToolUse(
        bashTool(
          fixture.root,
          `export AIDLC_ROLE=worker AIDLC_BACKEND=subagent; cd ${worktree} && ${command}`,
          caller,
        ),
        { ...makeEnv(), vars: {} },
      ),
  };
}

async function expectAllowed(
  worker: Worker,
  commands: readonly string[],
): Promise<void> {
  for (const command of commands) {
    const decision = await worker.call(command);
    expect(decision.kind, `${command}: ${reasonOf(decision)}`).toBe("allow");
  }
}

// EN: Every command is denied and adds exactly one escalation line.
// RU: Каждая команда запрещается и добавляет ровно одну строку эскалации.
async function expectDeniedWithEscalation(
  worker: Worker,
  commands: readonly string[],
): Promise<void> {
  for (const command of commands) {
    const before = escalationCount(worker.fixture);
    const decision = await worker.call(command);
    expect(decision.kind, command).toBe("deny");
    expect(escalationCount(worker.fixture), command).toBe(before + 1);
  }
}

describe("round 3: git grep pager forms", () => {
  it("f-10acc0d75a31 git grep with a pager option in any spelling is denied while plain searches stay allowed", async () => {
    const worker = await orcaWorker();
    await expectAllowed(worker, [
      "git grep -n parse",
      "git grep -e parse",
      "git grep -n -e parse -- src",
    ]);
    await expectDeniedWithEscalation(worker, [
      "git grep --open='touch /tmp/aidlc-r3-open' parse",
      "git grep --open-files='touch /tmp/aidlc-r3-open' parse",
      "git grep --open-files-in-pager=cat parse",
      "git grep --op='sh -c id' -e parse",
      "git grep -nO'touch /tmp/aidlc-r3-open' parse",
      "git grep -O cat parse",
    ]);
  });
});

describe("round 3: sed -n script commands", () => {
  it("f-4e8995ec6956 sed -n scripts that write or run and every in-place spelling are denied while plain read scripts stay allowed", async () => {
    const worker = await orcaWorker();
    await expectAllowed(worker, [
      "sed -n '5,10p' src/index.ts",
      "sed -n '/parse/p' src/index.ts",
      "sed -n '$=' src/index.ts",
    ]);
    await expectDeniedWithEscalation(worker, [
      "sed -n '1e touch /tmp/aidlc-r3-sed' src/index.ts",
      "sed -n 'w /tmp/aidlc-r3-sed' src/index.ts",
      "sed -n 'W /tmp/aidlc-r3-sed' src/index.ts",
      "sed -n 's/a/b/w /tmp/aidlc-r3-sed' src/index.ts",
      "sed -n 's/a/b/e' src/index.ts",
      "sed -n -f script.sed src/index.ts",
      "sed -n --file=script.sed src/index.ts",
      "sed -n -s 'w /tmp/aidlc-r3-sed' src/index.ts",
      "sed -n --separate 'w /tmp/aidlc-r3-sed' src/index.ts",
      "sed -n -i s/a/b/p src/index.ts",
      "sed -n -Ei s/a/b/p src/index.ts",
      "sed -n -iE s/a/b/p src/index.ts",
      "sed -n -i.bak s/a/b/p src/index.ts",
      "sed -n --in-pl s/a/b/p src/index.ts",
      "sed -n --in s/a/b/p src/index.ts",
    ]);
  });

  it("f-aee53529ba76 an Orca worker sed -n script that writes or executes is denied with one escalation line each", async () => {
    const worker = await orcaWorker();
    const commands = [
      "sed -n 'w /tmp/aidlc-r3-out' src/index.ts",
      "sed -n 's/a/b/w /tmp/aidlc-r3-out' src/index.ts",
      "sed -n '1e touch /tmp/aidlc-r3-x' src/index.ts",
      "sed -n 'W /tmp/aidlc-r3-out' src/index.ts",
    ];
    const before = escalationCount(worker.fixture);
    for (const command of commands) {
      const decision = await worker.call(command);
      expect(decision.kind, command).toBe("deny");
    }
    expect(escalationCount(worker.fixture)).toBe(before + commands.length);
  });

  it("f-c06a0b819a9f a subagent worker cannot write gate files or run programs through sed -n or git grep", async () => {
    const worker = await subagentWorker();
    await expectAllowed(worker, [
      "sed -n '1,5p' src/index.ts",
      "git grep -n parse",
    ]);
    const state = join(
      worker.fixture.root,
      "memory-bank",
      "bolts",
      B.short,
      "verification",
      "state.json",
    );
    await expectDeniedWithEscalation(worker, [
      `sed -n -Ei s/a/b/ ${state}`,
      `sed -n --in s/a/b/ ${state}`,
      "sed -n 'w /tmp/aidlc-r3-out' src/index.ts",
      "sed -n '1e touch /tmp/aidlc-r3-x' src/index.ts",
      "sed -n 's/a/b/w /tmp/aidlc-r3-out' src/index.ts",
      "git grep --op='sh -c id' -e parse",
    ]);
  });
});
