---
stage: report
bolt: bash-guard-hardening-arith-substitution-ba4ddd98
created: 2026-10-12T00:00:00Z
---

# Verification Report - bash-guard-hardening (arith-substitution-scan)

Source: `aidlc-gate report --bolt bash-guard-hardening-arith-substitution-ba4ddd98`. Findings detail: `review-findings.md`.

## Summary

- **Bolt**: bash-guard-hardening-arith-substitution-ba4ddd98
- **Base commit**: 135c83985587bca2a89dd65dc7e782841c0e08df
- **Reviewed tree**: 583d5152183ef5b850ff33dba994153b69eaf1c4 (green, lock epoch 4)
- **Rounds**: 3 (extra rounds used: 0)
- **Last decision**: done (clean)
- **Findings**: 12 total; 3 FIXED, 1 REFUTED, 1 ACCEPTED, 2 deferred by human, 5 OPEN advisory/low (residual)

## Rounds

| Round | Security | Functional | Edge-case | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|----------|---------|
| 1 | ok | ok | ok | 1 | fix | open-load-bearing, repro-required |
| 2 | ok | ok | ok | 0 | fix | repro-required |
| 3 | ok | ok | ok | 0 | done | clean |

Round 3: security and edge-case returned no findings; functional returned one advisory finding (f-66f91b0a9488), deferred below.

## Gate Results

| Gate | Phase | Exit code | Result | Report |
|------|-------|-----------|--------|--------|
| red | initial | 0 | pass | `verification/gates/red-0-1.json` |
| green | initial (epoch 2) | 0 | pass, changed-line coverage 0.84 | `verification/gates/green-0-1.json` |
| red | round 1 fix | 3, then 0 | pass on attempt 2 | `verification/gates/red-1-1.json`, `red-1-2.json` |
| green | round 1 fix (epoch 3) | 3, then 0 | pass on attempt 2, coverage 0.8438 | `verification/gates/green-1-1.json`, `green-1-2.json` |
| red | round 2 fix | 0 | pass (attempt 1 refused: no repro test for an unverified finding; resolved by disposition) | `verification/gates/red-2-1.json`, `red-2-2.json` |
| green | round 2 fix (epoch 4) | 0 | pass, coverage 0.8538 | `verification/gates/green-2-1.json` |

## Acceptance Criteria (functional verifier, round 3)

| Criterion | Verdict |
|-----------|---------|
| arith-substitution-scan#AC-1, AC-3, AC-4, AC-5, AC-6 | compliant |
| arith-substitution-scan#AC-2 | not compliant for one shape: f-66f91b0a9488 (scan double-quote branch, pre-existing, deferred) |
| arith-substitution-scan#EC-1..3, EC-5, EC-6 | compliant |
| arith-substitution-scan#EC-4 | needs human verification |

## Findings by Status

### FIXED

| Id | Severity | Title | Fixed in |
|----|----------|-------|----------|
| f-77d2d6523ed0 | high | Double-quoted backtick holding a quote ends `((` early and hides a git push | round 1 fix |
| f-c587ffc1702a | low | closeBracket ends `$[ ]` at a `]` inside `$( )` or backticks | round 1 fix |
| f-698502b35b4e | medium | closeDoubleQuote does not skip `$[ ]` as a unit | round 2 fix (`shell.ts` closeDoubleQuote; tests `guard-hardening-arith-round2.test.ts`) |

### REFUTED / ACCEPTED

| Id | Disposition |
|----|-------------|
| f-05dd8dc8e89b | refuted by the gate |
| f-49a23910be31 | accepted by Egor Morozov: refuter verdict unverified; bash 5.2.37 reads the shape as arithmetic text and runs no command, same as the guard |

### Deferred by human

| Id | Severity | Reason | Follow-up |
|----|----------|--------|-----------|
| f-443de50c472a | medium | Not reproduced against bash 5.2; fail-closed direction holds | Verify bash parity of parenthesis counting inside `${ }` and `$[ ]` in arithmetic text |
| f-66f91b0a9488 | high (advisory) | Confirmed on bash 5.2 (quoted `#` inside a double-quoted `$[ ]` hides the rest of the line in the scan). Scan double-quote branch unchanged since the base commit; predates this bolt | Make the scan double-quote branch skip `$[ ]`, together with f-8b22b3413b0b and f-44b345e0fabb, in a dedicated scan quote-state bolt |

### Residual (open, advisory, outside this bolt's change)

| Id | Severity | Title |
|----|----------|-------|
| f-44b345e0fabb | high | ANSI-C quote `$'\''` read as a plain single quote hides a git push |
| f-8b22b3413b0b | high | Escaped backtick in a backtick substitution hides a nested git push |
| f-bdab274eb1bf | high | Escaped nested backtick ends a backtick substitution early |
| f-4d0552e72d0e | low | Boolean field `unclosed` lacks an is/has/can prefix |
| f-67846d1b6d54 | info | Amended gh lines duplicate existing git lines |

## Lock and Conflicts

- Lock epoch 4, 288 test files. Amendment epoch 2: `guard-hardening-parens-round1.test.ts` (conflict c-6c3d92f0ac44, resolved test-wrong by Egor Morozov; the old expectation `unresolvable` replaced by a denial). Extensions: epoch 3 (f-443de50c472a, f-77d2d6523ed0, f-c587ffc1702a), epoch 4 (f-698502b35b4e).
- Escalations: conflict (round 1), manual disposition of f-49a23910be31 (round 2).

## Decisions taken under standing delegation (approved-by Egor Morozov)

- CP-A (plan) and CP-B (tests) approved earlier; conflict c-6c3d92f0ac44 resolved test-wrong.
- f-49a23910be31 accepted; f-443de50c472a and f-66f91b0a9488 deferred.
- CP-C (report) approved on the recommendation: all load-bearing findings closed, green gate passed, remaining items are pre-existing scan quote-state gaps recorded as follow-ups.
