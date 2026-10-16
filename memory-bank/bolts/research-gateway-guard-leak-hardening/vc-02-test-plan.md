---
stage: test
bolt: research-gateway-guard-leak-hardening
created: 2026-10-16T02:00:00Z
---

# Test Plan - research-gateway

## Summary

1 new test file `internal/research/guard/leak_hardening_test.go` (package `guard_test`, reuses the helpers of `helpers_test.go`, which is
unchanged): 13 test functions, 2 of them property tests with fixed `math/rand` seeds (no new dependency), 0 manual criteria, 0 stubs (the
tests compile against the existing exported API). Tests are written from the criteria `leak-hardening#AC-1..3` and the stories, not from
code. All tests are hermetic: the file source is an in-memory double, no network, no git.

Against the current code 11 tests fail by assertion (no build error, panic or timeout) and the 2 remaining tests pass by design: they pin
behavior that must not regress while the guard gets stricter (`TestCheckQuery_ShortLibraryAndVersionPass`,
`TestCheckQuery_CleanQueryWithPlusAndPercentPasses`). They are not red tests and are not mapped to the `leak-hardening` criteria; they
are mapped to the regression criteria `outbound-code-fragment-guard#AC-2` and `outbound-secret-guard#AC-2`-style behavior below. All
pre-existing tests still pass.

Decisions of the test author that the implementer must follow (the plan leaves them open):

- A control character in a file name (C0 other than `\n` and `\t`, DEL, C1) is replaced by U+FFFD one-to-one (one replacement rune per
  control rune); other runes, including non-ASCII letters, stay unchanged. `\n` and `\t` are not asserted either way.
- Both `FailureReason()` and `Error()` carry the neutralised name; `Error()` is `guard: ` + `FailureReason()` as before.
- Rule ids of encoded spellings equal those of the same string in `CheckFetch`: `bearer-token`, `private-key`, `github-token`,
  `gitlab-token`, `stripe-key`, `generic-secret-unquoted` (`api_key%3D<value>`, `token%3A%20<value>`) and `generic-secret-assignment`
  (`api_key%3D%22<value>%22`). The test relies on the existing id `generic-secret-unquoted` of `DefaultRules()`.
- The allow-list pattern is matched against the decoded secret value, as for fetch URLs.
- The fragment scan covers `Library` and `Version` with the same threshold and the same reported path as for `Text`.

## Tests

- `internal/research/guard/leak_hardening_test.go` - fragment scan of `Library` and `Version` (leak-hardening#AC-1) - 2 red tests
  (`TestCheckQuery_FragmentInLibraryRejected`, `TestCheckQuery_FragmentInVersionRejected`), 1 regression test
  (`TestCheckQuery_ShortLibraryAndVersionPass`)
- `internal/research/guard/leak_hardening_test.go` - secret scan of percent-encoded and `+`-as-space spellings in `Text`, `Library`,
  `Version`, allow-list, clean queries with `+` and `%` (leak-hardening#AC-2) - 5 red tests (`TestCheckQuery_EncodedBearerTokenRejected`,
  `TestCheckQuery_FormEncodedPrivateKeyRejected`, `TestCheckQuery_PercentEncodedAssignmentRejected`,
  `TestCheckQuery_EncodedSecretInLibraryAndVersionRejected`, `TestCheckQuery_AllowlistedEncodedValuePasses`), 1 regression test
  (`TestCheckQuery_CleanQueryWithPlusAndPercentPasses`), 1 property test
- `internal/research/guard/leak_hardening_test.go` - neutralised file name in the rejection reason (leak-hardening#AC-3) - 2 red tests
  (`TestViolation_FragmentPathControlCharactersNeutralised`, `TestCheckQuery_FragmentRejectionReasonHasNoControlCharacters`), 1 property test

## Stubs

none. The change is inside `(*Guard).CheckQuery` and `(*Violation).FailureReason` of the existing `internal/research/guard/guard.go`; no
new exported symbol is needed.

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "leak-hardening#AC-1": { tests: ["internal/research/guard/leak_hardening_test.go::TestCheckQuery_FragmentInLibraryRejected", "internal/research/guard/leak_hardening_test.go::TestCheckQuery_FragmentInVersionRejected"] }
  "leak-hardening#AC-2": { tests: ["internal/research/guard/leak_hardening_test.go::TestCheckQuery_EncodedBearerTokenRejected", "internal/research/guard/leak_hardening_test.go::TestCheckQuery_FormEncodedPrivateKeyRejected", "internal/research/guard/leak_hardening_test.go::TestCheckQuery_PercentEncodedAssignmentRejected", "internal/research/guard/leak_hardening_test.go::TestCheckQuery_EncodedSecretInLibraryAndVersionRejected", "internal/research/guard/leak_hardening_test.go::TestCheckQuery_AllowlistedEncodedValuePasses", "internal/research/guard/leak_hardening_test.go::TestCheckQuery_PropertyEncodedSecretMatchesFetchScan"] }
  "leak-hardening#AC-3": { tests: ["internal/research/guard/leak_hardening_test.go::TestViolation_FragmentPathControlCharactersNeutralised", "internal/research/guard/leak_hardening_test.go::TestCheckQuery_FragmentRejectionReasonHasNoControlCharacters", "internal/research/guard/leak_hardening_test.go::TestViolation_PropertyFailureReasonHasNoControlCharacters"] }
properties:
  - { ref: "leak-hardening#AC-2", test: "internal/research/guard/leak_hardening_test.go::TestCheckQuery_PropertyEncodedSecretMatchesFetchScan" }
  - { ref: "leak-hardening#AC-3", test: "internal/research/guard/leak_hardening_test.go::TestViolation_PropertyFailureReasonHasNoControlCharacters" }
extensions: {}
```

The `outbound-*` entries are regression links: the listed tests exist already (or pass by design) and must stay green; they are not red
tests of this bolt.

## Properties

- `leak-hardening#AC-2`: For any secret that `CheckFetch` rejects in one of its four spellings, `CheckQuery` of the same string in `Text`,
  `Library` or `Version` SHALL be rejected with the same rule id - `internal/research/guard/leak_hardening_test.go::TestCheckQuery_PropertyEncodedSecretMatchesFetchScan`;
  generator: seed 20261016, 12 rounds; fully percent-encoded secrets generated for every default rule with a distinctive form, bearer
  tokens with `%20` and `+`, private key headers with `+` and `%20`, percent-encoded assignments
- `leak-hardening#AC-3`: For any tracked file name, `Violation.FailureReason()` SHALL contain no rune that is a C0 control other than `\n`
  and `\t`, DEL, or C1 control - `internal/research/guard/leak_hardening_test.go::TestViolation_PropertyFailureReasonHasNoControlCharacters`;
  generator: seed 20261017, 100 names of 1-24 runes from letters, digits, separators, non-ASCII letters, every C0 control, DEL and every C1
  control (`Error()` is checked as well)

## Manual Criteria

none.

## Extensions

none.
