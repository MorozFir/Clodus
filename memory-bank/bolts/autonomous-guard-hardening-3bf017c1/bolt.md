---
id: autonomous-guard-hardening-3bf017c1
unit: autonomous-guard
intent: autonomous-publish-3bf017c1
type: simple-construction-bolt
status: complete
stories:
  - expanded-push-mr-words-denied
  - autonomy-level-write-guard
created: 2026-12-15T20:35:44.000Z
started: 2026-12-15T21:22:25.000Z
completed: "2026-12-15T21:45:26Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-12-15T21:25:00.000Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-12-15T21:45:00.000Z
    artifact: implementation-walkthrough.md
  - name: test
    completed: 2026-12-15T21:45:30.000Z
    artifact: test-walkthrough.md
requires_bolts:
  - autonomous-guard-rules-3bf017c1
enables_bolts: []
owned_paths:
  - integrations/specsmd/src/hook/**
  - integrations/specsmd/src/autonomy/**
requires_units: []
blocks: true
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 2
  testing_scope: 2
models:
  complexity:
    level: high
    source: rubric
    score: 7
    risk:
      - security
    rationale: score 7 (2+1+2+2), risk security -> medium+1
    override_reason: null
  pin: null
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/autonomous-guard-hardening-3bf017c1
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-autonomous-guard-hardening-3bf017c1
  base_commit: f4b98ca1793bfc6a1893cac1427799e473ff3c8b
---

# Bolt: autonomous-guard-hardening-3bf017c1

## Objective

Close two security findings of bolt autonomous-guard-rules-3bf017c1 that the fix pass could not take (medium, not
load-bearing): push-mr commands with expanded words are denied (fail closed), and the autonomy level cannot be raised
by editing `requirements.md` or `memory-bank/autonomy.yaml`.

## Stories Included

- [ ] **expanded-push-mr-words-denied**
- [ ] **autonomy-level-write-guard**

## Expected Outputs

- Hook and `aidlc-run decide-allowed` deny unreadable push-mr lines; parity test extended.
- Hook write guard for the autonomy key and autonomy.yaml levels (Edit/Write/MultiEdit/NotebookEdit and Bash writes).
- Full suite: run green with `AIDLC_GATE_COMMAND_TIMEOUT_MS=2700000` in the coordinator environment.

## Dependencies

- Requires bolts: autonomous-guard-rules-3bf017c1 (same owned paths; starts after its integration)
- Enables bolts: none
