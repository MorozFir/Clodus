---
id: finding-refuter-agent
unit: verifier-agents
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verifier-agents-workers
implemented: true
---

# Story: finding-refuter-agent

## User Story

**As a** orchestrating construction session
**I want** an `aidlc-finding-refuter` role that judges one finding through one lens with cited evidence
**So that** false positives are filtered without dropping real defects

## Acceptance Criteria

- [ ] **Given** the definition, **When** its frontmatter is parsed, **Then** `name: aidlc-finding-refuter`, tools `Read, Grep, Glob, Bash, Write`, `model: opus`, `maxTurns: 25`, skills protocol + findings format
- [ ] **Given** the prompt, **When** it is reviewed against design 5.6, **Then** it defines lenses `independent|reachability|impact|defenses`, verdicts `confirm|refute|predates|unverified`, grounds enum, refutation requires cited code, comments are not mitigations, severity may only be lowered
- [ ] **Given** a fixture finding already guarded by validation, **When** the role is run with lens `defenses`, **Then** verdict `refute` with grounds `sanitizer-present` and the guard's `file:line`
- [ ] **Given** a fixture finding only decidable by execution, **When** the role is run, **Then** verdict `unverified`

## Technical Notes

- Own wording; ideas from proprietary sources are not copied (design 5.6, 5.8).

## Dependencies

### Requires
- findings-format-skill
- verifier-common-protocol

### Enables
- triage-vote-tally
- seeded-defect-corpus

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Finding evidence cites a wrong line | grounds `evidence-wrong`, refute only if the defect is absent at the symbol |
| Other verifiers' findings | never provided to the refuter |

## Out of Scope

- Fixing code
