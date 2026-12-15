---
id: autonomous-guard-rules-3bf017c1
unit: autonomous-guard
intent: autonomous-publish-3bf017c1
type: tdd-verified-construction-bolt
status: complete
stories:
  - autonomous-publish-allowed
  - autonomous-target-limit
  - push-mr-decision-parity
created: 2026-12-15T16:59:39.000Z
started: 2026-12-15T17:05:00.000Z
completed: "2026-12-15T21:19:20Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-12-15T17:12:15.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-12-15T17:35:16.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-12-15T19:40:00.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-12-15T20:15:00.000Z
    artifact: review-findings.md
  - name: report
    completed: 2026-12-15T21:18:49.000Z
    artifact: vc-04-verification-report.md
requires_bolts: []
enables_bolts: []
owned_paths:
  - integrations/specsmd/src/hook/**
  - integrations/specsmd/src/autonomy/**
requires_units: []
blocks: false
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
      - public-interface
      - security
    rationale: score 7 (2+1+2+2), risk public-interface, security -> high
    override_reason: null
  pin: null
verification:
  stub_files:
    - integrations/specsmd/src/autonomy/publish-policy.ts
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/autonomous-guard-rules-3bf017c1
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-autonomous-guard-rules-3bf017c1
  base_commit: 821bc13906446fc454f090c90e0e96f2ec4cfc6f
---

# Bolt: autonomous-guard-rules-3bf017c1

## Objective

Hook rule `human-only` and decision kind `push-mr` delegate `aidlc-git publish --intent --confirm` and `aidlc-git pr merge --intent --confirm` to the main session of an `autonomous` intent with an allowed target; the worker-role refusal of `aidlc-git` (bolt `publish-merge-command-3bf017c1`) is the tool-level enforcement point.

## Stories Included

- [ ] **autonomous-publish-allowed**
- [ ] **autonomous-target-limit**
- [ ] **push-mr-decision-parity**

## Expected Outputs

- The text guard is defense in depth over the tool-level refusal of bolt `publish-merge-command-3bf017c1`, planned in the same wave and integrated into the topic branch before delivery.
- One shared predicate for the hook and `aidlc-run decide-allowed`; table-driven parity test.
- Existing `human-only` and autonomy tests stay unchanged.

## Dependencies

- Requires bolts: none (runs in parallel; both bolts reach the topic branch before the MR/PR)
- Enables bolts: none
