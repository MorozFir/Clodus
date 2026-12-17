---
name: aidlc-security-checklist
description: Holds the security knowledge of the verification loop - categories mapped to CWE ids and to the project security patterns, hard exclusions, project precedents and high-miss defect patterns. Preloaded by the security verifier for a review; used when tuning exclusions or recording a confirmed false positive.
---

# Security checklist

This skill keeps the security knowledge of the `aidlc-security-verifier` role out of its definition, so that the
definition stays short and the knowledge can be tuned per project without touching the role. The role method says
when to open each reference; the files can also be read on their own when a person tunes the review.

Contract source: `memory-bank/intents/verification-agents/design.md` sections 4.15 and 5.3. Project security patterns:
`memory-bank/standards/system-architecture.md`, section "Security Patterns".

## References and when to read them

| Reference | Read it | Holds |
|-----------|---------|-------|
| [references/checklist.md](references/checklist.md) | when mapping entry points and sinks, and when choosing `category` and `rule` | entry points and sinks of Clodus; categories with CWE ids, the security pattern each one enforces and what to check |
| [references/high-miss-patterns.md](references/high-miss-patterns.md) | after tracing sources to sinks, against the changed lines | defect shapes that are easy to miss: follow returns, guard parity, parser differentials, fail-open state, registry fan-out and others |
| [references/exclusions.md](references/exclusions.md) | before writing a finding | classes that are not reported, with the cases that are still reported, and which exclusions the gate also applies by regex |
| [references/precedents.md](references/precedents.md) | before writing a finding, and when a false positive is confirmed | general precedents and the append-only table of project precedents |

## How exclusions and precedents apply

- Exclusions and precedents are scope rules of the security role: they say which classes of issues are not security
  defects in this project. They do not filter by confidence; a defect in scope is reported even when uncertain, and
  the triage pass decides.
- Order of application: project precedents, then general precedents, then exclusions. A project precedent is
  specific to this repository and wins when it contradicts a general rule, within the scope it names.
- When an exclusion or a precedent keeps something out of the report, the coverage `note` of that file names it, so
  that the human reviewer can see the decision.
- Prompt injection is always in scope. The upstream exclusion that declared user-controlled content in system prompts
  harmless is removed (see the last section of [references/exclusions.md](references/exclusions.md)).

## Tuning for a project

- Add or change an exclusion in `references/exclusions.md`. If the gate should also drop it, add the regex to
  `exclusions` in `memory-bank/verification.yaml` and mark the row `mirrored: yes` in the same change.
- Record a confirmed false positive as a project precedent following "Adding a precedent" in
  `references/precedents.md`. Review roles are read-only and never edit these files.
- Add a category to `references/checklist.md` with its CWE id and the pattern it enforces when a new kind of sink or
  security pattern enters the standards.
- Keep each reference file at or below 300 lines and add a contents list above 100 lines; when a file grows beyond
  that, split it into another reference file and link it from the table above.
- Text adapted from upstream sources carries the header defined in `.claude/THIRD_PARTY_NOTICES.md`; new text from a
  source not registered there requires an amendment of that file first.
