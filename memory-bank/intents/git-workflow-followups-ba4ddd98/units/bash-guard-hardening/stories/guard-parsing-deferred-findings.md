---
id: guard-parsing-deferred-findings
unit: bash-guard-hardening
intent: git-workflow-followups-ba4ddd98
status: complete
priority: must
created: 2026-10-11T13:30:00.000Z
assigned_bolt: bash-guard-hardening-parsing-ba4ddd98
implemented: true
---

# Story: guard-parsing-deferred-findings

## User Story

**As a** developer
**I want** every deferred finding of the Bash guard and repository hooks closed or accepted with a test
**So that** the follow-ups of intent git-workflow-87d7fac1 are closed

## Acceptance Criteria

- [ ] **Given** each finding deferred with follow-up "Bash guard parsing hardening" in memory-bank/bolts/git-guards-bash-rules-87d7fac1/verification/findings.json and the deferred findings of git-guards-repo-hooks-87d7fac1, **When** the bolt completes, **Then** the finding has a passing repro test of the fix, or a test proving the repository hook rejects the same operation, or an accepted disposition with rationale
- [ ] **Given** a git command line whose subcommand, branch operand or message source cannot be resolved statically, **When** the guard checks it, **Then** it is denied with a git guard reason

## Requirements

- FR-1
