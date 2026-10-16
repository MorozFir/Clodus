---
stage: implement
bolt: research-gateway-guard-leak-hardening
created: 2026-10-16T00:00:00Z
---

# Implementation Notes - research-gateway-guard

## Summary

CheckQuery now scans Text, Library and Version for repository code fragments and for secrets in the four spellings that CheckFetch uses, through one shared helper. Violation.FailureReason, and therefore Error, replaces control runes with U+FFFD. The locked tests in `internal/research/guard/leak_hardening_test.go` and the rest of `./internal/research/...` pass.

## Files Changed

- [x] `internal/research/guard/guard.go` - CheckQuery fragment scan over the three fields (empty fields skipped, context and index-error handling kept, the no-repository warning still emitted once); a shared secret-scan helper used by CheckQuery and CheckFetch; FailureReason neutralises control runes; doc comments updated in both languages.

## Decisions

- **Shared helper returns a violation**: both entry points need the same four forms and the same rule id, so the helper builds the violation; alternative of duplicating the loop was rejected because the property test requires identical rule ids.
- **Control set**: C0 except newline and tab, DEL and C1 (0x80-0x9f), one U+FFFD per rune, applied to the whole reason string via a rune map; other runes are unchanged.
- **Fragment scan order**: fields are scanned Text, Library, Version after all secret scans, so a secret is reported before a fragment.

## Deviations

None

## Conflicts Raised

None

## Green Gate

- Last green report: not produced in this attempt (gate not run by the implementer)
- Attempts in this round: 1

## Dependencies Added

None

## Developer Notes

Invalid UTF-8 bytes in a detail become U+FFFD through the rune map as a side effect.
