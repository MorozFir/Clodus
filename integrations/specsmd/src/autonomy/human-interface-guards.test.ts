// EN: Decision classification of command lines that hide a human-only gate command (story launcher-and-decision-guard,
// EN: AC-1) and the answer of `aidlc-run decide-allowed` to a budget raise of a bolt without a loop state (AC-3).
// RU: Классификация решений командных строк, скрывающих команду ворот только для человека (история
// RU: launcher-and-decision-guard, AC-1), и ответ `aidlc-run decide-allowed` на увеличение бюджета болта без состояния
// RU: цикла (AC-3).
import { realpathSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { makeState } from "../gate/loop/test-helpers.js";
import { cleanupTempDirs, makeRepo } from "../shared/test-helpers.js";
import { classifyCommandLine } from "./command-kind.js";
import { runDecideAllowedCommand, type CommandResult } from "./commands.js";

afterEach(cleanupTempDirs);

const NOW = "2026-10-20T14:00:00Z";
const INTENT = "demo-intent-1a2b3c4d";
const BOLT = "demo-bolt";
const STATE = `memory-bank/bolts/${BOLT}/verification/state.json`;
const ABORT = `abort --bolt ${BOLT} --reason r --approved-by h`;

// EN: A repository with the intent at `level`; the loop state of the bolt exists only when `withState` is set.
// RU: Репозиторий с намерением на уровне `level`; состояние цикла болта есть, только если задан `withState`.
function intentRoot(level: string, withState: boolean): string {
  return realpathSync(
    makeRepo({
      [`memory-bank/intents/${INTENT}/requirements.md`]: `---\nintent: ${INTENT}\nstatus: construction\nautonomy: ${level}\n---\n\n# Requirements\n`,
      ...(withState
        ? {
            [STATE]: `${JSON.stringify(makeState({ bolt: BOLT }), null, 2)}\n`,
          }
        : {}),
    }),
  );
}

function decideIn(root: string, ...argv: string[]): Promise<CommandResult> {
  return runDecideAllowedCommand(["--intent", INTENT, ...argv, "--json"], {
    root,
    now: () => NOW,
  });
}

function parsed(result: CommandResult): Record<string, unknown> {
  expect(result.exitCode, result.stderr).toBe(0);
  return JSON.parse(result.stdout) as Record<string, unknown>;
}

// EN: The line is classified as the single abort decision it runs.
// RU: Строка классифицируется как единственное решение abort, которое она запускает.
function expectAbortDecision(line: string): void {
  const result = classifyCommandLine(line);
  expect(result.status, line).toBe("decision");
  if (result.status === "decision") {
    expect(result.value.command, line).toBe("abort");
    expect(result.value.kind, line).toBe("abort");
    expect(result.value.bolt, line).toBe(BOLT);
  }
}

// EN: The line is never classified as holding no decision: its decision is either read or reported as unreadable.
// RU: Строка никогда не классифицируется как не содержащая решения: ее решение либо прочитано, либо названо нечитаемым.
function expectNotNone(line: string): void {
  expect(classifyCommandLine(line).status, line).not.toBe("none");
}

describe("launcher-and-decision-guard#AC-1: classification of hidden gate commands", () => {
  it("f-11214ba1099d classifyCommandLine reads aidlc-gate after xargs long options with separate values as the abort decision", () => {
    expect(classifyCommandLine("xargs --max-args 1 echo").status).toBe("none");
    expect(classifyCommandLine("xargs -n1 echo").status).toBe("none");
    for (const line of [
      `xargs --max-args 1 aidlc-gate ${ABORT}`,
      `xargs --max-procs 2 aidlc-gate ${ABORT}`,
      `xargs --delimiter x --max-args 1 aidlc-gate ${ABORT}`,
      `xargs --arg-file /dev/null aidlc-gate ${ABORT}`,
      `xargs -n 1 aidlc-gate ${ABORT}`,
    ]) {
      expectAbortDecision(line);
    }
  });

  it("f-11214ba1099d decide-allowed classifies an xargs long-option line as the human abort decision", async () => {
    const root = intentRoot("autonomous", true);

    const result = parsed(
      await decideIn(
        root,
        "--command",
        `xargs --max-args 1 aidlc-gate ${ABORT}`,
      ),
    );

    expect(result["kind"]).toBe("abort");
    expect(result["decision"]).toBe("human");
  });

  it("f-42ff26b7e693 classifyCommandLine reads a gate command run by coproc or by trap as the abort decision", () => {
    expect(classifyCommandLine("trap 'rm -f out.tmp' EXIT").status).toBe(
      "none",
    );
    expectAbortDecision(`coproc aidlc-gate ${ABORT}`);
    expectAbortDecision(`trap 'aidlc-gate ${ABORT}' EXIT`);
  });

  it("f-fac8eb31064e classifyCommandLine never reports no decision for ssh words that a remote shell expands into a gate subcommand", () => {
    expect(
      classifyCommandLine(`ssh localhost aidlc-gate status --bolt ${BOLT}`)
        .status,
    ).toBe("none");
    expectNotNone(
      `ssh localhost aidlc-gate '$(echo abort)' --bolt ${BOLT} --reason r`,
    );
  });

  it("f-03d51c139a11 classifyCommandLine never reports no decision for a launcher string whose outer double quotes expand the gate subcommand", () => {
    expect(
      classifyCommandLine(`env bash -c "aidlc-gate status --bolt ${BOLT}"`)
        .status,
    ).toBe("none");
    expectNotNone(
      `env bash -c "aidlc-gate '$(echo abort)' --bolt ${BOLT} --reason r"`,
    );
    expectNotNone(
      `su -c "aidlc-gate '$(echo abort)' --bolt ${BOLT} --reason r"`,
    );
  });

  it("f-be8eb5d37d4d classifyCommandLine never reports no decision for a zsh group spelling aidlc-gate", () => {
    expect(classifyCommandLine(`aidlc-gate status --bolt ${BOLT}`).status).toBe(
      "none",
    );
    expectNotNone(`aidlc-g(a)te ${ABORT}`);
    expectNotNone(`./integrations/specsmd/bin/aidlc-g(a)te ${ABORT}`);
  });
});

describe("launcher-and-decision-guard#AC-3: budget raise without a bolt state", () => {
  const BUDGET = `aidlc-gate budget --bolt ${BOLT} --add-rounds 1 --reason more`;
  const EXTRA = `aidlc-gate resume --bolt ${BOLT} --approved-by hana --extra-round`;

  it("f-6f53c0ef247d at autonomous a budget raise of a bolt without verification/state.json is a human decision while a present state leaves it to the coordinator", async () => {
    const missing = intentRoot("autonomous", false);
    const present = intentRoot("autonomous", true);

    const budget = parsed(await decideIn(missing, "--command", BUDGET));
    const extra = parsed(await decideIn(missing, "--command", EXTRA));
    const named = parsed(
      await decideIn(missing, "--command", BUDGET, "--bolt", BOLT),
    );
    const budgetPresent = parsed(await decideIn(present, "--command", BUDGET));
    const extraPresent = parsed(await decideIn(present, "--command", EXTRA));

    expect(budgetPresent["decision"]).toBe("coordinator");
    expect(extraPresent["decision"]).toBe("coordinator");
    expect(budget["kind"]).toBe("disposition");
    expect(budget["decision"]).toBe("human");
    expect(extra["decision"]).toBe("human");
    expect(named["decision"]).toBe("human");
  });
});
