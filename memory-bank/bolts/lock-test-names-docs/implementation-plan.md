---
stage: plan
bolt: lock-test-names-docs
created: 2026-10-11T18:53:00Z
---

## Implementation Plan: lock-test-names

### Objective

Document in `docs/en/verification/` and `docs/ru/verification/` (identical content) how `aidlc-gate lock` obtains
test names, as merged on `fix/gate-test-scan-each` by the five code bolts of unit `lock-test-names`
(runner-list, go-subtests, unreported-signal, skip-markers, go-helpers), and add bilingual comments for
`commands.list` of both profiles to `memory-bank/verification.yaml` (story document-lock-test-names, FR-6).

### Deliverables

- `docs/{en,ru}/verification/configuration.md`:
  - 3.2: default `skip_patterns` extended with `.skipIf(` and `.runIf(`; matching on a compact code view.
  - 3.3: `commands.list` row (used by `aidlc-gate lock`, `{out}`), ts profile example with `list`, go profile
    choice (`list: null`); trust model lists `list`; command timeout applies to the list command and Go subtest runs.
  - 5.2: `aidlc-gate lock` result fields `warnings` and `names_sources`.
  - 7: troubleshooting rows for lock warnings and refusals (`names source changed from runner to scan`,
    unreported locked tests).
- `docs/{en,ru}/verification/loop.md`:
  - 7: new subsection "Test names of the lock": name sources (`runner`, `scan`), per-file fallback and reasons,
    `names_source` / `unresolved_titles`, conditional-skip files, Go dynamic subtests (package-wide helpers, owner
    ranges of Benchmark/Fuzz/Example, runs without subtests), static scanner rules (`.each` / `.for` titles in all
    forms, member calls ignored, regex literals for suite bounds), compatibility of existing locks (old locks read as
    `scan`, names not compared on unchanged sha256, additive check within one source, runner->scan of a changed file
    refused unless amended, `source_transitions`, `unchanged_name_changes`), Known limitations.
  - 8: stability step reports `unreported_tests` (`not-in-report`, `names_source`), separate from flaky tests.
- `memory-bank/verification.yaml`: bilingual comment for `commands.list: null` of the go profile (ts already set).
- README files: checked; they do not describe the lock in detail, so no change.

### Dependencies

- Merged code of the five lock-test-names bolts on the topic branch: source of truth for the documented behaviour.
- Bolt documents (vc-01..vc-04, review-findings.md): dispositions of deferred findings for the limitations list.

### Technical Approach

Read `lock.ts`, `list-tests.ts`, `test-scan.ts`, `go-subtests.ts`, `green.ts`, `config.ts`, `commands-gates.ts`;
describe observable behaviour only (no internals). Findings deferred by earlier bolts and fixed by later ones are
not listed as limitations; findings still deferred or accepted as documented limitations are. Russian text is a
line-by-line translation with the same headings, tables and code blocks.

### Acceptance Criteria

- [ ] Both language trees describe `commands.list` for ts and go, `names_source`, `unresolved_titles`,
  `unreported_tests` and the compatibility of existing locks, in the same files with the same sections.
- [ ] The configuration key table lists `commands.list` for both profiles.
- [ ] `memory-bank/verification.yaml`: ts profile sets `commands.list: [npx, vitest, list, "--json={out}"]`, the go
  profile documents its choice; both with bilingual EN/RU comments.
- [ ] No source code changes; no mention of agents in docs.
