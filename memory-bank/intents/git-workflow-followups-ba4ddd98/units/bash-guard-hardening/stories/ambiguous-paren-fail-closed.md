---
id: ambiguous-paren-fail-closed
unit: bash-guard-hardening
intent: git-workflow-followups-ba4ddd98
status: complete
priority: must
created: 2026-10-12T10:00:00.000Z
assigned_bolt: bash-guard-hardening-ambiguous-parens-ba4ddd98
implemented: true
---

# Story: ambiguous-paren-fail-closed

## User Story

**As a** repository owner
**I want** the Bash guard to deny git commands hidden in ambiguous `((`, `${ }` or arithmetic constructs
**So that** the regression of bolt bash-guard-hardening-parsing-ba4ddd98 is closed and parser gaps fail closed

## Acceptance Criteria

- [ ] **Given** `((cd sub) && (git push --force origin main))` and `((git checkout dev) && git commit -m "x: y")`, **When** the guard checks the line, **Then** it is denied (rule of the hidden git command or rule `unresolvable`)
- [ ] **Given** a plain arithmetic command such as `(( i++ ))` or `x=$(( a + 1 ))` without git, **When** the guard checks it, **Then** it is allowed
- [ ] **Given** a `((` or `$((` construct whose text contains `git` or `gh` words and cannot be classified unambiguously, **When** the guard checks it, **Then** it is denied with rule `unresolvable`
- [ ] **Given** `#` at line start inside an unclosed multi-line `${ }` and a single quote inside arithmetic text (findings f-4eff5d88b52b, f-e8cb40b4329c, f-ff0eb924e952), **When** a git command follows in the same line set, **Then** the line is denied, not partially skipped

## Requirements

- FR-1 (follow-up deferred at the round 4 budget escalation of bolt bash-guard-hardening-parsing-ba4ddd98:
  f-7e1afdfb8c33, f-b34ad7680d87, f-4eff5d88b52b, f-ff0eb924e952, f-e8cb40b4329c)
