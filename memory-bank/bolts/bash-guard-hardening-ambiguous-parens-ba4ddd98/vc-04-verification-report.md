---
stage: report
bolt: bash-guard-hardening-ambiguous-parens-ba4ddd98
created: 2026-10-11T21:50:00Z
---

# Verification Report - bash-guard-hardening

Source: `aidlc-gate report --bolt bash-guard-hardening-ambiguous-parens-ba4ddd98 --json`. Findings detail:
`review-findings.md`.

## Summary

- **Bolt**: bash-guard-hardening-ambiguous-parens-ba4ddd98
- **Base commit**: ba2e22a6398ef931d3156c0c1a885dec8a619e3e
- **Reviewed tree**: a11f595a4d03cf0dcb35cbe25038b98186a264d3 (green-3-1)
- **Rounds**: 4 (extra rounds granted: 1)
- **Last decision**: done (clean), after the budget escalation of round 3 and round 4 was settled by human dispositions
- **Findings**: 0 OPEN, 8 FIXED, 0 REFUTED, 8 ACCEPTED (7 deferred, 1 accepted)

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 8 | 2 | fix | open-load-bearing |
| 2 | ok | ok | ok | 2 | 1 | fix | open-load-bearing |
| 3 | ok | ok | ok | 3 | 2 | escalate | budget (extra round granted) |
| 4 | ok | ok | ok | 3 | 2 (deferred by human) | escalate (budget), then done after dispositions | budget, clean |

Note: the security verifier of round 4 returned no findings but marked all earlier entries `cannot-tell` and
`shell.ts` as a candidate; its review was incomplete (recorded as an unknown in `round-4/security.json`).

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 0 | pass | `verification/gates/green-0-1.json` |
| red | 1 | 1 | 0 | pass (findings) | `verification/gates/red-1-1.json` |
| green | 1 | 1 | 0 | pass | `verification/gates/green-1-1.json` |
| red | 2 | 1 | 0 | pass (findings) | `verification/gates/red-2-1.json` |
| green | 2 | 1 | 0 | pass | `verification/gates/green-2-1.json` |
| red | 3 | 1 | 0 | pass (findings) | `verification/gates/red-3-1.json` |
| green | 3 | 1 | 0 | pass | `verification/gates/green-3-1.json` |

- Changed-line coverage: 0.8235 (threshold 0.8); changed-branch coverage: 1 (threshold 0.75) in green-3-1
- Stability runs: per project configuration, flaky tests: none
- Mutation: advisory, not run

## Findings by Status

### OPEN

None.

### FIXED

| Id | Severity | Title | Repro tests | Round fixed |
|----|----------|-------|-------------|-------------|
| f-3cf0e2e88a25 | high | Escaped or quote-split git word in adjacent-paren text | `guard-hardening-parens-round1.test.ts` | 2 |
| f-f4e156713374 | high | Open `${` check skipped for an escaped or quote-split git word | `guard-hardening-parens-round1.test.ts` | 2 |
| f-9e3dc75dab8f | medium | Quoted git name in misread `(( ))` text | `guard-hardening-parens-round1.test.ts` | 2 |
| f-a1166eb2878c | medium | Open `${` at a newline ignores quoted git names | `guard-hardening-parens-round1.test.ts` | 2 |
| f-d6714928d5b9 | high | Git word split by a backslash-newline | `guard-hardening-parens-round2.test.ts` | 3 |
| f-1c757bdab298 | high | Backtick or `$(` inside a single-quoted segment | `guard-hardening-parens-round3.test.ts` | 4 |
| f-826dea22c02f | high | Backslash pair appended twice in a quoted segment | `guard-hardening-parens-round3.test.ts` | 4 |
| f-5e4cae576711 | low | Closing single quote re-read as an opening quote | `guard-hardening-parens-round3.test.ts` | 4 |

The five findings of the story (f-7e1afdfb8c33, f-b34ad7680d87, f-4eff5d88b52b, f-ff0eb924e952, f-e8cb40b4329c) are
covered by `AC-1`, `AC-3`, `AC-4`, `EC-1`, `EC-3`, `EC-4` of `guard-hardening-parens.test.ts` (locked at epoch 1).

### REFUTED

None.

### ACCEPTED

| Id | Kind | Rationale | Follow-up | Approved by |
|----|------|-----------|-----------|-------------|
| f-65fa627b6512 | accepted | Decision: `git`/`gh` as a word is read on the text as the shell sees it (quotes and backslashes removed); fix delivered under four other findings | - | Egor Morozov |
| f-18531c1bcf20 | deferred | Root fix (no quote toggling in arithmetic text, bash-exact `closeArithmetic`) planned in the follow-up bolt | bash-guard-hardening-arith-substitution-ba4ddd98 | Egor Morozov |
| f-8bce22027480 | deferred | same | bash-guard-hardening-arith-substitution-ba4ddd98 | Egor Morozov |
| f-73c04846edef | deferred | false denial only | same follow-up bolt | Egor Morozov |
| f-d7fbc8a4b06a | deferred | wording of the line-continuation comment/notes; extra denials only | same follow-up bolt | Egor Morozov |
| f-99cc1d9fbf5f | deferred | base-N constants `gh`/`git` are denied (fail closed) | same follow-up bolt | Egor Morozov |
| f-a270e124dbfe | deferred | naming of the boolean field `ambiguous` | same follow-up bolt | Egor Morozov |
| f-746d7d8e2d28 | deferred | read-only allowlist in `bash-rules.ts` (outside owned paths, predates the bolt) | same follow-up bolt | Egor Morozov |

### Pre-existing

f-746d7d8e2d28 (read-only role allowlist sees no command inside adjacent-paren subshells), f-ff0eb924e952 class
(hash handling) and the older quoted-substitution form predate the bolt.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 282 files | CP-B Egor Morozov |
| 2 | extension | f-3cf0e2e88a25, f-9e3dc75dab8f, f-a1166eb2878c, f-f4e156713374 | `guard-hardening-parens-round1.test.ts` | gate |
| 3 | extension | f-d6714928d5b9 | `guard-hardening-parens-round2.test.ts` | gate |
| 4 | extension | f-1c757bdab298, f-5e4cae576711, f-826dea22c02f | `guard-hardening-parens-round3.test.ts` | gate |

## Residual Risks

- f-18531c1bcf20 and f-8bce22027480 (high, deferred): the single-quote toggle in `arithmeticSubstitutions` desyncs on a
  double-quoted `'` or a backslash, so a quoted backtick or `$(` can cut a git command out of the checked remainder in
  an adjacent-paren `((` misread, for example `((cd sub) && (echo "'" '$(' ; git push --force origin main; echo ')'))`
  is allowed. Tracked in follow-up bolt bash-guard-hardening-arith-substitution-ba4ddd98. Remote branch protection is a
  backstop for pushes to protected branches.
- f-746d7d8e2d28: the read-only role allowlist does not see commands inside adjacent-paren subshells (`bash-rules.ts`).
- Spellings that become `git` only after shell expansion (`$'\x67it'`, globs, `$(echo git)`, variables) stay outside
  the scope of the ambiguity rule.
- The security verifier of round 4 was incomplete (all earlier entries `cannot-tell`).

## Manual Criteria

- `ambiguous-paren-fail-closed#AC-2`: covered by unplanned regression tests (example and property) of
  `guard-hardening-parens.test.ts`; they pass in every green run.
- `ambiguous-paren-fail-closed#EC-2`: covered by unplanned regression tests of `guard-hardening-parens.test.ts` and
  `guard-hardening-parens-round3.test.ts`; they pass in every green run.

## CP-C Options

1 - **Approve**: record the checkpoint `report`, then `complete-check` and `bolt-complete.cjs` (taken under the
    standing delegation of Egor Morozov together with the dispositions above).
