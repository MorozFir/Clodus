---
unit: autonomous-guard
intent: autonomous-publish-3bf017c1
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-12-15T16:57:58.000Z
updated: 2026-12-15T16:57:58.000Z
---

# Unit Brief: autonomous-guard

## Purpose

Decision side: the hook and the autonomy rules allow `aidlc-git publish --intent --confirm` and `aidlc-git pr merge --intent --confirm` only from the main session of an intent at level `autonomous` whose target is allowed.

## Scope

`integrations/specsmd/src/hook/git-rules.ts` (rule `human-only`), `src/autonomy/command-kind.ts`, `src/autonomy/rules.ts`, `src/autonomy/decisions.ts` as needed. Reads the intent `git:` block and `autonomy:` key and `memory-bank/git.yaml` through existing loaders.

## Assigned Requirements

FR-1, FR-4, FR-5

## Stories

- autonomous-publish-allowed (Must)
- autonomous-target-limit (Must)
- push-mr-decision-parity (Must)
- expanded-push-mr-words-denied (Must, bolt autonomous-guard-hardening-3bf017c1)
- autonomy-level-write-guard (Must, bolt autonomous-guard-hardening-3bf017c1)

## Dependencies

None for scheduling. The worker-role refusal of unit `publish-merge` is the tool-level enforcement point; both reach the topic branch before the MR/PR.

## Technical Constraints

- Text guard is defense in depth; the tool-level point is the worker-role refusal of unit `publish-merge` (story `worker-role-refusal`), integrated into the topic branch before delivery. The main session and the developer share one process identity, so the level check for the main session is enforced by the hook only (documented limit, unchanged from today) (coding standards, Security and Enforcement).
- Unreadable `--intent` (variable, substitution, several values) -> deny.
- Raising the autonomy level stays human-only; no change to that rule.
