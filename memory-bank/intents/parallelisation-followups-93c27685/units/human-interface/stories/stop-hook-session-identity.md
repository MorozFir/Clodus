---
id: stop-hook-session-identity
unit: human-interface
intent: parallelisation-followups-93c27685
status: complete
priority: must
created: 2026-11-05T14:00:00.000Z
assigned_bolt: human-interface-stop-hook-session-identity-93c27685
implemented: true
---

# Story: stop-hook-session-identity

## User Story

**As a** coordinator running isolated bolts through workers
**I want** the stop hook to decide by the identity of the session, not by the cwd root
**So that** the coordinator is not told to run the gate commands of a worker phase in the layout that aidlc-git and aidlc-run write

## Acceptance Criteria

- [ ] **Given** a coordinator session (no worker marker `AIDLC_ROLE=worker`) in the topic worktree whose active bolt is isolated and in an automatic phase, with the state layout written by aidlc-git and aidlc-run, **When** the session stops, **Then** the stop is allowed and no state is mutated (f-00e50c4bdeaa, f-8d5551e77831)
- [ ] **Given** a worker session (`AIDLC_ROLE=worker`) in the bolt worktree, or a session that executes a sequential session bolt itself, in an automatic phase, **When** it stops, **Then** the stop is still blocked once per phase entry
- [ ] **Given** an unreadable bolt state or an isolation check that throws, **When** the session stops, **Then** one line goes to stderr and the stop behaviour is unchanged (f-3c1e3410e83b, f-940c15822eea); a recorded checkout whose `git.branch` lacks the `bolt/` prefix is not treated as isolated (f-98373506714c)

## Technical Notes

- `mainStop` in `integrations/specsmd/src/hook/session.ts`; the findings are in `memory-bank/bolts/human-interface-stop-hook-coordinator-93c27685/review-findings.md`. The earlier bolt compared `git.worktree` of bolt.md with the session root, which holds only if the coordinator root differs from the recorded worktree. Fixtures must use the layout aidlc-git writes. The earlier test file `stop-hook-coordinator.test.ts` may need an amendment under a test-wrong conflict.

## Dependencies

### Requires
- none

### Enables
- none
