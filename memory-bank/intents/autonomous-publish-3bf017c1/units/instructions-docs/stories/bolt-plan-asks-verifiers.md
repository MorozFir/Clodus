---
id: bolt-plan-asks-verifiers
unit: instructions-docs
intent: autonomous-publish-3bf017c1
status: complete
priority: must
created: 2026-12-16T09:00:00.000Z
assigned_bolt: instructions-docs-guide-3bf017c1
implemented: true
---

# Story: bolt-plan-asks-verifiers

Requirement: FR-10

## User Story

As the developer, I want the agent to ask me which verifiers each tdd-verified bolt uses before it runs, so that the
review of my code is the one I chose.

## Acceptance Criteria

- [ ] **AC-1**: `bolt-plan.md` requires one multi-select question per `tdd-verified-construction-bolt` with the
  registered roles of `memory-bank/verification.yaml`. `required_roles` are marked mandatory and `default_roles` is
  the suggestion. The answer is written as `verification.roles` and `verification.roles_selected_by` in `bolt.md`.
- [ ] **AC-2**: the checklist of `bolt-plan.md` and the Checkpoint 3 summary of `review.md` list the selected roles and
  the selector per bolt.
- [ ] **AC-3**: `inception-agent.md`, `construction-agent.md` and the tdd-verified bolt type state that the question is
  asked at every autonomy level and that the coordinator never fills the keys itself. A tdd-verified bolt created
  during construction gets the question before `aidlc-run start`.
- [ ] **AC-4**: the change lives in a patch under `third_party/specsmd/patches/` recorded in `UPSTREAM.yaml`, and the
  patch applies cleanly to the pinned upstream.
