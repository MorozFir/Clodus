---
stage: plan
bolt: human-interface-ansi-c-quoting-93c27685
created: 2026-11-05T09:00:00Z
---

# Plan - human-interface

## Objective

Decode ANSI-C quoting (`$'...'`) in `parseCommandLine` so that the words seen by the worker read rule are the words the
shell passes to `sed`. Today the parser appends `$` and the raw text between the quotes, so escapes (`\n`, `\r`, `\xHH`,
`\ooo`, `\uHHHH`) stay undecoded and the sed script or option the rule checks differs from the one that runs.
Story: `ansi-c-quoting-in-sed-rule`. Closes f-413b69fdd1b9.

## Criteria

### ansi-c-quoting-in-sed-rule

- `ansi-c-quoting-in-sed-rule#AC-1`: **Given** a worker command `sed -n` whose script or option is written as `$'...'` (for example `$':x\re\x20touch\x20/tmp/pwned'`, `$'#\nw/tmp/out'`, `-e p $'-i'`), **When** the worker read rule checks it, **Then** the command is refused (f-413b69fdd1b9)
- `ansi-c-quoting-in-sed-rule#AC-2`: **Given** `sed -n` commands without `$'`, **When** checked, **Then** the result is unchanged
- Edge cases: `none`

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/hook/shell.ts`, `integrations/specsmd/src/hook/worker-profile.ts`
- `test_globs`: `integrations/specsmd/src/hook/ansi-c-quoting.test.ts`, `integrations/specsmd/src/hook/shell.test.ts`, `integrations/specsmd/src/hook/worker-profile.test.ts`, `integrations/specsmd/testdata/human-interface-ansi-c-quoting-93c27685/**`
- `stub_files`: none (no new exports; tests use `parseCommandLine` and the worker profile check through `bashProblem` callers)
- Public interfaces touched: `parseCommandLine(text)` of `shell.ts` (signature unchanged; words that contain `$'...'` are decoded), the Bash check of `worker-profile.ts`

Approach: decode `$'...'` in the word reader of `shell.ts` as Bash does (`\a \b \e \E \f \n \r \t \v \\ \' \" \?`,
`\ooo`, `\xHH`, `\uHHHH`, `\UHHHHHHHH`, `\cX`; unknown escape keeps backslash and character; text after a decoded NUL
ends the word text as in Bash). The sed read rule then sees the decoded script or option, so the existing script and
option checks refuse it. A `$'` that cannot be closed makes the line unparsable (fail closed). `'$p'` (no `$'`) stays
single-quoted text, so commands without `$'` keep their result.

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `ansi-c-quoting-in-sed-rule#AC-1` | ansi-c-quoting.test.ts :: worker profile refuses `sed -n` with `$'...'` script (label end `\r`, `\x20`, comment with `\n` and `w`), option `$'-i'` and `-e$'...'` spellings; parseCommandLine decodes escapes | red before the change |
| `ansi-c-quoting-in-sed-rule#AC-2` | ansi-c-quoting.test.ts :: `sed -n '$p'`, `sed -n 1,3p`, `sed -n '/x/p'` stay allowed with unchanged result | guards against over-blocking |

## Properties

- `ansi-c-quoting-in-sed-rule#AC-1`: For any sed script that the read rule refuses, `$'<script with each special character escaped>'` SHALL be refused too.
- `ansi-c-quoting-in-sed-rule#AC-2`: For any `sed -n` command without `$'`, the result of the worker read rule SHALL equal the result before the change.

## Security Surface

- Entry points: the command line of a worker Bash call (`bashProblem`, `readFormProblem`, `sedReadProblem`).
- Trust boundaries: worker command text (untrusted) to the allow decision of the pre-tool-use hook.
- Sinks: `sed` commands `w`, `W`, `e`, `s///w`, option `-i`, reached through a script hidden by ANSI-C escapes; the same decoding feeds every other check that reads parsed words.

## Loop Settings

- Review: one review round after the green gate, at the end of the bolt (`loop.rule_version` 2 of the snapshot)
- `max_fix_passes`: 1 (project default)
- Justification: two production files, two criteria, security-relevant guard; the default fix pass is enough.

## Loop Overrides

none

## Prior Decisions

none consulted that constrain this bolt (`memory-bank/standards/decision-index.md` not required by the brief; finding context is `memory-bank/bolts/human-interface-sed-whitespace-93c27685/review-findings.md`).
