---
stage: test
bolt: human-interface-ansi-c-quoting-93c27685
created: 2026-11-05T10:00:00Z
---

# Test Plan - human-interface

## Summary

One test file, `integrations/specsmd/src/hook/ansi-c-quoting.test.ts`, holds 8 tests: 6 example tests built on case
tables and 2 property tests (fast-check, run with `fc.check` so that a counterexample fails an assertion). There are
two describe blocks, one for each criterion. The tests call these existing exports:

- `parseCommandLine` of `shell.ts`
- `readFormProblem` and `sedReadProblem` of `worker-read-forms.ts`
- `preToolUse` of `pre-tool-use.ts`, with the `makeWorkerFixture` worker fixture (an Orca worker of a bolt whose profile
  allows `Bash(sed -n:*)`)

The helper `readRuleProblem(line)` mirrors the sed part of `bashProblem`: an unparsable line is a problem, otherwise the
first `readFormProblem` of its simple commands. The plan adds no interfaces, so no stubs were written.

All 8 tests fail on the current code with an `AssertionError`. The cause is always the same: `parseCommandLine` appends
`$` and the raw text between the quotes, so ANSI-C escapes are never decoded. The tests in AC-2 assert the plain
commands first. Those assertions already pass, so each AC-2 test fails only on its ANSI-C twin or ANSI-C spelling.

The expected behavior comes from the criteria and from Bash:

- Bash decodes `$'...'` before it passes the word to `sed`. The read rule must therefore check the decoded script or
  option. Examples: `:x\re touch /tmp/pwned` is a label ended by CR followed by `e`, `#\nw/tmp/out` is a comment
  followed by `w`, and `-i` is in-place editing. All three are refused.
- The escapes are decoded as Bash decodes them:
  - named escapes: `\a \b \e \E \f \n \r \t \v \\ \' \" \?`
  - `\xHH` with at most 2 hex digits, `\ooo` with at most 3 octal digits, `\uHHHH`, `\UHHHHHHHH` and `\cX`
  - an unknown escape keeps the backslash and the character
  - a decoded NUL ends the word text, and adjacent quoted and bare parts join into one word
- `\'` does not close the word. A `$'` word that never closes makes the line unparsable, so it is refused (fail closed).
- Commands without `$'` (`'$p'`, `"$p"`, `\$p`, `1,3p`, `'/x/p'`) keep their words and their allow or deny result.
  Their twins, written as `$'...'` that decodes to the same words, get the same words and the same result.

## Tests

- `integrations/specsmd/src/hook/ansi-c-quoting.test.ts`, `ansi-c-quoting-in-sed-rule#AC-1`, 5 tests:
  - Decoding: a case table of 17 lines checked through `parseCommandLine`. It covers the finding triggers, the named
    escapes, `\xHH` (and its 2-digit limit), `\ooo` (and its 3-digit limit), `\uHHHH`, `\UHHHHHHHH`, `\cX`, `\'`, `\\`,
    unknown escapes, adjacency, the empty `$''` and the NUL cut.
  - Fail closed: an ANSI-C word left open by `\'`, or never closed, is unparsable and refused by the read rule.
  - Read rule: 20 `sed -n` lines with hidden scripts or options are all refused. The scripts are a label or branch
    ended by an escaped CR or FF followed by `e` or `W`, and a comment ended by an escaped newline followed by `w`.
    They are written with `\r`, `\x0d`, `\015`, `\u000d` and `\U0000000d`, as the first operand, as `-e`, `-e$'...'`,
    `--expression=` and `--expression`. The options are `-i`, `\x2di`, `-\151`, `--in-place`, `-f/tmp/script` and
    `--expression=w ...`.
  - Worker path: 8 trigger lines issued by an Orca worker through `preToolUse` are all denied.
  - Property: for any script the read rule refuses, the ANSI-C quoted form is refused too.
- `integrations/specsmd/src/hook/ansi-c-quoting.test.ts`, `ansi-c-quoting-in-sed-rule#AC-2`, 3 tests:
  - Parse level: 11 `sed -n` commands without `$'`, 8 allowed and 3 denied, keep their words and their read rule
    result. Their ANSI-C twins give the same words and result. Six lines with `$` or quotes that are not ANSI-C quoting
    keep their words: `'$p'`, `"$'x'"`, `\$'x'`, `"$"'x'`, `$p` and `'\x41'`.
  - Worker path: the same 11 commands get the same allow or deny decision from `preToolUse`, and so do their twins.
  - Property: for any script, its single-quoted spelling keeps its words and read rule result, and its ANSI-C spelling
    is read as the same words.

## Stubs

None. `stub_files` in the plan is `none`, and the tests use only existing exports.

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "ansi-c-quoting-in-sed-rule#AC-1":
    tests:
      - "integrations/specsmd/src/hook/ansi-c-quoting.test.ts::ansi-c-quoting-in-sed-rule#AC-1: sed -n with an ANSI-C quoted script or option is refused > f-413b69fdd1b9 parseCommandLine decodes the escapes of ANSI-C quoted words as Bash does"
      - "integrations/specsmd/src/hook/ansi-c-quoting.test.ts::ansi-c-quoting-in-sed-rule#AC-1: sed -n with an ANSI-C quoted script or option is refused > f-413b69fdd1b9 parseCommandLine marks an ANSI-C quoted word that does not close as unparsable"
      - "integrations/specsmd/src/hook/ansi-c-quoting.test.ts::ansi-c-quoting-in-sed-rule#AC-1: sed -n with an ANSI-C quoted script or option is refused > f-413b69fdd1b9 the sed read rule refuses sed -n calls whose script or option is ANSI-C quoted"
      - "integrations/specsmd/src/hook/ansi-c-quoting.test.ts::ansi-c-quoting-in-sed-rule#AC-1: sed -n with an ANSI-C quoted script or option is refused > f-413b69fdd1b9 a bolt worker running sed -n with an ANSI-C quoted script or option is denied"
      - "integrations/specsmd/src/hook/ansi-c-quoting.test.ts::ansi-c-quoting-in-sed-rule#AC-1: sed -n with an ANSI-C quoted script or option is refused > f-413b69fdd1b9 property: a sed script the read rule refuses stays refused when written as an ANSI-C quoted word"
  "ansi-c-quoting-in-sed-rule#AC-2":
    tests:
      - "integrations/specsmd/src/hook/ansi-c-quoting.test.ts::ansi-c-quoting-in-sed-rule#AC-2: sed -n without ANSI-C quoting keeps its result > keeps the words and the read rule result of sed -n commands without ANSI-C quoting and reads their ANSI-C twins as the same words"
      - "integrations/specsmd/src/hook/ansi-c-quoting.test.ts::ansi-c-quoting-in-sed-rule#AC-2: sed -n without ANSI-C quoting keeps its result > a bolt worker keeps its decisions on sed -n commands without ANSI-C quoting and decides their ANSI-C twins the same way"
      - "integrations/specsmd/src/hook/ansi-c-quoting.test.ts::ansi-c-quoting-in-sed-rule#AC-2: sed -n without ANSI-C quoting keeps its result > property: for any sed -n script the single-quoted spelling keeps its words and read rule result and the ANSI-C spelling is read as the same words"
properties:
  - { ref: "ansi-c-quoting-in-sed-rule#AC-1", test: "integrations/specsmd/src/hook/ansi-c-quoting.test.ts::ansi-c-quoting-in-sed-rule#AC-1: sed -n with an ANSI-C quoted script or option is refused > f-413b69fdd1b9 property: a sed script the read rule refuses stays refused when written as an ANSI-C quoted word" }
  - { ref: "ansi-c-quoting-in-sed-rule#AC-2", test: "integrations/specsmd/src/hook/ansi-c-quoting.test.ts::ansi-c-quoting-in-sed-rule#AC-2: sed -n without ANSI-C quoting keeps its result > property: for any sed -n script the single-quoted spelling keeps its words and read rule result and the ANSI-C spelling is read as the same words" }
extensions:
  "f-6e38af0037dc":
    tests:
      - "integrations/specsmd/src/hook/ansi-c-quoting.test.ts::ansi-c-quoting-in-sed-rule#AC-1: fix pass 1 repro tests > f-6e38af0037dc parseCommandLine marks a word with text after a decoded NUL of an ANSI-C quoted segment as unparsable"
      - "integrations/specsmd/src/hook/ansi-c-quoting.test.ts::ansi-c-quoting-in-sed-rule#AC-1: fix pass 1 repro tests > f-6e38af0037dc a bolt worker running sed -n with text after a decoded NUL of an ANSI-C quoted option is denied"
      - "integrations/specsmd/src/hook/ansi-c-quoting.test.ts::ansi-c-quoting-in-sed-rule#AC-1: fix pass 1 repro tests > f-0196678b307a f-463848203674 parseCommandLine marks an ANSI-C quoted word with the brace hex form as unparsable"
      - "integrations/specsmd/src/hook/ansi-c-quoting.test.ts::ansi-c-quoting-in-sed-rule#AC-1: fix pass 1 repro tests > f-0196678b307a f-463848203674 a bolt worker using the brace hex form for a redirect target or a sed option is denied"
    epoch: 2
```

## Properties

- `ansi-c-quoting-in-sed-rule#AC-1`: For any sed script that the read rule refuses, `$'<script with each special
  character escaped>'` SHALL be refused too.
  - Test: `integrations/specsmd/src/hook/ansi-c-quoting.test.ts::ansi-c-quoting-in-sed-rule#AC-1: sed -n with an ANSI-C quoted script or option is refused > f-413b69fdd1b9 property: a sed script the read rule refuses stays refused when written as an ANSI-C quoted word`
  - Generator: a head (`:x`, `:end`, `b`, `bx`, `t`, `T x`, `#`, `#c`, `1p;`), then a separator (CR, LF, VT, FF, `;`,
    blank, tab), then a writer (`w`, `W`, `e`, `e id`, `s///w`, `s///e`).
  - Each character is written in one style per position: literal, `\xHH`, `\ooo`, `\uHHHH` or a named escape.
    Blanks, control characters, `'`, `\` and `;` are never literal.
  - The call is run with and without an input file. The property holds when the plain script is not refused, or when
    the ANSI-C line is refused. 300 runs.
- `ansi-c-quoting-in-sed-rule#AC-2`: For any `sed -n` command without `$'`, the result of the worker read rule SHALL
  equal the result before the change.
  - Test: `integrations/specsmd/src/hook/ansi-c-quoting.test.ts::ansi-c-quoting-in-sed-rule#AC-2: sed -n without ANSI-C quoting keeps its result > property: for any sed -n script the single-quoted spelling keeps its words and read rule result and the ANSI-C spelling is read as the same words`
  - Generator: scripts of 1 to 12 characters over `p w e 1 $ ! ; : # / x`, blank, tab, LF, CR, `' \ " - i { } N b`.
  - The single-quoted spelling (`'` written as `'\''`) must parse to `sed -n <script> src/x.ts`, and its read rule
    result must equal `sedReadProblem(["-n", script, "src/x.ts"])`. That is the result before the change, because the
    words are the literal script.
  - The ANSI-C spelling, in the same escape styles as above, must parse to the same words. 300 runs.

## Manual Criteria

None. Both criteria are automated.

## Extensions

Fix pass 1, lock epoch 2. The repro tests were appended to `integrations/specsmd/src/hook/ansi-c-quoting.test.ts` in a
new describe block `ansi-c-quoting-in-sed-rule#AC-1: fix pass 1 repro tests`. A separate file was not used because the
write profile of the bolt denies it. The existing tests are unchanged. Every test id below starts with
`integrations/specsmd/src/hook/ansi-c-quoting.test.ts::ansi-c-quoting-in-sed-rule#AC-1: fix pass 1 repro tests > `.

- `f-6e38af0037dc` (epoch 2): Decoded NUL keeps the rest of the word, the zsh session shell truncates it
  - `... > f-6e38af0037dc parseCommandLine marks a word with text after a decoded NUL of an ANSI-C quoted segment as unparsable`:
    16 lines must be unparsable. They cover every NUL spelling (`\0`, `\00`, `\000`, `\x0`, `\x00`, `\u0000`,
    `\U00000000`, `\c@`) followed by more text of the same word: the trigger
    `sed -n $'-e\0'p '1e touch /tmp/pwned' README.md`, `git $'push\0'x`, a redirect target and plain arguments. Today
    the parser reads `-ep` and `pushx`.
  - `... > f-6e38af0037dc a bolt worker running sed -n with text after a decoded NUL of an ANSI-C quoted option is denied`:
    the trigger and three other NUL spellings must be denied for an Orca worker. Today all four are allowed.
  - The tests cover only words where text follows the NUL segment, which is where bash and zsh disagree. The locked
    case `echo $'a\0b'` -> `["echo", "a"]` (decoding test, line 164) gives the same word in both shells and is left
    unchanged.
- `f-0196678b307a` (epoch 2): Bash `\x{HH}` escape left undecoded hides absolute redirect targets and sed -i
  - `... > f-0196678b307a f-463848203674 parseCommandLine marks an ANSI-C quoted word with the brace hex form as unparsable`
  - `... > f-0196678b307a f-463848203674 a bolt worker using the brace hex form for a redirect target or a sed option is denied`
    Today `cd src && sed -n p x.ts > $'\x{2f}tmp\x{2f}out'`, `sed -n -e d $'\x{2d}i' src/x.ts` and
    `sed -n -e p $'\x{2d}i' src/x.ts` are allowed.
- `f-463848203674` (epoch 2): decodeAnsiC does not decode the brace hex form `\x{H...}` of ANSI-C quoting
  - The same two tests. The fail-closed guard is used, so `\x{70}`, `\x{000041}`, `\x{41` (no closing brace) and `\x{}`
    make the line unparsable instead of being decoded.
- `f-37409fec36cb` (epoch 2): The `$$`-before-quote rule that keeps `$$'x'` out of ANSI-C decoding is untested -
  not-reproduced
  - `... > f-37409fec36cb parseCommandLine reads $$ before a quote as the PID parameter and a single-quoted string, not ANSI-C quoting`
  - This is a coverage finding and the current code is correct, so the test passes. It pins `$$'\x41'` -> `$$\x41`,
    `$$$'\x41'` -> `$$A`, `$$$$'\x41'` and `a$$'\n'b` at the top level, and `$$` pairs inside `$( )`, including
    `$(echo $$')')`.
