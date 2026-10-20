---
stage: test
bolt: human-interface-autonomy-44ef99e2
created: 2026-10-19T18:57:00Z
---

# Test Plan - human-interface (autonomy)

## Summary

Part B (gate decision records and hook guard): three new test files, 32 tests, one property test, one manual
criterion (`worker-human-only-guard#EC-6`) and the `answered` half of `decision-record#AC-5` noted as covered by
`human-interface-questions-44ef99e2`. Gate tests drive `aidlc-gate` through the CLI on a temporary repository: `bolt.md`
carries `intent: demo-intent-1a2b3c4d`, `memory-bank/intents/<intent>/requirements.md` sets `autonomy:`, optionally
`memory-bank/autonomy.yaml` (`aidlc-autonomy/v1`) and, for EC-5, `git.topic_worktree` pointing to a second repository.
Each human-decision command is a scenario (setup, argv, own record) run with and without `--decided-by coordinator`.
Refusals check exit 2, the rule in the message and byte-identity of `state.json`, `findings.json`, `conflicts.json`,
`test-lock.json`, `bolt.md` and `events.jsonl`. Hook tests call `checkBash` with the new `BashContext.vars` for three
callers (Orca worker by `AIDLC_ROLE`, subagent by `agentId`, coordinator) with and without an active bolt, and the hook
entry through `preToolUse` (`HookEnv.vars`) and `runHook` (environment of the process). The existing
`commands-budget.test.ts` expectations on `budget_history` entries gain `decided_by: "human"`, `level: "unknown"`,
`rule: "human"` (bolt without intent).

Part A (autonomy module): two test files under `src/autonomy/`, 37 tests (4 property tests), stubs `errors.ts`,
`commands.ts`, `rules.ts`; merged below.

## Tests

- `integrations/specsmd/src/gate/loop/commands-decision-record.test.ts` - decision records of `checkpoint` (approve and
  `--reject`), `resume`, `resume --extra-round`, `abort`, `budget`, `finding accept`, `conflict resolve` (three
  resolutions), `lock --upstream`: record fields, the `events.jsonl` decision line (key order, `d-<8 hex>` id, append
  with a missing final newline), refusals by rule, `--declared-kind procedural`, `--question`, legacy files in
  `status`/`report`/`complete-check`, report `decisions` and `coordinator_decisions`, invalid `--decided-by`, bolt
  without intent, non-slug intent id, failed log append, level re-resolution, topic worktree log; budget exception with
  an open load-bearing finding and no round left (decision-record AC-1..8, EC-1..5; decision-kind-rules AC-8 gate half)
- `integrations/specsmd/src/hook/bash-rules-autonomy.test.ts` - three-caller table over the seven human-only gate
  commands in four launcher forms and the `aidlc-run` commands, `--approved-by`/`--decided-by` on any subcommand,
  `AIDLC_ROLE` values, no active bolt, `HUMAN_ONLY_GATE_COMMANDS`, level raise guard, unparsable lines, `bash -c`/`sh -c`,
  property over commands, forms and worker callers (worker-human-only-guard AC-1..9, EC-1..5)
- `integrations/specsmd/src/hook/bash-rules-autonomy-hook.test.ts` - deny document on stdout and exit 0 through
  `runHook` with `AIDLC_ROLE=worker` in the process environment, and through `preToolUse` with `HookEnv.vars`
  (worker-human-only-guard AC-1)
- `integrations/specsmd/src/gate/loop/commands-budget.test.ts` (changed) - `budget_history` entries carry the three
  decision keys (raise-loop-budget AC-1, AC-4; regression of the new record fields)

Part A (autonomy module):

| File | Tests | Covers |
|------|-------|--------|
| `integrations/specsmd/src/autonomy/autonomy-level.test.ts` (L) | 19 (1 property) | `autonomy-level-setting#AC-1..AC-9`, `#EC-1..EC-6` through `runAutonomyCommand` (and `runDecideAllowedCommand` for "any command that resolves the level" in AC-8); AC-9 reads the repository file `memory-bank/autonomy.yaml` |
| `integrations/specsmd/src/autonomy/decide-allowed.test.ts` (R) | 18 (3 properties) | `decision-kind-rules#AC-1..AC-8` (handler half of AC-8), `#EC-1..EC-5` through `runDecideAllowedCommand` / `runAutonomyCommand`; properties on `decide` / `rulesFor` of `rules.ts` |

All 37 tests fail at red: 36 with `NotImplementedError` (handler or rule stubs), 1 with an assertion
(`autonomy-level-setting AC-9`: `memory-bank/autonomy.yaml` does not exist yet). Property tests use
`includeErrorInReport: true`, so the fast-check report carries the sentinel text.

Fixtures: temporary roots (`makeTempDir`) with `memory-bank/intents/<intent>/requirements.md`, optional
`memory-bank/autonomy.yaml`; the budget rows of `decision-kind-rules#AC-8` write `memory-bank/bolts/demo-bolt/bolt.md`
(`intent: demo-intent`), `verification/state.json` (`makeState` of `src/gate/loop/test-helpers.ts`, limits 3 + 1) and
`verification/findings.json` (one ledger finding of high severity, `confirmed` for the load-bearing rows, validated
with `validateLedger`). Clock fixed at `2026-10-19T19:30:00Z` through `io.now`.

- `get --json`: first keys `intent, level, source` in that order, then `rules` (interpretation 3); `get --project
  --json` carries `level`, `source`, `recommended: true`.
- `set`: exit 0; plain output `<intent>: <from> -> <to>` / `project: <from> -> <to>` / `unchanged` (handler contract);
  `requirements.md` lines other than `autonomy:` and the body unchanged byte for byte; exact `autonomy-change` line
  appended after an existing line of `events.jsonl`; `autonomy.yaml` `schema` first, `default_level`, `history` entries
  `{from, to, set_by, reason, at}` in that key order; no extra file left under the root (atomic write).
- Errors: exit 2 / 3 / 5 with empty stdout and non-empty stderr; exit 5 stderr contains the repository-relative file
  path (`memory-bank/autonomy.yaml` or `memory-bank/intents/<intent>/requirements.md`) and the key; no file changes
  (whole-tree snapshot).
- `decide-allowed --json`: first keys `kind, level, decision, rule`; `derived_from: "command"` for `--command`; refusal
  text `a <derived> decision cannot be declared procedural`.
- Budget exception (interpretation 4): exhausted = `round >= max_rounds` and `extra_rounds_used >= max_extra_rounds`;
  load-bearing = confirmed open finding in `findings.json`; `ask-human` = `"decision":"human"` with rule
  `always-human.budget-exhausted-load-bearing`, `allow` = `"decision":"coordinator"` with `autonomous.disposition`.

## Stubs

- `integrations/specsmd/src/hook/pre-tool-use.ts` - optional `HookEnv.vars?: Readonly<Record<string, string | undefined>>`;
  type only, no behavior
- `integrations/specsmd/src/hook/bash-rules.ts` - optional `BashContext.vars?: Readonly<Record<string, string | undefined>>`;
  type only, no behavior

Part A (autonomy module):

- `errors.ts`: `NotImplementedError` (`name = "NotImplementedError"`).
- `commands.ts`: `AutonomyIo`, `CommandResult`, `runAutonomyCommand(argv, io)`, `runDecideAllowedCommand(argv, io)`
  returning a rejected promise with `NotImplementedError` (handler contract of the plan).
- `rules.ts`: data constants `AUTONOMY_LEVELS`, `DECISION_KINDS`, `DECIDERS`, types `AutonomyLevel`, `DecisionKind`,
  `Decider`, `RuleDecision`; `decide(level, kind)`, `rulesFor(level)`, `kindOfCommand(command)` throwing
  `NotImplementedError` (`kindOfCommand` is not called by the tests; its signature may change at stage 3).

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file, so keep a
single block and keep its keys unchanged. Test ids are `<file>::<full test name>`: the vitest full name joins the
describe and test titles with ` > `. `decision-kind-rules#AC-8` lists the gate and the `decide-allowed` tests.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "autonomy-level-setting#AC-1": { tests: ["integrations/specsmd/src/autonomy/autonomy-level.test.ts::autonomy get > autonomy-level-setting AC-1 no project file and no intent key resolves supervised from default"] }
  "autonomy-level-setting#AC-2": { tests: ["integrations/specsmd/src/autonomy/autonomy-level.test.ts::autonomy get > autonomy-level-setting AC-2 project default applies to an intent without autonomy key", "integrations/specsmd/src/autonomy/autonomy-level.test.ts::autonomy get > autonomy-level-setting AC-2 intent autonomy key overrides every project default"] }
  "autonomy-level-setting#AC-3": { tests: ["integrations/specsmd/src/autonomy/autonomy-level.test.ts::autonomy set > autonomy-level-setting AC-3 intent set rewrites only the autonomy key and appends one change line", "integrations/specsmd/src/autonomy/autonomy-level.test.ts::autonomy set > autonomy-level-setting AC-3 property set keeps every other frontmatter byte and the body"] }
  "autonomy-level-setting#AC-4": { tests: ["integrations/specsmd/src/autonomy/autonomy-level.test.ts::autonomy set > autonomy-level-setting AC-4 project set creates autonomy.yaml with schema, default_level and history", "integrations/specsmd/src/autonomy/autonomy-level.test.ts::autonomy set > autonomy-level-setting AC-4 project set updates default_level and appends to history"] }
  "autonomy-level-setting#AC-5": { tests: ["integrations/specsmd/src/autonomy/autonomy-level.test.ts::autonomy get > autonomy-level-setting AC-5 two intents keep their own levels and the project default is recommended"] }
  "autonomy-level-setting#AC-6": { tests: ["integrations/specsmd/src/autonomy/autonomy-level.test.ts::autonomy set > autonomy-level-setting AC-6 set to the level in effect prints unchanged and writes nothing"] }
  "autonomy-level-setting#AC-7": { tests: ["integrations/specsmd/src/autonomy/autonomy-level.test.ts::autonomy set > autonomy-level-setting AC-7 usage errors exit 2 with a message naming the problem and change nothing"] }
  "autonomy-level-setting#AC-8": { tests: ["integrations/specsmd/src/autonomy/autonomy-level.test.ts::autonomy configuration errors > autonomy-level-setting AC-8 invalid configuration exits 5 naming the file and the key in every resolving command", "integrations/specsmd/src/autonomy/autonomy-level.test.ts::autonomy configuration errors > autonomy-level-setting AC-8 invalid project file fails autonomy get --project with exit 5"] }
  "autonomy-level-setting#AC-9": { tests: ["integrations/specsmd/src/autonomy/autonomy-level.test.ts::repository settings > autonomy-level-setting AC-9 repository ships autonomy.yaml with schema v1 and default_level assisted"] }
  "autonomy-level-setting#EC-1": { tests: ["integrations/specsmd/src/autonomy/autonomy-level.test.ts::autonomy set > autonomy-level-setting EC-1 legacy requirements without frontmatter resolve from project or default and refuse set"] }
  "autonomy-level-setting#EC-2": { tests: ["integrations/specsmd/src/autonomy/autonomy-level.test.ts::autonomy configuration errors > autonomy-level-setting EC-2 empty autonomy value exits 5 as an invalid value"] }
  "autonomy-level-setting#EC-3": { tests: ["integrations/specsmd/src/autonomy/autonomy-level.test.ts::autonomy configuration errors > autonomy-level-setting EC-3 levels in another case exit 5"] }
  "autonomy-level-setting#EC-4": { tests: ["integrations/specsmd/src/autonomy/autonomy-level.test.ts::autonomy set > autonomy-level-setting EC-4 two concurrent sets serialize and both record a change line"] }
  "autonomy-level-setting#EC-5": { tests: ["integrations/specsmd/src/autonomy/autonomy-level.test.ts::autonomy set > autonomy-level-setting EC-5 omitted reason is recorded as null"] }
  "autonomy-level-setting#EC-6": { tests: ["integrations/specsmd/src/autonomy/autonomy-level.test.ts::autonomy get > autonomy-level-setting EC-6 deleting autonomy.yaml mid-intent falls back to the intent value or supervised"] }
  "decision-kind-rules#AC-1": { tests: ["integrations/specsmd/src/autonomy/decide-allowed.test.ts::rule table > decision-kind-rules AC-1 property decide gives the coordinator exactly the four delegated pairs", "integrations/specsmd/src/autonomy/decide-allowed.test.ts::decide-allowed by kind > decision-kind-rules AC-1 decide-allowed answers all 21 pairs of level and kind"] }
  "decision-kind-rules#AC-2": { tests: ["integrations/specsmd/src/autonomy/decide-allowed.test.ts::rule table > decision-kind-rules AC-2 property rule is always-human for the four reserved kinds and level.kind otherwise", "integrations/specsmd/src/autonomy/decide-allowed.test.ts::decide-allowed by kind > decision-kind-rules AC-2 decide-allowed names always-human rules and level rules"] }
  "decision-kind-rules#AC-3": { tests: ["integrations/specsmd/src/autonomy/decide-allowed.test.ts::decide-allowed by command > decision-kind-rules AC-3 the kind is derived from each human-decision command"] }
  "decision-kind-rules#AC-4": { tests: ["integrations/specsmd/src/autonomy/decide-allowed.test.ts::decide-allowed by command > decision-kind-rules AC-4 procedural declaration is accepted for consequent dispositions", "integrations/specsmd/src/autonomy/decide-allowed.test.ts::decide-allowed by command > decision-kind-rules AC-4 procedural declaration is refused with exit 3 for other derived kinds"] }
  "decision-kind-rules#AC-5": { tests: ["integrations/specsmd/src/autonomy/decide-allowed.test.ts::decide-allowed by kind > decision-kind-rules AC-5 unknown kind, non-decision command or no option exits 2 with empty stdout"] }
  "decision-kind-rules#AC-6": { tests: ["integrations/specsmd/src/autonomy/decide-allowed.test.ts::decide-allowed by kind > decision-kind-rules AC-6 switching the level to autonomous takes effect for the next decision"] }
  "decision-kind-rules#AC-7": { tests: ["integrations/specsmd/src/autonomy/decide-allowed.test.ts::rule table > decision-kind-rules AC-7 property rulesFor maps every kind to the decision of decide", "integrations/specsmd/src/autonomy/decide-allowed.test.ts::decide-allowed by kind > decision-kind-rules AC-7 autonomy get lists the rules of the effective level"] }
  "decision-kind-rules#EC-1": { tests: ["integrations/specsmd/src/autonomy/decide-allowed.test.ts::decide-allowed by command > decision-kind-rules EC-1 path and node forms of aidlc-gate are classified like the bare form"] }
  "decision-kind-rules#EC-2": { tests: ["integrations/specsmd/src/autonomy/decide-allowed.test.ts::decide-allowed by command > decision-kind-rules EC-2 two human-decision commands joined by && exit 2"] }
  "decision-kind-rules#EC-3": { tests: ["integrations/specsmd/src/autonomy/decide-allowed.test.ts::decide-allowed by command > decision-kind-rules EC-3 aidlc-gate budget at autonomous is a coordinator disposition"] }
  "decision-kind-rules#EC-4": { tests: ["integrations/specsmd/src/autonomy/decide-allowed.test.ts::decide-allowed by kind > decision-kind-rules EC-4 unresolvable level exits 5 and prints no decision"] }
  "decision-kind-rules#EC-5": { tests: ["integrations/specsmd/src/autonomy/decide-allowed.test.ts::decide-allowed by kind > decision-kind-rules EC-5 kinds in upper or mixed case exit 2"] }
  "decision-kind-rules#AC-8":
    tests:
      - "integrations/specsmd/src/gate/loop/commands-decision-record.test.ts::decision-kind-rules AC-8 gate refuses a coordinator budget or extra round with an open load-bearing finding and no round left"
      - "integrations/specsmd/src/gate/loop/commands-decision-record.test.ts::decision-kind-rules AC-8 gate allows a coordinator budget or extra round otherwise with rule autonomous.disposition"
      - "integrations/specsmd/src/autonomy/decide-allowed.test.ts::budget exception > decision-kind-rules AC-8 exhausted budget with an open load-bearing finding asks the human"
      - "integrations/specsmd/src/autonomy/decide-allowed.test.ts::budget exception > decision-kind-rules AC-8 otherwise budget and extra round stay coordinator dispositions"
  "decision-record#AC-1":
    tests:
      - "integrations/specsmd/src/gate/loop/commands-decision-record.test.ts::decision-record AC-1 coordinator checkpoint at level autonomous records the decision in state.json and one events.jsonl line"
      - "integrations/specsmd/src/gate/loop/commands-decision-record.test.ts::decision-record AC-1 appends the decision line after existing lines and adds a missing final newline first"
  "decision-record#AC-2":
    tests:
      - "integrations/specsmd/src/gate/loop/commands-decision-record.test.ts::decision-record AC-2 coordinator checkpoint at level assisted exits 2 with the rule and leaves state.json and events.jsonl byte-identical"
  "decision-record#AC-3":
    tests:
      - "integrations/specsmd/src/gate/loop/commands-decision-record.test.ts::decision-record AC-3 checkpoint without --decided-by records decided_by human, the effective level and rule human at every level"
      - "integrations/specsmd/src/gate/loop/commands-decision-record.test.ts::decision-record AC-3 every human-decision command without --decided-by is allowed at level supervised and records decided_by human"
  "decision-record#AC-4":
    tests:
      - "integrations/specsmd/src/gate/loop/commands-decision-record.test.ts::decision-record AC-4 coordinator decisions of checkpoint and disposition kinds at level autonomous carry decided_by, level and rule"
      - "integrations/specsmd/src/gate/loop/commands-decision-record.test.ts::decision-record AC-4 coordinator decisions the rule assigns to the human exit 2 and write nothing"
      - "integrations/specsmd/src/gate/loop/commands-decision-record.test.ts::decision-record AC-4 declared procedural kind is accepted only for resume and conflict resolve test-wrong or implementation-wrong"
  "decision-record#AC-5":
    tests:
      - "integrations/specsmd/src/gate/loop/commands-decision-record.test.ts::decision-record AC-5 question id in the decision line"
    manual: "the answered line of a question carrying the same decided_by, level, rule and approver is written by aidlc-run answer in bolt human-interface-questions-44ef99e2 (interpretation 10); tested there, checked at CP-C of that bolt"
  "decision-record#AC-6":
    tests:
      - "integrations/specsmd/src/gate/loop/commands-decision-record.test.ts::decision-record AC-6 files written before the change load in status, report and complete-check and show decided_by human with level unknown"
  "decision-record#AC-7":
    tests:
      - "integrations/specsmd/src/gate/loop/commands-decision-record.test.ts::decision-record AC-7 report lists each decision with its fields and counts coordinator decisions per kind"
  "decision-record#AC-8":
    tests:
      - "integrations/specsmd/src/gate/loop/commands-decision-record.test.ts::decision-record AC-8 unknown --decided-by value or a coordinator decision for a bolt without intent exits 2 and writes nothing"
  "decision-record#EC-1":
    tests:
      - "integrations/specsmd/src/gate/loop/commands-decision-record.test.ts::decision-record EC-1 a failed events.jsonl append exits 1 and does not save state.json"
  "decision-record#EC-2":
    tests:
      - "integrations/specsmd/src/gate/loop/commands-decision-record.test.ts::decision-record EC-2 the gate resolves the level at its own call and records that level"
  "decision-record#EC-3":
    tests:
      - "integrations/specsmd/src/gate/loop/commands-decision-record.test.ts::decision-record EC-3 checkpoint --reject by the coordinator at level autonomous is allowed and recorded with rule autonomous.checkpoint"
  "decision-record#EC-4":
    tests:
      - "integrations/specsmd/src/gate/loop/commands-decision-record.test.ts::decision-record EC-4 conflict resolve spec-wrong by the coordinator at level autonomous exits 2 with rule always-human.spec-wrong"
  "decision-record#EC-5":
    tests:
      - "integrations/specsmd/src/gate/loop/commands-decision-record.test.ts::decision-record EC-5 decision line goes to events.jsonl of the topic worktree, never into the bolt worktree"
  "worker-human-only-guard#AC-1":
    tests:
      - "integrations/specsmd/src/hook/bash-rules-autonomy-hook.test.ts::worker-human-only-guard AC-1 runHook with AIDLC_ROLE=worker in the process environment prints a deny document for every human-only command and form and exits 0"
      - "integrations/specsmd/src/hook/bash-rules-autonomy-hook.test.ts::worker-human-only-guard AC-1 preToolUse with HookEnv.vars AIDLC_ROLE=worker and no agent_id denies every human-only command and form"
      - "integrations/specsmd/src/hook/bash-rules-autonomy.test.ts::worker-human-only-guard AC-1 property: any human-only command in any launcher form is denied for any worker caller"
  "worker-human-only-guard#AC-2":
    tests:
      - "integrations/specsmd/src/hook/bash-rules-autonomy.test.ts::worker-human-only-guard AC-2 a worker is denied --approved-by, --approved-by=<x> and --decided-by on any gate subcommand"
  "worker-human-only-guard#AC-3":
    tests:
      - "integrations/specsmd/src/hook/bash-rules-autonomy.test.ts::worker-human-only-guard AC-3 a worker is denied aidlc-run answer, inbox and autonomy set and may ask and read"
      - "integrations/specsmd/src/hook/bash-rules-autonomy.test.ts::worker-human-only-guard AC-7 three callers over every human-only command and form"
  "worker-human-only-guard#AC-4":
    tests:
      - "integrations/specsmd/src/hook/bash-rules-autonomy.test.ts::worker-human-only-guard AC-4 a subagent with agent_id and no AIDLC_ROLE is denied exactly like a worker"
      - "integrations/specsmd/src/hook/bash-rules-autonomy.test.ts::worker-human-only-guard AC-7 three callers over every human-only command and form"
      - "integrations/specsmd/src/hook/bash-rules-autonomy.test.ts::worker-human-only-guard AC-1 property: any human-only command in any launcher form is denied for any worker caller"
  "worker-human-only-guard#AC-5":
    tests:
      - "integrations/specsmd/src/hook/bash-rules-autonomy.test.ts::worker-human-only-guard AC-5 AIDLC_ROLE unset, empty or coordinator is allowed and any other value fails closed"
      - "integrations/specsmd/src/hook/bash-rules-autonomy.test.ts::worker-human-only-guard AC-7 three callers over every human-only command and form"
  "worker-human-only-guard#AC-6":
    tests:
      - "integrations/specsmd/src/hook/bash-rules-autonomy.test.ts::worker-human-only-guard AC-6 a worker worktree without active bolt state still denies human-only commands"
  "worker-human-only-guard#AC-7":
    tests:
      - "integrations/specsmd/src/hook/bash-rules-autonomy.test.ts::worker-human-only-guard AC-7 three callers over every human-only command and form"
  "worker-human-only-guard#AC-8":
    tests:
      - "integrations/specsmd/src/hook/bash-rules-autonomy.test.ts::worker-human-only-guard AC-8 HUMAN_ONLY_GATE_COMMANDS lists the seven commands and the hook classifies exactly those"
  "worker-human-only-guard#AC-9":
    tests:
      - "integrations/specsmd/src/hook/bash-rules-autonomy.test.ts::worker-human-only-guard AC-9 raising the level with aidlc-run autonomy set is denied for every caller and lowering is allowed to the coordinator"
  "worker-human-only-guard#EC-1":
    tests:
      - "integrations/specsmd/src/hook/bash-rules-autonomy.test.ts::worker-human-only-guard EC-1 an unparsable line with aidlc-gate or aidlc-run from a worker is denied as cannot be parsed"
  "worker-human-only-guard#EC-2":
    tests:
      - "integrations/specsmd/src/hook/bash-rules-autonomy.test.ts::worker-human-only-guard EC-2 bash -c and sh -c around a human-only command are denied like the direct form"
  "worker-human-only-guard#EC-3":
    tests:
      - "integrations/specsmd/src/hook/bash-rules-autonomy.test.ts::worker-human-only-guard AC-7 three callers over every human-only command and form"
  "worker-human-only-guard#EC-4":
    tests:
      - "integrations/specsmd/src/hook/bash-rules-autonomy.test.ts::worker-human-only-guard AC-7 three callers over every human-only command and form"
      - "integrations/specsmd/src/hook/bash-rules-autonomy.test.ts::worker-human-only-guard AC-5 AIDLC_ROLE unset, empty or coordinator is allowed and any other value fails closed"
  "worker-human-only-guard#EC-5":
    tests:
      - "integrations/specsmd/src/hook/bash-rules-autonomy.test.ts::worker-human-only-guard AC-7 three callers over every human-only command and form"
  "worker-human-only-guard#EC-6":
    manual: "unchanged path rules for a Write to a gate state file are covered by the existing path-rules.test.ts; a new test would pass at red; checked at CP-C by reviewing that pre-tool-use.ts keeps the write branch unchanged"
properties:
  - { ref: "worker-human-only-guard#AC-1", test: "integrations/specsmd/src/hook/bash-rules-autonomy.test.ts::worker-human-only-guard AC-1 property: any human-only command in any launcher form is denied for any worker caller" }
  - { ref: "worker-human-only-guard#AC-4", test: "integrations/specsmd/src/hook/bash-rules-autonomy.test.ts::worker-human-only-guard AC-1 property: any human-only command in any launcher form is denied for any worker caller" }
  - { ref: "autonomy-level-setting#AC-3", test: "integrations/specsmd/src/autonomy/autonomy-level.test.ts::autonomy set > autonomy-level-setting AC-3 property set keeps every other frontmatter byte and the body" }
  - { ref: "decision-kind-rules#AC-1", test: "integrations/specsmd/src/autonomy/decide-allowed.test.ts::rule table > decision-kind-rules AC-1 property decide gives the coordinator exactly the four delegated pairs" }
  - { ref: "decision-kind-rules#AC-2", test: "integrations/specsmd/src/autonomy/decide-allowed.test.ts::rule table > decision-kind-rules AC-2 property rule is always-human for the four reserved kinds and level.kind otherwise" }
  - { ref: "decision-kind-rules#AC-7", test: "integrations/specsmd/src/autonomy/decide-allowed.test.ts::rule table > decision-kind-rules AC-7 property rulesFor maps every kind to the decision of decide" }
  - { ref: "worker-human-only-guard#AC-9", test: "integrations/specsmd/src/hook/bash-rules-autonomy-findings.test.ts::f-5b9405d5d97b property: aidlc-run autonomy set is denied for every raise of the level in effect and follows the caller otherwise" }
  - { ref: "autonomy-level-setting#AC-8", test: "integrations/specsmd/src/autonomy/autonomy-level-invalid.test.ts::f-bbb655ff5744 property: autonomy-level-setting AC-8 any intent autonomy value outside the three levels exits 5 and never falls back" }
  - { ref: "autonomy-level-setting#AC-8", test: "integrations/specsmd/src/autonomy/autonomy-level-invalid.test.ts::f-bbb655ff5744 property: autonomy-level-setting AC-8 any default_level outside the three levels exits 5 and never falls back" }
extensions:
  "f-f3e20a34969a": { tests: ["integrations/specsmd/src/hook/bash-rules-autonomy-findings.test.ts::f-f3e20a34969a worker guard denies human-only gate commands whose program word is built at run time", "integrations/specsmd/src/hook/bash-rules-autonomy-findings.test.ts::f-f3e20a34969a raise guard denies aidlc-run autonomy set whose program word is built at run time for every caller"], epoch: 4 }
  "f-62b76faab0fa": { tests: ["integrations/specsmd/src/hook/bash-rules-autonomy-findings.test.ts::f-62b76faab0fa an Orca worker may run plain aidlc-gate lock when the bolt id contains upstream", "integrations/specsmd/src/hook/bash-rules-autonomy-findings.test.ts::f-62b76faab0fa an Orca worker is still denied lock with --upstream or with an expansion that may build it"], epoch: 4 }
  "f-5b9405d5d97b": { tests: ["integrations/specsmd/src/hook/bash-rules-autonomy-findings.test.ts::f-5b9405d5d97b property: aidlc-run autonomy set is denied for every raise of the level in effect and follows the caller otherwise"], epoch: 4 }
  "f-bbb655ff5744": { tests: ["integrations/specsmd/src/autonomy/autonomy-level-invalid.test.ts::f-bbb655ff5744 property: autonomy-level-setting AC-8 any intent autonomy value outside the three levels exits 5 and never falls back", "integrations/specsmd/src/autonomy/autonomy-level-invalid.test.ts::f-bbb655ff5744 property: autonomy-level-setting AC-8 any default_level outside the three levels exits 5 and never falls back"], epoch: 4 }
  "f-7cb8a7899bef": { tests: ["integrations/specsmd/src/hook/bash-rules-autonomy-findings-r2.test.ts::f-7cb8a7899bef worker guard denies human-only gate commands split across words or built by eval, command substitution or brace expansion", "integrations/specsmd/src/hook/bash-rules-autonomy-findings-r2.test.ts::f-7cb8a7899bef worker guard denies any simple command whose program word is not literal text and any eval", "integrations/specsmd/src/hook/bash-rules-autonomy-findings-r2.test.ts::f-7cb8a7899bef worker guard denies aidlc-gate and aidlc-run invocations with an expansion in their arguments", "integrations/specsmd/src/hook/bash-rules-autonomy-findings-r2.test.ts::f-7cb8a7899bef literal ordinary commands and literal non-human-only gate commands of a worker stay allowed", "integrations/specsmd/src/hook/bash-rules-autonomy-findings-r2.test.ts::f-7cb8a7899bef the coordinator session still runs program words built at run time"], epoch: 5 }
  "f-e3c0b9a055c1": { tests: ["integrations/specsmd/src/hook/bash-rules-autonomy-findings-r2.test.ts::f-e3c0b9a055c1 test runs with glob arguments and human-only-looking filters stay allowed for a worker", "integrations/specsmd/src/hook/bash-rules-autonomy-findings-r2.test.ts::f-e3c0b9a055c1 a test run filtered by autonomy next to aidlc-run autonomy get is allowed for every caller", "integrations/specsmd/src/hook/bash-rules-autonomy-findings-r2.test.ts::f-e3c0b9a055c1 a run-time program word in the program position of npx or timeout is still denied for a worker"], epoch: 5 }
  "f-0711154ccedf": { tests: ["integrations/specsmd/src/hook/bash-rules-autonomy-findings-r2.test.ts::f-0711154ccedf worker guard denies a run-time program word after a launcher option that takes no value", "integrations/specsmd/src/hook/bash-rules-autonomy-findings-r2.test.ts::f-0711154ccedf literal programs after launcher options stay allowed for a worker"], epoch: 5 }
  "f-2c8f42812353": { tests: ["integrations/specsmd/src/hook/bash-rules-autonomy-findings-r2.test.ts::f-2c8f42812353 worker guard denies gate commands after time, command or exec with options", "integrations/specsmd/src/hook/bash-rules-autonomy-findings-r2.test.ts::f-2c8f42812353 literal non-human-only commands after time, command or exec with options stay allowed for a worker"], epoch: 5 }
  "f-89a410cbffac": { tests: ["integrations/specsmd/src/hook/bash-rules-autonomy-findings-r3.test.ts::f-89a410cbffac a worker may ask with single- or double-quoted text holding brackets, braces or glob characters", "integrations/specsmd/src/hook/bash-rules-autonomy-findings-r3.test.ts::f-89a410cbffac a worker may ask with single-quoted text holding $ expansions, command substitutions and backticks", "integrations/specsmd/src/hook/bash-rules-autonomy-findings-r3.test.ts::f-89a410cbffac a literal non-human-only gate command of a worker with quoted values holding brackets, braces, globs or single-quoted $ stays allowed", "integrations/specsmd/src/hook/bash-rules-autonomy-findings-r3.test.ts::f-89a410cbffac worker guard denies aidlc-gate and aidlc-run arguments with a $ expansion or command substitution inside double quotes", "integrations/specsmd/src/hook/bash-rules-autonomy-findings-r3.test.ts::f-89a410cbffac worker guard denies aidlc-gate and aidlc-run arguments with an unquoted glob, brace or expansion part", "integrations/specsmd/src/hook/bash-rules-autonomy-findings-r3.test.ts::f-89a410cbffac quoted human-only gate subcommands, approval options and coordinator run commands stay denied for a worker"], epoch: 6 }
```

## Properties

- `worker-human-only-guard#AC-1`/`#AC-4`: for any human-only gate command, any launcher form and any worker caller
  (`AIDLC_ROLE` non-empty and not `coordinator`, or `agentId` set), with or without an active bolt, `checkBash` denies
  and the reason names the command and the coordinator session -
  `integrations/specsmd/src/hook/bash-rules-autonomy.test.ts::worker-human-only-guard AC-1 property: any human-only command in any launcher form is denied for any worker caller`;
  generator: the seven commands x four forms x (arbitrary non-empty `AIDLC_ROLE` other than `coordinator` | arbitrary
  non-empty agent id) x active flag, 100 runs

- `worker-human-only-guard#AC-9` (fix loop, f-5b9405d5d97b): for any caller (worker, subagent, coordinator), any
  `aidlc-run` launcher form, either scope (`--intent`, `--project`), either level syntax (`--level L`, `--level=L`) and
  with or without an active bolt, and for every pair of level in effect C and requested level R, `checkBash` SHALL deny
  with a terminal (`!`) reason when rank(R) > rank(C); otherwise it SHALL allow the coordinator and deny a worker with
  the coordinator-session reason - `integrations/specsmd/src/hook/bash-rules-autonomy-findings.test.ts::f-5b9405d5d97b property: aidlc-run autonomy set is denied for every raise of the level in effect and follows the caller otherwise`;
  generator: caller x form x scope x syntax x active flag, all nine (C, R) pairs per run, 40 runs
- `autonomy-level-setting#AC-8` (fix loop, f-bbb655ff5744): for any value V of the intent `autonomy` key or of
  `default_level` that is not exactly `supervised`, `assisted` or `autonomous` (arbitrary strings, case and blank
  variants of the levels written as double-quoted YAML scalars, and non-string YAML values), `autonomy get` SHALL exit 5
  with empty stdout and stderr naming the file and the key - `integrations/specsmd/src/autonomy/autonomy-level-invalid.test.ts::f-bbb655ff5744 property: autonomy-level-setting AC-8 any intent autonomy value outside the three levels exits 5 and never falls back`, `integrations/specsmd/src/autonomy/autonomy-level-invalid.test.ts::f-bbb655ff5744 property: autonomy-level-setting AC-8 any default_level outside the three levels exits 5 and never falls back`; 60 runs each

Part A (autonomy module):

- `decision-kind-rules#AC-1`: For any level L and kind K, `decide(L, K).decision` SHALL be `coordinator` exactly when
  (L, K) is one of (`assisted`, `procedural`), (`autonomous`, `checkpoint`), (`autonomous`, `disposition`),
  (`autonomous`, `procedural`), and `human` otherwise; `kind` and `level` echo the input.
- `decision-kind-rules#AC-2`: For any level L and kind K, `decide(L, K).rule` SHALL be `always-human.K` for K in
  {push-mr, spec-wrong, abort, scope} (with decision `human`) and `L.K` otherwise.
- `decision-kind-rules#AC-7`: For any level L, `rulesFor(L)` SHALL equal `{K: decide(L, K).decision}` over the seven
  kinds (the handler test checks `autonomy get` `rules` against the same table and against `decide-allowed`).
- `autonomy-level-setting#AC-3`: For any `requirements.md` with arbitrary other flat frontmatter keys (tricky scalars
  such as `007`, `1.50`, quoted strings, flow collections), comment lines, LF or CRLF line ends, any position of
  `autonomy: assisted` and any body, `set --intent --level autonomous` SHALL change only the `autonomy` entry: all other
  lines and the body SHALL stay identical.

## Manual Criteria

- `decision-record#AC-5` (`answered` half): the `answered` line of a question is written by `aidlc-run answer` in
  `human-interface-questions-44ef99e2`, which reuses `decisionFields()` of this bolt (interpretation 10); the
  `question` field of the decision line is tested here; checked at CP-C of `human-interface-questions-44ef99e2`
- `worker-human-only-guard#EC-6`: path rules for a `Write` to a gate state file are unchanged by this story and covered
  by the existing `path-rules.test.ts`; a new test would pass at red; checked at CP-C (review of the unchanged write
  branch of `pre-tool-use.ts`)

## Extensions

- `c-fd29d0ae2a73` (epoch 2): test-wrong amendment of commands-checkpoint-reject.test.ts AC-1 for the decision fields
- `c-20d9a304f86c` (epoch 3): test-wrong amendments of commands-checkpoint-reject.test.ts AC-4, report.golden.json and commands-checkpoint-reject-findings.test.ts f-4838a64ecacb for the decision records
- `f-f3e20a34969a` (epoch 4): Worker guard misses gate commands whose program word is not literal text -
  `integrations/specsmd/src/hook/bash-rules-autonomy-findings.test.ts::f-f3e20a34969a worker guard denies human-only gate commands whose program word is built at run time`, `integrations/specsmd/src/hook/bash-rules-autonomy-findings.test.ts::f-f3e20a34969a raise guard denies aidlc-run autonomy set whose program word is built at run time for every caller`
- `f-62b76faab0fa` (epoch 4): Orca worker denied plain aidlc-gate lock when an argument contains 'upstream' -
  `integrations/specsmd/src/hook/bash-rules-autonomy-findings.test.ts::f-62b76faab0fa an Orca worker may run plain aidlc-gate lock when the bolt id contains upstream`, `integrations/specsmd/src/hook/bash-rules-autonomy-findings.test.ts::f-62b76faab0fa an Orca worker is still denied lock with --upstream or with an expansion that may build it`. Expected outcomes: a literal bolt id containing `upstream` is allowed; literal `--upstream`,
  `--upstream=<x>`, an unquoted expansion word in option position (`$OPTS`) and an option name built at run time
  (`--$OPT`) are denied (fail closed, consistent with f-f3e20a34969a). A variable used as the value of `--bolt`
  (`--bolt "$BOLT"`) is an argument, not a program word; the stories do not fix its outcome, so no test asserts it
  (decided at CP-C if needed)
- `f-5b9405d5d97b` (epoch 4): Raise guard is tested only from level assisted to autonomous - `integrations/specsmd/src/hook/bash-rules-autonomy-findings.test.ts::f-5b9405d5d97b property: aidlc-run autonomy set is denied for every raise of the level in effect and follows the caller otherwise`;
  not-reproduced (passes against the current code; regression property)
- `f-bbb655ff5744` (epoch 4): No property for 'never falls back silently' over invalid level values - `integrations/specsmd/src/autonomy/autonomy-level-invalid.test.ts::f-bbb655ff5744 property: autonomy-level-setting AC-8 any intent autonomy value outside the three levels exits 5 and never falls back`,
  `integrations/specsmd/src/autonomy/autonomy-level-invalid.test.ts::f-bbb655ff5744 property: autonomy-level-setting AC-8 any default_level outside the three levels exits 5 and never falls back`; not-reproduced (passes against the current code; regression property)
- `f-7cb8a7899bef` (epoch 5): Run-time program word is judged by literal arguments; split or brace-expanded words carry a human-only gate command -
  `integrations/specsmd/src/hook/bash-rules-autonomy-findings-r2.test.ts::f-7cb8a7899bef worker guard denies human-only gate commands split across words or built by eval, command substitution or brace expansion`, `integrations/specsmd/src/hook/bash-rules-autonomy-findings-r2.test.ts::f-7cb8a7899bef worker guard denies any simple command whose program word is not literal text and any eval`, `integrations/specsmd/src/hook/bash-rules-autonomy-findings-r2.test.ts::f-7cb8a7899bef worker guard denies aidlc-gate and aidlc-run invocations with an expansion in their arguments`, `integrations/specsmd/src/hook/bash-rules-autonomy-findings-r2.test.ts::f-7cb8a7899bef literal ordinary commands and literal non-human-only gate commands of a worker stay allowed`, `integrations/specsmd/src/hook/bash-rules-autonomy-findings-r2.test.ts::f-7cb8a7899bef the coordinator session still runs program words built at run time`. Expected outcomes (human decision of fix round 2): for a worker caller, a simple command whose program word is not literal text (`$`-expansion, command substitution, glob or brace) is denied, any `eval` is denied, and an `aidlc-gate` / `aidlc-run` invocation with an expansion in its arguments (including an option value such as `--bolt "$B"`) is denied; literal ordinary commands and literal non-human-only gate commands stay allowed; the coordinator session is unchanged. A script piped into a shell interpreter (f-fc28115d103a) is deferred to bolt-execution-runner-44ef99e2 and has no test here
- `f-e3c0b9a055c1` (epoch 5): Worker test commands with a glob after npx/timeout denied as human decisions (regression of fix round 1) -
  `integrations/specsmd/src/hook/bash-rules-autonomy-findings-r2.test.ts::f-e3c0b9a055c1 test runs with glob arguments and human-only-looking filters stay allowed for a worker`, `integrations/specsmd/src/hook/bash-rules-autonomy-findings-r2.test.ts::f-e3c0b9a055c1 a test run filtered by autonomy next to aidlc-run autonomy get is allowed for every caller`, `integrations/specsmd/src/hook/bash-rules-autonomy-findings-r2.test.ts::f-e3c0b9a055c1 a run-time program word in the program position of npx or timeout is still denied for a worker`. Expected outcomes: the program word of a launcher is the first non-option word after its own options (for `timeout`, after the duration operand); globs and filter words after a literal program are its arguments
- `f-0711154ccedf` (epoch 5): Run-time program after a launcher flag (stdbuf -oL "$G") passes the worker guard -
  `integrations/specsmd/src/hook/bash-rules-autonomy-findings-r2.test.ts::f-0711154ccedf worker guard denies a run-time program word after a launcher option that takes no value`, `integrations/specsmd/src/hook/bash-rules-autonomy-findings-r2.test.ts::f-0711154ccedf literal programs after launcher options stay allowed for a worker`. Expected outcomes: options of a launcher that take no value do not consume the next word; options that take a value do
- `f-2c8f42812353` (epoch 5): time -p / command -p / exec -a before aidlc-gate hide the gate command from the worker guard -
  `integrations/specsmd/src/hook/bash-rules-autonomy-findings-r2.test.ts::f-2c8f42812353 worker guard denies gate commands after time, command or exec with options`, `integrations/specsmd/src/hook/bash-rules-autonomy-findings-r2.test.ts::f-2c8f42812353 literal non-human-only commands after time, command or exec with options stay allowed for a worker`
- `f-89a410cbffac` (epoch 6): Worker aidlc-run ask denied when quoted question text holds [ ] { } or $ (regression of fix round 2) -
  `integrations/specsmd/src/hook/bash-rules-autonomy-findings-r3.test.ts::f-89a410cbffac a worker may ask with single- or double-quoted text holding brackets, braces or glob characters`, `integrations/specsmd/src/hook/bash-rules-autonomy-findings-r3.test.ts::f-89a410cbffac a worker may ask with single-quoted text holding $ expansions, command substitutions and backticks`, `integrations/specsmd/src/hook/bash-rules-autonomy-findings-r3.test.ts::f-89a410cbffac a literal non-human-only gate command of a worker with quoted values holding brackets, braces, globs or single-quoted $ stays allowed`, `integrations/specsmd/src/hook/bash-rules-autonomy-findings-r3.test.ts::f-89a410cbffac worker guard denies aidlc-gate and aidlc-run arguments with a $ expansion or command substitution inside double quotes`, `integrations/specsmd/src/hook/bash-rules-autonomy-findings-r3.test.ts::f-89a410cbffac worker guard denies aidlc-gate and aidlc-run arguments with an unquoted glob, brace or expansion part`, `integrations/specsmd/src/hook/bash-rules-autonomy-findings-r3.test.ts::f-89a410cbffac quoted human-only gate subcommands, approval options and coordinator run commands stay denied for a worker`. Expected outcomes (human decision of fix round 3): an argument of `aidlc-gate` / `aidlc-run` is judged by shell quoting; a single-quoted part is literal; inside double quotes only `$` expansions and backticks expand, while `[ ] { } * ?` are literal; unquoted parts keep globs, braces, `$` and backticks as expansions. A worker's literal `aidlc-run ask` and literal non-human-only gate commands (`conflict`, `escalate`) with such quoted text are allowed; `--question "$Q"`, `--question "x $(cat f)"`, `--bolt "$B"`, unquoted `{a,b}`, `[a]`, `Why?`, `r?sume` and mixed words with an unquoted expansion part stay denied. xargs long options, coproc, trap, piped scripts and case/array/regex syntax are decided elsewhere and have no test here
