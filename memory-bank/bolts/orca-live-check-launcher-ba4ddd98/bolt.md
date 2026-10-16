---
id: orca-live-check-launcher-ba4ddd98
unit: orca-live-check
intent: git-workflow-followups-ba4ddd98
type: simple-construction-bolt
status: complete
stories:
  - bolt-complete-launcher
created: 2026-10-11T20:30:00.000Z
started: 2026-10-11T21:00:00.000Z
completed: "2026-10-11T16:46:06Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-11T21:00:00.000Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-10-11T21:00:00.000Z
    artifact: implementation-walkthrough.md
  - name: test
    completed: 2026-10-11T21:00:00.000Z
    artifact: test-walkthrough.md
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
git:
  provider: orca
  branch: fix/git-workflow-followups--construction--orca-live-check-launcher--git-workflow-followups-ba4ddd98
  worktree: /home/morozfir/orca/workspaces/Clodus/fix-git-workflow-followups-construction-orca-live-check-launcher-git-workflow-followups-ba4ddd98
  base_commit: 4742dfaff423c0a3991c9a085e70f671cf5269d9
  integrated_commit: 712b419cbb6a5b5374f27b7093239cf07ab78fe2
---

# Bolt: orca-live-check-launcher-ba4ddd98

## Overview

Default executable of the git steps of `bolt-complete.cjs`: the launcher of the work tree root, then PATH. Type
`simple-construction-bolt`: a one-function change of a vendored script, checked by script runs.

## Stories Included

- **bolt-complete-launcher**: `bolt-complete.cjs` finds `aidlc-git` of this repository without PATH setup
