---
id: autonomy-check-on-activation
unit: methodology-docs
intent: parallelisation-followups-93c27685
status: complete
priority: must
created: 2026-10-30T16:00:00.000Z
assigned_bolt: methodology-docs-docs-sync-93c27685
implemented: true
---

# Story: autonomy-check-on-activation

## User Story

**As a** developer starting inception or construction on an intent whose `requirements.md` was written by hand
**I want** the agents to ask for the autonomy level when the intent has no `autonomy:` key
**So that** the level is chosen by the developer and not inherited silently from the project default

## Acceptance Criteria

- [ ] **Given** the activation of the inception agent or the construction agent, **When** `aidlc-run autonomy get --intent <intent-id>` reports the project level (the intent has no key of its own), **Then** the agent asks for `supervised`, `assisted` or `autonomous` before any artifact or bolt work and records the answer with `aidlc-run autonomy set --intent`
- [ ] **Given** the change of `.specsmd/aidlc/agents/inception-agent.md` and `construction-agent.md` (and their `.claude/` forms), **When** it is made, **Then** it is carried by a patch of `third_party/specsmd/patches/` registered in `UPSTREAM.yaml` and `aidlc-sync verify` reports no drift
- [ ] **Given** `docs/en` and `docs/ru`, **When** autonomy is described, **Then** both state where the level is asked (intent creation, inception activation, construction activation)

## Technical Notes

- Observed in `parallelisation-followups-93c27685`: the level was asked only by `intent-create` step 0a, so an intent created by hand ran inception at the project default `assisted` without a question.

## Dependencies

### Requires
- none

### Enables
- none
