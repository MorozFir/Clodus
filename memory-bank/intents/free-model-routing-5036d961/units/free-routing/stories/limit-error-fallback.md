---
id: limit-error-fallback
unit: free-routing
intent: free-model-routing-5036d961
status: complete
priority: must
created: 2026-12-15T08:21:39.000Z
assigned_bolt: free-routing-fallback-5036d961
implemented: true
---

# Story: limit-error-fallback

Requirement: FR-4

## User Story

As a developer, I want a bolt started on a free model to continue on the main client when the free limit runs out, so that no work is lost and no manual action is needed.

## Acceptance Criteria

- [ ] **AC-1**: Given a worker on client `opencode` that ends with an error event of a limit class (HTTP 429, `rate`/`quota`/`limit` in type or message) or an availability class (`provider.no-route`, model unavailable, provider unreachable), when `aidlc-run` observes the end, then it records the attempt, blocks `opencode` (story cooldown-state) and starts the same bolt once on the main client resolved without routing, in the same worktree.
- [ ] **AC-2**: Given an error of another class (stage failure, test failure, a refused command), when observed, then no relaunch happens and the bolt keeps its ordinary failure handling.
- [ ] **AC-3**: Given the relaunched main-client worker also fails, when observed, then there is no further relaunch (at most one fallback per bolt run, no loop between clients).
- [ ] **AC-4**: The classifier is a pure function over the worker end state and its last output; class patterns are table-driven and covered by fixtures captured from `opencode run --format json` (`provider.no-route` observed).
- [ ] **AC-5**: The relaunch is started within 5 s of the observed end (excluding queueing) and its brief states that work in the worktree may be partially done.
- [ ] **AC-6**: `aidlc-run start` and `aidlc-models freeze` use the routing step (`resolveRouted`, added by
  `free-routing-resolve-5036d961`) instead of ordinary resolution, so that a routable bolt is launched with
  `--agent opencode --model <free id>` and without `--effort`; a non-routable bolt launches exactly as before.
