---
unit: bash-guard-hardening
intent: git-workflow-followups-ba4ddd98
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-10-11T13:30:00.000Z
updated: 2026-10-11T13:30:00.000Z
---

# Unit Brief: bash-guard-hardening

## Purpose

Bash guard parsing hardening and the umask-independent hook mode test

## Assigned Requirements

- FR-1
- FR-2

## Bolts

- bash-guard-hardening-parsing-ba4ddd98
- bash-guard-hardening-ambiguous-parens-ba4ddd98
- bash-guard-hardening-arith-substitution-ba4ddd98

## Story Summary

- **Total Stories**: 4

### Stories

- [ ] **guard-parsing-deferred-findings**: every deferred finding of the Bash guard and repository hooks closed or accepted with a test - Must - Planned
- [ ] **hook-mode-umask**: the hook file mode test passes with any checkout umask - Must - Planned
- [ ] **ambiguous-paren-fail-closed**: git commands hidden in ambiguous `((` constructs are denied - Must - Planned
- [ ] **arith-substitution-scan**: arithmetic text is scanned the way bash reads it - Must - Planned
