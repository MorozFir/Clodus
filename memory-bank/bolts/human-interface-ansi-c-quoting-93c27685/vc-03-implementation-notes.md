---
stage: implement
bolt: human-interface-ansi-c-quoting-93c27685
created: 2026-11-05T11:00:00Z
---

# Implementation Notes - human-interface

## Summary

The word reader of `parseCommandLine` in `shell.ts` now decodes ANSI-C quoted words (`$'...'`) the way Bash decodes
them before a program receives the word, which closes finding f-413b69fdd1b9. The sed read rule therefore receives the
decoded script or option, and its existing script and option checks refuse hidden `w`, `W`, `e`, `s///w`, `s///e`,
`-i`, `--in-place`, `-f` and `--expression=` forms. An ANSI-C quoted word that does not close makes the line unparsable,
so the read rule refuses it. `worker-profile.ts` is unchanged. All 8 tests of `ansi-c-quoting.test.ts` pass.

## Files Changed

- [x] `integrations/specsmd/src/hook/shell.ts` - The command line parser. It has four new private helpers: one finds the
  closing quote of an ANSI-C quoted string, where a backslash escapes the next character so `\'` does not close it; one
  skips a `$$` pair or an ANSI-C quoted string inside nested constructs; one reads at most N octal or hex digits; one
  decodes ANSI-C text. The main scan loop has a new branch for `$'` that appends the decoded text to the current word.
  It marks the word as quoted: not a descriptor prefix, and a leading `~` is literal. A `$'` that does not close sets
  `unparsable`. The scan loop also tracks an unquoted plain `$` to tell when a `$` is the second half of `$$`. The
  scanners `closeArithmetic`, `closeBrace`, `closeBracket` and `closeParen` skip `$'...'` with the same escape rule,
  and skip `$$` as a pair. A substitution, parameter expansion or arithmetic text that contains `\'` inside `$'...'`
  therefore ends where Bash ends it.

## Decisions

- **Decode instead of rejecting `$'`**: the story allows either. Decoding was chosen as planned. It keeps legitimate
  ANSI-C spellings of allowed commands allowed, which AC-2 requires for the twins of plain commands. It also gives every
  other check that reads parsed words (git rules, path rules, read forms) the words Bash passes.
- **Decoding follows Bash `ansicstr`**: named escapes `\a \b \e \E \f \n \r \t \v \\ \' \" \?`. `\ooo` reads one octal
  digit and up to two more, and the value is masked to one byte. `\xHH` reads at most 2 hex digits. `\uHHHH` reads at
  most 4 hex digits and `\UHHHHHHHH` at most 8. `\cX` gives the control character of the uppercased `X`, `\c?` gives
  DEL, and `\c\\` consumes both backslashes. An unknown escape, and `\x`, `\u`, `\U` or a final `\c` without their
  operand, keep the backslash and the character. A code point above U+10FFFF is written back as a `\U` escape with 8
  hex digits.
- **NUL ends only the ANSI-C segment**: a decoded NUL (`\0`, `\x00`, `\u0000`, `\c@`) drops the rest of that
  `$'...'` segment. Bash builds the segment as a C string and then joins it with the rest of the word, so text after
  the closing quote still joins the word.
- **Byte values as Latin-1 characters**: `\xHH` and `\ooo` produce a byte. Values below 0x80 are the ASCII character.
  Higher values are the character with the same code, because a JavaScript string holds characters. `\u` and `\U`
  produce the Unicode character, which assumes a UTF-8 locale.
- **`$$` before a quote**: Bash reads `$$` as a pair, so in `$$'x'` the quote is a plain single quote and not ANSI-C
  quoting. The main loop keeps its existing handling of `$$(`, `$${` and `$$((`. Only the ANSI-C decision depends on
  the pair.
- **ANSI-C inside double quotes is literal**: `"$'x'"` stays `$'x'`, as in Bash. The double-quote reader is unchanged.

## Deviations

- The plan names only the word reader. The boundary scanners `closeParen`, `closeBrace`, `closeBracket` and
  `closeArithmetic` were also taught to skip `$'...'` and `$$`. Without that, a `\'` inside an ANSI-C string within
  `$( )` or `${ }` would make the scanner end the substitution where Bash does not. The public interface is unchanged.

## Conflicts Raised

None

## Green Gate

- Last green report: not run in this attempt; the green gate is run by the orchestrator.
- Attempts in this round: 1

## Dependencies Added

None

## Developer Notes

- Test runs: `ansi-c-quoting.test.ts`, `shell.test.ts`, `worker-profile.test.ts` and `sed-label-whitespace.test.ts`
  pass (4 files, 107 tests). A run of all of `src/hook` passes 63 of 66 files. The 28 failing tests are in
  `hook-cli.test.ts`, `hook-spawn.test.ts` and `bash-rules-autonomy-hook.test.ts`. These tests spawn the hook process,
  which inherits the worker environment of this bolt session and applies this bolt's permission profile. The deny
  reasons quote `run/permissions.json` of this bolt, so the cause is the environment, not the parser.
- Typecheck, eslint and prettier could not run under the bolt's permission profile. Long lines were wrapped by hand to
  the prettier width. They need to run in the green gate.
