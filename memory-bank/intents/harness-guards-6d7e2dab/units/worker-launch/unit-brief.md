---
unit: worker-launch
intent: harness-guards-6d7e2dab
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-11-06T17:06:29.000Z
updated: 2026-11-06T17:06:29.000Z
---

# Unit Brief: worker-launch

## Purpose

`aidlc-run start` delivers a working Orca worker: ready agent, readable messages, installed dependencies.

## Scope

### In Scope
- readiness wait in the launch
- permission profile rules for `orca orchestration` and plain commands
- `npm ci` in an isolated bolt worktree

### Out of Scope
- the subagent backend
- changes of Orca itself

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-17 | Reliable start of an Orca worker | Must |

## Enforcement

The profile stays deny by default: only the named commands are added.

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 4 |
| Must Have | 3 |
| Should Have | 1 |
| Could Have | 0 |

### Stories
- [ ] **worker-launch-waits-ready**: the task sent only to a ready agent - Must - Planned
- [ ] **worker-reads-orca-messages**: `orca orchestration` allowed in the form Orca prints - Must - Planned
- [ ] **worker-worktree-dependencies**: dependencies installed in my worktree - Must - Planned
- [ ] **worker-profile-basics**: the plain commands the bolt type needs - Should - Planned
