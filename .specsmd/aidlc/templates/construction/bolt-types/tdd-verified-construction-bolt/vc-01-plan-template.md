---
stage: plan
bolt: {bolt-id}
created: {YYYY-MM-DDTHH:MM:SSZ}
---

# Plan - {unit-name}

## Objective

{What this bolt delivers, in one or two sentences, and which stories it covers}

## Criteria

Copy every acceptance criterion verbatim, because verifiers judge compliance against these exact words. Number
acceptance criteria `#AC-<n>` and edge cases `#EC-<n>` in the order they appear in the story; the references stay
stable for the whole bolt. When a story has no edge cases, write `none` under it instead of inventing some.

### {story-slug}

- `{story-slug}#AC-1`: {acceptance criterion, verbatim}
- `{story-slug}#AC-2`: {acceptance criterion, verbatim}
- `{story-slug}#EC-1`: {edge case scenario} -> {expected behaviour}

### {another-story-slug}

- `{another-story-slug}#AC-1`: {acceptance criterion, verbatim}
- Edge cases: `none`

## Scope

Profile: `{profile from memory-bank/verification.yaml}`

- `production_globs`: {profile defaults, plus bolt-specific globs if any}
- `test_globs`: {profile defaults, plus bolt-specific globs if any}
- `stub_files`: {files the test author may create or edit as stubs, so the tests compile; empty list if none}
- Public interfaces touched: {exported functions, types, commands, endpoints, file formats}

## Planned Traceability

Map each criterion to the tests planned for it. Mark a criterion `manual` with a reason when it cannot be checked by
an automated test; manual criteria are shown at CP-C as needing human verification.

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `{story-slug}#AC-1` | {test file} :: {test name} | |
| `{story-slug}#EC-1` | manual | {reason; where and how it is checked} |

## Properties

Criteria phrased as invariants, rewritten as properties for property-based tests. Write `none` if no criterion is an
invariant.

- `{story-slug}#AC-{n}`: For any {input domain}, {operation} SHALL {invariant}.

## Security Surface

The starting point of the security review: what untrusted data reaches, and where it goes.

- Entry points: {CLI arguments, HTTP handlers, file readers, hook inputs}
- Trust boundaries: {where data crosses from untrusted to trusted}
- Sinks: {file writes, shell execution, queries, network calls, logs}
- Not applicable: {state why, if the bolt has no security surface}

## Loop Settings

- Review: one review round after the green gate, at the end of the bolt (`loop.rule_version` 2 of the snapshot)
- `max_fix_passes`: {n} (project default 1)
- Justification: {size, risk and number of criteria of the bolt}

## Loop Overrides

Overrides of `memory-bank/verification.yaml` for this bolt, each with a reason. Write `none` when the project
defaults apply.

| Key | Value | Reason |
|-----|-------|--------|
| `max_fix_passes` | {n} | {why the default does not fit} |

## Domain Model (optional)

For domain-heavy units: entities, aggregates, invariants and ubiquitous language, following the sections of
`ddd-construction-bolt/ddd-01-domain-model-template.md`. Remove this section when it does not apply.

## Prior Decisions

{Decisions from `memory-bank/standards/decision-index.md` that constrain this bolt, or `none`}
