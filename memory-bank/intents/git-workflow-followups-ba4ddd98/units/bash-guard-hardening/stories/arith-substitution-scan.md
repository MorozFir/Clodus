---
id: arith-substitution-scan
unit: bash-guard-hardening
intent: git-workflow-followups-ba4ddd98
status: complete
priority: must
created: 2026-10-12T12:00:00.000Z
assigned_bolt: bash-guard-hardening-arith-substitution-ba4ddd98
implemented: true
---

# Story: arith-substitution-scan

## User Story

**As a** repository owner
**I want** the Bash guard to read arithmetic text the way bash does, with every `$(` and backtick treated as a substitution
**So that** quote characters inside `((`/`$((` cannot hide a git command from the checked remainder

## Acceptance Criteria

- [ ] **Given** `((cd sub) && (echo "'" '$(' ; git push --force origin main; echo ')'))`, **When** the guard checks the line, **Then** it is denied
- [ ] **Given** arithmetic text with a double-quoted `'`, a single-quoted backslash, or a quoted backtick or `$(` followed by a git command, **When** the guard checks it, **Then** the git command is inspected or the line is denied with rule `unresolvable`; no quote-parity toggling decides what is skipped
- [ ] **Given** `((` text, **When** the parser decides between an arithmetic command and nested subshells, **Then** it follows bash: arithmetic only when the matching `))` closes adjacent; tests expecting the previous classification are updated with the reason
- [ ] **Given** a read-only role and a command inside adjacent-paren subshells such as `((git push))`, **When** the role allowlist checks it, **Then** the inner command is seen and checked (f-746d7d8e2d28)
- [ ] **Given** plain arithmetic such as `(( i++ ))`, `x=$(( a + 1 ))` and base-N constants like `16#gh`, **When** the guard checks them, **Then** they are allowed (f-99cc1d9fbf5f)
- [ ] **Given** a backslash followed by CR LF, **When** described in comments, **Then** it is not called a shell line continuation; the boolean field `ambiguous` is renamed with an is/has prefix (f-d7fbc8a4b06a, f-a270e124dbfe)

## Requirements

- FR-1 (follow-up deferred at the round 4 budget escalation of bolt bash-guard-hardening-ambiguous-parens-ba4ddd98:
  f-18531c1bcf20, f-8bce22027480, f-746d7d8e2d28, f-73c04846edef, f-99cc1d9fbf5f, f-a270e124dbfe, f-d7fbc8a4b06a)
