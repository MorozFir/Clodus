---
stage: plan
bolt: bash-guard-hardening-arith-substitution-ba4ddd98
created: 2026-10-12T12:20:00Z
---

# Plan - bash-guard-hardening

## Objective

Remove the quote-state desync of the arithmetic scan in `shell.ts` deferred at the round 4 budget escalation of bolt
`bash-guard-hardening-ambiguous-parens-ba4ddd98` (findings f-18531c1bcf20, f-8bce22027480, f-73c04846edef,
f-746d7d8e2d28, f-99cc1d9fbf5f, f-a270e124dbfe, f-d7fbc8a4b06a). Bash expands arithmetic text like double-quoted
text, so every unescaped `$(` and backtick inside `((`/`$((`/`$[` is a substitution that runs, whatever quote
characters precede it. The fix has three parts:

1. `arithmeticSubstitutions` drops the single-quote parity (`quoted`, `cut` parity) and treats every `$(`/backtick as a
   substitution whose command is inspected; an unclosed one fails closed (`unparsable`).
2. `closeArithmetic` decides arithmetic against nested subshells the way bash does: the parenthesis opened last by
   `((` is matched, and the text is arithmetic only when its closing `)` is directly followed by a second `)`; quoted
   strings, backticks and `$( )` inside are skipped as units.
3. The read-only role allowlist in `bash-rules.ts` sees the commands of adjacent-paren subshells and denies an
   ambiguous line; `ambiguous` is renamed `isAmbiguous`; base-N constants (`16#gh`) are not git words; the comment
   about backslash + CR LF no longer calls it a line continuation.

Story: `arith-substitution-scan`.

## Criteria

### arith-substitution-scan

- `arith-substitution-scan#AC-1`: **Given** `((cd sub) && (echo "'" '$(' ; git push --force origin main; echo ')'))`, **When** the guard checks the line, **Then** it is denied
- `arith-substitution-scan#AC-2`: **Given** arithmetic text with a double-quoted `'`, a single-quoted backslash, or a quoted backtick or `$(` followed by a git command, **When** the guard checks it, **Then** the git command is inspected or the line is denied with rule `unresolvable`; no quote-parity toggling decides what is skipped
- `arith-substitution-scan#AC-3`: **Given** `((` text, **When** the parser decides between an arithmetic command and nested subshells, **Then** it follows bash: arithmetic only when the matching `))` closes adjacent; tests expecting the previous classification are updated with the reason
- `arith-substitution-scan#AC-4`: **Given** a read-only role and a command inside adjacent-paren subshells such as `((git push))`, **When** the role allowlist checks it, **Then** the inner command is seen and checked (f-746d7d8e2d28)
- `arith-substitution-scan#AC-5`: **Given** plain arithmetic such as `(( i++ ))`, `x=$(( a + 1 ))` and base-N constants like `16#gh`, **When** the guard checks them, **Then** they are allowed (f-99cc1d9fbf5f)
- `arith-substitution-scan#AC-6`: **Given** a backslash followed by CR LF, **When** described in comments, **Then** it is not called a shell line continuation; the boolean field `ambiguous` is renamed with an is/has prefix (f-d7fbc8a4b06a, f-a270e124dbfe)

The story has no edge-case section. The `#EC-n` entries are derived from the findings; each refines the criterion
named in its first words and is covered by the tests of that criterion.

- `arith-substitution-scan#EC-1` (AC-2, f-8bce22027480): a single quote inside double quotes, `'\'`, or an inspected substitution whose span holds a double-quoted single quote, followed by a quoted `$(git push --force origin main)` or backtick form in `((` text -> denied (inspected substitution or rule `unresolvable`); the inspected command text equals the substitution text
- `arith-substitution-scan#EC-2` (AC-2, f-73c04846edef): `echo $(( $(echo "'") + $(git rev-list --count HEAD) ))` -> the git substitution is judged by the git rules as before (allowed on a topic branch)
- `arith-substitution-scan#EC-3` (AC-2): an unclosed `$(` or backtick in arithmetic text -> not parsable; denied when a git word follows
- `arith-substitution-scan#EC-4` (AC-3): `((cd sub) && (git status))`, `$((echo a) | cat)`-style lines read as nested subshells or a substitution are scanned as commands; `$(( (1) + (2) ))` and `(( (a) + (b) ))` stay arithmetic
- `arith-substitution-scan#EC-5` (AC-4): a read-only role with `((cd sub) && (git push))`, also inside `bash -c '...'`, and with an ambiguous arithmetic line -> denied; `(( i++ ))` stays allowed for the role as before
- `arith-substitution-scan#EC-6` (AC-5): `16#gh`, `36#git`, `64#git` constants in `$(( ))`/`(( ))` -> allowed; `$(( 1 )) git push` style text outside arithmetic is judged by the git rules

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default); the bolt changes only `shell.ts`,
  `git-rules.ts` and `bash-rules.ts` in `integrations/specsmd/src/hook/`
- `test_globs`: profile defaults (`integrations/specsmd/**/*.test.ts`, `testdata/**`, `**/test-helpers.*`, `test/**`,
  `vitest.config.*`); tests are limited to `owned_paths` (`shell*.test.ts`, `git-rules*.test.ts`,
  `bash-rules*.test.ts`, `guard-*.test.ts`)
- `stub_files`: none (no new exported symbols; the tests call the existing exports `checkGit`, `checkBash` and
  `parseCommandLine`; the renamed field `isAmbiguous` is read from the `parseCommandLine` result)
- `owned_paths` (set in `bolt.md`): `shell.ts`, `shell*.test.ts`, `git-rules.ts`, `git-rules*.test.ts`,
  `bash-rules.ts`, `bash-rules*.test.ts`, `guard-*.test.ts` in `integrations/specsmd/src/hook/`
- Public interfaces touched: `ParsedCommandLine.ambiguous` -> `ParsedCommandLine.isAmbiguous` (present only when
  true); the `checkGit` and `checkBash` decisions

## Planned Traceability

Test file: `integrations/specsmd/src/hook/guard-hardening-arith.test.ts`; test names are static strings. Tests of the
previous bolt that encode the old classification are updated in the test stage; the reason is recorded in
`vc-02-test-plan.md`.

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `arith-substitution-scan#AC-1` | `guard-hardening-arith.test.ts` :: the line of the criterion is denied | |
| `arith-substitution-scan#AC-2` | `guard-hardening-arith.test.ts` :: double-quoted quote, single-quoted backslash, quoted backtick and `$(` before a git command | |
| `arith-substitution-scan#AC-3` | `guard-hardening-arith.test.ts` :: nested subshells vs adjacent arithmetic | |
| `arith-substitution-scan#AC-4` | `guard-hardening-arith.test.ts` :: read-only role with adjacent-paren subshells | |
| `arith-substitution-scan#AC-5` | `guard-hardening-arith.test.ts` :: plain arithmetic and base-N constants are allowed | partly passes at red: unplanned regression tests, shown as `proved` |
| `arith-substitution-scan#AC-6` | `guard-hardening-arith.test.ts` :: `parseCommandLine` reports `isAmbiguous` | comment wording is `manual` (not testable) |
| `arith-substitution-scan#EC-1` .. `#EC-6` | `guard-hardening-arith.test.ts` :: one group per entry | |

## Properties

- `arith-substitution-scan#AC-2`: For any arithmetic text, quote characters (`'`, `"`) before a `$(` or backtick
  SHALL NOT change whether that substitution is inspected: the command text of every unescaped `$(...)` and
  backtick pair in the text appears in the parsed substitutions.
- `arith-substitution-scan#AC-5`: For any arithmetic construct whose text holds neither a git word nor a
  substitution with a git command, the guard SHALL give the same decision as for the line without the construct.

## Security Surface

- Entry points: the Bash command string of `aidlc-hook pre-tool-use` (model-written, untrusted).
- Trust boundaries: Bash text -> `scan` / `arithmeticSubstitutions` / `closeArithmetic` in `shell.ts` -> `checkGit`
  and `checkBash` decisions.
- Sinks: the allow/deny decision (a false allow lets a denied git command or a write by a read-only role run
  unseen); no file or process is written by this code.

## Loop Overrides

none

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist; no prior decisions constrain this bolt. The findings are
deferred from the round 4 escalation of bolt `bash-guard-hardening-ambiguous-parens-ba4ddd98`, which asks for a
minimal, general fix that lets the loop converge.
