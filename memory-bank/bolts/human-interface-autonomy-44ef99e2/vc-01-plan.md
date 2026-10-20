---
stage: plan
bolt: human-interface-autonomy-44ef99e2
created: 2026-10-19T18:37:00Z
---

# Plan - human-interface (autonomy)

## Objective

Deliver the autonomy policy of an intent: three levels with a project default and an intent override
(`memory-bank/autonomy.yaml`, `autonomy:` in `requirements.md`), one rule table that maps decision kind and level to
`coordinator|human`, decision records (`decided_by`, `level`, `rule`) in every human-decision command of `aidlc-gate`
plus the `events.jsonl` writer, and the hook guard that refuses human-only decisions in Orca workers
(`AIDLC_ROLE=worker`) and subagents (`agent_id`). Stories: autonomy-level-setting, decision-kind-rules,
decision-record, worker-human-only-guard (FR-8, FR-9).

## Criteria

Copied verbatim from the story files; edge cases from the "Edge Cases" tables as `#EC-<n>`.

### autonomy-level-setting

- `autonomy-level-setting#AC-1`: **Given** no `memory-bank/autonomy.yaml` and no `autonomy:` key in the frontmatter of `memory-bank/intents/<intent>/requirements.md`, **When** `aidlc-run autonomy get --intent <intent> --json` runs, **Then** it exits 0 and prints `{"intent":"<intent>","level":"supervised","source":"default"}`
- `autonomy-level-setting#AC-2`: **Given** `memory-bank/autonomy.yaml` with `schema: aidlc-autonomy/v1` and `default_level: assisted` and an intent without `autonomy:`, **When** `aidlc-run autonomy get --intent <intent> --json` runs, **Then** it prints `"level":"assisted","source":"project"`; **Given** the intent frontmatter `autonomy: autonomous`, **Then** it prints `"level":"autonomous","source":"intent"` whatever the project default is
- `autonomy-level-setting#AC-3`: **Given** an intent at level `assisted`, **When** `aidlc-run autonomy set --intent <intent> --level autonomous --set-by "<human>" --reason "<text>"` runs, **Then** it exits 0, the frontmatter key `autonomy` of `requirements.md` becomes `autonomous` while every other frontmatter key and the body stay byte-identical, one line `{"v":1,"type":"autonomy-change","intent":"<intent>","scope":"intent","from":"assisted","to":"autonomous","set_by":"<human>","reason":"<text>","at":"<YYYY-MM-DDTHH:MM:SSZ>"}` is appended to `memory-bank/intents/<intent>/events.jsonl`, and the next `autonomy get` returns `autonomous` without a coordinator restart
- `autonomy-level-setting#AC-4`: **Given** `aidlc-run autonomy set --project --level assisted --set-by "<human>"`, **When** it runs, **Then** `memory-bank/autonomy.yaml` is written atomically with `default_level: assisted` and an entry `{from, to, set_by, reason, at}` appended to its `history:` list; the file is created with `schema: aidlc-autonomy/v1` when absent
- `autonomy-level-setting#AC-5`: **Given** two intents of one project with `autonomy: supervised` and `autonomy: autonomous` in their `requirements.md`, **When** `aidlc-run autonomy get` runs for each, **Then** each prints its own level with `"source":"intent"`, and `aidlc-run autonomy get --project --json` prints the project default with the field `"recommended":true`
- `autonomy-level-setting#AC-6`: **Given** a set to the level already in effect at that scope, **When** the command runs, **Then** it exits 0, prints `unchanged`, and neither the file nor `events.jsonl` changes
- `autonomy-level-setting#AC-7`: **Given** an unknown level (for example `full`), a missing `--set-by`, both or neither of `--intent` and `--project`, or an intent directory that does not exist, **When** `autonomy set` runs, **Then** it exits 2 with a message naming the problem and no file changes
- `autonomy-level-setting#AC-8`: **Given** `memory-bank/autonomy.yaml` with an unknown `schema`, a key other than `schema`, `default_level`, `history` and `notify`, or an invalid `default_level`, or an intent frontmatter `autonomy:` value outside the three levels, **When** `autonomy get` or any command that resolves the level runs, **Then** it exits 5 naming the file and the key, and never falls back silently to another level
- `autonomy-level-setting#AC-9`: **Given** this repository after the bolt, **When** `memory-bank/autonomy.yaml` is read, **Then** it exists with `schema: aidlc-autonomy/v1` and `default_level: assisted` (CP3 decision 1)
- `autonomy-level-setting#EC-1`: `requirements.md` without frontmatter (legacy intent) -> `get` resolves from project or default; `set --intent` exits 2 naming the missing frontmatter
- `autonomy-level-setting#EC-2`: `autonomy:` present but empty (`autonomy:` with no value) -> Exit 5, invalid value, same as an unknown level
- `autonomy-level-setting#EC-3`: Level written in another case (`Autonomous`) -> Exit 5; levels are lowercase literals only
- `autonomy-level-setting#EC-4`: Two `set` calls at the same time on one intent -> Both serialize on the event log lock; the final frontmatter equals the last recorded `to`; two change lines exist
- `autonomy-level-setting#EC-5`: `--reason` omitted -> Allowed; the event line carries `"reason":null`
- `autonomy-level-setting#EC-6`: `autonomy.yaml` deleted mid-intent -> Next `get` falls back to intent value or `supervised`; no error

### decision-kind-rules

- `decision-kind-rules#AC-1`: **Given** the rule table, **When** `aidlc-run decide-allowed --intent <intent> --kind <kind> --json` runs for each of the 21 pairs of level (`supervised`, `assisted`, `autonomous`) and kind (`checkpoint`, `disposition`, `procedural`, `push-mr`, `spec-wrong`, `abort`, `scope`), **Then** it exits 0 and prints `{"kind","level","decision","rule"}` with `decision: "coordinator"` exactly for (`assisted`, `procedural`), (`autonomous`, `checkpoint`), (`autonomous`, `disposition`), (`autonomous`, `procedural`) and `"human"` for the other 17 pairs
- `decision-kind-rules#AC-2`: **Given** kind `push-mr`, `spec-wrong`, `abort` or `scope`, **When** `decide-allowed` runs at any level, **Then** `decision` is `"human"` and `rule` is `always-human.<kind>`; for the other kinds `rule` is `<level>.<kind>`
- `decision-kind-rules#AC-3`: **Given** `--command "<argv>"` instead of `--kind`, **When** `decide-allowed` runs, **Then** the kind is derived: `aidlc-gate checkpoint` (any `--name`, with or without `--reject`) and `aidlc-gate lock --upstream` -> `checkpoint`; `aidlc-gate finding accept`, `aidlc-gate resume` (with or without `--extra-round`/`--fix`), `aidlc-gate budget` and `aidlc-gate conflict resolve --as test-wrong|implementation-wrong` -> `disposition`; `aidlc-gate conflict resolve --as spec-wrong` -> `spec-wrong`; `aidlc-gate abort` -> `abort`; `git push` and `gh pr create` -> `push-mr`; the output carries `"derived_from":"command"`
- `decision-kind-rules#AC-4`: **Given** `--command` together with `--kind procedural`, **When** the derived kind is `disposition` from `conflict resolve --as test-wrong|implementation-wrong` or `resume`, **Then** the kind `procedural` is accepted (lint fix, test-structure defect, consequence of an earlier human decision); **When** the derived kind is `checkpoint`, `spec-wrong`, `abort` or `push-mr`, **Then** it exits 3 with `a <derived> decision cannot be declared procedural`
- `decision-kind-rules#AC-5`: **Given** an unknown `--kind`, a `--command` that is not a human-decision command, or neither option, **When** `decide-allowed` runs, **Then** it exits 2 and prints nothing on stdout
- `decision-kind-rules#AC-6`: **Given** the intent level is switched from `assisted` to `autonomous` with `aidlc-run autonomy set`, **When** `decide-allowed --kind checkpoint` runs right after, **Then** it returns `"coordinator"` with `rule: "autonomous.checkpoint"` and `"level":"autonomous"`
- `decision-kind-rules#AC-7`: **Given** `aidlc-run autonomy get --intent <intent> --json`, **When** it runs, **Then** its output includes `"rules"`: the map of the seven kinds to `coordinator|human` for the effective level, produced from the same table that `decide-allowed` uses
- `decision-kind-rules#AC-8`: **Given** `aidlc-gate budget` or `aidlc-gate resume --extra-round` at level `autonomous`, **When** `decide-allowed` is asked while at least one load-bearing finding is open and no round of the budget is left, **Then** it returns `ask-human` with rule `always-human.budget-exhausted-load-bearing`; otherwise it returns `allow` with rule `autonomous.disposition` (CP3 decision 3)
- `decision-kind-rules#EC-1`: `--command` with an `aidlc-gate` path form (`integrations/specsmd/bin/aidlc-gate`, `node .../aidlc-gate`) -> Classified like the bare form
- `decision-kind-rules#EC-2`: `--command` holding two human-decision commands joined by `&&` -> Exit 2: one decision per call
- `decision-kind-rules#EC-3`: `aidlc-gate budget` at level `autonomous` -> `coordinator` per table; see open question on budget raises with open load-bearing findings
- `decision-kind-rules#EC-4`: Effective level cannot be resolved (config error) -> Exit 5 from level resolution, no decision printed
- `decision-kind-rules#EC-5`: `--kind` given in upper case -> Exit 2, kinds are lowercase literals

### decision-record

- `decision-record#AC-1`: **Given** an intent at level `autonomous` and a bolt in phase `planning`, **When** `aidlc-gate checkpoint --bolt <bolt> --name plan --approved-by "<human>" --decided-by coordinator` runs, **Then** it exits 0, `checkpoints.plan` in the bolt `state.json` holds `approved_by`, `at`, `decided_by: "coordinator"`, `level: "autonomous"`, `rule: "autonomous.checkpoint"`, and one line `{"v":1,"type":"decision","id":"d-<8 hex>","intent","bolt","kind":"checkpoint","command":"checkpoint plan","decided_by":"coordinator","level":"autonomous","rule":"autonomous.checkpoint","approver":"<human>","question":null,"at"}` is appended to `memory-bank/intents/<intent>/events.jsonl`
- `decision-record#AC-2`: **Given** an intent at level `assisted`, **When** the same command runs with `--decided-by coordinator`, **Then** it exits 2 with `checkpoint is a human decision at level assisted (rule assisted.checkpoint)`, and `state.json` and `events.jsonl` are byte-identical to before
- `decision-record#AC-3`: **Given** no `--decided-by`, **When** any human-decision command runs, **Then** `decided_by` is `human`, `level` is the effective level, `rule` is `human`, and the command is allowed at every level as today
- `decision-record#AC-4`: **Given** each human-decision command of `aidlc-gate` (`checkpoint` approve and `--reject`, `resume`, `abort`, `budget`, `finding accept`, `conflict resolve`, `lock --upstream`), **When** it runs with `--decided-by coordinator`, **Then** the kind is derived with the table of `decision-kind-rules`, the command is refused with exit 2 when the rule says `human`, and on success its own record (`checkpoints.<name>`, `budget_history[]`, conflict `resolution`, ledger acceptance, `history[]` event) carries `decided_by`, `level` and `rule`
- `decision-record#AC-5`: **Given** a decision made by answering a question, **When** the decision line is written, **Then** its `question` field holds the question id and the `answered` line of that question carries the same `decided_by`, `level`, `rule` and `approver`
- `decision-record#AC-6`: **Given** a `state.json` or ledger written before this change, **When** `aidlc-gate status`, `report` or `complete-check` loads it, **Then** it is accepted and records without the fields are shown as `decided_by: human` with `level: unknown`
- `decision-record#AC-7`: **Given** a bolt with recorded decisions, **When** `aidlc-gate report --bolt <bolt> --json` runs, **Then** it lists each decision with `kind`, `decided_by`, `level`, `rule`, `approver`, `at`, and a count of coordinator decisions per kind
- `decision-record#AC-8`: **Given** `--decided-by` with a value other than `human` or `coordinator`, or `--decided-by coordinator` for a bolt whose `bolt.md` has no `intent` (level unresolvable), **When** the command runs, **Then** it exits 2 and nothing is written
- `decision-record#EC-1`: Gate command succeeds but the event log append fails (disk full, lock timeout) -> Command exits 1, `state.json` not saved: the state write happens after the log append
- `decision-record#EC-2`: Level switched between `decide-allowed` and the gate command -> Gate re-resolves the level itself; the record carries the level at the gate call
- `decision-record#EC-3`: `checkpoint --reject` by the coordinator at `autonomous` -> Allowed, recorded with `rule: autonomous.checkpoint`
- `decision-record#EC-4`: `conflict resolve --as spec-wrong --decided-by coordinator` at `autonomous` -> Exit 2, `always-human.spec-wrong`
- `decision-record#EC-5`: Bolt worktree of a worker and coordinator cwd differ -> Decision line goes to the coordinator worktree `events.jsonl`, never into the bolt worktree copy

### worker-human-only-guard

- `worker-human-only-guard#AC-1`: **Given** hook input without `agent_id` and the hook process environment `AIDLC_ROLE=worker`, **When** `aidlc-hook pre-tool-use` receives a Bash command running each of `aidlc-gate checkpoint`, `resume`, `abort`, `budget`, `finding accept`, `conflict resolve`, `lock --upstream` in each form (bare, `integrations/specsmd/bin/...`, `"$CLAUDE_PROJECT_DIR"/integrations/specsmd/bin/...`, `node .../aidlc-gate`), **Then** stdout is a deny document whose reason names the command and says it is recorded by the coordinator session, and the hook exits 0
- `worker-human-only-guard#AC-2`: **Given** `AIDLC_ROLE=worker`, **When** a Bash command runs `aidlc-gate` with `--approved-by`, `--approved-by=<x>` or `--decided-by` on any subcommand (including one not listed above), **Then** it is denied
- `worker-human-only-guard#AC-3`: **Given** `AIDLC_ROLE=worker`, **When** a Bash command runs `aidlc-run answer`, `aidlc-run inbox` or `aidlc-run autonomy set`, **Then** it is denied; `aidlc-run ask`, `aidlc-run autonomy get` and `aidlc-run decide-allowed` are allowed
- `worker-human-only-guard#AC-4`: **Given** hook input with `agent_id` (subagent backend, `AIDLC_ROLE` unset because the subagent inherits the coordinator environment), **When** the same commands run, **Then** they are denied exactly as for `AIDLC_ROLE=worker`
- `worker-human-only-guard#AC-5`: **Given** no `agent_id` and `AIDLC_ROLE` unset, empty or `coordinator`, **When** the same commands run, **Then** the hook prints nothing and they are allowed; **Given** any other non-empty `AIDLC_ROLE` value (for example `Worker`), **Then** the caller is treated as a worker (fail closed)
- `worker-human-only-guard#AC-6`: **Given** a worker worktree with no active bolt state, **When** a human-only command runs, **Then** it is still denied: the worker check runs before the "no active bolt, only git rules" return of `checkBash`
- `worker-human-only-guard#AC-7`: **Given** the test suite, **When** it runs, **Then** one table-driven test covers three callers - Orca worker (`AIDLC_ROLE=worker`, no `agent_id`), subagent (`agent_id` + `agent_type`), coordinator (neither) - for every command above, and the environment reaches the rules through an injected `HookEnv` field, not through `process.env` inside the rules
- `worker-human-only-guard#AC-8`: **Given** the list of human-only commands, **When** the hook and the docs read it, **Then** there is one list: `HUMAN_ONLY_GATE_COMMANDS` in `src/hook/types.ts` and `humanOnlyCommand` in `src/hook/bash-rules.ts` no longer diverge (the list in `types.ts` lacks `budget` and `lock --upstream` today)
- `worker-human-only-guard#AC-9`: **Given** any Bash tool call, including the coordinator session, **When** it runs `aidlc-run autonomy set` with a level higher than the level in effect (`supervised` < `assisted` < `autonomous`), **Then** the hook denies it as human-only with a message to run it from the terminal (`!`); lowering the level is allowed to the coordinator (CP3 decision 2)
- `worker-human-only-guard#EC-1`: Unparsable command line containing `aidlc-gate` or `aidlc-run` from a worker -> Denied (fail closed), reason "cannot be parsed"
- `worker-human-only-guard#EC-2`: `bash -c "aidlc-gate checkpoint ..."` or `sh -c` from a worker -> Denied like the direct form
- `worker-human-only-guard#EC-3`: Read-only gate commands (`aidlc-gate status`, `report`, `decide --json`) from a worker -> Allowed
- `worker-human-only-guard#EC-4`: `AIDLC_ROLE=coordinator` set in a worker by a broken launcher -> Allowed by the hook; the runner contract test guards the launch environment
- `worker-human-only-guard#EC-5`: Coordinator runs the command with `cd <bolt-worktree> && aidlc-gate checkpoint ...` -> Allowed
- `worker-human-only-guard#EC-6`: Hook called with `AIDLC_ROLE=worker` for a `Write` to a gate state file -> Unchanged path rules apply; not part of this story

## Interpretations (decided at CP-A)

1. **Module path.** The stories name `src/run/autonomy/`; the bolt owns `integrations/specsmd/src/autonomy/**`
   (coordinator brief), so the module lives there. `rules.ts` holds the single rule table.
2. **Handler contract instead of the `aidlc-run` CLI.** `aidlc-run` does not exist yet; bolt
   `bolt-execution-runner-44ef99e2` creates it and only registers these handlers. Every criterion phrased as
   `aidlc-run autonomy get|set ...` or `aidlc-run decide-allowed ...` is tested by calling the handler with the argv
   after the command name (see "Handler contract"). Output text and exit codes are the ones of the stories.
3. **`autonomy get --json` shape.** AC-1 of autonomy-level-setting prints `{"intent","level","source"}`;
   decision-kind-rules#AC-7 adds `"rules"`. Both hold: the object is
   `{"intent":"<intent>","level":"<level>","source":"<source>","rules":{<kind>:"coordinator|human",...}}`, key order as
   written; tests of AC-1/AC-2/AC-5 check the first three keys and values exactly.
4. **`decide-allowed` values.** decision-kind-rules#AC-8 says `ask-human` / `allow`, AC-1 says `"human"` /
   `"coordinator"`. One vocabulary is used: `ask-human` = `"decision":"human"`, `allow` = `"decision":"coordinator"`.
   The budget exception needs the bolt state: the bolt comes from `--bolt <id>` inside `--command` (or the
   `--bolt` option of `decide-allowed`). "No round of the budget is left" = `round >= max_rounds` and
   `extra_rounds_used >= max_extra_rounds` of `verification/state.json`; "load-bearing finding open" = non-empty
   `loadBearingSet` of `verification/findings.json`. Without a bolt the table row applies. The gate applies the same
   exception to `budget` and `resume --extra-round` with `--decided-by coordinator`.
5. **"Level in effect at that scope"** (autonomy-level-setting#AC-6, worker-human-only-guard#AC-9): for `--intent` the
   effective level of the intent (intent -> project -> `supervised`); for `--project` the project `default_level`
   (`supervised` when the file is absent). `from` in the change line is that level.
6. **Procedural declaration in the gate.** `--kind` of `finding accept` already means `accepted|deferred`, so the gate
   commands take `--declared-kind procedural` (valid only with `--decided-by coordinator`, only on `resume` and on
   `conflict resolve --as test-wrong|implementation-wrong`; elsewhere exit 2). `decide-allowed` keeps
   `--kind procedural` as the story states.
7. **Level and event log location of the gate.** The gate reads the intent from `bolt.md` `intent`, and resolves the
   coordinator root as `git.topic_worktree` of `memory-bank/intents/<intent>/requirements.md` in the current work
   tree when that directory exists, else the current work tree. The level (`requirements.md`, `autonomy.yaml`) and
   `events.jsonl` are read and written in the coordinator root. `git worktree list` is not used: the main worktree of
   this repository is on `main`, not on the topic branch. The `aidlc-run` handlers take the root from their caller.
8. **Bolts without intent** (all existing gate fixtures): human decisions record `decided_by: "human"`,
   `level: "unknown"`, `rule: "human"`, and no event line; `--decided-by coordinator` exits 2 (decision-record#AC-8).
   When the intent directory does not exist in the coordinator root, no event line is written either.
9. **Event line for every decision.** Each human-decision command appends one `type: "decision"` line (human and
   coordinator), after the authorisation check and before the state write; an append failure exits 1 and the state is
   not written (decision-record#EC-1). `command` values: `checkpoint <name>`, `checkpoint <name> --reject`, `resume`,
   `resume --extra-round`, `abort`, `budget`, `finding accept`, `conflict resolve <as>`, `lock --upstream`.
   `--question <id>` on these commands fills the `question` field.
10. **decision-record#AC-5** is split: the `question` field of the decision line is built and tested here
    (`--question <id>`); the `answered` line of a question is written by `aidlc-run answer` in
    `human-interface-questions-44ef99e2`, which reuses the exported `decisionFields()` of this bolt. That half is
    `manual` here.
11. **Intent id validation.** `--intent` and the `intent` of `bolt.md` must be a kebab-case slug
    (`^[a-z0-9]+(?:-[a-z0-9]+)*$`); anything else exits 2 (no path traversal through the id).
12. **Records per command** (decision-record#AC-4): `checkpoints.<name>` (approve), the `checkpoint-rejected`
    `history[]` entry (reject), the `resume` `history[]` entry, `abort`, `budget_history[]` entry, conflict
    `resolution`, ledger `resolution` of the accepted finding, the upstream `lock` `history[]` entry. Each gets
    `decided_by`, `level`, `rule` (optional keys; files written before stay valid).
13. **Report** (decision-record#AC-7): `aidlc-gate report --json` gains `decisions` (one entry per record above with
    `kind`, `command`, `decided_by`, `level`, `rule`, `approver`, `at`) and `coordinator_decisions`
    (`{<kind>: count}`, kinds with zero omitted). Legacy records appear with `decided_by: "human"`,
    `level: "unknown"`, `rule: "human"`.
14. **Guard signal.** `HookEnv` gets `vars` (environment snapshot, filled from `process.env` only in `hook-cli.ts`);
    `preToolUse` passes it to `checkBash` through `BashContext.vars`. Worker = `agentId` set, or `AIDLC_ROLE`
    non-empty and not exactly `coordinator`. The worker check and the raise check run before the "no active bolt"
    return of `checkBash`.
15. **Raise guard** (worker-human-only-guard#AC-9) applies to every caller: `aidlc-run autonomy set` with a `--level`
    above the level in effect at its scope is denied with a message to run it from the terminal (`!`). A level word
    or scope that is not static (`$`, backtick), or a level that cannot be resolved (config error), is denied (fail
    closed). Equal or lower levels are allowed for the coordinator.

## Handler contract (for `bolt-execution-runner-44ef99e2`)

Module `integrations/specsmd/src/autonomy/commands.ts`:

```ts
export interface AutonomyIo {
  readonly root: string;            // EN: repository work tree root (coordinator worktree)
  readonly now?: () => string;      // EN: seconds-precision ISO time, default: current time
}
export interface CommandResult {
  readonly exitCode: number;        // 0 ok, 2 usage, 3 refused, 5 config, 1 internal
  readonly stdout: string;
  readonly stderr: string;
}
export function runAutonomyCommand(argv: readonly string[], io: AutonomyIo): Promise<CommandResult>;
//   argv: ["get", "--intent", "<id>", "--json"] | ["get", "--project", "--json"]
//         | ["set", "--intent"|"--project", ..., "--level", "<level>", "--set-by", "<name>", "--reason", "<text>"]
export function runDecideAllowedCommand(argv: readonly string[], io: AutonomyIo): Promise<CommandResult>;
//   argv: ["--intent", "<id>", "--kind", "<kind>" | "--command", "<argv text>", "--bolt", "<id>", "--json"]
```

- `aidlc-run autonomy <args>` = `runAutonomyCommand(<args>, io)`; `aidlc-run decide-allowed <args>` =
  `runDecideAllowedCommand(<args>, io)`. The runner writes `stdout`/`stderr` and exits with `exitCode`.
- On exit codes other than 0 `stdout` is empty and `stderr` names the problem (file and key for exit 5).
- Plain (non-`--json`) output: `get` prints `<intent>: <level> (<source>)` or `project: <level> (<source>)`;
  `set` prints `unchanged` or `<intent|project>: <from> -> <to>`; `decide-allowed` prints `<decision> <rule>`.
- Library functions for the other bolts: `resolveLevel`, `decide`, `rulesFor`, `kindOfCommand`, `appendEvent`,
  `decisionFields`, `coordinatorRoot` (names final at stage 3, listed in `vc-03-implementation-notes.md`).

## Scope

Profile: `ts`

- `production_globs`: profile default `integrations/specsmd/src/**/*.ts`. Files written by the bolt:
  - owned: `integrations/specsmd/src/autonomy/**`, `integrations/specsmd/src/schema/autonomy.schema.json`,
    `integrations/specsmd/src/hook/bash-rules.ts`, `memory-bank/autonomy.yaml`
  - **requested extension of owned_paths (CP-A)**:
    - hook: `integrations/specsmd/src/hook/types.ts` (one `HUMAN_ONLY_GATE_COMMANDS` list),
      `integrations/specsmd/src/hook/pre-tool-use.ts` (`HookEnv.vars`, pass to `checkBash`),
      `integrations/specsmd/src/hook/hook-cli.ts` (fill `vars` from `process.env`)
    - gate: `integrations/specsmd/src/gate/loop/gate-cli.ts`, `commands-lifecycle.ts` (checkpoint, status),
      `commands-control.ts` (resume, finding accept, abort), `commands-budget.ts`, `commands-conflict.ts`,
      `conflicts.ts`, `commands-gates.ts` (lock --upstream), `types.ts`, `state.ts`, `context.ts`, `report.ts`
      (all under `integrations/specsmd/src/gate/loop/`); `integrations/specsmd/src/gate/ledger/types.ts`,
      `ledger.ts`, `validate.ts`; `integrations/specsmd/src/schema/loop-state.schema.json`,
      `integrations/specsmd/src/schema/ledger.schema.json`, `integrations/specsmd/src/schema/gate-report.schema.json`
    - tests: `integrations/specsmd/src/gate/loop/commands-decision-record*.test.ts` (new) and
      `integrations/specsmd/src/gate/loop/commands-budget.test.ts` (its `toEqual` on a `budget_history` entry must
      accept the three new keys)
- `test_globs`: profile defaults.
- `stub_files` (snapshotted at init): `integrations/specsmd/src/autonomy/**`,
  `integrations/specsmd/src/hook/pre-tool-use.ts`, `integrations/specsmd/src/hook/bash-rules.ts` (types the tests
  compile against: handler signatures, `HookEnv.vars`, `BashContext.vars`). Gate tests drive the CLI and need no stubs.
- Public interfaces touched: handlers `runAutonomyCommand`, `runDecideAllowedCommand`; file formats
  `memory-bank/autonomy.yaml` (`aidlc-autonomy/v1`), `events.jsonl` lines `autonomy-change` and `decision` (`"v":1`);
  `aidlc-gate` options `--decided-by`, `--declared-kind`, `--question` on checkpoint, resume, abort, budget,
  finding accept, conflict resolve, lock --upstream; new optional keys in `state.json`, `conflicts`, ledger;
  `aidlc-gate report --json` keys `decisions`, `coordinator_decisions`; hook `HookEnv.vars`, `BashContext.vars`,
  `HUMAN_ONLY_GATE_COMMANDS` (adds `budget`, `lock --upstream`).

## Planned Traceability

Test files (names start with `<story-slug> AC-<n>` / `EC-<n>`):

- L = `integrations/specsmd/src/autonomy/autonomy-level.test.ts`
- R = `integrations/specsmd/src/autonomy/decide-allowed.test.ts`
- D = `integrations/specsmd/src/gate/loop/commands-decision-record.test.ts`
- G = `integrations/specsmd/src/hook/bash-rules-autonomy.test.ts` (rules, table-driven)
- H = `integrations/specsmd/src/hook/bash-rules-autonomy-hook.test.ts` (through `preToolUse`/`runHook` with
  `HookEnv.vars`)

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `autonomy-level-setting#AC-1` | L :: `autonomy-level-setting AC-1 ...` | |
| `autonomy-level-setting#AC-2` | L :: `autonomy-level-setting AC-2 ...` (project, intent override) | |
| `autonomy-level-setting#AC-3` | L :: `autonomy-level-setting AC-3 ...` | byte-identity property |
| `autonomy-level-setting#AC-4` | L :: `autonomy-level-setting AC-4 ...` (create and update) | |
| `autonomy-level-setting#AC-5` | L :: `autonomy-level-setting AC-5 ...` | |
| `autonomy-level-setting#AC-6` | L :: `autonomy-level-setting AC-6 ...` (intent and project) | |
| `autonomy-level-setting#AC-7` | L :: `autonomy-level-setting AC-7 ...` (table of usage errors) | |
| `autonomy-level-setting#AC-8` | L :: `autonomy-level-setting AC-8 ...` (table of config errors) | |
| `autonomy-level-setting#AC-9` | L :: `autonomy-level-setting AC-9 repository ships autonomy.yaml ...` | reads the repo file |
| `autonomy-level-setting#EC-1` | L :: `autonomy-level-setting EC-1 ...` | |
| `autonomy-level-setting#EC-2` | L :: `autonomy-level-setting EC-2 ...` | |
| `autonomy-level-setting#EC-3` | L :: `autonomy-level-setting EC-3 ...` | |
| `autonomy-level-setting#EC-4` | L :: `autonomy-level-setting EC-4 ...` (two concurrent sets) | |
| `autonomy-level-setting#EC-5` | L :: `autonomy-level-setting EC-5 ...` | |
| `autonomy-level-setting#EC-6` | L :: `autonomy-level-setting EC-6 ...` | |
| `decision-kind-rules#AC-1` | R :: `decision-kind-rules AC-1 ...` (21 pairs) | |
| `decision-kind-rules#AC-2` | R :: `decision-kind-rules AC-2 ...` | |
| `decision-kind-rules#AC-3` | R :: `decision-kind-rules AC-3 ...` (table of commands) | |
| `decision-kind-rules#AC-4` | R :: `decision-kind-rules AC-4 ...` | |
| `decision-kind-rules#AC-5` | R :: `decision-kind-rules AC-5 ...` | |
| `decision-kind-rules#AC-6` | R :: `decision-kind-rules AC-6 ...` | |
| `decision-kind-rules#AC-7` | R :: `decision-kind-rules AC-7 ...` | |
| `decision-kind-rules#AC-8` | R :: `decision-kind-rules AC-8 ...`; D :: `decision-kind-rules AC-8 gate ...` | |
| `decision-kind-rules#EC-1` | R :: `decision-kind-rules EC-1 ...` | |
| `decision-kind-rules#EC-2` | R :: `decision-kind-rules EC-2 ...` | |
| `decision-kind-rules#EC-3` | R :: `decision-kind-rules EC-3 ...` | |
| `decision-kind-rules#EC-4` | R :: `decision-kind-rules EC-4 ...` | |
| `decision-kind-rules#EC-5` | R :: `decision-kind-rules EC-5 ...` | |
| `decision-record#AC-1` | D :: `decision-record AC-1 ...` | |
| `decision-record#AC-2` | D :: `decision-record AC-2 ...` | |
| `decision-record#AC-3` | D :: `decision-record AC-3 ...` | |
| `decision-record#AC-4` | D :: `decision-record AC-4 ...` (one row per command) | |
| `decision-record#AC-5` | D :: `decision-record AC-5 question id in the decision line` | `answered` line: manual, interpretation 10 |
| `decision-record#AC-6` | D :: `decision-record AC-6 ...` | |
| `decision-record#AC-7` | D :: `decision-record AC-7 ...` | |
| `decision-record#AC-8` | D :: `decision-record AC-8 ...` | |
| `decision-record#EC-1` | D :: `decision-record EC-1 ...` | |
| `decision-record#EC-2` | D :: `decision-record EC-2 ...` | |
| `decision-record#EC-3` | D :: `decision-record EC-3 ...` | |
| `decision-record#EC-4` | D :: `decision-record EC-4 ...` | |
| `decision-record#EC-5` | D :: `decision-record EC-5 ...` (topic_worktree) | |
| `worker-human-only-guard#AC-1` | H :: `worker-human-only-guard AC-1 ...` | |
| `worker-human-only-guard#AC-2` | G :: `worker-human-only-guard AC-2 ...` | |
| `worker-human-only-guard#AC-3` | G :: `worker-human-only-guard AC-3 ...` | |
| `worker-human-only-guard#AC-4` | G :: `worker-human-only-guard AC-4 ...` | |
| `worker-human-only-guard#AC-5` | G :: `worker-human-only-guard AC-7 ...` (coordinator rows) | allow rows pass today; folded into the failing table test |
| `worker-human-only-guard#AC-6` | G :: `worker-human-only-guard AC-6 ...` | |
| `worker-human-only-guard#AC-7` | G :: `worker-human-only-guard AC-7 three callers ...` | |
| `worker-human-only-guard#AC-8` | G :: `worker-human-only-guard AC-8 ...` | |
| `worker-human-only-guard#AC-9` | G :: `worker-human-only-guard AC-9 ...` | |
| `worker-human-only-guard#EC-1` | G :: `worker-human-only-guard EC-1 ...` | |
| `worker-human-only-guard#EC-2` | G :: `worker-human-only-guard EC-2 ...` | |
| `worker-human-only-guard#EC-3` | G :: `worker-human-only-guard AC-7 ...` (read-only rows) | allowed today; folded into the table test |
| `worker-human-only-guard#EC-4` | G :: `worker-human-only-guard AC-7 ...` (`AIDLC_ROLE=coordinator` row) | launcher part: bolt-execution |
| `worker-human-only-guard#EC-5` | G :: `worker-human-only-guard AC-7 ...` (coordinator `cd ... &&` row) | allowed today |
| `worker-human-only-guard#EC-6` | manual | unchanged path rules, covered by existing `path-rules.test.ts`; a new test would pass at red |

## Properties

- `decision-kind-rules#AC-1`/`#AC-2`: For any level L and kind K, `decide(L, K).decision` SHALL be `coordinator`
  exactly when (L, K) is one of the four listed pairs, and `rule` SHALL be `always-human.K` for K in
  {push-mr, spec-wrong, abort, scope} and `L.K` otherwise.
- `decision-kind-rules#AC-7`: For any level L, `rules` of `autonomy get` SHALL equal `{K: decide(L, K).decision}` over
  the seven kinds.
- `autonomy-level-setting#AC-3`: For any `requirements.md` with arbitrary other frontmatter keys and body, `set --intent`
  SHALL change only the `autonomy` entry; all other bytes SHALL stay identical.
- `worker-human-only-guard#AC-1`/`#AC-4`: For any human-only gate command, any launcher form and any worker caller
  (`AIDLC_ROLE` non-empty and not `coordinator`, or `agent_id` set), `checkBash` SHALL deny.

## Security Surface

- Entry points: hook input (Bash command text, `agent_id`, `agent_type`, `cwd`); hook process environment
  (`AIDLC_ROLE`); handler argv (`--intent`, `--level`, `--set-by`, `--reason`, `--command`, `--bolt`); gate argv
  (`--decided-by`, `--declared-kind`, `--question`); files `memory-bank/autonomy.yaml`, `requirements.md` frontmatter
  (`autonomy`, `git.topic_worktree`), `bolt.md` `intent`, `verification/state.json`, `findings.json`.
- Trust boundaries: worker (Orca worker, subagent) vs coordinator session vs human terminal (`!`); the hook is the
  only enforcement point between a worker and the human-decision commands; level raise is a human-only action.
- Sinks: atomic writes of `requirements.md` and `autonomy.yaml`; append to `events.jsonl` under
  `events.jsonl.lock`; gate state/ledger/conflicts writes; paths built from the intent id and from
  `git.topic_worktree` (id validated, interpretation 11); hook deny/allow decision (fail closed on parse failure,
  dynamic words and unresolvable level).
- Known weak points to review: environment assignments inside the command (`AIDLC_ROLE=coordinator aidlc-gate ...`,
  `env -u`), `bash -c`/`eval`, quoting of `--approved-by=<x>`, option abbreviations accepted by `node:util.parseArgs`.

## Loop budget

- `max_rounds: 4`, `max_extra_rounds: 1` (override in `bolt.md` `verification.loop`, snapshotted at init).
- Justification: high complexity (rubric score 8), security and public-interface risk, 56 criteria over four stories and
  three subsystems (new module, gate commands, hook). One round above the default `3` absorbs a fix round in each
  subsystem; the default extra round is kept.

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `max_rounds` | 4 | see "Loop budget" |
| `stub_files` | `src/autonomy/**`, `src/hook/pre-tool-use.ts`, `src/hook/bash-rules.ts` | interfaces the tests compile against |

## Risks

- **Dirty topic worktree.** With interpretation 7 a decision recorded from a bolt worktree appends to
  `<topic_worktree>/memory-bank/intents/<intent>/events.jsonl`. From stage 3 on this bolt's own gate build does so
  (CP-C `checkpoint report`), and `aidlc-git integrate` refuses a dirty topic worktree (exit 6). CP3 decision 5 assigns
  the commit of `events.jsonl` to `aidlc-run finish` (git-model / bolt-execution). Until then the coordinator commits
  or stashes that file before an integrate.
- Concurrent bolts: `src/hook/bash-rules.ts`, `types.ts`, gate files may also be touched by other bolts of this intent;
  merge conflicts are resolved at integrate by the coordinator.

## Prior Decisions

- `memory-bank/standards/decision-index.md` does not exist.
- Checkpoint 3 decisions of the intent (inception-log.md): 1 (`default_level: assisted` shipped, missing file ->
  `supervised`), 2 (raise is human-only), 3 (budget exception), 4 (decisions in gate state and `events.jsonl`),
  5 (`events.jsonl` committed by the coordinator).
