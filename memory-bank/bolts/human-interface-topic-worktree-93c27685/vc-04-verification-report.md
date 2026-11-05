---
stage: report
bolt: human-interface-topic-worktree-93c27685
created: 2026-11-05T09:00:00Z
---

# Verification report - human-interface-topic-worktree-93c27685

## Rounds

| Round | Roles | Decision | Reasons | Load-bearing open |
|-------|-------|----------|---------|-------------------|
| 1 | security: ok, functional: ok, edge-case: ok | done | single-round | 0 |

## Gate results

- red (round 0, attempt 1): exit 0, mode planned
- green (round 0, attempt 1): exit 0, reviewed tree 1b3032cd5728c77884c0ed2692b1a87d6ec7a39a, lock epoch 1, changed-line coverage 1

## Findings by status

Total 4, all OPEN at the time of writing: medium 2, low 2.

| Id | Severity | Kind | Title |
|----|----------|------|-------|
| f-0a9981c3d95d | medium | pre-existing, needs decision | Topic worktree reached through a symlink inside the bolt worktree escapes the guard (`worktrees.ts:121`) |
| f-c2713ef207d4 | medium | pre-existing | Gate decision log root accepts a trusted topic worktree inside the bolt worktree (`gate/loop/context.ts:712`) |
| f-74722878cfcb | low | open | Tests never observe the real-path normalization done in resolveCoordinatorRoot |
| f-a7a16588ad26 | low | open | AC-2 relation table omits a topic worktree that contains the bolt worktree |

## Test lock

Epoch 1, no amendments, no conflicts, no escalations.

## Residual risks

- f-0a9981c3d95d and f-c2713ef207d4 require a change in `integrations/specsmd/src/autonomy/trusted-root.ts` and `integrations/specsmd/src/gate/loop/context.ts`, outside `owned_paths` of this bolt.

## Manual criteria

none
