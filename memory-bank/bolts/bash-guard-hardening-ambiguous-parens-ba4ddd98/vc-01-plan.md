---
stage: plan
bolt: bash-guard-hardening-ambiguous-parens-ba4ddd98
created: 2026-10-11T19:40:00Z
---

# Plan - bash-guard-hardening

## Objective

Close the regression and the parser gaps deferred at the round 4 budget escalation of bolt
`bash-guard-hardening-parsing-ba4ddd98` (findings f-7e1afdfb8c33, f-b34ad7680d87, f-4eff5d88b52b, f-ff0eb924e952,
f-e8cb40b4329c). The fix refuses ambiguity instead of adding parsing heuristics: an arithmetic construct (`((`, `$((`,
`$[`) whose text, outside the command substitutions that are inspected, contains the word `git` or `gh`, and a `${`
expansion still open at a newline in a text that contains such a word, make the line denied with rule `unresolvable`.
Plain arithmetic without those words stays allowed. Story: `ambiguous-paren-fail-closed`.

## Criteria

The story has no edge-case section. The `#EC-n` entries are derived from the deferred findings; each refines the
criterion named in its first words and is covered by the tests of that criterion.

### ambiguous-paren-fail-closed

- `ambiguous-paren-fail-closed#AC-1`: **Given** `((cd sub) && (git push --force origin main))` and `((git checkout dev) && git commit -m "x: y")`, **When** the guard checks the line, **Then** it is denied (rule of the hidden git command or rule `unresolvable`)
- `ambiguous-paren-fail-closed#AC-2`: **Given** a plain arithmetic command such as `(( i++ ))` or `x=$(( a + 1 ))` without git, **When** the guard checks it, **Then** it is allowed
- `ambiguous-paren-fail-closed#AC-3`: **Given** a `((` or `$((` construct whose text contains `git` or `gh` words and cannot be classified unambiguously, **When** the guard checks it, **Then** it is denied with rule `unresolvable`
- `ambiguous-paren-fail-closed#AC-4`: **Given** `#` at line start inside an unclosed multi-line `${ }` and a single quote inside arithmetic text (findings f-4eff5d88b52b, f-e8cb40b4329c, f-ff0eb924e952), **When** a git command follows in the same line set, **Then** the line is denied, not partially skipped
- `ambiguous-paren-fail-closed#EC-1` (AC-1, f-7e1afdfb8c33, f-b34ad7680d87): the `$((` and `((` forms whose parentheses close as an adjacent pair although inner parentheses opened and closed before it (nested subshells or a substitution read as arithmetic), also inside double quotes and inside `bash -c`/`eval` strings -> denied with rule `unresolvable` when the text holds `git` or `gh` as a word
- `ambiguous-paren-fail-closed#EC-2` (AC-2): arithmetic whose only git-like text is a command substitution that is inspected (`$(( $(git rev-list --count HEAD) + 1 ))`) -> the substitution is judged by the git rules as before (allowed on a topic branch); identifiers that merely contain the letters (`git_count`, `digit`) -> allowed
- `ambiguous-paren-fail-closed#EC-3` (AC-4, f-e8cb40b4329c): `echo $(( '$(git push --force origin main)' ))` -> denied (single-quoted text inside arithmetic is not skipped)
- `ambiguous-paren-fail-closed#EC-4` (AC-4, f-4eff5d88b52b, f-ff0eb924e952): a `${` that is still open at a newline in a text that contains `git` or `gh` as a word, for example `ls ${x:-` newline `#$(git push --force origin main)}` -> denied with rule `unresolvable`; a `${ }` closed on its line and a multi-line text without `git`/`gh` stay allowed

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default); the bolt changes only
  `integrations/specsmd/src/hook/shell.ts` and `integrations/specsmd/src/hook/git-rules.ts`
- `test_globs`: profile defaults (`integrations/specsmd/**/*.test.ts`, `testdata/**`, `**/test-helpers.*`, `test/**`,
  `vitest.config.*`)
- `stub_files`: none (no new exported symbols; the tests call the existing exports `checkGit`, `checkBash` and
  `parseCommandLine`)
- `owned_paths` (set in `bolt.md`): `shell.ts`, `shell*.test.ts`, `git-rules.ts`, `git-rules*.test.ts`,
  `guard-*.test.ts` in `integrations/specsmd/src/hook/`
- Public interfaces touched: `ParsedCommandLine` (new optional field `ambiguous`, present only when true) of
  `parseCommandLine` / `parseCommandLineOrdered`; the `checkGit` decision (deny with rule `unresolvable`)

## Planned Traceability

Test file: `integrations/specsmd/src/hook/guard-hardening-parens.test.ts`; test names are static strings.

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `ambiguous-paren-fail-closed#AC-1` | `guard-hardening-parens.test.ts` :: the two lines of the criterion are denied | |
| `ambiguous-paren-fail-closed#AC-2` | `guard-hardening-parens.test.ts` :: `(( i++ ))`, `x=$(( a + 1 ))` and `for ((i=0;i<3;i++)); do :; done` are allowed | passes at red: unplanned regression tests, shown as `proved` |
| `ambiguous-paren-fail-closed#AC-3` | `guard-hardening-parens.test.ts` :: `((` / `$((` / `$[` text with a `git` or `gh` word is denied with rule `unresolvable` | |
| `ambiguous-paren-fail-closed#AC-4` | `guard-hardening-parens.test.ts` :: multi-line `${` with `#` line; single quote in arithmetic | |
| `ambiguous-paren-fail-closed#EC-1` | `guard-hardening-parens.test.ts` :: adjacent-pair forms, double-quoted form, `bash -c` form | |
| `ambiguous-paren-fail-closed#EC-2` | `guard-hardening-parens.test.ts` :: inspected substitution in arithmetic, identifiers with the letters | passes at red: unplanned regression tests |
| `ambiguous-paren-fail-closed#EC-3` | `guard-hardening-parens.test.ts` :: quoted substitution in `$(( ))` | |
| `ambiguous-paren-fail-closed#EC-4` | `guard-hardening-parens.test.ts` :: open `${` at newline with and without git words | |

## Properties

- `ambiguous-paren-fail-closed#AC-3`: For any arithmetic construct (`((`, `$((`, `$[`) whose text outside inspected
  command substitutions contains `git` or `gh` as a word, the guard SHALL deny the line with a reason that starts with
  `git guard [unresolvable]`.
- `ambiguous-paren-fail-closed#AC-2`: For any arithmetic construct whose text holds neither word, the guard SHALL give
  the same decision as for the line without the construct.

## Security Surface

- Entry points: the Bash command string of `aidlc-hook pre-tool-use` (model-written, untrusted).
- Trust boundaries: Bash text -> `scan` in `shell.ts` -> `checkGit` decision.
- Sinks: the allow/deny decision (a false allow lets a git command denied by the rules run unseen); no file or process
  is written by this code.

## Loop Overrides

none

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist; no prior decisions constrain this bolt. The round 4
escalation of bolt `bash-guard-hardening-parsing-ba4ddd98` defers the five findings to this bolt and asks for a minimal,
general fix that fails closed.
