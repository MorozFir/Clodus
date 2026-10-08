---
name: aidlc-findings-format
description: Defines the output files of the verification loop review roles - the aidlc-findings/v1 report written by the security, functional and edge-case verifiers and the aidlc-verdict/v1 verdict written by the finding refuter - with field rules, severity and confidence rubrics and annotated examples. Used when writing, reading or checking one of these files.
---
<!--
Adapted from: anthropics/claude-code-security-review (https://github.com/anthropics/claude-code-security-review), commit 0c6a49f1fa56a1d472575da86a94dbc1edb78eda, file claudecode/prompts.py (confidence bands 0.9-1.0 / 0.8-0.9 / 0.7-0.8 / below 0.7)
License: MIT. Copyright (c) 2025 Anthropic. Full license text in .claude/THIRD_PARTY_NOTICES.md.
Modified: yes. The bands are rewritten in own words, generalized from security to every review role, and findings below 0.7 are reported instead of dropped. All other content of this skill is original.
-->

# Findings format

The verification loop of a `tdd-verified-construction-bolt` exchanges two kinds of files between the review roles and
the gate CLI `aidlc-gate`. The gate reads them, validates them against a schema, and turns them into the findings
ledger. A file that fails validation is sent back once; a second failure marks the role `failed` for the round, and a
round with a failed role can never end as `clean`. Writing the format exactly is therefore the cheapest way to make a
review count.

## Schema ids

| Schema id | Written by | Path (relative to the bolt directory) |
|-----------|------------|---------------------------------------|
| `aidlc-findings/v1` | `aidlc-security-verifier` (`role: security`), `aidlc-functional-verifier` (`role: functional`), `aidlc-edge-case-auditor` (`role: edge-case`) | `verification/round-<r>/<role>.json` |
| `aidlc-verdict/v1` | `aidlc-finding-refuter` | `verification/round-<r>/triage/<finding-id>.<lens>.json` |

Write the `schema` value exactly as written in this table. The ids are versioned: when the format changes, this skill
is updated first with the new id and the new rules, and roles take the id from here rather than from memory or from
older files in the repository. The orchestrator gives the exact output path in the task; use that path even when it
differs from the pattern above.

## Writing a findings report

1. Copy `bolt`, `round`, `base_commit` and `reviewed_tree` from the task. They tie the report to the exact tree that
   was reviewed.
2. Add one `coverage` entry per changed file, including files you decided not to analyze (`skipped` with the reason in
   `note`). The security role uses `candidate` or `no-sink`; the other roles use `reviewed` or `skipped`.
3. The functional role adds one `ac_verdicts` entry per criterion of the bolt. The other roles write `"ac_verdicts": []`.
4. When the task includes a previous ledger projection, add one `previous` entry per listed finding id with its state
   now. In round 1 write `"previous": []`.
5. Add one `findings` entry per issue you believe is real, with severity and confidence set independently (rubrics
   below). Field rules: [references/findings-schema.md](references/findings-schema.md).
6. Put each question you could not settle into `unknowns` together with what was missing.
7. Write one JSON object to the given path: UTF-8, no comments, no trailing commas, no Markdown fences around it.

Fields such as `id`, `fingerprint`, `status` and `verification` are computed by the gate. Leave them out; the gate
derives the finding id from `category`, `location.file`, `location.symbol` and `location.snippet`, so keep those four
stable when you report the same issue again in a later round.

## Writing a verdict

1. Copy `bolt`, `round`, `finding` and `lens` from the task.
2. Open every location the finding cites and the code around it before deciding.
3. Choose `verdict` and `grounds`, cite the code you relied on in `evidence`, set `severity_adjustment`, and explain
   the decision in two to four sentences in `rationale`.

Field rules and the meaning of each lens: [references/verdict-schema.md](references/verdict-schema.md).

## Severity rubric

Severity is the impact if the finding is real. It is independent of confidence: a certain cosmetic issue is `low`
with confidence 0.95, a possible authentication bypass is `critical` with confidence 0.6. When an issue sits between
two levels, choose the lower one and state the condition that would raise it in `impact`. Findings of severity
`critical` or `high` with confidence of at least 0.7 block completion of the bolt once confirmed, so inflated
severity costs a fix round and deflated severity can ship a defect.

- `critical`: severe harm without unusual preconditions, such as code execution, authentication or authorization
  bypass, disclosure of secrets or personal data, data loss or corruption, or a core acceptance criterion that cannot
  be met at all.
- `high`: serious harm under realistic conditions, such as an injection reachable by an ordinary user, wrong results
  on a normal input path, a crash of a main flow, or an acceptance criterion not met for a case the story names.
- `medium`: real harm that needs specific but plausible conditions or stays limited in scope, such as a mishandled
  boundary input, a silent failure on a secondary path, a missing check behind another guard, or a test that would let
  the main behavior of a criterion regress unnoticed.
- `low`: small harm or an unlikely trigger, such as a misleading error message, a minor resource leak in a short-lived
  process, or a robustness gap with a concrete but rare failure mode.
- `info`: an observation without a demonstrated failure, such as a hardening opportunity or context the human
  reviewer should know. Style preferences are not findings at any level.

Coverage findings (`missing-test`, `weak-assertion`, `missing-property-test`) are graded by what a regression would
cost, not by how much is untested. An untested clause or story edge case of a criterion whose main behavior is observed
by an assertion is `low`. `medium` is used only for a test oracle that would let the main behavior of the criterion
regress unnoticed and for a missing property test of an invariant criterion ("always", "never", "for any"). Code that
does not meet a criterion is an `ac-not-met` finding graded by the levels above, whatever its tests show.

## Confidence rubric

Confidence is the probability that the finding is real as stated, written as a number in `[0,1]`. A value on a band
boundary belongs to the higher band.

- `0.9-1.0` demonstrated path: the trigger is traced end to end through code you opened, or a command or test you ran
  shows the failure.
- `0.8-0.9` clear pattern: a well-known defect pattern is present at the cited lines and nothing you read prevents
  it, but the full path was not traced.
- `0.7-0.8` needs conditions: the issue is real only if specific conditions hold (configuration, call order, input
  shape) that you could not confirm from the code.
- `below 0.7` speculative: plausible but unconfirmed. Report it anyway with the missing information in `unknowns`;
  the separate triage pass decides what to keep, and a finding dropped here is lost for good.

## References

- [references/findings-schema.md](references/findings-schema.md) - every field, enum and validation rule of
  `aidlc-findings/v1`, including the role-specific requirements.
- [references/verdict-schema.md](references/verdict-schema.md) - every field and enum of `aidlc-verdict/v1`, the
  lenses and the verdict rules.
- [references/examples.md](references/examples.md) - annotated valid examples for each role and verdict, and one
  deliberately invalid example with its errors.
