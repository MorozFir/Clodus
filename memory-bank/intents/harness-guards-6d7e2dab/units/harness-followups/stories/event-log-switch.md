---
id: event-log-switch
unit: harness-followups
intent: harness-guards-6d7e2dab
status: complete
priority: must
created: 2026-12-14T20:30:00.000Z
assigned_bolt: harness-followups-event-log-switch-6d7e2dab
implemented: true
---

# Story: event-log-switch

## User Story

As a developer, I want to switch off the per-action audit logs of the aidlc tools, so that runs do not write and commit a record of every step.

## Acceptance Criteria

- [ ] **AC-1**: Given `memory-bank/execution.yaml` with a new setting (for example `audit_log: off`), when aidlc-run, aidlc-gate, aidlc-git, aidlc-models and aidlc-hook act, then they append nothing to `memory-bank/intents/*/events.jsonl` and `memory-bank/bolts/*/model-runs.jsonl` and make no commit whose only content is such a record. The default stays `on` with the current behavior.
- [ ] **AC-2**: Given `audit_log: off`, when a command reads those logs to decide (pending questions, coordinator decisions, metrics, staleness), then it keeps working from the state it still needs (for example open questions) or reports that the data is not recorded; no command fails because a log is missing.
- [ ] **AC-3**: The repository sets `audit_log: off`; the setting is documented in docs/en and docs/ru with identical content.
