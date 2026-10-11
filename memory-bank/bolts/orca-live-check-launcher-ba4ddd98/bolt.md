---
id: orca-live-check-launcher-ba4ddd98
unit: orca-live-check
intent: git-workflow-followups-ba4ddd98
type: simple-construction-bolt
status: planned
stories:
  - bolt-complete-launcher
created: 2026-10-11T20:30:00Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts:
  - orca-live-check-smoke-ba4ddd98
enables_bolts: []
requires_units: []
blocks: false
complexity:
  avg_complexity: 1
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 1
executor: opus
owned_paths:
  - .specsmd/aidlc/scripts/bolt-complete.cjs
  - vendor/specsmd/patches/**
  - vendor/specsmd/UPSTREAM.yaml
---

# Bolt: orca-live-check-launcher-ba4ddd98

## Overview

Default executable of the git steps of `bolt-complete.cjs`: the launcher of the work tree root, then PATH. Type
`simple-construction-bolt`: a one-function change of a vendored script, checked by script runs.

## Stories Included

- **bolt-complete-launcher**: `bolt-complete.cjs` finds `aidlc-git` of this repository without PATH setup
