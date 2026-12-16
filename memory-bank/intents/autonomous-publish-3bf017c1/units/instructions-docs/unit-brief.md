---
unit: instructions-docs
intent: autonomous-publish-3bf017c1
phase: inception
status: complete
unit_type: documentation
default_bolt_type: simple-construction-bolt
created: 2026-12-16T09:00:00.000Z
updated: 2026-12-16T09:00:00.000Z
---

# Unit Brief: instructions-docs

## Purpose

Agent instructions and bilingual documentation for FR-10, plus documentation of the guard hardening of bolt
`autonomous-guard-hardening-3bf017c1` (FR-8).

## Scope

- `.specsmd/aidlc/skills/inception/bolt-plan.md`, `.specsmd/aidlc/skills/inception/review.md`,
  `.specsmd/aidlc/agents/inception-agent.md`, `.specsmd/aidlc/agents/construction-agent.md`,
  `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md`, through a patch in
  `third_party/specsmd/patches/` recorded in `third_party/specsmd/UPSTREAM.yaml`.
- `docs/en/**`, `docs/ru/**`, `README.md`, `README.ru.md` where affected.

## Assigned Requirements

FR-10 (instructions and docs), FR-8 (hardening rules)

## Stories

- bolt-plan-asks-verifiers (Must)
- verifier-selection-docs (Must)
- hardening-rules-docs (Must)

## Dependencies

None for scheduling; written from requirements and stories.

## Technical Constraints

- Documentation-only: `simple-construction-bolt`; checks are diff, consistency and links.
