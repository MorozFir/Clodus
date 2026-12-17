---
intent: gate-upstream-relock
phase: inception
status: complete
created: 2026-10-11T19:43:09Z
updated: 2026-10-11T19:43:09Z
git:
  schema: aidlc-git-state/v2
  topic_branch: null
  target_branch: dev
  topic_worktree: null
---

# Requirements: gate-upstream-relock

## Intent Overview

The test lock of `aidlc-gate` snapshots every file that matches `test_globs`. When the base branch is merged into the
work branch of a verified bolt, test files that the bolt did not write are added or changed by the merge, and the green
gate fails on its tamper step (`locked tests were changed outside the gate`). The gate has no way to accept such
changes: an extension is additive and applies after a red run of findings, and an amendment needs one conflict per test
file. Observed in bolt `model-config-schema` after merging `dev` (141 added and 8 modified test files).

## Business Goals

| Goal | Success Metric | Priority |
|------|----------------|----------|
| A verified bolt continues after its branch takes in the base branch | one human command re-locks the merged test files; green passes the tamper step | Must |
| No extra records | the re-lock writes only `test-lock.json` and the state event; no conflicts, findings or reports | Must |

## Functional Requirements

### FR-1: Upstream lock epoch
- **Description**: `aidlc-gate lock --bolt <id> --upstream <ref> --approved-by <name>` writes the next lock epoch with
  `kind: upstream`, `ref` as given, `commit` (the resolved commit of `<ref>`), `approved_by` and the sorted
  `files` it accepted. It runs when a lock exists and the phase is `awaiting-human` or `implementing`; it does not
  change the phase.
- **Acceptance Criteria**:
  - An added or modified test file whose content equals `<ref>:<path>`, and a removed test file that is absent from
    `<ref>`, are accepted and re-snapshotted.
  - A modified test file whose content differs from `<ref>:<path>` (a merge resolved by hand) is accepted only when the
    additive check of the previous epoch passes for it (names, assertion count, skip markers).
  - An added test file absent from `<ref>` or with other content, a removed file present in `<ref>`, and a modified
    file failing the additive check refuse the whole command with one message per file; nothing is written.
  - An unknown `<ref>`, a missing lock or another phase refuse with a message naming the cause.
- **Priority**: Must

### FR-2: Human-only command
- **Description**: The upstream form records a human approval, so the guard hook denies it to role runs as it denies
  `resume` and `conflict resolve`.
- **Acceptance Criteria**:
  - `aidlc-gate lock --bolt <id> --upstream <ref> --approved-by <name>` from a role run is denied; plain `lock` keeps its
    current treatment.
- **Priority**: Must

### FR-3: Lock schema and readers
- **Description**: `aidlc-test-lock/v1` accepts the entry kind `upstream` with `ref` and `commit`; tamper, additive
  checks and later epochs treat the re-snapshotted files as locked.
- **Acceptance Criteria**:
  - A lock with an `upstream` entry validates; green after the upstream epoch passes the tamper step for the merged
    files; a later extension compares against the upstream snapshot.
- **Priority**: Must

### FR-4: Documentation
- **Description**: `docs/{en,ru}/verification/loop.md` describe the procedure (merge base into the bolt branch, green
  fails on tamper, `lock --upstream`, `resume`, green) and the acceptance rules; the human-only command list names the
  new form.
- **Priority**: Must

## Non-Functional Requirements

- Existing `extension` and `amendment` behaviour and locks written before this change are unchanged.
- `<ref>` is read through `git` as an argument array with the configurable command timeout; no network access.
