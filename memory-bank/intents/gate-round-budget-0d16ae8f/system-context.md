---
intent: gate-round-budget-0d16ae8f
phase: inception
status: context-defined
updated: 2026-10-11T13:29:00Z
---

# gate-round-budget-0d16ae8f - System Context

The change is internal to `aidlc-gate` (verify loop control). Actors: the bolt session (runs gate commands), the human
(approves budget changes and fix rounds through the session), the bash hook (keeps `budget` and
`resume --extra-round --fix` human-only). No external systems.
