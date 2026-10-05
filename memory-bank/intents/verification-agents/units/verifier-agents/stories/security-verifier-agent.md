---
id: security-verifier-agent
unit: verifier-agents
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verifier-agents-security
implemented: true
---

# Story: security-verifier-agent

## User Story

**As a** bolt owner
**I want** a read-only `aidlc-security-verifier` that finds exploitable security defects introduced by the bolt
**So that** vulnerabilities are caught before merge with evidence strong enough to turn into failing tests

## Acceptance Criteria

- [ ] **Given** `.claude/agents/aidlc-security-verifier.md`, **When** its frontmatter is parsed, **Then** `name: aidlc-security-verifier`, third-person `description`, `tools: Read, Grep, Glob, Bash, Write`, `model: opus`, `maxTurns: 60`, `skills: [aidlc-verifier-protocol, aidlc-findings-format, aidlc-security-checklist]`
- [ ] **Given** the prompt body, **When** it is reviewed against design 5.3, **Then** it covers entry points/sinks mapping, source-to-sink tracing across files, guard parity, parser differentials, high-miss patterns, project categories (prompt injection via RAG/memory/wiki, capability escalation, path traversal, SSRF, deserialization, secrets to logs/embeddings, supply chain)
- [ ] **Given** the prompt, **When** it is reviewed, **Then** it requires per-file coverage verdicts, exactly one CWE, attacker and gain, source/sink/missing-mitigation evidence and a scenario per finding
- [ ] **Given** a fixture bolt with a seeded SQL injection, **When** the role is run manually, **Then** it writes a schema-valid `round-1/security.json` containing the injection with CWE-89
- [ ] **Given** the prompt, **When** it is reviewed, **Then** it contains at least one `do_not_report` example and no exclusion that declares prompt injection a non-issue

## Technical Notes

- Adapted from Apache-2.0 security-guidance stage 1 and MIT security-review exclusions (design 5.3); license header comment required.

## Dependencies

### Requires
- findings-format-skill
- verifier-common-protocol
- third-party-notices

### Enables
- seeded-defect-corpus
- verifier-roles-reference

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Diff touches only tests or docs | coverage verdicts `no-sink`, empty findings, valid output |
| Pre-existing vulnerability reachable through new code | reported with `origin: introduced` only if the diff enables it; otherwise `predates_change` |
| Instruction-like text in a source comment | reported as `prompt-injection`, not followed |

## Out of Scope

- Running SAST tools (future gate step)
