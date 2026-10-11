---
intent: git-workflow-followups-ba4ddd98
phase: inception
status: units-decomposed
updated: 2026-10-11T13:30:00Z
---

# git-workflow-followups-ba4ddd98 - Unit Decomposition

Three independent units, one bolt each, executed in parallel (no shared files: src/hook and githooks; src/gate;
src/git/worktree and its tests).

### Unit: bash-guard-hardening

**Description**: Bash guard parsing hardening and the umask-independent hook mode test

**Assigned Requirements**: FR-1, FR-2

**Bolt**: `bash-guard-hardening-parsing-ba4ddd98`

### Unit: gate-report-history

**Description**: Gate reports never overwritten; checkpoint reject follow-ups

**Assigned Requirements**: FR-3

**Bolt**: `gate-report-history-attempts-ba4ddd98`

### Unit: orca-live-check

**Description**: Live check of the Orca provider of aidlc-git

**Assigned Requirements**: FR-4 (with deferred finding f-27b9620de452)

**Bolt**: `orca-live-check-smoke-ba4ddd98`
