---
stage: plan
bolt: human-interface-sed-whitespace-93c27685
created: 2026-11-04T20:10:00Z
---

# Plan - human-interface

## Objective

Read the end of a `sed` label (`:`, `b`, `t`, `T`) the way GNU sed reads it, so that a write or run command after a
label ended by CR, VT or FF is never hidden behind a text command, and cover named labels followed by blanks and `}`.
Story: `sed-label-whitespace`. Closes f-0ebf1edd39f9, f-e85a0b50b3c9 and f-72362571037b.

## Criteria

### sed-label-whitespace

- `sed-label-whitespace#AC-1`: **Given** a `sed` script whose `b`, `t`, `T` or `:` label is followed by CR, VT or FF, a text command (`a`, `i`, `c`) and then `;` with a `w`, `W`, `e` or `s///w` command, **When** the worker read rule checks it, **Then** the script is a problem under every reading of where the label ends (f-0ebf1edd39f9, f-e85a0b50b3c9)
- `sed-label-whitespace#AC-2`: **Given** scripts with named labels, blanks and `}` after the label, **When** the worker read rule checks them, **Then** the write or run command after the label is found, and scripts that only print stay allowed (f-72362571037b)
- Edge cases: `none`

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/hook/worker-read-forms.ts`
- `test_globs`: `integrations/specsmd/src/hook/sed-label-whitespace.test.ts`, `integrations/specsmd/src/hook/guard-high-fixes.test.ts`, `integrations/specsmd/testdata/human-interface-sed-whitespace-93c27685/**`
- `stub_files`: none (no new exports; tests use `sedScriptProblem` and `sedReadProblem`)
- Public interfaces touched: `sedScriptProblem(script)`, `sedReadProblem(args)` of `worker-read-forms.ts` (signatures unchanged)

Approach: a label end is read under every plausible reading: GNU `isspace` (blank, tab, newline, CR, VT, FF) or `;`,
the earliest end that also stops at `}`, and the older readings that stop only at blank, tab, `;`, newline (a label that
contains CR, VT or FF). Every distinct end is checked as the start of a reading.

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `sed-label-whitespace#AC-1` | sed-label-whitespace.test.ts :: cross product of label, name, CR/VT/FF, text command and writer through `sedScriptProblem` and `sedReadProblem` | red before the change |
| `sed-label-whitespace#AC-2` | sed-label-whitespace.test.ts :: named labels with blanks and `}`: writers found, print-only scripts allowed | print-only scripts guard against over-blocking |

## Properties

- `sed-label-whitespace#AC-1`: For any label command in `b`, `t`, `T`, `:`, any name, any separator in CR, VT, FF, any text command in `a`, `i`, `c` and any writer, `sedScriptProblem` SHALL report a problem for `<label><name><separator><text>;<writer>`.
- `sed-label-whitespace#AC-2`: For any print-only script built from labels, blanks and `}`, `sedScriptProblem` SHALL return `null`.

## Security Surface

- Entry points: the command line of a worker Bash call that matches the `sed -n` read rule (`sedReadProblem`).
- Trust boundaries: worker command text (untrusted) to the allow decision of the pre-tool-use hook.
- Sinks: `sed` commands `w`, `W`, `e`, `s///w`, `s///e` (file write, program run) reached after a hidden label end.

## Loop Settings

- Review: one review round after the green gate, at the end of the bolt (`loop.rule_version` 2 of the snapshot)
- `max_fix_passes`: 1 (project default)
- Justification: one production file, two criteria, security-relevant guard; the default fix pass is enough.

## Loop Overrides

none

## Prior Decisions

none consulted that constrain this bolt (`memory-bank/standards/decision-index.md` not read as absent from the brief; findings context is `memory-bank/bolts/human-interface-guard-high-fixes-93c27685/review-findings.md`).
