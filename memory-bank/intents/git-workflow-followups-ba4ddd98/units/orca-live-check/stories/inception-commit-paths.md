---
id: inception-commit-paths
unit: orca-live-check
intent: git-workflow-followups-ba4ddd98
status: complete
priority: must
created: 2026-10-11T13:40:00.000Z
assigned_bolt: orca-live-check-smoke-ba4ddd98
implemented: true
---

# Story: inception-commit-paths

## User Story

**As a** developer
**I want** `aidlc-git commit --stage inception` to include the planned bolts and the story index
**So that** inception artifacts are committed in one stage commit

## Acceptance Criteria

- [ ] **Given** an inception with new `memory-bank/bolts/<bolt-id>/bolt.md` files whose `intent` is the given intent and a changed `memory-bank/story-index.md`, **When** `aidlc-git commit --intent <id> --stage inception` runs, **Then** these files are part of the commit and no warning lists them
- [ ] **Given** a bolt directory of another intent changed in the work tree, **When** the inception commit runs, **Then** it is not committed and is listed in the warning

## Requirements

- FR-4 (deferred finding f-27b9620de452 of bolt git-skill-wiring-skills-87d7fac1, observed again on 2026-10-11)
