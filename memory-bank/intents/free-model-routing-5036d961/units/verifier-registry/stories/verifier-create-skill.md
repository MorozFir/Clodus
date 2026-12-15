---
id: verifier-create-skill
unit: verifier-registry
intent: free-model-routing-5036d961
status: complete
priority: must
created: 2026-12-15T08:29:27.000Z
assigned_bolt: verifier-registry-create-skill-5036d961
implemented: true
---

# Story: verifier-create-skill

Requirement: FR-9

## User Story

As a developer, I want a skill that creates a new verifier, so that I can add a review focus without writing the definition by hand.

## Acceptance Criteria

- [ ] **AC-1**: Skill `.claude/skills/aidlc-verifier-create/SKILL.md` asks id, focus, what counts as a finding, evidence bar and model tier, then writes `.claude/agents/aidlc-<id>-verifier.md` with the section structure of `aidlc-verifier-protocol`, output in `aidlc-findings/v1`, tools `Read, Grep, Glob, Bash, Write`.
- [ ] **AC-2**: The skill adds the entry to `verifiers` and optionally `stages.verify.<id>` to `model-selection.yaml`, then runs `aidlc-gate verifier check --id <id>` and shows the result.
- [ ] **AC-3**: The skill refuses an id that is not kebab-case or collides with a built-in or registered role, and never overwrites an existing agent definition.
- [ ] **AC-4**: `docs/en/verification/` and `docs/ru/verification/` describe the registry keys, per-bolt selection, required roles and the skill with an example; content identical in both languages.
