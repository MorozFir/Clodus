---
id: bash-guard-hardening-parsing-ba4ddd98
unit: bash-guard-hardening
intent: git-workflow-followups-ba4ddd98
type: tdd-verified-construction-bolt
status: planned
stories:
  - guard-parsing-deferred-findings
  - hook-mode-umask
created: 2026-10-11T13:30:00Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts: []
enables_bolts: []
requires_units: []
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 2
  max_dependencies: 1
  testing_scope: 2
executor: sonnet
owned_paths: []
---

# Bolt: bash-guard-hardening-parsing-ba4ddd98

## Overview

Bash guard parsing hardening and the umask-independent hook mode test. Owned paths are fixed in the plan (CP-A).

## Stories Included

- **guard-parsing-deferred-findings**: every deferred finding of the Bash guard and repository hooks closed or accepted with a test
- **hook-mode-umask**: the hook file mode test passes with any checkout umask
