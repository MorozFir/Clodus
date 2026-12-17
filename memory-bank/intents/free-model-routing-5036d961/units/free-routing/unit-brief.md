---
unit: free-routing
intent: free-model-routing-5036d961
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-12-15T08:21:39.000Z
updated: 2026-12-15T08:21:39.000Z
---

# Unit Brief: free-routing

## Purpose

Route low-complexity listed stages to `opencode`, never route excluded stages, fall back to the main client once on a limit or availability error and skip `opencode` during a cooldown.

## Scope

`free_routing` config block and validation, resolution step after the ordinary rule, local state file `memory-bank/model-selection.state.yaml` (git-ignored, atomic write), limit-error classifier over the worker end state and OpenCode JSON error events, one relaunch of the bolt worker on the main client in the same worktree, routing fields in `resolve --json`, free runs and fallbacks in run records and the usage report.

## Assigned Requirements

FR-2, FR-3, FR-4, FR-5, FR-6

## Stories

- routing-rule-config (Must)
- resolve-free-routing (Must)
- cooldown-state (Must)
- limit-error-fallback (Must)
- free-usage-report (Should)

## Dependencies

Requires unit `opencode-client`.
