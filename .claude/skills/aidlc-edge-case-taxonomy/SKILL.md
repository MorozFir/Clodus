---
name: aidlc-edge-case-taxonomy
description: Catalogs the edge cases the edge-case auditor walks through in changed code - boundary classes with Go and TypeScript examples, silent-failure patterns with their hidden error types, property-based test templates in "For any ..., ... SHALL ..." form, and the list of issues not to report. Used by aidlc-edge-case-auditor during a verification round and when writing or reviewing its findings.
---

# Edge-case taxonomy

The edge-case auditor (`aidlc-edge-case-auditor`) reviews the code a bolt changed for paths that are not handled:
inputs at a boundary, errors that disappear, contracts that drift between a caller and its callee. This skill holds
the classes it walks through, so that two audits of the same diff look at the same things and a finding names its
class the same way each time. The role definition says how to audit; this skill says what to look for.

Contract source: `memory-bank/intents/verification-agents/design.md` section 5.5. Research reference:
`memory-bank/intents/verification-agents/research/existing-verifier-agents.md` section 3.3.

## How to use the taxonomy

1. Enumerate the paths of the changed code first (role definition, `<method>`). The taxonomy is applied per path, not
   per file: for each path, ask which boundary classes its inputs and state can reach.
2. Derive the classes from the code in front of you. The lists below are the floor of the audit, not its ceiling: a
   value range, state machine or protocol in the change may have boundaries no list names, and those count the same.
3. For each class that applies, find the guard in the code you read. A guard you found means no finding; a missing
   guard means a finding with a concrete trigger, the guard snippet that would close the gap, and a repro sketch.
4. Where the criteria state an invariant, propose a property-based test from
   [references/property-templates.md](references/property-templates.md) as the repro (`repro.kind: property`).
5. Before writing a finding, check it against [references/do-not-report.md](references/do-not-report.md).

## Language

- The taxonomy is language-neutral: every class applies to any language the project uses, because it describes
  inputs and states, not syntax.
- Examples are marked with their language in the fence (`go`, `ts`); the project standards name Go and TypeScript, so
  each class has one example of each. For another language, translate the trigger, not the example.

## Security overlap

Injection, path traversal, authorization, deserialization, secrets and other exploitable classes belong to the
security role and its skill `aidlc-security-checklist`; they are cross-referenced there, not repeated here. When an
edge case found here is also exploitable (an unchecked length that becomes an out-of-bounds read, a race that skips an
authorization check), report the unhandled path with its trigger and leave the attacker analysis to the security
role, noting the overlap in `unknowns`.

## Categories

Use these `category` values so the same class gets the same finding id across rounds (the gate fingerprints
`category`, file, symbol and snippet). A class not listed here takes a new kebab-case name that describes it.

| Class | `category` |
|-------|------------|
| null or empty input | `unhandled-null`, `unhandled-empty` |
| off-by-one | `off-by-one` |
| overflow and underflow | `integer-overflow` |
| encoding | `encoding-handling` |
| time zones and clocks | `time-zone-handling` |
| concurrency | `race-condition` |
| timeouts | `missing-timeout` |
| partial failure | `partial-failure` |
| idempotency and retries | `non-idempotent-retry` |
| cleanup | `resource-leak` |
| handle lifetime | `stale-handle` |
| implicit branch of an enum, status or sentinel | `unhandled-branch` |
| caller and callee disagree | `call-contract-mismatch` |
| removed check or contract not re-established | `deleted-contract` |
| error lost or replaced by a default | `silent-failure` |

## References

- [references/boundary-classes.md](references/boundary-classes.md) - the eleven boundary classes, what to look for,
  and a Go and a TypeScript example of each.
- [references/silent-failures.md](references/silent-failures.md) - patterns that lose errors, with the hidden error
  types each one can mask and the project error-handling rule it breaks.
- [references/property-templates.md](references/property-templates.md) - round-trip, idempotence, invariant,
  monotonicity and bounds templates with Go and TypeScript sketches.
- [references/do-not-report.md](references/do-not-report.md) - issues that are not findings for this role.
- `.claude/skills/aidlc-findings-format/SKILL.md` - output format, severity and confidence rubrics.
