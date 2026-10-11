---
id: bolt-complete-launcher
unit: orca-live-check
intent: git-workflow-followups-ba4ddd98
status: complete
priority: must
created: 2026-10-11T20:30:00.000Z
assigned_bolt: orca-live-check-launcher-ba4ddd98
implemented: true
---

# Story: bolt-complete-launcher

## User Story

**As a** developer
**I want** `bolt-complete.cjs` to find `aidlc-git` of this repository without PATH setup
**So that** the completion commit and the integration run when a bolt completes

## Acceptance Criteria

- [ ] **Given** no AIDLC_GIT_BIN and a repository with `integrations/specsmd/bin/aidlc-git`, **When** `bolt-complete.cjs` runs its git steps, **Then** it executes that launcher of the work tree root
- [ ] **Given** AIDLC_GIT_BIN set, **When** it runs, **Then** that executable is used
- [ ] **Given** neither AIDLC_GIT_BIN nor the launcher, **When** it runs, **Then** it falls back to `aidlc-git` on PATH

## Requirements

- FR-4 (observed on 2026-10-11: bolt gate-report-history-attempts-ba4ddd98 got ENOENT for `aidlc-git` on PATH)
