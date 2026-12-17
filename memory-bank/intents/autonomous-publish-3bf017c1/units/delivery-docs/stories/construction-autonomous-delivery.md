---
id: construction-autonomous-delivery
unit: delivery-docs
intent: autonomous-publish-3bf017c1
status: complete
priority: should
created: 2026-12-15T16:58:31.000Z
assigned_bolt: delivery-docs-guide-3bf017c1
implemented: true
---

# Story: construction-autonomous-delivery

Requirement: FR-7

## User Story

As the developer, I want the construction agent to finish delivery itself at level `autonomous`, so that a completed intent reaches the target branch without my step.

## Acceptance Criteria

- [ ] **AC-1**: The construction agent definition (vendored through `third_party/specsmd/patches`) states: after the last bolt and `aidlc-git intent finish`, at intent level `autonomous` run `aidlc-git publish --intent <id> --confirm`, then `aidlc-git pr merge --intent <id> --confirm`; on any failure stop and pass the report to the developer.
- [ ] **AC-2**: Below `autonomous` the agent prints both commands for the developer and runs neither.
- [ ] **AC-3**: The execution guide describes both branches.
