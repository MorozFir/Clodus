---
id: deferred-findings-git-cli
unit: git-cli
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-11T12:00:00.000Z
assigned_bolt: git-cli-hardening-87d7fac1
implemented: true
---

# Story: deferred-findings-git-cli

## User Story

**As a** developer
**I want** the findings deferred by the git-cli bolts fixed before the intent is finished
**So that** `intent finish` and `publish` work on this intent and the CLI has no known correctness gaps

## Acceptance Criteria

- [ ] **Given** a prepared MR/PR file with frontmatter, **When** `aidlc-git publish --confirm` runs `pr_tool`, **Then** the MR/PR body passed to `gh` or `glab` contains the body text only, as a body file or a single argument without frontmatter (f-c4f23cce0114, f-028af5b85ef8)
- [ ] **Given** `commit.types` without `merge`, **When** `aidlc-git integrate` or `intent finish` renders its titles, **Then** generated `merge(...)` subjects and MR/PR titles are not refused by the type rule, and `config init` warns when `merge` is missing (f-e78902014b78, f-f66088d62c97)
- [ ] **Given** the tests of bolt git-cli-delivery-87d7fac1, **When** `aidlc-git intent finish git-workflow-87d7fac1` scans the diff, **Then** no attribution literal is reported, because the tests build such text at run time from neutral parts (f-c7849be211a8)
- [ ] **Given** each other finding listed in the technical notes, **When** the bolt completes, **Then** it is fixed with a test, or recorded as already fixed by an earlier bolt with evidence, or accepted with a rationale

## Requirements

- FR-8, FR-9, FR-10, FR-11, FR-12, FR-13, FR-15, FR-21

## Technical Notes

- Required (medium): f-c4f23cce0114, f-c7849be211a8, f-e78902014b78, f-f66088d62c97 (git-cli-delivery-87d7fac1).
- Delivery lows: f-028af5b85ef8, f-3ac343c88f2d, f-6a8f7535d056, f-6df4ac868282, f-876bbba18851, f-8bce6f37b1aa,
  f-8dff5da1938a, f-8f3f2499490e, f-ae35343dd310, f-de8fe9d442ff, f-fcfd468ec9be.
- Commits lows: f-002c01c38cf2, f-59a8d1a5b5e9, f-78bdd1d9c8a9, f-90f222fd3c26, f-9899c9e15a01, f-b9d29ae08e82,
  f-bc8547cf6577, f-c079ed54d236, f-d27e74b16eb6, f-da6e99d23d11, f-deb8946ee8e1 (git-cli-commits-87d7fac1).
- Worktrees lows: f-48679257e9a9 (git-cli-worktrees-87d7fac1).
- Findings deferred to earlier git-cli bolts (foundation, worktrees): verify they were fixed there; reopen only with
  evidence.
- Out of scope: Bash guard parsing hardening (src/hook, git-guards) and skill wiring.

## Dependencies

### Requires
- finish-intent-gate

### Enables
- git-workflow-guide
