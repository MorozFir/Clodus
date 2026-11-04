---
stage: report
bolt: human-interface-ansi-c-quoting-93c27685
created: 2026-11-05T11:00:00Z
---

# Verification Report - human-interface-ansi-c-quoting-93c27685

Source: `aidlc-gate report --bolt human-interface-ansi-c-quoting-93c27685 --json`.

## Rounds

| Round | Roles | Decision | Reasons | Load-bearing open |
|-------|-------|----------|---------|-------------------|
| 1 | security: ok, functional: ok, edge-case: ok | done | single-round | 1 |

## Gate results

| Gate | Attempt | Result | Reviewed tree | Lock epoch | Changed-line coverage |
|------|---------|--------|---------------|------------|-----------------------|
| red | 1 | pass (exit 0, mode planned) | - | - | - |
| green | 1 | pass (exit 0) | ba40043cb861ff4793f409150318881041d6c401 | 1 | 0.858 |

## Findings by status

All 5 findings are OPEN (0 FIXED, 0 REFUTED, 0 ACCEPTED).

| Id | Severity | Tally | Title | Location |
|----|----------|-------|-------|----------|
| f-6e38af0037dc | critical | confirmed (load-bearing) | Decoded NUL keeps the rest of the word, the zsh session shell truncates it | shell.ts:281 |
| f-0196678b307a | high | confirmed | Bash `\x{HH}` escape left undecoded hides absolute redirect targets and sed -i | shell.ts:248 |
| f-463848203674 | high | unverified | decodeAnsiC does not decode the brace hex form `\x{H...}` | shell.ts:248 |
| f-37409fec36cb | low | confirmed | The `$$`-before-quote rule is untested | shell.ts:1024 |
| f-2b672ab14e74 | info | - | `\u`/`\U` above 0x7F decoded as Unicode regardless of locale | shell.ts:252 |

Findings f-0196678b307a and f-463848203674 report the same defect (`\x{...}` undecoded).

## Test lock

Epoch 1, 642 files, no amendments. Tests: 8 in `ansi-c-quoting.test.ts` (AC-1 and AC-2, two property tests).

## Residual risks

The open findings above. Finding f-6e38af0037dc: the word the parser yields for `$'...\0...'` differs from the word the session shell (zsh) passes, so a guard can judge another word than the one executed.

## Manual criteria

none

## CP-C Options

1. approve with every finding accepted or deferred
2. fix pass for f-6e38af0037dc, f-0196678b307a, f-463848203674 (`aidlc-gate fix-pass`)
3. accept or defer the remaining findings
