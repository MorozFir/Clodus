---
id: expanded-push-mr-words-denied
unit: autonomous-guard
intent: autonomous-publish-3bf017c1
status: complete
priority: must
created: 2026-12-15T20:35:44.000Z
assigned_bolt: autonomous-guard-hardening-3bf017c1
implemented: true
---

# Story: expanded-push-mr-words-denied

Requirement: FR-5, NFR Security (static reading)

## User Story

As the developer, I want the hook to deny a push or merge command whose action is known only at run time, so that a variable cannot hide a publish from the human-only rule.

## Acceptance Criteria

- [ ] **AC-1**: A `gh`, `glab` or `aidlc-git` invocation whose command path, subcommand, action or `--confirm` word is produced by an expansion (`$VAR`, `${VAR}`, command substitution, glob) is treated as an unreadable push-mr command and denied at every level and for every caller (finding f-9eea812d9dc2 of bolt autonomous-guard-rules-3bf017c1).
- [ ] **AC-2**: Examples denied: `M=merge; aidlc-git pr "$M" --intent <id> --confirm`, `aidlc-git publish --intent <id> "$C"`, `gh pr "$A" 12`, `glab mr $A`.
- [ ] **AC-3**: `aidlc-run decide-allowed` gives the same answer for these lines.
- [ ] **AC-4**: Literal lines keep their current decisions (existing tests unchanged).
