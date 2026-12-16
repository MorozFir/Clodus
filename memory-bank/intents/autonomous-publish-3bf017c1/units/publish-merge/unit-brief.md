---
unit: publish-merge
intent: autonomous-publish-3bf017c1
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-12-15T16:57:58.000Z
updated: 2026-12-15T16:57:58.000Z
---

# Unit Brief: publish-merge

## Purpose

Tool side of autonomous delivery: `aidlc-git pr merge`, CI gate, failure report, re-runnable `publish`, refusal of `publish --confirm` and `pr merge --confirm` under a worker role (tool-level enforcement point of FR-5).

## Scope

`integrations/specsmd/src/git/commands/pr.ts` (new subcommand `merge`), `git/commands/publish.ts`, `git/finish/publish-plan.ts`, `git/config/**` (keys `merge_request.require_ci`, `merge_request.ci_wait_ms`), `memory-bank/git.yaml` (`require_ci: false` for this project). Tests with a fake `pr_tool`; no network.

## Assigned Requirements

FR-2, FR-3, FR-6, FR-5 (tool-level part)

## Stories

- pr-merge-command (Must)
- pr-merge-ci-gate (Must)
- publish-merge-failure-report (Must)
- worker-role-refusal (Must)

## Dependencies

None.

## Technical Constraints

- The merge is pinned to the head SHA (`--match-head-commit`); `--admin`, `--auto`, `--squash`, `--rebase`, `--force` are never passed.
- Refusal under a worker role (`isWorkerRole`) happens before any read of the remote or write.
- Polling interval >= 10 s, bounded by `ci_wait_ms`; the clock and the sleeper are injectable for tests.
