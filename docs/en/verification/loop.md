# Verified construction loop

[Русский](../../ru/verification/loop.md)

## 1. Purpose

This guide explains the test-first verified construction loop of the bolt type `tdd-verified-construction-bolt`: what
happens at each of the five stages, how the loop phases advance, what the red and green gates measure, how the test
lock detects tampering, how review findings move through the findings ledger, when the loop stops, what a human
approves at each checkpoint and how escalations are resolved. The roles that take part are described in
[Verifier and worker roles](roles.md); every configuration key, gate command, exit code and hook rule is listed in
[Configuration reference](configuration.md). The AI-DLC basics (phases, bolts, stages, `bolt-complete.cjs`) are
described in [AI-DLC methodology](../aidlc/methodology.md).

The guide describes the behavior of the built tools on this branch. Where it differs from the technical design of the
intent, the implemented behavior is documented and listed in section 15.

## 2. Components

| Component | Location | Role in the loop |
|-----------|----------|------------------|
| Bolt type definition | `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md` | Stages, activities, checkpoints; loaded by `bolt-start` when `bolt.md` has `type: tdd-verified-construction-bolt` |
| Stage templates | `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt/` | `vc-01-plan-template.md`, `vc-02-test-plan-template.md`, `vc-03-implementation-notes-template.md`, `vc-04-verification-report-template.md` |
| Gate command | `integrations/specsmd/bin/aidlc-gate` | Deterministic control: loop state, phases, red and green gates, test lock, findings ledger, decisions, completion check |
| Hook command | `integrations/specsmd/bin/aidlc-hook` | Write guard, Bash guard, output check of review roles, stop guard, resume context |
| Hook wiring | `.claude/settings.json` | Connects the four hook entries to the session events |
| Role definition files | `.claude/agents/aidlc-*.md` | Six roles: three verifier roles, the finding refuter, the test author and the implementer |
| Shared knowledge files | `.claude/skills/aidlc-*/SKILL.md` | Review protocol, output format, security checklist, edge-case taxonomy |
| Project configuration | `memory-bank/verification.yaml` | Profiles, thresholds, loop limits, blocking rule, checkpoints, exclusions |
| Runtime state | `memory-bank/bolts/<bolt-id>/verification/` | Loop state, ledger, test lock, conflicts, gate reports, round outputs |

The split follows one rule: decisions that can be computed (round counters, lock hashes, fingerprints, vote tally,
termination) are made by `aidlc-gate` and enforced by `aidlc-hook`; judgment (writing tests, writing code, reviewing,
refuting) is made by the roles. The construction session (the orchestrator) starts the roles, passes paths and runs
the gate commands; it never overrules a gate result.

`aidlc-gate` and `aidlc-hook` are compiled TypeScript. `npm ci` at the repository root builds
`integrations/specsmd/dist/`; without it the launchers print `run "npm ci" at the repository root`.

## 3. Selecting the bolt type

1. `bolt.md` frontmatter `type: tdd-verified-construction-bolt` is the authoritative switch; `bolt-start` loads the
   type file named by `type`.
2. `unit-brief.md` frontmatter `default_bolt_type: tdd-verified-construction-bolt` makes `bolt-plan` assign this type
   to new bolts of the unit. `CLAUDE.md` section 7 makes it the default of every unit that produces source code;
   documentation-only and spike work keep `simple-construction-bolt` and `spike-bolt`.
3. Optional per-bolt overrides live in the `verification:` key of `bolt.md` (see
   [Configuration reference](configuration.md)). They are merged at `aidlc-gate init` and snapshotted in
   `verification/state.json`; later edits of `bolt.md` do not change a running loop.

`aidlc-gate` refuses every other bolt type with exit code `2`, and `aidlc-gate complete-check` returns `0` with
`applicable: false` for them, so the hooks stay inert for upstream bolt types.

## 4. Stages

The bolt type exposes five linear AI-DLC stages. `bolt.md` records them in `stages_completed` as for any upstream bolt
type; the verify/fix loop runs inside stage 4, and its position lives in `verification/state.json`.

| # | Stage | Stage id | Executor | Artifacts | Validation |
|---|-------|----------|----------|-----------|------------|
| 1 | Plan | `plan` | orchestrator | `vc-01-plan.md` | human checkpoint CP-A |
| 2 | Test | `test` | test author role, `aidlc-gate red`, `aidlc-gate lock` | tests, stubs, `vc-02-test-plan.md`, `verification/test-lock.json` | human checkpoint CP-B (approve the oracle) |
| 3 | Implement | `implement` | implementer role, `aidlc-gate green` | source code, `vc-03-implementation-notes.md` | automatic: green gate (`checkpoints.implement: human` asks a human) |
| 4 | Verify | `verify` | verifier roles, refuter role, gates | `verification/round-<r>/**`, `verification/findings.json`, `review-findings.md` | automatic; human on escalation |
| 5 | Report | `report` | orchestrator, `aidlc-gate render`, `aidlc-gate report`, `aidlc-gate complete-check` | `vc-04-verification-report.md` | human checkpoint CP-C, then `bolt-complete.cjs` |

Stage 1, Plan. `aidlc-gate init --bolt <id>` creates `verification/` and `state.json` with phase `planning`, records
`base_commit` = `HEAD` and snapshots the resolved configuration. It refuses (exit code `3`) when production or test
files in scope have uncommitted changes, because the reviewed diff starts at `base_commit`. The plan copies every
acceptance criterion verbatim as `<story-slug>#AC-<n>` and every story edge case as `<story-slug>#EC-<n>`, defines
`production_globs`, `test_globs` and `stub_files`, maps each criterion to planned tests or marks it `manual` with a
reason, states invariants as "For any ..., ... SHALL ..." properties, lists the security surface, states the loop
budget (`max_rounds`, `max_extra_rounds`, justification) in the mandatory section "Loop budget" and records other
overrides with a justification. The budget is agreed at CP-A (see section 12).

Stage 2, Test. The test author role writes tests and stubs from the criteria, never from code, and the single
`yaml aidlc-traceability` block of `vc-02-test-plan.md` (criterion -> test ids `<file>::<full test name>`). The red
gate proves that every planned test fails for an accepted reason; the lock freezes the tests (sections 6 and 7).

Stage 3, Implement. The implementer role makes the locked tests pass with a general solution and writes
`vc-03-implementation-notes.md` (files changed, decisions, deviations, no code). When a test contradicts the stories,
it records a conflict instead of working around the test (section 12). The green gate decides (section 8).

Stage 4, Verify. Rounds of parallel review, triage, tally and decision, with a fix branch that turns confirmed
findings into new failing tests (sections 9 to 11).

Stage 5, Report. The remaining findings are settled with a human, `review-findings.md` and
`vc-04-verification-report.md` are written, and the completion commands run (section 12).

## 5. Loop phases

The phase is stored in `verification/state.json` and changed only by `aidlc-gate`, which validates the preconditions
of every transition. `aidlc-hook pre-tool-use` decides which writes each phase allows.

```mermaid
stateDiagram-v2
  state "test-authoring" as test_authoring
  state "extending-tests" as extending_tests
  state "awaiting-human" as awaiting_human
  [*] --> planning: init
  planning --> test_authoring: CP-A, phase
  test_authoring --> locking: red pass
  locking --> implementing: lock, CP-B
  locking --> test_authoring: checkpoint --reject (CP-B)
  implementing --> verifying: green pass
  verifying --> triaging: ingest
  triaging --> deciding: tally
  deciding --> reporting: decide done
  deciding --> extending_tests: decide fix
  extending_tests --> implementing: red findings, lock
  deciding --> awaiting_human: decide escalate
  implementing --> awaiting_human: conflict, attempts used up
  awaiting_human --> deciding: resume
  awaiting_human --> extending_tests: resume extra round
  awaiting_human --> aborted: abort
  reporting --> complete: CP-C, complete-check
  complete --> [*]
  aborted --> [*]
```

| Phase | Entered by | Allowed writes |
|-------|------------|----------------|
| `planning` | `aidlc-gate init` | bolt documents |
| `test-authoring` | `aidlc-gate phase --set test-authoring` after CP-A, or `aidlc-gate checkpoint --name tests --reject` (CP-B) | test globs, `stub_files`, bolt documents |
| `locking` | red gate pass | none; `aidlc-gate lock` only |
| `implementing` | `aidlc-gate checkpoint --name tests` (CP-B), or `aidlc-gate lock` of an extension | production globs, `vc-03-implementation-notes.md` |
| `verifying` | green gate pass | the round output of each verifier role |
| `triaging` | `aidlc-gate ingest` | the verdict files of the refuter role |
| `deciding` | `aidlc-gate tally` | none |
| `extending-tests` | `aidlc-gate decide` with decision `fix` | test globs (additive only at the next lock), bolt documents |
| `awaiting-human` | escalation, conflict, used-up attempts, `checkpoints.implement: human` | none until `aidlc-gate resume` or a resolution command |
| `reporting` | `aidlc-gate decide` with decision `done` | bolt documents |
| `complete` | `aidlc-gate complete-check` pass after CP-C | none |
| `aborted` | `aidlc-gate abort` | none |

Files under `verification/` (`state.json`, `findings.json`, `test-lock.json`, `conflicts.json`, `gates/**`) are written
only by `aidlc-gate`, except the documented hook updates of `state.json` (section 15). Every gate command accepts
`--json` and prints a result object with `exit_code`, `reasons` and `next`; `next` is the command to run next.

## 6. Red gate

`aidlc-gate red --bolt <id>` runs the planned tests with the profile command `test_selected` (or `test`) and reads the
machine report (`vitest --reporter=json`, `go test -json`). Each planned test gets one class:

| Class | Accepted | Meaning |
|-------|----------|---------|
| `assertion` | yes | the test ran and failed on an assertion |
| `not-implemented` | yes | the failure carries the profile sentinel (`NotImplementedError` in TypeScript, `ErrNotImplemented` in Go) |
| `passed` | no | the test passes before any implementation exists |
| `build` | no | build, compile or type error; a suite with no test run |
| `import` | no | module resolution error |
| `panic` | no | panic or uncaught exception other than the sentinel |
| `timeout` | no | the test timed out |
| `missing` | no | the planned test id is absent from the report |

The gate passes (exit code `0`) when every planned test ran and failed with an accepted class, every criterion maps to
a test or is `manual`, and no planned test passes. Otherwise it exits `3` and writes
`verification/gates/red-<round>-<attempt>.json`; the test author gets the report and retries. The attempt that reaches
`loop.max_red_attempts` (default 3) escalates: phase `awaiting-human`, exit code `6`.

In the fix loop `aidlc-gate red --bolt <id> --findings` checks the repro tests linked to findings in the `extensions`
of the traceability block. Every finding of the work set needs a repro test of the new lock epoch. A repro that fails
for an accepted reason links the test to the finding and confirms an `unverified` finding; a repro that passes marks
the finding `not-reproduced` (no longer load-bearing, kept as advisory, shown at CP-C).

## 7. Test lock and tamper detection

`aidlc-gate lock --bolt <id>` writes `verification/test-lock.json` (schema `aidlc-test-lock/v1`): `epoch`, `test_globs`
and, per test file, `sha256`, test names, assertion count and skip marker count, plus `amendments`.

| Lock | When | Rule |
|------|------|------|
| epoch 1 | after the red gate of stage 2 | records the approved oracle |
| `extension` | after `red --findings` in the fix loop | additive only: no test file or test name removed, assertion count per file not lower, skip markers not higher |
| `amendment` | after a conflict resolved as `test-wrong` | the listed test files may change once; the approval is recorded with `approved_by` |

The green gate and `aidlc-gate complete-check` recompute the hashes of every file matching `test_globs`. An added,
removed or modified test file since the lock is tamper: exit code `4`, immediate escalation, because a changed locked
test invalidates the oracle. The hook denies writes to test files outside `test-authoring` and `extending-tests`; the
hash lock catches what the hook cannot see (interpreters, scripts, indirect writes).

The green report also carries signals for the functional verifier role. They are evidence, not failures:

| Signal | Detection |
|--------|-----------|
| `special-casing` | a string or number literal of length `>= 6` from a test file appears in changed production code |
| `catch-all-handler` | a test file has more catch-all handlers than at `base_commit` (empty `catch`, promise catches that drop the error; `recover()` and empty `if err != nil` branches in Go) |
| `widened-tolerance` | the widest numeric tolerance of a test file is larger than at `base_commit` (`toBeCloseTo` digits, `delta`/`epsilon`/`tol` options, `InDelta`/`InEpsilon`) |

## 8. Green gate

`aidlc-gate green --bolt <id>` runs these steps in order and records them in
`verification/gates/green-<round>-<attempt>.json` (schema `aidlc-gate-report/v1`):

1. `tamper`: check of the test lock. Fail: exit code `4`.
2. `build`, `typecheck`, `lint`: the profile commands of the same name. Fail: exit code `3`.
3. `test`: full test suite. Fail: exit code `3` with the failing tests.
4. `stability`: tests added or changed in the bolt run `thresholds.stability_runs` more times (default 3); any flip
   fails the gate.
5. `coverage`: the profile `coverage` command writes `lcov` (TypeScript) or a Go cover profile; it is intersected with
   the added and changed lines of `production_globs` since `base_commit`. Thresholds `changed_line_coverage` (default
   0.8) and, where the format has branches, `changed_branch_coverage` (default 0.75).
6. `mutation`: `mutation.mode` is `advisory` in this project and no mutation command is configured, so the step is
   recorded as `skipped`. With a configured command, surviving mutants on changed files are listed under
   `gate_advisory` of `aidlc-gate report` in `advisory` mode and fail the gate in `gate` mode.
7. `reviewed_tree`: the tree id of the whole work tree, built in a temporary index seeded from `base_commit`, with
   `memory-bank/` kept at its `base_commit` content (bolt documents and runtime artifacts are not reviewed code).
   `git diff <base_commit> <reviewed_tree>` is the diff the verifier roles review.

On a pass the round counter advances and the phase becomes `verifying` (or `awaiting-human` once, when
`checkpoints.implement: human`). On a failure the implementer gets the report and retries; the attempt that reaches
`loop.max_green_attempts` (default 3) escalates with exit code `6`.

## 9. Verify round

Round `r` starts at 1.

1. Phase `verifying`. The orchestrator starts the security verifier, the functional verifier and the edge-case auditor
   in parallel, each with the bolt id, the round, `base_commit`, `reviewed_tree`, the paths of the stories, plan, test
   plan, standards and green report, and its output path `verification/round-<r>/<role>.json`. Each output can be
   registered first with `aidlc-gate expect --bolt <id> --round <r> --role <role> --agent-id <id>`.
2. The `subagent-stop` hook validates each output; a missing or invalid file is sent back once, the second failure
   marks the role `failed` for the round.
3. `aidlc-gate ingest --bolt <id> --round <r>` validates the three reports, applies the exclusions of
   `memory-bank/verification.yaml`, fingerprints and deduplicates findings, compares them with round `r-1`, marks
   FIXED findings, suppresses refuted fingerprints and, from round 2 on, records new `low` and `info` findings as
   advisory. A report that is missing or invalid without a recorded failure exits `7`; `--failed-role <role>` records a
   failure explicitly. Phase `triaging`.
4. `aidlc-gate triage-plan --bolt <id> --json` lists the verdict files to write: findings that are OPEN, introduced,
   unverified and of severity `>= medium` or with a repro. One `independent` verdict by default; three lens verdicts
   (`reachability`, `impact`, `defenses`) for security findings of severity `high` or `critical`. The orchestrator
   starts the refuter role per finding and lens, up to `loop.max_parallel_refuters` (default 4) at a time; each run
   writes `verification/round-<r>/triage/<finding-id>.<lens>.json`.
5. `aidlc-gate tally --bolt <id> --round <r>` counts the votes (2 of 3 for a lens panel, the single verdict otherwise),
   may only lower severity, and updates the ledger. Phase `deciding`.
6. `aidlc-gate decide --bolt <id>` returns `done`, `fix` or `escalate` (section 11).
7. Fix branch (`fix`, exit code `3`): `decide` sets phase `extending-tests` itself. The test author role writes failing
   repro tests for the findings of the work set and links them in the `extensions` of the traceability block; then
   `aidlc-gate red --bolt <id> --findings`, `aidlc-gate lock --bolt <id>` (next epoch, phase `implementing`), the
   implementer role, `aidlc-gate green --bolt <id>`, and round `r+1`.
8. Every round reviews the full diff `base_commit..reviewed_tree`, not only the last fix. From round 2 the verifier
   roles also get the previous ledger projection and report each entry as `still-present`, `resolved` or
   `cannot-tell`.

## 10. Findings ledger

`verification/findings.json` (schema `aidlc-findings-ledger/v1`) is the source of truth for findings;
`review-findings.md` is rendered from it by `aidlc-gate render` and is never edited by hand.

```mermaid
stateDiagram-v2
  [*] --> OPEN: ingest of a role report
  OPEN --> REFUTED: tally, refute majority with cited code
  OPEN --> FIXED: green pass, repro tests pass, absent in the next round
  OPEN --> ACCEPTED: human, finding accept (accepted or deferred)
  REFUTED --> [*]
  FIXED --> [*]
  ACCEPTED --> [*]
```

- Statuses are forward-only: OPEN -> FIXED, REFUTED or ACCEPTED, and terminal statuses never change. FIXED is set only
  by `aidlc-gate ingest`; ACCEPTED only by `aidlc-gate finding accept` from the main session.
- `verification.status` records triage: `unverified` (no decisive verdict yet), `confirmed`, `refuted`, `predates`
  (the defect exists at `base_commit`; advisory, never load-bearing) and `not-reproduced` (the repro test passed before
  the fix; advisory, needs a human disposition at CP-C).
- `fingerprint` = sha256 of category, file, symbol and the whitespace-normalized snippet; the finding id is `f-` plus
  its first 12 hex digits. Line numbers are excluded, so ids survive edits. The same fingerprint from several roles
  becomes one record with several `reporters`.
- A FIXED fingerprint reported again creates a new OPEN record with `regression_of` and triggers `oscillation`. A
  REFUTED fingerprint reported again is suppressed.
- Load-bearing (`LB`): OPEN, introduced, `confirmed` and one of: severity `critical` or `high` with confidence
  `>= 0.7` (the `blocking` rule), category `ac-not-met`, a quoted standards violation, a failing repro test.
- Repro-required (`RR`): OPEN, introduced, non-advisory, `unverified` findings of severity `>= medium` that need no
  human decision. Their repro test settles them in the fix loop: a failing repro confirms the finding.
- Severity can only be lowered by verdicts; `severity_reported` keeps the reported level.

## 11. Termination rules

`aidlc-gate decide --bolt <id>` evaluates the rows in order; the first match wins. The work set `W(r)` = `LB(r)` +
`RR(r)` after the tally of round `r`.

| # | Condition | Decision | Reason code | Exit code |
|---|-----------|----------|-------------|-----------|
| 1 | an open spec/test conflict | escalate | `conflict` | `6` |
| 2 | an OPEN finding that needs a decision | escalate | `decision-needed` | `6` |
| 3 | a verifier role `failed` in round `r` | escalate | `verifier-failure` | `6` |
| 4 | a FIXED fingerprint reported again | escalate | `oscillation` | `6` |
| 5 | `W(r)` is empty | done | `clean` | `0` |
| 6 | `r >= loop.max_rounds` (default 3, plus granted extra rounds) | escalate | `budget` | `6` |
| 7 | `r >= 2` and the size of `W(r)` is not smaller than the size of `W(r-1)` | escalate | `no-progress` | `6` |
| 8 | a finding of `W(r)` reached `loop.max_fix_attempts` (default 2) | escalate | `no-progress` | `6` |
| 9 | otherwise | fix | `open-load-bearing` and/or `repro-required` | `3` |

`done` sets phase `reporting`; `fix` sets `extending-tests`; `escalate` sets `awaiting-human`. In `awaiting-human`,
`decide` only evaluates and writes nothing.

## 12. Checkpoints and escalation

Human decisions are recorded with `--approved-by <name>` by the main session; `aidlc-hook pre-tool-use` denies
`checkpoint`, `resume`, `budget`, `abort`, `finding accept` and `conflict resolve` inside role runs.

| Checkpoint | Stage | The human approves | Command on approval |
|------------|-------|--------------------|---------------------|
| CP-A | Plan | criteria list, scope globs, planned traceability, manual criteria, overrides | `aidlc-gate checkpoint --bolt <id> --name plan --approved-by <name>` |
| CP-B | Test | test list, red evidence per test, traceability, manual criteria: the tests become the acceptance oracle | `aidlc-gate checkpoint --bolt <id> --name tests --approved-by <name>` |
| CP-C | Report | verification report, dispositions of remaining findings | `aidlc-gate checkpoint --bolt <id> --name report --approved-by <name>` |

"Need changes" at a checkpoint is recorded with
`aidlc-gate checkpoint --bolt <id> --name plan|tests|report --reject --reason <text> --approved-by <name>`; `--reason`
is required. Every rejection appends a history entry `checkpoint-rejected` with
`detail: "<name> rejected by <approver>: <reason>"`, and the checkpoint stays unrecorded, so a later approval is
possible.

| Checkpoint | Phase required | Effect of the reject |
|------------|----------------|----------------------|
| CP-A | `planning` | phase stays `planning` |
| CP-B | `locking`, CP-B not recorded | phase `test-authoring`; `verification/test-lock.json` moved to `verification/gates/test-lock-rejected-<round>-<n>.json` (next free `<n>`; no archive when `lock` has not run); lock epoch 0; the red run behind the rejected lock counts as a used attempt, so the next `red` gets a new attempt number, no red report is rewritten, and `loop.max_red_attempts` includes it |
| CP-C | `reporting` | phase stays `reporting` |

In any other phase the reject exits `2` naming the required phase and changes nothing.

### Loop budget agreed at CP-A

The plan of a bolt contains the section "Loop budget" with `max_rounds`, `max_extra_rounds` and a justification that
follows from the size, risk and number of criteria. The project defaults are `max_rounds: 3` and `max_extra_rounds: 1`.
CP-A presents the budget together with the criteria and asks whether it fits. When the agreed budget differs from the
defaults, it is written to the `verification.loop` override in `bolt.md` before `aidlc-gate init`:

```yaml
verification:
  loop: { max_rounds: 4, max_extra_rounds: 2 }
```

`init` snapshots the merged configuration in `verification/state.json`; later edits of `bolt.md` do not change a
running loop. When CP-A raises the budget after `init`, write the override for the record and apply the increase to
the running loop with `aidlc-gate budget`; lowering the limits requires `aidlc-gate abort` and
`aidlc-gate init --bolt <id> --reinit`.

### Raising the budget: `aidlc-gate budget`

`aidlc-gate budget --bolt <id> --add-rounds <n> --add-extra-rounds <m> --reason <text> --approved-by <name>` adds to
`loop.max_rounds` and `loop.max_extra_rounds` of the running loop. At least one amount is required; amounts are
positive integers; `--reason` and `--approved-by` must not be blank. The command is refused in phases `complete` and
`aborted`. Each change is appended to `budget_history` of `verification/state.json` (time, approver, reason, old and
new limits) and to the loop history as `budget-raised`. `aidlc-gate status` and `aidlc-gate report` show the effective
limits and the history. The command only raises limits and does not change the phase; it is a human-only command and
the hook denies it inside role runs.

```sh
aidlc-gate budget --bolt indexer-core-chunking --add-extra-rounds 1 \
  --reason "one more fix round for the remaining medium finding" --approved-by "Jane Doe"
```

### Extra round for selected findings: `resume --extra-round --fix`

`aidlc-gate resume --bolt <id> --extra-round --fix <f-id>[,<f-id>...] --approved-by <name>` grants one extra round
(phase `awaiting-human` after a `decide` escalation, or `reporting`) and selects the findings to fix in it. `--fix`
is valid only with `--extra-round`. The list is trimmed and deduplicated, an empty item is a usage error. Every id must
be an OPEN finding of the work set: unknown, non-OPEN, advisory and `predates_change` findings are rejected, and
nothing changes on a rejection. The selection is stored as `selected_for_fix` (round, findings, approver, time); a
selected unverified finding needs a repro test regardless of its severity. When `loop.max_extra_rounds` is used up,
the command exits `2` with the `aidlc-gate budget` call to run first.

```sh
aidlc-gate resume --bolt indexer-core-chunking --extra-round --fix f-879cd561a67e,f-75e2002d0700 \
  --approved-by "Jane Doe"
```

Without `--fix` the extra round fixes the work set `W(r)` as before. To finish without further rounds, accept or defer
the remaining findings instead.

Escalation options (phase `awaiting-human`; the checkpoint summary comes from `aidlc-gate decide --bolt <id> --json`):

1. Grant one more round: `aidlc-gate resume --bolt <id> --extra-round [--fix <f-id>[,<f-id>...]] --approved-by <name>`,
   at most `loop.max_extra_rounds` (default 1) per bolt; phase `extending-tests`. When no extra round is left,
   raise the budget first (item 2).
2. Raise the budget: `aidlc-gate budget --bolt <id> --add-rounds <n> --add-extra-rounds <m> --reason <text> --approved-by <name>`.
3. Accept or defer findings: `aidlc-gate finding accept --bolt <id> --finding <f-id> --kind accepted --rationale <text> --approved-by <name>`
   or `--kind deferred --follow-up <text>`; a `critical` finding also needs `--force-critical`. Then
   `aidlc-gate resume --bolt <id> --approved-by <name>` returns to `deciding`.
4. Resolve a conflict: `aidlc-gate conflict resolve --bolt <id> --conflict <c-id> --as <resolution> --approved-by <name>`.
5. Stop the bolt: `aidlc-gate abort --bolt <id> --reason <text> --approved-by <name>` sets phase `aborted` and
   `status: blocked` in `bolt.md`; route to `bolt-replan` or inception. `aidlc-gate init --bolt <id> --reinit` starts
   again and keeps the old directory as `verification.aborted-<timestamp>/`.

Conflict channel. When a locked test contradicts the stories or the design, the implementer role runs
`aidlc-gate conflict --bolt <id> --test <test-id> --ref <criterion> --reason <text>` and stops; the phase becomes
`awaiting-human`. Resolutions:

| Resolution | Effect |
|------------|--------|
| `test-wrong` | phase `extending-tests` with an amendment right for the test file; the next lock records an `amendment` |
| `spec-wrong` | the bolt is aborted; the next step is `bolt-replan` or inception |
| `implementation-wrong` | phase `implementing`; the test stays |

Stage 5 settles the open advisory findings (medium confirmed and `not-reproduced`): fix now (one extra round, optionally
with `--fix`), accept or defer. Completion requires CP-C and `aidlc-gate complete-check` with exit code `0`: phase `reporting`, last decision
`done`, last green passed and its `reviewed_tree` equals the tree computed now, no OPEN load-bearing finding, no OPEN
finding that needs a decision, every OPEN medium or `not-reproduced` finding disposed by a human, no open conflict,
lock intact. Only then `node .specsmd/aidlc/scripts/bolt-complete.cjs <bolt-id>` runs; the hook denies it while
`complete-check` fails.

## 13. Runtime artifacts

```text
memory-bank/bolts/<bolt-id>/
  bolt.md
  vc-01-plan.md  vc-02-test-plan.md  vc-03-implementation-notes.md  vc-04-verification-report.md
  review-findings.md
  verification/
    .lock
    state.json  findings.json  test-lock.json  conflicts.json
    gates/red-<round>-<attempt>.json  gates/green-<round>-<attempt>.json
    round-<r>/security.json  round-<r>/functional.json  round-<r>/edge-case.json
    round-<r>/triage/<finding-id>.<lens>.json
```

`stages_completed[].artifact` is `vc-01-plan.md`, `vc-02-test-plan.md`, `vc-03-implementation-notes.md`,
`review-findings.md` and `vc-04-verification-report.md` for the five stages.

## 14. End-to-end example

This example follows the scenario `integrations/specsmd/test/e2e/fix-converges.test.ts`: one finding of the
functional verifier role in round 1 (an acceptance criterion not met for empty input) is confirmed, reproduced by a new
test in lock epoch 2, fixed, and absent in round 2. The bolt is `indexer-core-chunking` of unit `indexer-core`.

1. Plan the bolt in inception and set the type in `bolt.md` (or inherit it from `default_bolt_type`):

```yaml
---
id: indexer-core-chunking
unit: indexer-core
intent: rag-indexing
type: tdd-verified-construction-bolt
status: planned
stories: [chunk-markdown-files]
---
```

2. Start construction in the work branch of the bolt and commit any pending change in scope:

```sh
npm ci
git status --short
```

```text
/specsmd-construction-agent --unit=indexer-core --bolt-id=indexer-core-chunking
```

3. Stage 1: the loop is initialized, `vc-01-plan.md` is written and approved at CP-A:

```sh
aidlc-gate init --bolt indexer-core-chunking
aidlc-gate checkpoint --bolt indexer-core-chunking --name plan --approved-by hana
aidlc-gate phase --bolt indexer-core-chunking --set test-authoring
```

4. Stage 2: the test author role writes the tests and `vc-02-test-plan.md`; the red gate passes, the tests are locked
   (epoch 1) and approved at CP-B, which sets phase `implementing`:

```sh
aidlc-gate red --bolt indexer-core-chunking
aidlc-gate lock --bolt indexer-core-chunking
aidlc-gate checkpoint --bolt indexer-core-chunking --name tests --approved-by hana
```

5. Stage 3: the implementer role writes the code; the green gate passes and opens round 1:

```sh
aidlc-gate green --bolt indexer-core-chunking
```

6. Stage 4, round 1: the three verifier roles write their reports; the functional report contains one finding of
   category `ac-not-met`. Ingest, triage (one `independent` verdict: `confirm`), tally and decide:

```sh
aidlc-gate ingest --bolt indexer-core-chunking --round 1
aidlc-gate triage-plan --bolt indexer-core-chunking --json
aidlc-gate tally --bolt indexer-core-chunking --round 1
aidlc-gate decide --bolt indexer-core-chunking --json
```

`decide` returns decision `fix`, reason `open-load-bearing`, exit code `3`, and sets phase `extending-tests`; the hook
now allows test files and denies production files.

7. Fix loop: the test author role adds a failing repro test for empty input and links it under `extensions` with
   `epoch: 2`; the red gate in findings mode proves it fails, the lock writes epoch 2 (`kind: extension`), the
   implementer role fixes the code and the green gate opens round 2:

```sh
aidlc-gate red --bolt indexer-core-chunking --findings
aidlc-gate lock --bolt indexer-core-chunking
aidlc-gate green --bolt indexer-core-chunking
```

8. Round 2: the verifier roles report no finding; ingest marks the finding FIXED (`resolution.by: gate`), the triage
   plan is empty, and `decide` returns `done` with reason `clean` and exit code `0` (phase `reporting`):

```sh
aidlc-gate ingest --bolt indexer-core-chunking --round 2
aidlc-gate triage-plan --bolt indexer-core-chunking --json
aidlc-gate tally --bolt indexer-core-chunking --round 2
aidlc-gate decide --bolt indexer-core-chunking --json
```

9. Stage 5: render the ledger, write `vc-04-verification-report.md` from the report data, approve at CP-C and
   complete:

```sh
aidlc-gate render --bolt indexer-core-chunking
aidlc-gate report --bolt indexer-core-chunking --json
aidlc-gate checkpoint --bolt indexer-core-chunking --name report --approved-by hana
aidlc-gate complete-check --bolt indexer-core-chunking
node .specsmd/aidlc/scripts/bolt-complete.cjs indexer-core-chunking
```

The commands use the launcher name `aidlc-gate`; from the repository root it is
`integrations/specsmd/bin/aidlc-gate`.

## 15. Operational notes

- Resuming: run `aidlc-gate status --bolt <id> --json` and follow `next`. The `session-start` hook injects the same
  summary (bolt, phase, round, open load-bearing count, next step) after a resume, compaction or clear.
- The `stop` hook blocks the main session from stopping once per phase entry while a bolt is in an automatic phase
  (`implementing`, `verifying`, `triaging`, `deciding`, `extending-tests`) and names the next command or
  `aidlc-gate escalate --bolt <id> --reason <text>`.
- Hooks are inert when no verified bolt is active in the work tree of the session.
- The Bash guard is best effort; the hash lock is the backstop for test files.
- Behavior that differs from or extends the technical design of the intent and is documented here as implemented:
  1. `aidlc-hook` also writes `state.json` (stop counter and `failed` mark in `pending_outputs`, the stop marker, a
     history entry) under the same lock `verification/.lock` with atomic writes; a hook that cannot take the lock
     within 3 seconds writes nothing and allows the stop.
  2. `reviewed_tree` covers the whole work tree with `memory-bank/` kept at `base_commit`.
  3. Reason code `repro-required` and the work set `W` = `LB` + `RR` in rows 5 to 9 of the termination table.
  4. `decide` sets `extending-tests` itself on `fix` and is read-only in `awaiting-human`.
  5. Mutation is advisory and not configured; surviving mutants would appear under `gate_advisory`, not in the ledger.
  6. Command options beyond the design: `init --reinit`, `ingest --failed-role`, `finding accept --force-critical`,
     `expect --role refuter`.
- Calibration of the verifier roles against seeded defects is described in [Verifier and worker roles](roles.md).

## 16. Related documents

- [Verifier and worker roles](roles.md)
- [Configuration reference](configuration.md)
- [AI-DLC methodology](../aidlc/methodology.md)
- [Vendoring and upgrade](../aidlc/vendoring.md)
- [Project overview](../../../README.md)
