---
id: guard-high-findings-fix
unit: human-interface
intent: parallelisation-followups-93c27685
status: complete
priority: must
created: 2026-11-03T08:00:00.000Z
assigned_bolt: human-interface-guard-high-fixes-93c27685
implemented: true
---

# Story: guard-high-findings-fix

## User Story

**As a** maintainer of the worker command guard and the question path
**I want** the two high findings left open by `human-interface-guards-93c27685` closed
**So that** a worker can neither hide a write behind a `sed` label nor make a question land in a tree it can write

## Acceptance Criteria

- [ ] **Given** a `sed` script whose `b`, `t`, `T` or `:` label is followed by `}` and a text command (`a`, `i`, `c`) and then `;` with a `w`, `W`, `e` or `s///w` command, **When** the worker read rule checks it, **Then** the script is a problem under every reading of where the label ends; scripts that only print stay allowed (f-b2cca47e5002)
- [ ] **Given** a worker in a bolt worktree whose trusted topic root cannot be resolved (`fail-closed`), **When** `aidlc-run ask` or an answer command resolves the coordinator root, **Then** it fails with the reason and never uses the bolt worktree as the coordinator root (f-4964e6c868b2)
- [ ] **Given** a worker in a bolt worktree whose topic is trusted, **When** the coordinator root is resolved, **Then** it is the topic worktree, unchanged

## Technical Notes

- f-b2cca47e5002: `labelEnd` in `integrations/specsmd/src/hook/worker-read-forms.ts` ends a label at `}`; GNU sed ends it at a blank or `;`, so `b}a;w f` hides the write. Check both readings.
- f-4964e6c868b2: `resolveCoordinatorRoot` in `integrations/specsmd/src/run/questions/worktrees.ts` returns `root` when `resolveTrustedLevel` is not `trusted`.
- Findings are recorded in `memory-bank/bolts/human-interface-guards-93c27685/review-findings.md`.

## Dependencies

### Requires
- none

### Enables
- none
