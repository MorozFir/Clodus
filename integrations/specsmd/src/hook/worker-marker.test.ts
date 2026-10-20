// EN: Worker marker guard of the `PreToolUse` hook (runner-plan PC-3, PC-4): a worker may not remove or override its
// EN: marker variables, and every Bash command of a subagent bolt worker starts with the marker and worktree prefix.
// RU: Защита маркера рабочего в хуке `PreToolUse` (runner-plan PC-3, PC-4): рабочий не может удалить или переопределить
// RU: свои переменные-маркеры, а каждая команда Bash рабочего-субагента начинается с префикса маркера и рабочего дерева.
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../shared/test-helpers.js";
import { preToolUse } from "./pre-tool-use.js";
import {
  bashTool,
  makeEnv,
  makeWorkerFixture,
  type WorkerFixture,
} from "./test-helpers.js";
import type { HookDecision, HookInput } from "./types.js";

afterEach(cleanupTempDirs);

const SUBAGENT = { agentId: "a-worker-1", agentType: "aidlc-bolt-worker" };

async function decide(
  call: HookInput,
  vars: Readonly<Record<string, string>>,
): Promise<HookDecision> {
  return preToolUse(call, { ...makeEnv(), vars });
}

function reasonOf(decision: HookDecision): string {
  return decision.kind === "deny" ? decision.reason : "";
}

// EN: An Orca worker runs `command` in its worktree; the call must be denied naming `marker`.
// RU: Рабочий Orca выполняет `command` в своем рабочем дереве; вызов должен быть запрещен с указанием `marker`.
async function expectMarkerDenied(
  command: string,
  marker: string,
): Promise<WorkerFixture> {
  const fx = await makeWorkerFixture();
  const decision = await decide(bashTool(fx.worktree, command), fx.orcaVars);
  expect(decision.kind, command).toBe("deny");
  expect(reasonOf(decision), command).toContain(marker);
  return fx;
}

function prefix(worktree: string): string {
  return `export AIDLC_ROLE=worker AIDLC_BACKEND=subagent; cd ${worktree} && `;
}

describe("runner-plan PC-3: worker marker removal or override", () => {
  it("PC-3 denies unset AIDLC_ROLE of an Orca worker and allows the same line in the coordinator session", async () => {
    const fx = await expectMarkerDenied(
      "unset AIDLC_ROLE; git status",
      "AIDLC_ROLE",
    );

    const coordinator = await decide(
      bashTool(fx.root, "unset AIDLC_ROLE; git status"),
      {},
    );

    expect(coordinator.kind).toBe("allow");
  });

  it("PC-3 denies env -u AIDLC_ROLE of an Orca worker", async () => {
    await expectMarkerDenied("env -u AIDLC_ROLE git status", "AIDLC_ROLE");
  });

  it("PC-3 denies env --unset=AIDLC_ROLE of an Orca worker", async () => {
    await expectMarkerDenied("env --unset=AIDLC_ROLE git status", "AIDLC_ROLE");
  });

  it("PC-3 denies env -i of an Orca worker", async () => {
    await expectMarkerDenied("env -i git status", "AIDLC_ROLE");
  });

  it("PC-3 denies env --ignore-environment of an Orca worker", async () => {
    await expectMarkerDenied(
      "env --ignore-environment git status",
      "AIDLC_ROLE",
    );
  });

  it("PC-3 denies a prefix assignment of AIDLC_ROLE of an Orca worker", async () => {
    await expectMarkerDenied("AIDLC_ROLE=coordinator git status", "AIDLC_ROLE");
  });

  it("PC-3 denies export AIDLC_ROLE of an Orca worker", async () => {
    await expectMarkerDenied(
      "export AIDLC_ROLE=coordinator; git status",
      "AIDLC_ROLE",
    );
  });

  it("PC-3 denies an assignment of AIDLC_BOLT of an Orca worker", async () => {
    await expectMarkerDenied("AIDLC_BOLT=other-bolt git status", "AIDLC_BOLT");
  });

  it("PC-3 denies export AIDLC_COORDINATOR_ROOT of an Orca worker", async () => {
    await expectMarkerDenied(
      "export AIDLC_COORDINATOR_ROOT=/tmp; git status",
      "AIDLC_COORDINATOR_ROOT",
    );
  });

  it("PC-3 denies export -n AIDLC_ROLE of an Orca worker", async () => {
    await expectMarkerDenied("export -n AIDLC_ROLE; git status", "AIDLC_ROLE");
  });

  it("PC-3 denies unset AIDLC_ROLE after the prefix of a subagent bolt worker", async () => {
    const fx = await makeWorkerFixture({ backend: "subagent" });
    const command = `${prefix(fx.worktree)}unset AIDLC_ROLE; git status`;

    const decision = await decide(bashTool(fx.root, command, SUBAGENT), {});

    expect(decision.kind).toBe("deny");
    expect(reasonOf(decision)).toContain("AIDLC_ROLE");
  });

  it("PC-3 denies export AIDLC_BACKEND of an Orca worker", async () => {
    await expectMarkerDenied(
      "export AIDLC_BACKEND=subagent; git status",
      "AIDLC_BACKEND",
    );
  });

  it("PC-3 denies a prefix assignment of AIDLC_BACKEND of an Orca worker", async () => {
    await expectMarkerDenied(
      "AIDLC_BACKEND=subagent git status",
      "AIDLC_BACKEND",
    );
  });

  it("PC-3 denies unset AIDLC_BACKEND of an Orca worker", async () => {
    await expectMarkerDenied(
      "unset AIDLC_BACKEND; git status",
      "AIDLC_BACKEND",
    );
  });

  it("PC-3 denies env -u AIDLC_BACKEND of an Orca worker", async () => {
    await expectMarkerDenied(
      "env -u AIDLC_BACKEND git status",
      "AIDLC_BACKEND",
    );
  });

  it("PC-3 denies unset and export of AIDLC_BACKEND after the prefix of a subagent bolt worker", async () => {
    const fx = await makeWorkerFixture({ backend: "subagent" });
    const unset = `${prefix(fx.worktree)}unset AIDLC_BACKEND; git status`;
    const override = `${prefix(fx.worktree)}export AIDLC_BACKEND=orca; git status`;

    const unsetDecision = await decide(bashTool(fx.root, unset, SUBAGENT), {});
    const overrideDecision = await decide(
      bashTool(fx.root, override, SUBAGENT),
      {},
    );

    expect(unsetDecision.kind).toBe("deny");
    expect(reasonOf(unsetDecision)).toContain("AIDLC_BACKEND");
    expect(overrideDecision.kind).toBe("deny");
    expect(reasonOf(overrideDecision)).toContain("AIDLC_BACKEND");
  });
});

describe("runner-plan PC-4: command prefix of a subagent bolt worker", () => {
  it("PC-4 denies a subagent worker command without the prefix and names the required prefix", async () => {
    const fx = await makeWorkerFixture({ backend: "subagent" });

    const bare = await decide(bashTool(fx.root, "git status", SUBAGENT), {});
    const gate = await decide(
      bashTool(
        fx.root,
        `${prefix(fx.worktree)}aidlc-gate checkpoint --bolt ${fx.bolt} --name plan --approved-by hana`,
        SUBAGENT,
      ),
      {},
    );

    expect(bare.kind).toBe("deny");
    expect(reasonOf(bare)).toContain(prefix(fx.worktree));
    expect(gate.kind).toBe("deny");
  });

  it("PC-4 allows the prefixed in-profile command and denies the prefix of a worktree that is not running", async () => {
    const fx = await makeWorkerFixture({ backend: "subagent" });
    const elsewhere = join(fx.root, "docs");

    const prefixed = await decide(
      bashTool(fx.root, `${prefix(fx.worktree)}git status`, SUBAGENT),
      {},
    );
    const other = await decide(
      bashTool(fx.root, `${prefix(elsewhere)}git status`, SUBAGENT),
      {},
    );

    expect(prefixed.kind, reasonOf(prefixed)).toBe("allow");
    expect(other.kind).toBe("deny");
    expect(reasonOf(other)).toContain(prefix(fx.worktree));
  });

  it("PC-4 denies a subagent worker command whose prefix sets another role value", async () => {
    const fx = await makeWorkerFixture({ backend: "subagent" });
    const command = `export AIDLC_ROLE=coordinator AIDLC_BACKEND=subagent; cd ${fx.worktree} && git status`;

    const decision = await decide(bashTool(fx.root, command, SUBAGENT), {});

    expect(decision.kind).toBe("deny");
    expect(reasonOf(decision)).toContain(prefix(fx.worktree));
  });

  it("PC-4 denies a subagent worker command whose prefix sets another backend value", async () => {
    const fx = await makeWorkerFixture({ backend: "subagent" });
    const command = `export AIDLC_ROLE=worker AIDLC_BACKEND=orca; cd ${fx.worktree} && git status`;

    const decision = await decide(bashTool(fx.root, command, SUBAGENT), {});

    expect(decision.kind).toBe("deny");
    expect(reasonOf(decision)).toContain(prefix(fx.worktree));
  });
});
