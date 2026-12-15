---
stage: implement
bolt: verifier-registry-create-skill-5036d961
created: 2026-12-15T13:10:00Z
---

## Implementation Walkthrough: verifier-registry

### Summary

Added the skill `aidlc-verifier-create` that creates a custom verifier (agent definition, registry entry, optional model stage, readiness check) and bilingual documentation of the registry, per-bolt selection, required roles and the skill.

### Structure Overview

The skill is an instruction document with one reference template of the agent definition. The documentation is one new page per language, linked from the roles and configuration pages.

### Completed Work

- [x] `.claude/skills/aidlc-verifier-create/SKILL.md` - five inputs, refusal rules, registration steps, `aidlc-gate verifier check`.
- [x] `.claude/skills/aidlc-verifier-create/references/agent-template.md` - agent definition template with the sections of the verifier protocol.
- [x] `docs/en/verification/registry.md` - registry keys, selection, required roles, skill, example.
- [x] `docs/ru/verification/registry.md` - Russian mirror with identical content.
- [x] `docs/en/verification/roles.md`, `configuration.md`, `docs/ru/verification/roles.md`, `configuration.md` - link to the new page.

### Key Decisions

- **Agent name `aidlc-<id>-verifier`**: fixed by AC-1; the registry requires a unique agent name.
- **Never edit an existing definition**: AC-3; collision is refused before any write.

### Deviations from Plan

None.

### Dependencies Added

None.

### Developer Notes

No runtime code changed; the check command comes from the selection bolt.
