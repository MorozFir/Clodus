---
stage: plan
bolt: verifier-registry-create-skill-5036d961
created: 2026-12-15T13:00:00Z
---

## Implementation Plan: verifier-registry

### Objective
Add the skill `aidlc-verifier-create` that creates a custom verifier, and bilingual documentation of the verifier registry, per-bolt selection, required roles and the skill (story verifier-create-skill, FR-9).

### Deliverables
- `.claude/skills/aidlc-verifier-create/SKILL.md` and `references/agent-template.md` (agent definition template).
- `docs/en/verification/registry.md` and `docs/ru/verification/registry.md` with identical content; link from `roles.md` and `configuration.md` in both languages.

### Dependencies
- verifier-registry-selection-5036d961: registry keys, `aidlc-gate verifier check`, `verify.<id>` model stage.
- `aidlc-verifier-protocol` skill: section structure and role skeleton.

### Technical Approach
The skill is an instruction document: it asks for id, focus, finding definition, evidence bar and tier; validates the id (kebab-case, not built-in or reserved, not registered, agent file absent); writes the agent definition from the template; appends the entry to `verifiers` in `memory-bank/verification.yaml` and optionally `stages.verify.<id>` to `memory-bank/model-selection.yaml`; runs `aidlc-gate verifier check --id <id>` and shows the result. Docs are static text, no runtime code.

### Acceptance Criteria
- [ ] AC-1: skill asks the five inputs and writes `.claude/agents/aidlc-<id>-verifier.md` with the protocol sections, `aidlc-findings/v1`, tools `Read, Grep, Glob, Bash, Write`.
- [ ] AC-2: skill adds the registry entry and optional model stage, runs `verifier check`, shows the result.
- [ ] AC-3: skill refuses invalid or colliding ids and never overwrites an agent definition.
- [ ] AC-4: en and ru docs describe registry keys, selection, required roles, the skill and an example; identical content.
