---
stage: plan
bolt: research-gateway-guard-leak-hardening
created: 2026-10-16T01:30:00Z
---

# Plan - research-gateway

## Objective

Close the three outbound leak paths deferred from `research-gateway-guard` (findings `f-01d987c69ba6`,
`f-085a516ecda6`, `f-091c57d0a956`): the fragment scan of the `Library` and `Version` fields, the encoded-URL secret scan
of search query fields, and the neutralisation of the repository path in a `code-fragment` rejection reason. Covers the
stories `outbound-secret-guard` and `outbound-code-fragment-guard` (their criteria are re-checked, not changed).

## Criteria

The three hardening criteria are plan-defined and derive from the deferred
findings (details: `memory-bank/bolts/research-gateway-guard/review-findings.md`).

Regression references (not criteria of this bolt, kept green by the full suite of the green gate): the story criteria
`outbound-secret-guard#AC-1`, `#AC-3`, `#EC-1` and `outbound-code-fragment-guard#AC-1`, `#AC-2` of `research-gateway-guard`.

### leak-hardening (plan-defined)

- `leak-hardening#AC-1` (`f-01d987c69ba6`): **Given** a query whose `Library` or `Version` field contains a contiguous fragment of at least `max_code_fragment` characters that occurs verbatim in a tracked file, **When** guarded, **Then** it is rejected with reason `code-fragment` and the file path, as for `Text`; short names in these fields pass
- `leak-hardening#AC-2` (`f-085a516ecda6`): **Given** a query whose `Text`, `Library` or `Version` contains a secret only in a percent-encoded or `+`-as-space spelling (the four spellings of `CheckFetch`), **When** guarded, **Then** it is rejected with reason `secret-detected` and the rule id, without echoing the secret; the allow-list applies as for fetch URLs; a clean query with `+` or `%` characters passes unchanged
- `leak-hardening#AC-3` (`f-091c57d0a956`): **Given** a tracked file name that contains control characters (C0 other than `\n` and `\t`, DEL, C1) and is matched by the fragment scan, **When** the rejection reason is produced, **Then** `Violation.FailureReason()` and `Violation.Error()` carry the file name with each such character replaced by U+FFFD and no raw control character reaches the error text

## Scope

Profile: `go` (bolt frontmatter override).

- `production_globs`: profile defaults (`cmd/**/*.go`, `internal/**/*.go`, `pkg/**/*.go`); owned paths of the bolt:
  `internal/research/guard/**`, `internal/research/tools/fetchguard.go`.
- `test_globs`: profile defaults. New tests go to `internal/research/guard/leak_hardening_test.go`; the shared helpers of
  `internal/research/guard/helpers_test.go` are reused, not edited.
- `stub_files`: none. The tests compile against the existing exported API (`guard.Guard.CheckQuery`, `guard.Violation`,
  `guard.Index`); the changes are inside `CheckQuery` and `Violation.FailureReason` in `internal/research/guard/guard.go`.
- Public interfaces touched: `(*Guard).CheckQuery` (stricter scan), `(*Violation).FailureReason` and `Error` (neutralised
  detail). No signature changes. `internal/app/app.go` and `internal/research/tools/commands.go` are outside the owned
  paths and stay unchanged; the neutralisation is applied at the source, in the guard, so every consumer receives a safe
  reason.

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `leak-hardening#AC-1` | `internal/research/guard/leak_hardening_test.go` :: `TestCheckQuery_FragmentInLibraryRejected`, `TestCheckQuery_FragmentInVersionRejected`, `TestCheckQuery_ShortLibraryAndVersionPass` | repro for `f-01d987c69ba6` |
| `leak-hardening#AC-2` | `leak_hardening_test.go` :: `TestCheckQuery_EncodedBearerTokenRejected`, `TestCheckQuery_FormEncodedPrivateKeyRejected`, `TestCheckQuery_PercentEncodedAssignmentRejected`, `TestCheckQuery_EncodedSecretInLibraryAndVersionRejected`, `TestCheckQuery_AllowlistedEncodedValuePasses`, `TestCheckQuery_CleanQueryWithPlusAndPercentPasses` | repro for `f-085a516ecda6` |
| `leak-hardening#AC-3` | `leak_hardening_test.go` :: `TestViolation_FragmentPathControlCharactersNeutralised`, `TestCheckQuery_FragmentRejectionReasonHasNoControlCharacters` | repro for `f-091c57d0a956` |

## Properties

- `leak-hardening#AC-2`: For any secret that `CheckFetch` rejects in one of its four spellings, `CheckQuery` of the same string in `Text`, `Library` or `Version` SHALL be rejected with the same rule id.
- `leak-hardening#AC-3`: For any tracked file name, `Violation.FailureReason()` SHALL contain no rune that is a C0 control other than `\n` and `\t`, DEL, or C1 control.

## Security Surface

- Entry points: `Text`, `Library` and `Version` of the search and documentation tools (CLI arguments and tool calls of the
  session); tracked file names from `git ls-files -z` (chosen by the repository author).
- Trust boundaries: session content -> external providers (the guard is the exit control); repository file names -> terminal
  and client error text.
- Sinks: provider requests (blocked on a hit); `Failure.Reason` / `AllFailedError` text, which the CLI prints to stderr
  without further neutralisation; the stderr log.
- Review points: every field of `provider.Query` that leaves the machine is covered by both scans; the four-spelling scan of
  the query is the same code as that of the fetch URL; scan cost stays bounded (no repeated index scan for fields that are
  empty or shorter than the fragment minimum); neutralisation keeps the path readable and cannot be bypassed through
  `Error()`.

## Loop Overrides

none. Project defaults apply (`profile: go` from the bolt frontmatter, `changed_line_coverage` 0.8).

## Loop budget

`max_rounds`: 3, `max_extra_rounds`: 1 (project defaults, kept). Justification: three local fixes in one package, about
40 changed production lines, three plan-defined criteria and no new interfaces.

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist; none. Constraints from standards: `coding-standards.md` (bilingual
comments, errors wrapped with `%w`). From `research-gateway-guard`: the secret and fragment checks apply to every
provider attempt; the reason text carries the rule id or the repository path and never the matched text.
