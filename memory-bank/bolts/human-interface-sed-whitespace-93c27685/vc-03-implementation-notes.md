---
stage: implement
bolt: human-interface-sed-whitespace-93c27685
created: 2026-11-04T23:20:00Z
---

# Implementation Notes - human-interface

## Summary

The `sed` script checker in `worker-read-forms.ts` now reads the end of a `:`, `b`, `t` or `T` label under four
readings instead of two, and it treats carriage return, vertical tab and form feed as command separators the way GNU
sed does. A write or run command after a label ended by CR, VT or FF is found under the GNU reading, and a writer after
a text command is found under the older reading where the label takes the CR, VT or FF. This closes findings
f-0ebf1edd39f9, f-e85a0b50b3c9 and f-72362571037b. The 7 tests of `sed-label-whitespace.test.ts` pass, and the
2 tests of `guard-high-fixes.test.ts` and the 14 tests of `human-interface-guards.test.ts` still pass.

## Files Changed

- [x] `integrations/specsmd/src/hook/worker-read-forms.ts` - checks the scripts of the `sed -n` read rule. A new
  constant lists the GNU `isspace` characters. A new constant lists the stop characters of the four label readings.
  `skipBlanks` skips blank and tab only. It is used before a label, after an address, around `,` and `!`, and before
  the count of a print command. `skipSpaces` now skips every GNU space character and is used only at the boundary
  between commands. The standalone `labelEnd` function is removed. `ScriptIndex.gnuLabelEnd` is replaced by
  `ScriptIndex.labelEnds`, which returns one end for each reading from a lazily built shared stop table.
  `sedReadingProblem` continues at the earliest end and pushes every other distinct, unchecked end as a new start. The
  doc comments of `sedScriptProblem`, `sedReadingProblem` and the changed helpers are updated in English and Russian.

## Decisions

- **Four label readings**: the earliest end stops at any GNU space character, `;` or `}`. The GNU end stops at any
  space character or `;`. The two older readings stop at a blank, tab, `;` or newline, one with `}` and one without.
  The criterion asks for a problem "under every reading". The GNU reading alone would read the text form of AC-1
  (label, CR/VT/FF, `a`, `;`, writer) as one text command. The older readings alone would hide a direct writer after
  CR/VT/FF inside the label. The old reading without `}` is needed for a block closed after a label ended by CR, VT or
  FF (finding f-72362571037b). Rejecting CR, VT and FF outright, the other option in the story's technical notes, was
  not taken: it would block print-only scripts such as `:x` followed by CR and `p`, which the tests require to stay
  allowed.
- **Blanks before a label are blank and tab only**: this matches GNU `in_nonblank`. A CR, VT or FF right after the
  label command therefore gives an empty label under the GNU and earliest readings. The reading then resumes at that
  character, which the command boundary skips.
- **CR, VT and FF as separators only between commands**: GNU sed skips every `isspace` character and `;` between
  commands. Inside a command (after an address, `!`, or a print command), only blank and tab are skipped. A CR, VT or
  FF after a print command is skipped at the next command boundary, so `p\rp` is allowed by the checker. GNU sed
  rejects such a script, so nothing is written (finding f-c2633694dd56; corrected after the review round).
- **Linear time kept**: every reading looks up its label end in a table built once per script, so no label does a
  slice-and-search scan. The checked-offset set and the start list stay as they were. A label adds at most three new
  starts, and an end already checked or equal to the earliest end is not added.

## Deviations

None. The plan's approach (GNU `isspace` or `;`, earliest end with `}`, older readings at blank, tab, `;` and newline)
is implemented as written. The older readings come in two variants, with and without `}`.

## Conflicts Raised

None

## Green Gate

- Last green report: none yet (the gate is run by the orchestrator; `verification/gates/` holds only red reports)
- Attempts in this round: 1

## Dependencies Added

None

## Developer Notes

- `npm run typecheck` and `npm run lint` pass with zero warnings. `prettier --check` and `npm run format:check` are
  outside the bolt's permission profile and were not run. The changed lines were written to the default prettier
  settings (`.prettierrc.json` is empty).
- Not covered by tests: GNU accepts CR before a newline in `s` flags, while the checker reports a CR among `s` flags as
  an unknown flag. That behavior is unchanged and is stricter than GNU.
