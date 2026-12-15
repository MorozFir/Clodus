---
id: publish-merge-command-3bf017c1
unit: publish-merge
intent: autonomous-publish-3bf017c1
type: tdd-verified-construction-bolt
status: planned
stories:
  - pr-merge-command
  - pr-merge-ci-gate
  - publish-merge-failure-report
  - worker-role-refusal
created: 2026-12-15T16:59:39Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts: []
enables_bolts:
  - autonomous-guard-rules-3bf017c1
owned_paths:
  - integrations/specsmd/src/git/**
  - memory-bank/git.yaml
requires_units: []
blocks: false
review: end-of-bolt
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 3
  testing_scope: 2
models:
  complexity:
    level: high
    source: rubric
    score: 8
    risk:
      - public-interface
    rationale: score 8 (2+1+3+2), risk public-interface -> medium+1
    override_reason: null
  pin: null
---

# Bolt: publish-merge-command-3bf017c1

## Objective

New `aidlc-git pr merge --intent <id> [--confirm]` with preconditions pinned to the verified head SHA, CI gate from `merge_request.require_ci` / `ci_wait_ms`, stop-and-report on failure, re-runnable `publish` without a duplicate MR/PR, refusal of `publish --confirm` and `pr merge --confirm` under a worker role.

## Stories Included

- [ ] **pr-merge-command**
- [ ] **pr-merge-ci-gate**
- [ ] **publish-merge-failure-report**
- [ ] **worker-role-refusal**

## Expected Outputs

- `pr merge` subcommand next to `pr prepare`; `pr_tool` access through an injectable runner (fake `gh` in tests, no network).
- Config loader keys with defaults and validation; project `git.yaml` sets `require_ci: false`.
- Report format shared by `publish` and `pr merge`.

## Dependencies

- Requires bolts: none
- Enables bolts: autonomous-guard-rules-3bf017c1
