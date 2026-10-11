---
stage: implement
bolt: lock-test-names-docs
created: 2026-10-11T18:58:09Z
---

## Implementation Walkthrough: lock-test-names

### Summary

The verification guides in English and Russian now describe how `aidlc-gate lock` obtains test names, as merged on
the topic branch by the five code bolts of the unit: the `commands.list` profile command, name sources and their
fallback, Go subtests with dynamic names, the static scanner rules, compatibility of existing locks, the
`unreported_tests` signal of the green gate and the known limitations. `memory-bank/verification.yaml` documents the
go profile choice `list: null` with bilingual comments.

### Structure Overview

The configuration reference carries the keys, commands, timeouts, lock result fields and troubleshooting messages;
the loop guide carries the behaviour in new subsections 7.1 (test names of the lock, with Go and scanner parts),
7.2 (compatibility of existing locks) and 7.3 (known limitations), plus the stability step of the green gate.
Both language trees have the same headings, tables, lists, code blocks and the shared anchor `test-names-of-the-lock`.

### Completed Work

- [x] `docs/en/verification/configuration.md` - default skip patterns with `.skipIf(` / `.runIf(` and the compact view; `list` command row, ts example, per-profile `commands.list` table and list command contract; trust model and command timeout cover `list` and the Go subtest run; `aidlc-gate lock` result fields; four troubleshooting rows
- [x] `docs/ru/verification/configuration.md` - same content in Russian
- [x] `docs/en/verification/loop.md` - lock fields `names_source` / `unresolved_titles`; sections 7.1, 7.2, 7.3; stability step with `unreported_tests`
- [x] `docs/ru/verification/loop.md` - same content in Russian
- [x] `memory-bank/verification.yaml` - bilingual comment for `commands.list: null` of the go profile (the ts comment was already present)

### Key Decisions

- **Behaviour as merged, not as planned**: every statement was checked against `lock.ts`, `list-tests.ts`, `test-scan.ts`, `go-subtests.ts`, `green.ts`, `config.ts` and `commands-gates.ts` of the topic branch.
- **Limitations list**: findings deferred by an earlier bolt and fixed by a later one (runner->scan fail-closed, `.each` suite level with a non-literal title, one-line warnings, skip-aware runner comparison, Go owner ranges and package helpers, regex-aware suite bounds, all-conditional files, `skipIf` counted as a marker) are described as behaviour; findings still deferred or accepted as limitations (f-26d1db88a0fb, f-de33c6e7dd84, f-8ba02580bc2a, f-68f65c17f663, f-c1445df70a38, f-ea2a3a229f29, f-58b495357c21, f-a5240ebf8a6a, f-b2f61e539d53, f-71678f89efe6, f-1cf8b0bc692b, f-ada403c4b7b2, importer match by last path element) are listed in 7.3 or in 7.2.
- **Snapshot of skip patterns**: the new default skip patterns apply to bolts initialized after the change, because `aidlc-gate init` stores the resolved patterns in the configuration snapshot; the compact count applies to every bolt.
- **README files**: unchanged; they only link to the guides and do not describe the lock.
- **Formatting**: the edited files keep the existing layout; they were not prettier-clean before the change either.

### Deviations from Plan

None.

### Dependencies Added

None.

### Developer Notes

The anchor `test-names-of-the-lock` is shared by both loop guides and referenced from section 3.3 of both
configuration references.
