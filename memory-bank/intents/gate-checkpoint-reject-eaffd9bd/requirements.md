---
intent: gate-checkpoint-reject-eaffd9bd
phase: inception
status: inception-complete
created: 2026-10-09T12:38:28Z
updated: 2026-10-09T12:49:38Z
git:
  topic_branch: fix/gate-checkpoint-reject
  base_branch: dev
  topic_worktree: workspaces/Clodus/fix-gate-checkpoint-reject
  inception_branch: fix/gate-checkpoint-reject--inception--gate-checkpoint-reject-eaffd9bd
  operations_branch: null
---

# Requirements: gate-checkpoint-reject-eaffd9bd

## Intent Overview

**Type**: Bug fix (brown-field; `aidlc-gate` of intent `verification-agents`).

The bolt type `tdd-verified-construction-bolt` offers "Need changes" at the human checkpoints CP-A, CP-B and CP-C and
states for CP-B that "changes reopen test authoring". `aidlc-gate` has no command for it: `checkpoint` only records an
approval, and `phase --set test-authoring` from `locking` fails with `invalid transition locking -> test-authoring
(design 4.3)`. After the red gate and `lock`, the only remaining paths are approving the oracle (CP-B) or `abort`
followed by `init --reinit`, which moves `base_commit` past the tests. Locked tests cannot be changed before CP-B.

### Observed

Bolt `git-cli-foundation-87d7fac1` (intent `git-workflow-87d7fac1`), phase `locking`, lock epoch 1: the human asked
for changes to three tests at CP-B; `aidlc-gate phase --bolt git-cli-foundation-87d7fac1 --set test-authoring` exited 2
with the message above; `conflict` requires phase `implementing`.

### Expected

A human rejection at a checkpoint is a recorded gate command; at CP-B it returns the bolt to `test-authoring` with the
unapproved lock set aside, so the tests can be corrected, re-run through the red gate and locked again as epoch 1.

### Affected components

`integrations/specsmd/src/gate/loop/commands-lifecycle.ts` (`checkpoint`), `phases.ts` (transitions, next command),
`src/gate/tests/lock.ts` (lock file), `src/schema/loop-state.schema.json` (if the state changes),
`src/hook/bash-rules.ts` (human-only commands), `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md`
(overlay), `docs/en/verification/loop.md`, `docs/ru/verification/loop.md`.

## Decisions (developer, 2026-10-09)

| # | Decision |
|---|----------|
| D1 | Command form: `aidlc-gate checkpoint --bolt <id> --name plan\|tests\|report --reject --reason <text> --approved-by <human>` |
| D2 | CP-B reject only in phase `locking` before CP-B is recorded: phase becomes `test-authoring`; the unapproved `verification/test-lock.json` is archived under `verification/gates/`; the red attempt counter of the round continues |
| D3 | CP-A reject: phase stays `planning`; CP-C reject: phase stays `reporting` (the existing `resume --extra-round`, `finding accept` and defer commands remain the ways forward) |
| D4 | The rejection is recorded in the loop state history with checkpoint name, approver, reason and time |
| D5 | Delivery: topic `fix/gate-checkpoint-reject` from `dev`; after completion the fix branch is merged `--no-ff` into `feature/git-workflow` locally, and an MR/PR to `dev` is opened by the developer |

## Functional Requirements

### FR-1: Reject at CP-B
- **Description**: `checkpoint --name tests --reject --reason <text> --approved-by <human>` in phase `locking` with no
  recorded `tests` checkpoint moves the phase to `test-authoring`, moves `verification/test-lock.json` to
  `verification/gates/test-lock-rejected-<round>-<n>.json`, resets the lock epoch to 0 and clears `lock_pending`.
- **Acceptance Criteria**:
  - After the reject, `red` and `lock` succeed again and the new lock is epoch 1 containing the changed tests.
  - The red attempt counter of the round is not reset; `max_red_attempts` still applies across the reject.
  - In any other phase, or with CP-B already recorded, the command exits 2 naming the required phase and changes nothing.
  - `--reason` and `--approved-by` are required and non-blank.
- **Priority**: Must

### FR-2: Reject at CP-A and CP-C
- **Description**: `--reject` for `plan` (phase `planning`) and `report` (phase `reporting`) records the rejection
  and keeps the phase; the checkpoint stays unrecorded, so a later approval is possible.
- **Acceptance Criteria**: phase and checkpoints unchanged except the history entry; a later
  `checkpoint --name plan|report --approved-by` succeeds; wrong phase exits 2.
- **Priority**: Must

### FR-3: Recording and guidance
- **Description**: Every rejection appends a history entry (`checkpoint-rejected`, name, approver, reason, time);
  `status` and `next` reflect the new phase; `complete-check` and `report` keep working with rejected checkpoints in
  the history.
- **Acceptance Criteria**: the history entry is present and schema-valid; `next` after a CP-B reject is
  `aidlc-gate red --bolt <id>`; existing state files without rejections stay valid.
- **Priority**: Must

### FR-4: Human-only
- **Description**: `checkpoint --reject` is a human decision: the Bash guard denies it inside role runs like
  `checkpoint` approval.
- **Acceptance Criteria**: a role run calling `aidlc-gate checkpoint ... --reject` is denied; the main session is
  allowed.
- **Priority**: Must

### FR-5: Documentation
- **Description**: The bolt type definition (CP-A, CP-B, CP-C "Need changes" options name the reject command and its
  effect) and `docs/en/verification/loop.md` / `docs/ru/verification/loop.md` (transition table, phase diagram,
  checkpoint section) are updated with identical content.
- **Acceptance Criteria**: each "Need changes" option names `aidlc-gate checkpoint ... --reject`; the phase diagram
  shows `locking --> test-authoring: checkpoint --reject (CP-B)`; `aidlc-sync verify` passes (overlay file).
- **Priority**: Must

### FR-6: Configurable gate command timeout
- **Description**: The command steps of `red` and `green` (build, typecheck, lint, test, stability, coverage, mutation)
  run with a timeout from `timeouts.command_ms` in `memory-bank/verification.yaml`, overridable per bolt
  (`verification: { timeouts: { command_ms } }` in `bolt.md`) and by the environment variable
  `AIDLC_GATE_COMMAND_TIMEOUT_MS` (precedence: environment, bolt, project, built-in 120000). The value is an execution
  environment setting: it is read at every gate run and is not part of the configuration snapshot taken at `init`.
- **Acceptance Criteria**: a step longer than the configured timeout fails as timed out and a shorter one passes; the
  environment value wins; a running loop initialized before the key existed uses it on the next gate run; a value that is
  not a positive integer is a configuration error (exit 5) naming the key or variable; the project file sets 600000;
  `docs/en/verification/configuration.md` and `docs/ru/verification/configuration.md` describe the key.
- **Priority**: Must

### FR-7: Gate test commands collect only package tests
- **Description**: The `ts` profile runs `npx vitest run ...` from the repository root. Without a root vitest
  configuration vitest collects every `*.test.*` file of the repository, including fixtures and checks under
  `memory-bank/` (27 files that do not load), so the green gate fails at the test step. A root `vitest.config.ts`
  limits collection to the workspace package (`test.projects: ["integrations/specsmd"]`) and holds the coverage options
  of that package with repository-relative paths. The profile commands and loop snapshots stay unchanged, so running
  loops are fixed without re-initialization.
- **Acceptance Criteria**: `npx vitest run --reporter=json --outputFile=<f>` from the root reports only files under
  `integrations/specsmd/` and exits 0; the coverage command of the profile from the root exits 0 and its lcov `SF` paths
  start with `integrations/specsmd/src/`; `npm test -w integrations/specsmd` is unchanged.
- **Priority**: Must

## Non-Functional Requirements

- **Reliability**: the reject is atomic under the gate lock; a failure leaves state and lock file unchanged.
- **Compatibility**: no change of exit codes or of existing command behavior; state files of completed bolts stay valid.
- **Compliance**: `CLAUDE.md` (bilingual comments, bilingual docs, no agent mentions in visible artifacts).

## Scope Changes During Construction

| Date | Change | Reason | Impact |
|------|--------|--------|--------|
| 2026-10-09T13:37:47Z | FR-6 configurable gate command timeout | Green gate of `checkpoint-reject-gate-eaffd9bd` timed out twice: the full suite (2065 tests) takes 127 s under load, the step timeout is fixed at 120 s | New story `configurable-gate-command-timeout`, new bolt `checkpoint-reject-command-timeout-eaffd9bd` (simple-construction-bolt: its own green gate would hit the same limit) |
| 2026-10-09T20:02:08Z | FR-7 root vitest configuration | Third green attempt of `checkpoint-reject-gate-eaffd9bd` (with the 600000 ms timeout) failed at the test step: vitest run from the root collected 27 fixture and check files under `memory-bank/`; this also slowed the earlier attempts | New story `root-vitest-config`, new bolt `checkpoint-reject-vitest-root-eaffd9bd` (simple-construction-bolt) |

## Constraints

- Code unit uses `tdd-verified-construction-bolt`; the documentation bolt uses `simple-construction-bolt`.
- The bolt of this intent itself runs on the current `aidlc-gate` (no reject available during its own CP-B).

## Assumptions

| Assumption | Risk if Invalid | Mitigation |
|------------|-----------------|------------|
| Archiving the unapproved lock keeps every invariant of `complete-check` (it compares the final lock only) | Tamper false positive after reject | Covered by an end-to-end test reject → red → lock → CP-B → green |

## Open Questions

| Question | Owner | Due Date | Resolution |
|----------|-------|----------|------------|
| none | - | - | - |
