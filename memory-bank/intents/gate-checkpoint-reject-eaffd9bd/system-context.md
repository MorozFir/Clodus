---
intent: gate-checkpoint-reject-eaffd9bd
phase: inception
status: context-defined
updated: 2026-10-09T12:42:17Z
---

# System Context: gate-checkpoint-reject-eaffd9bd

## Actors

| Actor | Type | Description |
|-------|------|-------------|
| Bolt owner | Human | Approves or rejects CP-A, CP-B, CP-C |
| Main session | System | Runs `aidlc-gate` commands after the human answer |
| Role runs | System | Denied human-only gate commands by the Bash guard |

## External Systems

| System | Purpose | Direction |
|--------|---------|-----------|
| File system | `verification/state.json`, `verification/test-lock.json`, `verification/gates/` | Both |

## Data Flows

- Inbound: command arguments (`--bolt`, `--name`, `--reject`, `--reason`, `--approved-by`), loop state, lock file.
- Outbound: updated state with a history entry, archived lock file, JSON result with `next`.
