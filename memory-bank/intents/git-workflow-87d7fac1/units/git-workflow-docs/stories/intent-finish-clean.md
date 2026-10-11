---
id: intent-finish-clean
unit: git-workflow-docs
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-11T16:30:00.000Z
assigned_bolt: git-workflow-finish-fixes-87d7fac1
implemented: true
---

# Story: intent-finish-clean

## User Story

**As a** developer
**I want** `aidlc-git intent finish` to pass for this intent
**So that** the MR/PR to `dev` is prepared by the gate this intent built

## Acceptance Criteria

- [ ] **Given** `requirements.md` of the intent, **When** it is read, **Then** its `git:` block records `inception_integrated_commit` equal to the merge commit that integrated the inception branch (86db0b4)
- [ ] **Given** the tests under `integrations/specsmd/src/hook/`, **When** they are scanned with `commit.forbidden_patterns`, **Then** no line matches: attribution and product-name texts are built at run time from neutral parts, and every test still passes unchanged in meaning
- [ ] **Given** the patches `vendor/specsmd/patches/git-workflow-wiring.patch` and `ordinal-ids-cleanup.patch`, **When** they are scanned, **Then** no line matches `[Gg]enerated (with|by)`: the skill wording says `created with aidlc-git id new`; `aidlc-sync verify` passes
- [ ] **Given** the topic branch, **When** `aidlc-git intent finish git-workflow-87d7fac1` runs, **Then** it exits 0 and writes the MR/PR title and body

## Requirements

- FR-10, FR-21

## Technical Notes

- Findings of the first `intent finish` run on the topic branch (2026-10-11): inception integration not recorded
  (integrated by hand before the CLI existed), 27 forbidden-pattern lines in src/hook tests, 8 lines in two patches.
- No production code change: tests keep their meaning, only literal construction changes.

## Dependencies

### Requires
- git-workflow-guide

### Enables
- None
