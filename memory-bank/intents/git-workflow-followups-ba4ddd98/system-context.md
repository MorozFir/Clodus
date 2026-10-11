---
intent: git-workflow-followups-ba4ddd98
phase: inception
status: context-defined
updated: 2026-10-11T13:30:00Z
---

# System Context: git-workflow-followups-ba4ddd98

## Actors

| Actor | Type | Description |
|-------|------|-------------|
| Developer | Human | Runs git commands and AI-DLC sessions; installs hooks |
| Agent session | System | Runs Bash commands checked by the guard |
| aidlc-gate | System | Verification loop whose reports must keep their history |

## External Systems

| System | Purpose | Direction |
|--------|---------|-----------|
| git | Commands parsed by the guard and the hooks | Inbound |
| Orca runtime | Worktree create and remove | Outbound |
