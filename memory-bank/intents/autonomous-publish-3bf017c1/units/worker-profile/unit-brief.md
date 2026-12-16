---
unit: worker-profile
intent: autonomous-publish-3bf017c1
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-12-15T17:12:53.000Z
updated: 2026-12-15T17:12:53.000Z
---

# Unit Brief: worker-profile

## Purpose

Permission profile of bolt workers without `Write(...)` path rules that Claude Code reports as never matching.

## Scope

`integrations/specsmd/src/run/profile.ts` (`WRITE_TOOLS`, `writeRules`) and `profile.test.ts`.

## Assigned Requirements

FR-9

## Stories

- edit-only-path-rules (Should)

## Dependencies

None.

## Technical Constraints

- The bolt overrides the type to `simple-construction-bolt`: one constant and its tests, no new interface.
- Profiles of running bolts are not rewritten; the change applies to the next `aidlc-run start`.
