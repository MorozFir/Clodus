---
unit: delivery-docs
intent: autonomous-publish-3bf017c1
phase: inception
status: complete
unit_type: cli
default_bolt_type: simple-construction-bolt
created: 2026-12-15T16:57:58.000Z
updated: 2026-12-15T16:57:58.000Z
---

# Unit Brief: delivery-docs

## Purpose

Construction completion at level `autonomous` and bilingual documentation of autonomous publish and merge.

## Scope

`.specsmd/aidlc/agents/construction-agent.md` through `third_party/specsmd/patches/**`, `CLAUDE.md` section 3, comment of `memory-bank/autonomy.yaml`, `docs/{en,ru}/git/workflow.md`, `docs/{en,ru}/git/hooks.md`, `docs/{en,ru}/git/cli.md`, `docs/{en,ru}/execution/human-interface.md`, `docs/{en,ru}/guards.md`, README files if affected.

## Assigned Requirements

FR-7, FR-8

## Stories

- construction-autonomous-delivery (Should)
- autonomous-publish-docs (Must)

## Dependencies

None for scheduling; command names, keys and rules come from the requirements and stories.

## Technical Constraints

- Documentation and instruction-only: diff, consistency and link checks (CLAUDE.md section 8).
- en and ru trees carry identical content.
