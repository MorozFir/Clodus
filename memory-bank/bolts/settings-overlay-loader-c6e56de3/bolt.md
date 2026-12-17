---
id: settings-overlay-loader-c6e56de3
unit: settings-overlay
intent: toolkit-installer-c6e56de3
type: tdd-verified-construction-bolt
status: complete
stories:
  - local-overlay-loader
  - key-classification
created: 2026-12-16T13:40:00.000Z
started: 2026-12-16T13:49:44.000Z
completed: "2026-12-16T18:09:49Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-12-16T14:36:00.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-12-16T15:10:00.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-12-16T16:50:22.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-12-16T18:09:11Z
    artifact: review-findings.md
  - name: report
    completed: 2026-12-16T18:09:18Z
    artifact: vc-04-verification-report.md
requires_bolts: []
enables_bolts:
  - doctor-checks-c6e56de3
  - first-run-setup-master-c6e56de3
  - installer-docs-guide-c6e56de3
owned_paths:
  - integrations/specsmd/src/shared/settings-overlay*
  - integrations/specsmd/src/git/config*
  - integrations/specsmd/src/git/config/**
  - integrations/specsmd/src/run/questions/notify.ts
  - integrations/specsmd/src/run/execution-config*
  - integrations/specsmd/src/autonomy/**
  - integrations/specsmd/test/**
requires_units: []
blocks: false
verification:
  roles:
    - security
    - functional
  roles_selected_by: Egor Morozov
  stub_files:
    - integrations/specsmd/src/shared/settings-overlay.ts
  timeouts:
    command_ms: 1800000
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/settings-overlay-loader-c6e56de3
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-settings-overlay-loader-c6e56de3
  base_commit: a0b474ffd3f52bff4f88f3a4007420596cbec420
---

# Bolt: settings-overlay-loader-c6e56de3

## Objective

One loader that applies `memory-bank/<name>.local.yaml` over `memory-bank/<name>.yaml` with a key classification.

## Stories

- local-overlay-loader
- key-classification
