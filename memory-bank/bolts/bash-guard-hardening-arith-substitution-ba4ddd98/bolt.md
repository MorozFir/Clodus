---
id: bash-guard-hardening-arith-substitution-ba4ddd98
unit: bash-guard-hardening
intent: git-workflow-followups-ba4ddd98
type: tdd-verified-construction-bolt
status: planned
stories:
  - arith-substitution-scan
created: 2026-10-12T12:00:00Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts:
  - bash-guard-hardening-ambiguous-parens-ba4ddd98
enables_bolts: []
requires_units: []
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 2
  max_dependencies: 1
  testing_scope: 2
executor: sonnet
owned_paths:
  - integrations/specsmd/src/hook/shell.ts
  - integrations/specsmd/src/hook/shell*.test.ts
  - integrations/specsmd/src/hook/git-rules.ts
  - integrations/specsmd/src/hook/git-rules*.test.ts
  - integrations/specsmd/src/hook/bash-rules.ts
  - integrations/specsmd/src/hook/bash-rules*.test.ts
  - integrations/specsmd/src/hook/guard-*.test.ts
---

# Bolt: bash-guard-hardening-arith-substitution-ba4ddd98

## Overview

Bash-exact scanning of arithmetic text in the Bash guard shell parser: no quote-parity toggling, every `$(` and
backtick inside `((`/`$((` is a substitution, adjacent-close rule for `))`; read-only allowlist sees commands in
adjacent-paren subshells. Closes the findings deferred at the round 4 budget escalation of bolt bash-guard-hardening-ambiguous-parens-ba4ddd98.

## Stories Included

- **arith-substitution-scan**: arithmetic text is scanned the way bash reads it, quote characters cannot hide git commands
