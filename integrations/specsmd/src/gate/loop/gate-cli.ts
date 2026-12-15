// EN: Command specification of `aidlc-gate` for the shared command line framework (design 7.1).
// RU: Описание команд `aidlc-gate` для общего каркаса командной строки (дизайн 7.1).
import { DECIDERS } from "../../autonomy/rules.js";
import type {
  CliSpec,
  CommandContext,
  CommandSpec,
  OptionSpec,
} from "../../shared/cli.js";
import { LENSES } from "../ledger/types.js";
import { runVerifierCheck } from "./commands-verifier.js";
import { runBudget } from "./commands-budget.js";
import { runConflict, runConflictResolve } from "./commands-conflict.js";
import { runFixPass } from "./commands-fix-pass.js";
import { runStubFiles } from "./commands-stub-files.js";
import {
  runAbort,
  runDecide,
  runEscalate,
  runFindingAccept,
  runResume,
} from "./commands-control.js";
import { runGreen, runLock, runRed } from "./commands-gates.js";
import {
  runCheckpoint,
  runInit,
  runPhase,
  runStatus,
} from "./commands-lifecycle.js";
import { runCompleteCheck, runReport, runRender } from "./commands-output.js";
import {
  runExpect,
  runIngest,
  runTally,
  runTriagePlan,
} from "./commands-rounds.js";
import { DECLARED_KINDS, type Clock } from "./context.js";
import {
  CHECKPOINT_NAMES,
  CONFLICT_RESOLUTIONS,
  PHASES,
  RESULT_SCHEMA,
} from "./types.js";
import { workerRefusal, WorkerRoleError } from "./worker-role.js";

export interface GateCliOptions {
  // EN: Clock injected by tests; defaults to the system clock.
  // RU: Часы, подставляемые тестами; по умолчанию системные.
  now?: () => Date;
}

const bolt: OptionSpec = {
  type: "string",
  description: "Bolt id (kebab-case slug)",
  valueName: "id",
  required: true,
};
// EN: Required by the handler unless `--recommendation` records the decision, so the refusal of a recommendation names
// EN: its reason before a missing approver is reported.
// RU: Обязательна в обработчике, если решение не записывается через `--recommendation`, поэтому отказ в рекомендации
// RU: называет свою причину раньше, чем сообщение об отсутствующем утверждающем.
const approvedBy: OptionSpec = {
  type: "string",
  description:
    "Name of the human who approves (required unless --recommendation is accepted)",
  valueName: "name",
};
// EN: The decision is recorded by the recommendation of the coordinator (single review round).
// RU: Решение записывается по рекомендации координатора (единственный раунд проверки).
const recommendation: OptionSpec = {
  type: "boolean",
  description:
    "Record the decision by recommendation, reason 'review after bolt end' (checkpoint plan|tests, resume, conflict resolve test-wrong|implementation-wrong of a single-review-round bolt)",
};
// EN: Options of the human-decision commands: who decided, a declared procedural kind and the question answered.
// RU: Опции команд, требующих решения человека: кто решил, объявленный процедурный вид и вопрос, на который дан ответ.
const decisionOptions: Record<string, OptionSpec> = {
  "decided-by": {
    type: "string",
    description:
      "Who decides: the human (default) or the coordinator within the autonomy level of the intent",
    choices: DECIDERS,
  },
  "declared-kind": {
    type: "string",
    description:
      "Declare a coordinator decision procedural (resume, conflict resolve test-wrong|implementation-wrong)",
    choices: DECLARED_KINDS,
  },
  question: {
    type: "string",
    description: "Id of the question this decision answers",
    valueName: "q-id",
  },
  recommendation,
};

const round: OptionSpec = {
  type: "string",
  description: "Verify round number",
  valueName: "n",
  required: true,
};

/**
 * EN: Refuses a human-decision command under the worker role before the handler reads or writes anything (exit 3).
 * RU: Отклоняет команду решения человека под ролью рабочего до того, как обработчик что-либо прочитает или запишет (код 3).
 */
function refuseWorker(context: CommandContext): void {
  const reason = workerRefusal(
    context.command,
    (name) => context.getString(name) !== undefined || context.getFlag(name),
    context.env,
    (name) => context.getString(name),
  );
  if (reason !== null) {
    throw new WorkerRoleError(reason);
  }
}

export function createGateCli(options: GateCliOptions = {}): CliSpec {
  const clock: Clock = options.now ?? (() => new Date());
  const command = (
    name: string,
    summary: string,
    run: (
      context: Parameters<typeof runInit>[0],
      clock: Clock,
    ) => ReturnType<typeof runInit>,
    extra: Record<string, OptionSpec> = {},
  ): CommandSpec => ({
    name,
    summary,
    options: { bolt, ...extra },
    run: (context) => {
      refuseWorker(context);
      return run(context, clock);
    },
  });
  return {
    name: "aidlc-gate",
    summary:
      "Deterministic control of a verified bolt: gates, ledger, loop state",
    resultSchema: RESULT_SCHEMA,
    commands: [
      command(
        "init",
        "Create verification/ and state.json for a bolt",
        runInit,
        {
          reinit: {
            type: "boolean",
            description:
              "Start again after an aborted run (the old directory is kept)",
          },
        },
      ),
      command("status", "Show phase, round and the next command", runStatus),
      command(
        "phase",
        "Change the phase where no other command owns the transition",
        runPhase,
        {
          set: {
            type: "string",
            description: "Target phase",
            required: true,
            choices: PHASES,
          },
        },
      ),
      command(
        "checkpoint",
        "Record a human approval or rejection (plan, tests, report)",
        runCheckpoint,
        {
          reject: {
            type: "boolean",
            description: "Reject the checkpoint instead of approving it",
          },
          reason: {
            type: "string",
            description: "Why the checkpoint is rejected (with --reject)",
            valueName: "text",
          },
          name: {
            type: "string",
            description: "Checkpoint",
            required: true,
            choices: CHECKPOINT_NAMES,
          },
          artifact: { type: "string", description: "Reviewed artifact path" },
          "expected-digest": {
            type: "string",
            description: "SHA-256 retained from presentation",
          },
          "approved-by": approvedBy,
          ...decisionOptions,
        },
      ),
      command(
        "red",
        "Run the red gate for the planned or finding-linked tests",
        runRed,
        {
          findings: {
            type: "boolean",
            description: "Check the repro tests of findings (fix loop)",
          },
        },
      ),
      command(
        "lock",
        "Freeze the test files (epoch 1, extension, amendment or upstream)",
        runLock,
        {
          upstream: {
            type: "string",
            description:
              "Re-lock the test files that a merge of this ref brought (with --approved-by)",
            valueName: "ref",
          },
          "approved-by": approvedBy,
          ...decisionOptions,
        },
      ),
      command("green", "Run the green gate", runGreen),
      {
        name: "conflict",
        summary: "Record a SPEC_TEST_CONFLICT and stop the loop for a human",
        options: {
          bolt,
          test: {
            type: "string",
            description: "Test id <file>::<name>",
            valueName: "test-id",
            required: true,
          },
          ref: {
            type: "string",
            description: "Criterion the test contradicts",
            valueName: "criterion",
            required: true,
          },
          reason: {
            type: "string",
            description: "Why the test and the spec disagree",
            valueName: "text",
            required: true,
          },
        },
        run: (context) => {
          refuseWorker(context);
          return runConflict(context, clock);
        },
        subcommands: [
          command(
            "resolve",
            "Record the human decision on a conflict",
            runConflictResolve,
            {
              conflict: {
                type: "string",
                description: "Conflict id (c-...)",
                valueName: "c-id",
                required: true,
              },
              as: {
                type: "string",
                description: "Resolution",
                required: true,
                choices: CONFLICT_RESOLUTIONS,
              },
              "approved-by": approvedBy,
              ...decisionOptions,
            },
          ),
        ],
      },
      command(
        "expect",
        "Register the output a verifier or refuter must write",
        runExpect,
        {
          round,
          role: {
            type: "string",
            description: "Role: a selected verifier role or refuter",
            required: true,
          },
          "agent-id": {
            type: "string",
            description: "Identifier of the running role",
            valueName: "id",
            required: true,
          },
          finding: {
            type: "string",
            description: "Finding id (refuter)",
            valueName: "f-id",
          },
          lens: {
            type: "string",
            description: "Lens (refuter)",
            choices: LENSES,
          },
        },
      ),
      command(
        "ingest",
        "Validate the role reports of a round and update the ledger",
        runIngest,
        {
          round,
          "failed-role": {
            type: "string",
            description: "Record a role as failed for the round",
            multiple: true,
          },
        },
      ),
      command(
        "triage-plan",
        "List the verdict files the refuters must write",
        runTriagePlan,
      ),
      command("tally", "Count the verdicts and update the ledger", runTally, {
        round,
      }),
      command(
        "budget",
        "Raise the round limits of a bolt with a legacy snapshot (human only)",
        runBudget,
        {
          "add-rounds": {
            type: "string",
            description:
              "Rounds to add to the round limit of a legacy snapshot (positive integer)",
            valueName: "n",
          },
          "add-extra-rounds": {
            type: "string",
            description:
              "Rounds to add to the extra-round limit of a legacy snapshot (positive integer)",
            valueName: "n",
          },
          reason: {
            type: "string",
            description: "Why the limits are raised",
            valueName: "text",
            required: true,
          },
          "approved-by": approvedBy,
          ...decisionOptions,
        },
      ),
      command(
        "stub-files",
        "Replace the declared stub files of the snapshot (planning, or test-authoring before red)",
        runStubFiles,
        {
          files: {
            type: "string",
            description:
              "Repo-relative production files declared as stubs (comma-separated)",
            valueName: "a,b,...",
            required: true,
          },
        },
      ),
      command("decide", "Decide: done, fix or escalate", runDecide),
      command("escalate", "Hand the loop to a human", runEscalate, {
        reason: {
          type: "string",
          description: "Why a human is needed",
          valueName: "text",
          required: true,
        },
      }),
      command("resume", "Continue after a human decision", runResume, {
        "approved-by": approvedBy,
        "extra-round": {
          type: "boolean",
          description:
            "Grant one more round to a legacy snapshot (bounded by its extra-round limit)",
        },
        fix: {
          type: "string",
          description:
            "Open finding ids (comma-separated) to fix in the extra round of a legacy snapshot (with --extra-round)",
          valueName: "f-ids",
        },
        ...decisionOptions,
      }),
      command(
        "fix-pass",
        "Run the single fix pass of a CP-C fix decision (human only)",
        runFixPass,
        {
          finding: {
            type: "string",
            description:
              "Open confirmed load-bearing findings to fix (comma-separated): ac-not-met, or high/critical security",
            valueName: "f-ids",
            required: true,
          },
          "approved-by": approvedBy,
          ...decisionOptions,
        },
      ),
      {
        name: "finding",
        summary: "Human dispositions of findings",
        subcommands: [
          command(
            "accept",
            "Accept or defer an open finding",
            runFindingAccept,
            {
              finding: {
                type: "string",
                description: "Finding id",
                valueName: "f-id",
                required: true,
              },
              kind: {
                type: "string",
                description: "Disposition",
                required: true,
                choices: ["accepted", "deferred"],
              },
              rationale: {
                type: "string",
                description: "Why the finding is acceptable",
                valueName: "text",
                required: true,
              },
              "approved-by": approvedBy,
              "follow-up": {
                type: "string",
                description: "Follow-up for a deferred finding",
                valueName: "text",
              },
              "force-critical": {
                type: "boolean",
                description: "Allow accepting a critical finding",
              },
              ...decisionOptions,
            },
          ),
        ],
      },
      {
        name: "verifier",
        summary: "Registry of verifier roles",
        subcommands: [
          {
            name: "check",
            summary:
              "Check the registry entry, agent definition and model stage of a verifier",
            options: {
              id: {
                type: "string",
                description: "Verifier role id",
                valueName: "id",
                required: true,
              },
            },
            run: (context) => runVerifierCheck(context),
          },
        ],
      },
      command("render", "Write review-findings.md from the ledger", runRender),
      command("report", "Aggregate for the verification report", runReport),
      command(
        "complete-check",
        "Check every completion condition",
        runCompleteCheck,
      ),
      command("abort", "Stop the bolt", runAbort, {
        reason: {
          type: "string",
          description: "Why the bolt is stopped",
          valueName: "text",
          required: true,
        },
        "approved-by": approvedBy,
        ...decisionOptions,
      }),
    ],
  };
}
