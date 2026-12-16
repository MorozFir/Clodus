---
id: autonomy-level-write-guard
unit: autonomous-guard
intent: autonomous-publish-3bf017c1
status: complete
priority: must
created: 2026-12-15T20:35:44.000Z
assigned_bolt: autonomous-guard-hardening-3bf017c1
implemented: true
---

# Story: autonomy-level-write-guard

Requirement: NFR Security (gate anchored in a human decision)

## User Story

As the developer, I want only my terminal command to raise an autonomy level, so that the session cannot grant itself push and merge rights by editing a file.

## Acceptance Criteria

- [ ] **AC-1**: The hook denies an Edit, Write, MultiEdit or NotebookEdit call that adds or changes the `autonomy:` key of `memory-bank/intents/*/requirements.md` or changes `default_level` / levels in `memory-bank/autonomy.yaml` (finding f-b07504046c69 of bolt autonomous-guard-rules-3bf017c1); other edits of these files stay allowed.
- [ ] **AC-2**: The hook denies a Bash line that writes these files with a shell tool (redirection, `sed -i`, `tee`, `cp`, `mv`, `python`/`node` one-liners naming the path) unless the line is `aidlc-run autonomy set` without a raise; a raise stays denied as today.
- [ ] **AC-3**: A raise recorded with `! aidlc-run autonomy set ...` from the terminal keeps working (hooks do not run for `!` commands).
- [ ] **AC-4**: The documented limit stays: the main session and the developer share one process identity, so this is a hook-level guard; the denial text names `! aidlc-run autonomy set`.
