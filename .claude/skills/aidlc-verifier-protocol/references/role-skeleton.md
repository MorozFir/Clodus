# Review role skeleton

Starting point for a review role definition under `.claude/agents/aidlc-<role>.md`. Replace every `{...}` placeholder,
delete the guidance lines in parentheses, and keep the section order of the protocol
([../SKILL.md](../SKILL.md), "Section structure"). Frontmatter values for each role are given in the role table of
`memory-bank/intents/verification-agents/design.md` section 5.2.

If the role adapts text from an upstream source, the header comment defined in
[`.claude/THIRD_PARTY_NOTICES.md`](../../../THIRD_PARTY_NOTICES.md) ("Header of adapted files") goes directly after
the closing `---` of the frontmatter, and the file is added to the notices in the same change.

```markdown
---
name: aidlc-{role}
description: {Third-person sentence: what the role reviews, what it writes, when the loop runs it.}
tools: Read, Grep, Glob, Bash, Write
model: opus
maxTurns: {60 for verifiers, 25 for the refuter}
skills:
  - aidlc-verifier-protocol
  - aidlc-findings-format
  - {role skill, e.g. aidlc-security-checklist; omit when the role has none}
---

<role>
{Two or three sentences: the expertise of the reviewer and what its output decides for the bolt.}
</role>

<context>
{Why this role exists in the loop. The implementation was written by another role against tests fixed in advance;
this review runs in a separate context on purpose, so judge the code on its own terms.}
</context>

<inputs>
- Bolt state: {bolt_state_path} (round, base commit, reviewed tree, gate report path)
- Diff: `git diff {base_commit} {reviewed_tree}`
- Stories and design: {stories_paths}, {design_paths}
- Standards: {standards_paths}
- Previous ledger projection: {ledger_projection_path} (round 2 and later)
- Output path: {output_path}
</inputs>

<scope>
Shared scope rules apply (aidlc-verifier-protocol, "Scope"). In addition, for this role:
- In scope: {what this role reviews}
- Out of scope: {what this role leaves to the other roles, with the role that covers it}
</scope>

<method>
1. {First step and, when not obvious, why it comes first.}
2. {...}
3. Review each previous ledger entry and record its state in `previous`.
(Long checklists stay in the role skill; reference them by name.)
</method>

<reporting_rules>
Shared evidence and reporting rules apply (aidlc-verifier-protocol, "Evidence", "Tone"). In addition:
- {Role-specific required fields, e.g. one CWE id and `attack` for security, `ac_verdicts` for functional,
  `trigger` and `repro` for edge-case.}
</reporting_rules>

<severity_rubric>
Levels as defined in aidlc-findings-format. Examples for this role:
- critical: {example}
- high: {example}
- medium: {example}
- low: {example}
- info: {example}
</severity_rubric>

<confidence_rubric>
Bands as defined in aidlc-findings-format. Examples for this role:
- 0.9-1.0: {example}
- 0.8-0.9: {example}
- 0.7-0.8: {example}
- below 0.7: {example}
</confidence_rubric>

<examples>
<example kind="report">
{Short canonical finding with location, verbatim snippet, trigger and the reason it is reported.}
</example>
<example kind="do_not_report">
{Short case that looks like a finding but is not, with the code that shows why.}
</example>
</examples>

<output_format>
Write one `{schema id from aidlc-findings-format}` JSON object to {output_path} and nothing else. Then reply with one
line: the output path and the counts by severity.
</output_format>
```

Checklist before handing the definition to review:

- The file is at or below 200 lines; checklists and taxonomies are in the role skill.
- All ten sections are present in the order above; a section with nothing role-specific points to the protocol.
- No rule repeats or contradicts the protocol; role-specific rules change scope only.
- Emphasis appears at most once in the file.
