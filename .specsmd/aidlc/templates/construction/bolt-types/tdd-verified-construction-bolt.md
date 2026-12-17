# Bolt Type: TDD Verified Construction

## Mandatory Output Rules (READ FIRST)

- Present options as a numbered list in the form `N - **Option**: Description`, because tables break at narrow
  terminal widths and numbers are easy to answer with.
- Show stage progress with status indicators: ✅ (done) ⏳ (current) [ ] (pending) 🚫 (blocked), so the human sees
  where the bolt stands at a glance.
- Present activities as numbered lists, not tables, for the same reason.
- Quote gate results from the gate output (exit code, reason codes, failing conditions) instead of paraphrasing them,
  because the human approves what the gates measured.

## Success Metrics

- ✅ Every acceptance criterion maps to a test that failed for an accepted reason before implementation
- ✅ Locked tests are unchanged at completion (hash lock verified by `aidlc-gate complete-check`)
- ✅ The verifier roles are the developer's selection (`verification.roles`, `verification.roles_selected_by`), never a
  default or an agent's choice
- ✅ The single review round ends with decision `done` or with a recorded human decision
- ✅ CP-A and CP-B are recorded by recommendation (`--recommendation`, reason `review after bolt end`) or with
  `--approved-by`; CP-C is recorded with `--approved-by`

## Failure Modes

- ❌ Writing implementation code before the red gate and the lock
- ❌ Editing `verification/*.json` by hand instead of through `aidlc-gate`
- ❌ Advancing past a gate failure, an escalation or a human checkpoint without the matching gate command
- ❌ Reporting the bolt complete before `aidlc-gate complete-check` passes

---

## Stage Execution Sequence

Stages run in this order:

```text
Stage 1: Plan → Stage 2: Test → Stage 3: Implement → Stage 4: Verify (internal loop) → Stage 5: Report
```

**Stage Overview:**

- ✅/[ ] **1. Plan** (`plan`, human checkpoint CP-A) → `vc-01-plan.md`
- ✅/[ ] **2. Test** (`test`, human checkpoint CP-B) → tests, stubs, `vc-02-test-plan.md`, `verification/test-lock.json`
- ✅/[ ] **3. Implement** (`implement`, automatic validation by the green gate) → source code,
  `vc-03-implementation-notes.md`
- ✅/[ ] **4. Verify** (`verify`, one review round, automatic; human on escalation) → `verification/round-1/**`,
  `verification/findings.json`, `review-findings.md`
- ✅/[ ] **5. Report** (`report`, human checkpoint CP-C) → `vc-04-verification-report.md`

**Rules**:

- Each stage completes before the next begins, because every stage consumes the artifacts of the previous one.
- Stages 1, 2 and 5 end with a checkpoint. CP-A and CP-B are recorded by recommendation and reviewed after the bolt
  ends; CP-C is the question of the bolt to the human (see "Single review round").
- Stages 3 and 4 use automatic validation criteria (permitted by `bolt-start` §8): the gate result decides whether
  the bolt advances. A spec-wrong conflict, a scope change or an abort returns control to the human at once.
- The review stays inside stage 4: `current_stage` remains `verify` while it runs, and the loop position is read from
  `verification/state.json`.

---

## Metadata

```yaml
bolt_type: tdd-verified-construction-bolt
name: TDD Verified Construction Bolt
description: Test-first construction with a red gate, a test lock, a green gate and one parallel review round at the end of the bolt
version: 1.0.0
suitable_for:
  - Units that produce source code (libraries, services, CLI commands, integrations)
  - Changes with security exposure or non-trivial edge cases
  - Domain logic where acceptance criteria can be expressed as tests
stages_count: 5
```

---

## Overview

This bolt type builds code test-first and verifies it before completion. Tests are written from the acceptance
criteria by a role that has not seen an implementation, shown to fail for the right reason, and locked. The
implementation is accepted by deterministic gates (build, lint, typecheck, tests, stability, changed-line coverage),
then reviewed once, at the end of the bolt, by the selected independent verifier roles in parallel (the roles the
developer selected at bolt planning; see "Verifier roles" in stage 4). Every finding is settled
at CP-C; a confirmed load-bearing finding that CP-C decides to fix becomes a failing test in the single fix pass before
it is fixed.

**Best For**:

- Every unit that produces source code; this is the project default for code-producing units
  (`default_bolt_type: tdd-verified-construction-bolt` in `unit-brief.md`)
- Code with external input, trust boundaries or persistence, where a security review adds value
- Behaviour that the stories describe precisely enough to be checked by tests

**Not For** (keep the upstream types):

- documentation-only work: `simple-construction-bolt`
- spike work and throwaway experiments: `spike-bolt`
- Changes with no testable behaviour (pure configuration or file moves)

**How the type is selected**:

1. `bolt.md` frontmatter `type: tdd-verified-construction-bolt` is the authoritative switch; `bolt-start` loads the
   type file named by `type`.
2. `unit-brief.md` frontmatter `default_bolt_type: tdd-verified-construction-bolt` makes `bolt-plan` assign this type
   to newly planned bolts of the unit.
3. A bolt can switch back to an upstream type by setting `type` in its `bolt.md` before it starts.

**Per-bolt overrides**: optional `verification:` frontmatter in `bolt.md` overrides the project configuration in
`memory-bank/verification.yaml` for that bolt only. The keys mirror the project file; `bolt-complete.cjs` keeps extra
frontmatter keys, so the override stays with the bolt record. Give a reason for each override in `vc-01-plan.md`.
`roles` and `roles_selected_by` are not an override but a mandatory selection: the developer chooses the verifier roles
of every bolt of this type at bolt planning (see "Verifier roles" in stage 4).

```yaml
verification:
  profile: ts                     # profile name from memory-bank/verification.yaml
  roles: [security, functional]   # REQUIRED: roles selected by the developer
  roles_selected_by: <name>       # REQUIRED: the developer who selected them
  loop: { max_fix_passes: 1 }     # fix passes after a CP-C fix decision (shorthand: max_fix_passes at top level)
  checkpoints: { implement: human }  # ask a human after the green gate instead of advancing automatically
  thresholds: { changed_line_coverage: 0.9 }
  stub_files: [src/foo/types.ts]  # declared before `aidlc-gate init`
```

`bolt.md` has no review-mode key: every bolt gets one review round, at its end. A top-level `review` key in `bolt.md`
fails `aidlc-gate init` (and `aidlc-run start`) with a named error that tells to delete the key; the removed round
limits in `loop` fail with a named error that points to `loop.max_fix_passes`.

`verification.stub_files` must be declared in `bolt.md` before `aidlc-gate init --bolt <id>`, because `init` snapshots
the merged configuration; a later change needs a re-init. Declare `stub_files` while drafting `vc-01-plan.md`.

The overrides are merged at `aidlc-gate init --bolt <id>` and snapshotted in `verification/state.json`; later edits of
`bolt.md` do not change a running loop.

### Single review round

Every bolt of this type runs one review round, after the green gate, and `aidlc-gate` enforces it; there is no key to
configure it:

1. **Recommendation records**: CP-A, CP-B, gate resumes (`aidlc-gate resume` without options) and procedural
   conflicts (`conflict resolve --as test-wrong|implementation-wrong`) are decided by the recommendation of the worker
   and recorded with `--recommendation` instead of `--approved-by`, at every autonomy level and also under
   `AIDLC_ROLE=worker`. The record carries `approved_by: recommendation`, `decided_by: coordinator`, the level, the
   rule `single-review.recommendation` and the reason `review after bolt end`; no question is raised. The human
   reviews these decisions after the bolt ends, at CP-C.
2. **Immediate questions**: spec-wrong conflicts, scope changes and abort are raised to the human at once;
   `--recommendation` is refused for them, for CP-C, `finding accept`, `budget`, `fix-pass` and `lock --upstream`.
3. **One review round**: after round 1, `aidlc-gate decide` returns `done` with reason `single-round` whatever findings
   are open (an open conflict or a failed verifier role still escalates), and the bolt goes to stage 5.
   `aidlc-gate resume --fix`, the grant of another round and `aidlc-gate budget` are refused with a message that names
   the single review round and `aidlc-gate fix-pass`.
4. **Settlement at CP-C**: every finding is settled as `accepted` (advisory) or `deferred` with follow-up text, or, for
   a confirmed `high`/`critical` security finding or a load-bearing `ac-not-met` finding, CP-C may decide `fix`.
5. **Fix pass**: a CP-C `fix` decision runs
   `aidlc-gate fix-pass --bolt <id> --finding <f-id>[,<f-id>...] --approved-by <human>` (at most `loop.max_fix_passes`
   passes, default 1): repro tests, `aidlc-gate red --findings`, `aidlc-gate lock`, the implementation and
   `aidlc-gate green`. The green gate re-checks the selected findings only (FIXED when their repro tests pass) and
   returns the bolt to `reporting` in the same round; there is no new review round.
6. **Snapshot**: `aidlc-gate init` writes `loop.rule_version: 2` and `loop.max_fix_passes` into the snapshot in
   `verification/state.json`; only this marker selects the rule. A bolt whose snapshot has no `rule_version` was
   initialised before the single review round and finishes under the round limits of its snapshot.

---

## Principles

1. Tests are written first, from the acceptance criteria, by `aidlc-test-author`, because a test written after the
   code tends to describe what the code does instead of what the story requires.
2. Each planned test fails for an accepted reason before implementation (red gate), because a test that cannot fail
   proves nothing.
3. Locked tests are read-only for the implementer. This is enforced by `aidlc-hook pre-tool-use` and by the hash lock
   in `verification/test-lock.json`, which the green gate and `complete-check` recompute; the instructions explain
   the rule, the hook and the lock enforce it.
4. Deterministic gates decide pass or fail; verifier roles add what tests cannot express.
5. Verifiers run in parallel, in fresh contexts, read-only, and report everything with severity and confidence. A
   separate refutation pass filters the findings, because a reviewer that also filters tends to under-report.
6. Every confirmed load-bearing finding that CP-C decides to fix becomes a failing test before it is fixed, so the fix
   is proven by the same gates as the original work.
7. The review runs once, at the end of the bolt; it escalates to a human only on conflicts and verifier failures, and
   every finding is settled at CP-C.
8. Files under `verification/` (`state.json`, `findings.json`, `test-lock.json`, `conflicts.json`, `gates/**`) are
   written only by `aidlc-gate`; the hook denies other writes, because these files are the evidence the human relies
   on.

---

## Loop Phases

The loop phase is stored in `verification/state.json` and changed only by `aidlc-gate`, which validates the
preconditions of every transition. `aidlc-hook pre-tool-use` allows writes according to the phase:

| Phase | Entered by | Allowed writes |
|-------|------------|----------------|
| `planning` | `aidlc-gate init` | bolt directory documents |
| `test-authoring` | `aidlc-gate phase` after CP-A, or a CP-B reject | test globs, declared stub files, bolt documents |
| `locking` | red gate pass | none except `aidlc-gate` |
| `implementing` | `aidlc-gate checkpoint` (CP-B) or after an extension lock | production globs, `vc-03-implementation-notes.md` |
| `verifying` | green gate pass | verifier output files, by verifier roles |
| `triaging` | `aidlc-gate ingest` | verdict files, by the refuter role |
| `deciding` | `aidlc-gate tally` | none |
| `extending-tests` | `aidlc-gate fix-pass` (CP-C `fix`), or a conflict resolved `test-wrong` | test globs (additive check at lock), bolt documents |
| `awaiting-human` | escalation, conflict, pending checkpoint | none until `aidlc-gate resume` |
| `reporting` | decision `done`, or the green gate of the fix pass | bolt documents |
| `complete` | CP-C and `complete-check` pass | none |
| `aborted` | `aidlc-gate abort` | none |

Every gate command accepts `--json` and prints a result object with `exit_code`, `reasons` and `next`. Follow `next`
when it is present, because it already accounts for the current phase. Exit codes: 0 pass, 2 usage or invalid
transition, 3 gate condition not met (`decide`: `fix`), 4 tamper, 5 configuration, 6 escalate, 7 invalid role output.

---

## Test Run Serialization

Test runs of parallel bolts are serialized by the scheduler of `aidlc-run`, not by ad-hoc wait loops: the lock
`withTestRunLock` (`src/run/scheduler/test-lock.ts`) holds a slot in `<git-common-dir>/aidlc/test-run.lock` (further
slots `test-run.lock-<n>`) for the duration of a test run, shared by all worktrees of the repository. The number of
slots is `tests.max_parallel_runs` and the vitest worker count is `tests.max_workers` in `memory-bank/execution.yaml`
(defaults 1 and 2). A run that finds no free slot waits and reports that it waited; a lock whose holder is gone is
taken over. Do not write `pgrep` loops or private lock files around test commands.

---

## Role Models

Each role runs on the model and effort resolved for its stage key, not on a fixed value: `verify.test-author`,
`verify.implementer`, `verify.security-verifier`, `verify.functional-verifier`, `verify.edge-case-auditor`,
`verify.finding-refuter`. Stages 1 and 5 run in the session that executes the bolt, on the model resolved for
`construction.tdd.plan` and `construction.tdd.report`.

1 - **Resolve before each spawn**: run `aidlc-models resolve --stage verify.<role> --bolt <id> --json`. It returns the
    entry of the frozen assignment (`memory-bank/bolts/<id>/models/assignment.json`, written by `aidlc-models freeze`
    at bolt start), so the role keeps its model for the whole bolt.
2 - **Spawn with the result**: pass `model` = `model` and, when `client_effort` is not null, `effort` =
    `client_effort` in the subagent call of `aidlc-<role>`. `aidlc-hook pre-tool-use` checks every `aidlc-*` spawn
    while a bolt is active: it fills a missing `model`/`effort` and denies a different one with the expected value,
    so a role cannot silently run on another model.
3 - **Executor**: roles spawn as subagents of the bolt executor, the session that runs the bolt: the coordinator for
    backend `session`, the Orca worker for `orca` (an Orca worker cannot start Orca workers). Under backend `subagent`
    the bolt subagent worker does not spawn nested subagents: the coordinator spawns the roles (test author,
    implementer, verifiers, refuters) at the stage boundaries, in the bolt worktree, with the same role models, and the
    worker waits for their outputs; a bolt that needs the full worker profile runs on `orca`. The gates, the subagent
    stop hook and the expected outputs follow these subagents. The backend of the
    bolt itself is chosen once by `aidlc-run start <bolt-id>` (`bolt-start` step 7); the personal setting `executor`
    of `memory-bank/model-selection.local.yaml` is the personal backend override of `aidlc-run start`, not a role
    executor.
4 - **Fallback**: before model discovery the roles resolve to the `model:` of their definition frontmatter
    (`.claude/agents/aidlc-<role>.md`, provenance `definition`), which equals the catalogue assignment at complexity
    `medium` after a discovery that maps `deep` and `standard` to the same models. A resolution error stops the
    spawn: show the message and return control to a human; do not spawn the role without a model.
5 - **Run records**: `aidlc-hook subagent-stop` appends the run record of every finished `aidlc-*` subagent
    (`memory-bank/bolts/<id>/model-runs.jsonl`, usage from the subagent transcript), so do not record subagent role
    runs again. The run of the whole bolt is recorded by `aidlc-run finish <bolt-id>`.

---

## Stages

### Stage 1: Plan

**Objective**: Turn the stories into a verifiable plan: numbered criteria, scope, planned traceability and loop
settings

**Executor**: orchestrator (the construction session); the plan document may be drafted on the executor of
`construction.tdd.plan` (`bolt-start` step 7), while the gate commands and CP-A stay in the session

**Activities**:

1 - **Initialise the loop**: draft the loop settings first (activity 7); when they differ from the project defaults,
    write them to the `verification.loop` override in `bolt.md`, because `aidlc-gate init` snapshots the merged
    configuration. Then run `aidlc-gate init --bolt <id>`. It creates `verification/` and `state.json` with phase
    `planning`, records `base_commit` = `HEAD` and snapshots the resolved configuration including bolt overrides and
    `loop.rule_version: 2` (the single review round). It refuses when the work tree has uncommitted changes in scope,
    because the diff reviewed later starts at `base_commit`.
2 - **Copy the criteria**: copy every acceptance criterion verbatim with the stable reference `<story-slug>#AC-<n>`
    and every story edge case as an additional criterion `<story-slug>#EC-<n>`. Verbatim copies matter because
    verifiers judge compliance against these exact words.
3 - **Define the scope**: `production_globs` and `test_globs` (profile defaults plus overrides), `stub_files` (the
    interfaces the tests compile against) and the public interfaces the bolt touches. The hook uses these globs to
    decide which writes each phase allows.
4 - **Plan traceability**: map each criterion to planned test names. Mark a criterion `manual` with a reason when it
    cannot be checked automatically; it becomes `needs_human_verification` and is shown at CP-C.
5 - **State properties**: rewrite criteria phrased as invariants as "For any ..., ... SHALL ..." properties, to be
    covered by property-based tests.
6 - **Security surface**: list entry points, trust boundaries and sinks the bolt touches. This is the starting point
    of the security verifier.
7 - **Loop settings (mandatory)**: write the section "Loop settings" in `vc-01-plan.md`: one review round after the
    green gate and `max_fix_passes` (project default 1) with a justification based on the size, risk and number of
    criteria of the bolt; state the default when it is kept. Record other optional overrides (profile, coverage
    thresholds) under "Loop Overrides" with a justification.
8 - **Load prior decisions**: read `memory-bank/standards/decision-index.md` if it exists and note decisions that
    constrain this bolt.

For a domain-heavy unit, include the relevant sections of
`.specsmd/aidlc/templates/construction/bolt-types/ddd-construction-bolt/ddd-01-domain-model-template.md` (entities,
aggregates, invariants, ubiquitous language) inside `vc-01-plan.md` under "Domain Model". This is optional; it helps
when the criteria refer to domain rules that the tests have to name.

**Artifact**: `vc-01-plan.md`
**Template**: `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt/vc-01-plan-template.md`
**Location**: Path defined by `schema.bolts` in `.specsmd/aidlc/memory-bank.yaml`
*(Default: `memory-bank/bolts/{bolt-id}/vc-01-plan.md`)*

**Constraints**:

- Only documents in the bolt directory are written in this stage; the hook allows nothing else in phase `planning`.
- Source and test files are read for context only, because tests are written in stage 2 by a separate role.

**Completion Criteria**:

- [ ] `aidlc-gate init` succeeded and `verification/state.json` exists
- [ ] Every acceptance criterion and edge case has a stable reference
- [ ] Scope globs and `stub_files` are defined
- [ ] Every criterion has planned tests or a `manual` reason
- [ ] Security surface and loop overrides are recorded
- [ ] Section "Loop settings" is present (`max_fix_passes`, justification)

**Checkpoint (CP-A, recommendation record)**: the plan is decided by the recommendation of the session that runs the
bolt and reviewed by the human after the bolt ends, at CP-C. Record it with
`aidlc-gate checkpoint --bolt <id> --name plan --recommendation` (reason `review after bolt end`, no question). When the
recommendation is "Need changes", record
`aidlc-gate checkpoint --bolt <id> --name plan --reject --reason <text> --recommendation`: the rejection is recorded in
the loop history (`checkpoint-rejected`), the phase stays `planning`, and the plan is revised. A human may still record
CP-A with `--approved-by <human>`. The loop settings come from the snapshot in `verification/state.json`, not from
`bolt.md`; a different `max_fix_passes` after `init` needs `aidlc-gate abort` and `init --reinit`.

---

### Stage 2: Test

**Objective**: Produce the acceptance oracle: tests that fail for the right reason, then lock them

**Executor**: `aidlc-test-author` plus `aidlc-gate red` and `aidlc-gate lock`

**Activities**:

1 - **Open test authoring**: run `aidlc-gate phase --bolt <id> --set test-authoring`.
2 - **Spawn the test author**: start `aidlc-test-author` with its role model (see "Role Models") and paths only
    (plan, stories, design artifacts, standards, existing test conventions). It writes tests and stubs and no
    implementation logic. Stubs return zero values or
    raise the sentinel error (`NotImplementedError` in TypeScript, `ErrNotImplemented` in Go), because the red gate
    accepts that sentinel as a valid failure. It writes `vc-02-test-plan.md` with the final traceability
    (criterion -> test ids), properties and untestable criteria in the single `yaml aidlc-traceability` block. Test
    ids have the form `<file>::<full test name>`.
3 - **Run the red gate**: `aidlc-gate red --bolt <id>` runs the planned tests and classifies each result. It passes
    when every planned test ran and failed with class `assertion` or `not-implemented`, every criterion maps to a test
    or is `manual`, and no planned test passes. Classes `passed`, `build`, `import`, `panic`, `timeout` and `missing`
    fail the gate.
4 - **Retry or escalate**: on failure give the red report to the test author and retry, up to
    `loop.max_red_attempts` (default 3); then run `aidlc-gate escalate --bolt <id> --reason <text>`.
5 - **Lock the tests**: `aidlc-gate lock --bolt <id>` writes epoch 1 of `verification/test-lock.json` (hash, test
    names, assertion count and skip markers per test file).

**Artifacts**: test files and stubs (as defined by the profile globs), `vc-02-test-plan.md`,
`verification/test-lock.json`, `verification/gates/red-<round>-<attempt>.json`
**Template**: `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt/vc-02-test-plan-template.md`
**Location**: `memory-bank/bolts/{bolt-id}/vc-02-test-plan.md`

**Constraints**:

- Production files outside `stub_files` are not written in this stage; `aidlc-hook pre-tool-use` denies them in phase
  `test-authoring`.
- Tests describe expected behaviour from the criteria, never the behaviour of existing code.
- The orchestrator does not edit tests itself, because CP-B approves the work of the test author as the oracle.

**Completion Criteria**:

- [ ] Red gate passed (exit 0) and its report is recorded
- [ ] Every criterion maps to at least one test or is `manual`
- [ ] Lock epoch 1 written

**Checkpoint (CP-B, recommendation record)**: check the test list, the red evidence per test (failure class and
message excerpt), the traceability and the manual criteria; approval accepts these tests as the acceptance oracle. The
decision is recorded by recommendation and shown to the human at CP-C:
`aidlc-gate checkpoint --bolt <id> --name tests --recommendation`, which sets phase `implementing` (a human may record it
with `--approved-by <human>`). On "Need changes" run
`aidlc-gate checkpoint --bolt <id> --name tests --reject --reason <text> --recommendation` in phase
`locking`: the phase becomes `test-authoring`, the unapproved `verification/test-lock.json` is moved to
`verification/gates/test-lock-rejected-<round>-<n>.json` (next free `<n>`; nothing is archived when `lock` has not
run yet), the lock epoch returns to 0, and the red run behind the rejected lock counts as a used attempt, so the next
`red` gets a new attempt number and `loop.max_red_attempts` includes it. The test author then corrects the tests, and
`red`, `lock` and CP-B run again.

---

### Stage 3: Implement

**Objective**: Make the locked tests pass with a general solution and record what changed

**Executor**: `aidlc-implementer` plus `aidlc-gate green`

**Activities**:

1 - **Spawn the implementer**: start `aidlc-implementer` with its role model (see "Role Models") and the plan, the
    test plan, the locked test paths (read-only), the stories, the standards and the last green report if any. It does not receive verifier
    definitions or rubrics, because optimising for the reviewer instead of the criteria is the failure this
    separation prevents.
2 - **Conflict channel**: when a test contradicts the stories or the design, the implementer runs
    `aidlc-gate conflict --bolt <id> --test <test-id> --ref <criterion> --reason <text>` and stops; the phase becomes
    `awaiting-human`. A procedural resolution is recorded by recommendation with
    `aidlc-gate conflict resolve --bolt <id> --conflict <c-id> --as test-wrong|implementation-wrong --recommendation`:
    `test-wrong` (back to `extending-tests` with amendment rights for the listed tests, recorded in the lock) or
    `implementation-wrong` (resume). `spec-wrong` (stop the bolt and route to inception or `bolt-replan`) is raised to
    the human at once and recorded with `--as spec-wrong --approved-by <human>`.
3 - **Run the green gate**: `aidlc-gate green --bolt <id>` checks the lock, runs build, typecheck, lint, the full test
    suite, stability re-runs, changed-line coverage and the optional mutation step, and records the reviewed tree.
    On failure give the report to the implementer and retry, up to `loop.max_green_attempts` (default 3) per round;
    then escalate; the gate resume after it is recorded with `aidlc-gate resume --bolt <id> --recommendation`. Tamper
    (exit 4) escalates immediately, because a changed locked test invalidates the oracle.
4 - **Write implementation notes**: `vc-03-implementation-notes.md` lists files changed, decisions and deviations,
    without code.

**Artifacts**: source code (as defined by `production_globs`), `vc-03-implementation-notes.md`,
`verification/gates/green-<round>-<attempt>.json`
**Template**: `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt/vc-03-implementation-notes-template.md`
**Location**: `memory-bank/bolts/{bolt-id}/vc-03-implementation-notes.md`

**Constraints**:

- Locked tests stay unchanged. `aidlc-hook pre-tool-use` denies writes to test globs in phase `implementing`, and the
  hash lock in `verification/test-lock.json` catches any change the hook cannot see.
- Test inputs are not special-cased in production code; tests verify correctness, they do not define the solution.
- A wrong test is reported through the conflict channel instead of being worked around.

**Completion Criteria**:

- [ ] Green gate passed (exit 0)
- [ ] `vc-03-implementation-notes.md` written
- [ ] No open conflict

**Automatic validation**: a green pass advances to stage 4 without a human checkpoint, unless
`checkpoints.implement: human` is set in `memory-bank/verification.yaml` or in the bolt `verification:` override; in
that case present the green report and wait for approval. Green failure after the retry budget, tamper or a conflict
returns control to a human.

---

### Stage 4: Verify

**Objective**: Review the bolt diff once, at the end of the bolt, with independent verifier roles and confirm the
findings for CP-C

**Executor**: `aidlc-security-verifier`, `aidlc-functional-verifier`, `aidlc-edge-case-auditor`,
`aidlc-finding-refuter` and the gates; the orchestrator passes paths and runs the gate commands

**Activities**: the single review round, `r` = 1 (a bolt whose snapshot has no `loop.rule_version` keeps the rounds
of its snapshot).

1 - **Spawn the verifiers in parallel**: with phase `verifying`, read the selected roles from
    `aidlc-gate status --bolt <id> --json` (`verifiers`; snapshotted at `init`) and spawn in one message the agent of each
    selected role (`security` - `aidlc-security-verifier`, `functional` - `aidlc-functional-verifier`, `edge-case` -
    `aidlc-edge-case-auditor`, a custom role - the `agent` of its entry in `verifiers` of
    `memory-bank/verification.yaml`), each with its role model (see "Role Models"; stage `verify.<id>` for a custom
    role), so they run in parallel, at most `verifiers_per_bolt` at a time, and do not see each other's output. Give each the bolt id, the round, `base_commit`, the reviewed tree id from the last green
    report, the paths of the stories, plan, test plan, standards and green report, and the output path
    `verification/round-<r>/<role>.json`. Optionally register each output with
    `aidlc-gate expect --bolt <id> --round <r> --role <role> --agent-id <id>`. Verifiers do not receive the
    implementer transcript; the functional verifier reads `vc-03-implementation-notes.md` only after its own tracing.
2 - **Handle verifier failures**: the subagent stop hook validates each output and asks a verifier once to repair a
    missing or invalid file. A verifier that fails twice is recorded as `failed` for the round. Re-run it once; a
    round with a failed verifier cannot produce `done`.
3 - **Ingest**: `aidlc-gate ingest --bolt <id> --round <r>` validates and normalises the reports, applies project
    exclusions, fingerprints and deduplicates findings and suppresses refuted fingerprints. Phase becomes
    `triaging`.
4 - **Triage**: `aidlc-gate triage-plan --bolt <id> --json` lists the findings that need a verdict and the lenses for
    each (one `independent` verdict by default; `reachability`, `impact` and `defenses` for security findings of
    severity `high` or `critical`). Spawn `aidlc-finding-refuter` (role model, see "Role Models") per finding and
    lens, in parallel up to
    `loop.max_parallel_refuters` (default 4); each writes `verification/round-<r>/triage/<finding-id>.<lens>.json`.
5 - **Tally**: `aidlc-gate tally --bolt <id> --round <r>` counts the votes in code (2 of 3 for lens panels, the
    single verdict otherwise), may only lower severity, and updates the ledger. Phase becomes `deciding`.
6 - **Decide**: `aidlc-gate decide --bolt <id>` returns `done` (reason `single-round`) or `escalate` by the termination
    table below; it never returns `fix`.
7 - **Review scope**: the round reviews the full bolt diff `base_commit..<current tree>`.

#### Load-bearing findings

`LB` is the set of OPEN findings introduced by the bolt that are load-bearing after the tally of the review round. A
finding is load-bearing when it is confirmed and one of: severity `critical` or `high` with confidence `>= 0.7`;
category `ac-not-met`; a quoted standards violation; a failing repro test. Only a confirmed `high`/`critical` security
finding or a load-bearing `ac-not-met` finding may be selected for the fix pass at CP-C.

#### Termination (`aidlc-gate decide`)

Evaluated in order; the first matching row wins:

| # | Condition | Decision | Reason code |
|---|-----------|----------|-------------|
| 1 | an open spec/test conflict | escalate | `conflict` |
| 2 | a verifier role `failed` in the review round | escalate | `verifier-failure` |
| 3 | otherwise, whatever findings are open | done | `single-round` |

Decision `done` sets phase `reporting` and the bolt moves to stage 5, where every finding is settled.

#### Escalation options

Escalation sets phase `awaiting-human`. Present the summary from `aidlc-gate decide --bolt <id> --json` (reason codes,
failed roles, conflicts) and offer:

1 - **Resume**: a procedural gate resume is recorded by recommendation with
    `aidlc-gate resume --bolt <id> --recommendation` (a human may use `--approved-by <human>`)
2 - **Resolve a conflict**: `aidlc-gate conflict resolve --bolt <id> --conflict <c-id> --as test-wrong|implementation-wrong --recommendation`;
    `--as spec-wrong` is a question to the human at once and is recorded with `--approved-by <human>`
3 - **Stop the bolt**: `aidlc-gate abort --bolt <id> --reason <text> --approved-by <human>` (a human decision at once);
    set the bolt `status: blocked` and route to `bolt-replan` or inception

The review round cannot be repeated: `aidlc-gate resume --fix`, the grant of another round and `aidlc-gate budget` are
refused with a message that names the single review round and `aidlc-gate fix-pass`. Decisions that need
`--approved-by` are refused by `aidlc-gate` itself under `AIDLC_ROLE=worker` (Orca workers and bolt workers launched by
`aidlc-run`) and for subagents (`agentId`); `aidlc-hook pre-tool-use` denies them in workers as defense in depth. A
worker raises such a decision as a question (`aidlc-run ask`), and the coordinator, or the developer, runs the command
in the bolt worktree after the answer. Recommendation records are allowed to workers.

#### Disposition policy

The recommendation presented at CP-C follows these rules:

1 - **Low edge-case findings**: a finding reported only by the `edge-case` role with severity `low` is never selected
    for `aidlc-gate fix-pass`. It is settled at CP-C as `accepted` (advisory) or `deferred` with follow-up text.
    Reason: over 47 bolts the edge-case role produced 53% of all findings, 62% of the fixed ones and 56% of the
    findings first seen in rounds 2 and later.
2 - **Not covered by rule 1**: a low edge-case finding that is also reported by `security` or `functional`, that is
    load-bearing (`ac-not-met`), that is a regression of an earlier fix, or whose fix touches several roles' scope is
    handled as a normal finding. An explicit developer request to fix a low finding overrides the policy.
3 - **Text-guard bypasses**: a `security` or `edge-case` finding that is a bypass of a text guard (the hook denylist
    over command lines) and needs deliberate obfuscation, while the tool-level enforcement exists or is planned
    (for example the refusal of `aidlc-gate` under `AIDLC_ROLE=worker`), is recommended as `accepted` as a documented
    limit, with the enforcement point in the rationale. Without an enforcement point the finding is a normal finding
    (`memory-bank/standards/coding-standards.md`, "Security and Enforcement").
4 - **Gate code**: this is a policy of the recommendation, not gate code; `blocking.severities` already keeps low
    findings from blocking `decide`.

**Verifier roles**: the roles of a bolt are `verification.roles` of `bolt.md`, chosen by the developer. The planner asks
one multi-select question per bolt of this type at every autonomy level, with the registered roles of
`memory-bank/verification.yaml`; the roles of `required_roles` are mandatory and `default_roles` is only the suggested
selection. The answer is recorded with `verification.roles_selected_by` in `bolt.md`; the coordinator, an agent and a
worker never fill either key. `aidlc-gate init` refuses a selection that is missing, empty, lists an unregistered role
or omits a role of `required_roles`, and a `roles_selected_by` that is empty or one of `coordinator`, `agent`, `worker`,
`auto`, `default` (case-insensitive, trimmed); there is no fallback to `default_roles`. The accepted selection is
snapshotted in `verification/state.json` with `roles_selected_by`, and `aidlc-gate status` prints the selector next to
the verifier list; a later change of `bolt.md` or the project config does not change a running loop.
Custom roles are registered in `verifiers` of `memory-bank/verification.yaml` as `{ id, agent, description }`;
`aidlc-gate verifier check --id <id>` checks the entry, the agent definition and the model stage. A bolt of this type
added to the plan or split off during construction gets the same question before `aidlc-run start`.

**Artifacts**: `verification/round-<r>/<role>.json` (one per selected role; built-ins `security`, `functional`, `edge-case`),
`verification/round-<r>/triage/<finding-id>.<lens>.json`, `verification/findings.json`, `review-findings.md`
(rendered by `aidlc-gate render`; no template, because the gate writes these files)
**Location**: `memory-bank/bolts/{bolt-id}/`

**Constraints**:

- Verifier and refuter roles are read-only except for their own output file; the hook enforces this.
- The orchestrator passes paths, not file contents, and does not summarise one verifier's output to another.
- Triage, votes and the decision come from `aidlc-gate`; the orchestrator does not overrule them, it escalates.

**Completion Criteria**:

- [ ] `aidlc-gate decide` returned `done`, or the escalation was resolved and `decide` then returned `done`
- [ ] The review round has outputs from every selected verifier role or a recorded failure

**Automatic validation**: the review advances on gate results only; `done` moves to stage 5 without a checkpoint.
`escalate` stops it at the escalation options above.

---

### Stage 5: Report

**Objective**: Settle the remaining findings with the human, write the verification report and complete the bolt

**Executor**: orchestrator plus `aidlc-gate render`, `aidlc-gate report` and `aidlc-gate complete-check`; the
report may be drafted on the executor of `construction.tdd.report` (`bolt-start` step 7), while CP-C stays in the
session

**Activities**:

1 - **Settle every finding**: list every OPEN finding with a recommendation for CP-C, the only question of the bolt
    with the full summary (including the recommendation records of CP-A, CP-B, gate resumes and procedural conflicts):
    accept (`aidlc-gate finding accept --bolt <id> --finding <f-id> --kind accepted --rationale <text> --approved-by <human>`),
    defer (`--kind deferred --follow-up <text>`), or, only for a confirmed `high`/`critical` security finding or a
    load-bearing `ac-not-met` finding, fix now with the fix pass:
    `aidlc-gate fix-pass --bolt <id> --finding <f-id>[,<f-id>...] --approved-by <human>` (at most `loop.max_fix_passes`,
    default 1). The fix pass spawns `aidlc-test-author` (role model, see "Role Models") with the selected findings
    (claim, trigger, location, spec ref, repro sketch); it links the repro tests in the "Extensions" section of
    `vc-02-test-plan.md`; `aidlc-gate red --bolt <id> --findings` proves they fail for an accepted reason;
    `aidlc-gate lock --bolt <id>` writes the next epoch; the stage 3 procedure runs (`aidlc-implementer` with its role
    model, see "Role Models", and `aidlc-gate green --bolt <id>`). The green gate
    re-checks the selected findings only and returns the bolt to `reporting` in the same round; there is no new review
    round. Settle the remaining findings afterwards.
2 - **Render the ledger**: `aidlc-gate render --bolt <id>` writes `review-findings.md`; it is generated, so it is not
    edited by hand.
3 - **Write the report**: write `vc-04-verification-report.md` from `aidlc-gate report --bolt <id> --json`: rounds
    table, gate results, findings by status, test lock epochs and amendments, residual risks, manual criteria.
4 - **Complete**: after CP-C approval run `aidlc-gate checkpoint --bolt <id> --name report --approved-by <human>`, then
    `aidlc-gate complete-check --bolt <id>` (exit 0 required), then
    the absolute coordinator completion command from the brief. `bolt-complete.cjs` stays the final step and the only
    writer of story, unit and intent completion statuses; `aidlc-hook pre-tool-use` refuses it while `complete-check`
    fails.

**Artifact**: `vc-04-verification-report.md`
**Template**: `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt/vc-04-verification-report-template.md`
**Location**: `memory-bank/bolts/{bolt-id}/vc-04-verification-report.md`

**Constraints**:

- The report quotes gate output; it does not restate findings with different severities or statuses.
- Story files are not edited by hand; `bolt-complete.cjs` updates them.

**Completion Criteria**:

- [ ] No OPEN load-bearing finding and no OPEN finding that needs a decision
- [ ] Every finding is fixed in the fix pass, accepted or deferred by a human
- [ ] `review-findings.md` and `vc-04-verification-report.md` written
- [ ] `aidlc-gate complete-check` passed and `bolt-complete.cjs` ran

**Human checkpoint (CP-C)**: present the verification report and offer the options of its "CP-C Options" section
(approve, fix pass, accept, defer). CP-C is never recorded by recommendation. On approval run the completion commands of activity 4 in order and show the output
of `bolt-complete.cjs`. To reject the report itself run
`aidlc-gate checkpoint --bolt <id> --name report --reject --reason <text> --approved-by <human>`: the rejection is
recorded, the phase stays `reporting`, and the report is revised or the findings are settled with the commands above.

---

## State Tracking

`bolt.md` follows the upstream stage tracking; the `stages_completed[].name` values are `plan`, `test`, `implement`,
`verify` and `report`, and the first `current_stage` is `plan`.

```yaml
---
status: in-progress
current_stage: verify
stages_completed:
  - name: plan
    completed: 2026-10-05T10:00:00Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-05T11:00:00Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-05T12:00:00Z
    artifact: vc-03-implementation-notes.md
---
```

The verify stage records `artifact: review-findings.md`, the report stage `artifact: vc-04-verification-report.md`.
The loop position (phase, round, attempts, pending outputs) lives in `verification/state.json`, not in `bolt.md`,
because the gates and hooks read it on every call.

Runtime layout of a verified bolt:

```text
memory-bank/bolts/<bolt-id>/
  bolt.md
  vc-01-plan.md  vc-02-test-plan.md  vc-03-implementation-notes.md  vc-04-verification-report.md
  review-findings.md                     # rendered ledger, do not edit
  verification/
    state.json  findings.json  test-lock.json  conflicts.json
    gates/red-<round>-<attempt>.json  gates/green-<round>-<attempt>.json
    round-<r>/{security,functional,edge-case}.json
    round-<r>/triage/<finding-id>.<lens>.json
```

---

## Resuming a Bolt

When `bolt.md` shows `status: in-progress`, run `aidlc-gate status --bolt <id> --json` before anything else and
continue from the phase, round and attempt recorded in `verification/state.json`. The session-start hook prints the
same summary after a resume or a compaction. Use the `next` field of the status result as the next step, because the
state file, not the conversation history, is the source of truth for the loop.

---

## Bolt Context Loading

1. Before stage 1, read `memory-bank/standards/decision-index.md` (if it exists) and load the decisions whose
   "Read when" matches the bolt.
2. From stage 2 on, load the documents in `memory-bank/bolts/{bolt-id}/` (`bolt.md`, `vc-01-plan.md`, and later
   `vc-02-test-plan.md`, `vc-03-implementation-notes.md`, `review-findings.md`).
3. Pass roles the paths of these documents rather than their contents, so each role reads only what its definition
   asks for.

---

## Configuration

Project settings live in `memory-bank/verification.yaml` (schema `aidlc-verification/v1`): profiles with globs,
commands and report formats; thresholds (`changed_line_coverage` 0.8, `changed_branch_coverage` 0.75,
`stability_runs` 3); `mutation.mode` (`advisory` by default); loop settings (one review round per bolt,
`max_fix_passes` 1, `max_red_attempts` 3, `max_green_attempts` 3, `max_fix_attempts` 2, `max_parallel_refuters` 4,
refuter votes 1 or 3 for high security findings); `blocking` thresholds; `checkpoints.implement` (`auto` by default); exclusions applied by
ingest. Bolt overrides come from the `verification:` frontmatter described in the Overview.

---

## Known Limitations

- The upstream CLI dashboard maps bolt types to stages with a fixed table and shows `simple-construction-bolt` stages
  for this type. The IDE extension parses `### Stage N: Name` headings and shows the five stages correctly.
- Upstream lists of available bolt types (`bolt-plan`, `construction-agent`) name only the built-in types; selection
  of this type is data-only, through `type` in `bolt.md` or `default_bolt_type` in `unit-brief.md`.
- Bash write guarding in the hook is best effort; the hash lock in `verification/test-lock.json` is the backstop.

---

## Usage by Construction Agent

1. Load the bolt instance from the path defined by `schema.bolts` and read its `type`.
2. Load this definition completely, then the unit brief and the agent context.
3. For an `in-progress` bolt, follow "Resuming a Bolt" first.
4. Execute the current stage as written above, using the templates for the stage artifacts.
5. At a human checkpoint, present the summary and wait for the answer; at an automatic validation, advance only on
   the gate result.
6. After each stage, append it to `stages_completed` and set `current_stage` to the next stage.
7. In stage 5, run `aidlc-gate complete-check` and then `bolt-complete.cjs` as the last two commands.

The construction agent stays bolt-type agnostic: the stages, gates and checkpoints come from this file.
