---
stage: test
bolt: human-interface-sed-whitespace-93c27685
created: 2026-11-04T20:40:00Z
---

# Test Plan - human-interface

## Summary

One test file, `integrations/specsmd/src/hook/sed-label-whitespace.test.ts`, with 7 tests: 5 example tests built as
cross products of script parts (case tables) and 2 property tests (fast-check). Two describe blocks, one for each
criterion. The tests call the existing exports `sedScriptProblem(script)` and `sedReadProblem(args)` of
`integrations/specsmd/src/hook/worker-read-forms.ts`. The plan lists no new interfaces, so no stubs were written. All 7
tests fail on the current code with an assertion failure (`AssertionError` or a fast-check counterexample). In every
case the cause is a write or run command after a label ended by CR, VT or FF that the checker does not report. The
print-only assertions already pass on the current code. They come before the writer assertions in the example tests,
so a failure always comes from the writer side.

Expected behavior, from the criteria and the findings:

- GNU sed `read_label` skips blanks and then ends a label at any `isspace` character (blank, tab, newline, CR, VT, FF)
  or `;`. A writer right after a CR, VT or FF (`bx\rwout`, `:x\rwout.txt`, `t\fe id`) therefore runs, and the read rule
  must report it.
- A reading where the label contains CR, VT or FF and ends at a blank, `;` or newline must still be covered
  ("under every reading"). With that reading, `bx\ra;w f` runs `w f`, so the text form of AC-1 must stay a problem
  even though GNU reads `a;w f` as text.
- Scripts with no write or run command under any reading stay allowed. This includes CR, VT or FF used as a label end
  (`:x\rp`).

## Tests

- `integrations/specsmd/src/hook/sed-label-whitespace.test.ts` - `sed-label-whitespace#AC-1`: the cross product of
  prefix (`""`, `p;`, `1d;`), label (`b`, `t`, `T`, `:`), name (`""`, `x`, `end`, `loop1`) and CR/VT/FF, followed by
  one of two tails: a text command (`a`, `i`, `c`), `;` and a writer (`w f`, `W f`, `e ls`, `s/x/y/w f`), or a writer
  directly after the space character (`wout`, `Wout`, `e`, `e id`, `s/x/y/wout`, `s/x/y/e`). It is checked through
  `sedScriptProblem` and through `sedReadProblem` (`-n <script>`, with an input file, with `-e`). The finding triggers
  (`:x\rwout.txt`, `t\fe id`, `bx\r:x\rW out`, ...) are checked through both functions. A property test covers
  generated names.
- `integrations/specsmd/src/hook/sed-label-whitespace.test.ts` - `sed-label-whitespace#AC-2`: named labels (`x`, `end`,
  `loop1`) with blanks before the name (`""`, blank, tab, two blanks) in four forms:
  `<label> <name>}<text>;<writer>`; a direct writer after a label end in blank, tab, `;`, newline, `}`, CR, VT or FF;
  `1{<label> <name><CR|VT|FF>}<text>;<writer>`; and `1{<label> <name><end><writer>\n}`. Each must be a problem. A
  print-only list stays allowed through both functions: `:a;N;$!ba;p`, `b end;p`, `b}a;p`, `t}i;p`, `:}c;=`,
  `:x\rp`, `:x\vp`, `:x\fp`, `b end\r;p`, `t\tend\v;p`, `:loop\fN;$!bloop\vp`, `/x/{b end};p`, `/x/{b end\r};p`,
  `/x/{t end\f};p`, `1{:a\rN;ba\r}`, `/x/{b end };p`. Each of these is print-only under every reading of every label
  end. A property test pairs a generated named label with a print tail (allowed) and with a writer tail (a problem).

## Stubs

none (no new exports; `sedScriptProblem` and `sedReadProblem` already exist)

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file, so keep a
single block and keep its keys unchanged. Test ids are `<file>::<full test name>`: the vitest full name joins the
describe and test titles with ` > `; Go uses `TestName/subtest`. Every criterion from `vc-01-plan.md` appears under
`criteria` with either `tests` or a `manual` reason. `criteria` stays a flat map keyed by criterion reference however
many criteria the bolt has; it is not split or paginated. Write `properties: []` when there are no property tests and
`extensions: {}` until the verify loop adds entries.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "sed-label-whitespace#AC-1":
    tests:
      - "integrations/specsmd/src/hook/sed-label-whitespace.test.ts::sed-label-whitespace#AC-1: sed labels ended by CR, VT or FF > f-0ebf1edd39f9 reports a write or run after a label ended by CR, VT or FF under every reading"
      - "integrations/specsmd/src/hook/sed-label-whitespace.test.ts::sed-label-whitespace#AC-1: sed labels ended by CR, VT or FF > f-0ebf1edd39f9 f-e85a0b50b3c9 reports the same scripts through the sed read rule"
      - "integrations/specsmd/src/hook/sed-label-whitespace.test.ts::sed-label-whitespace#AC-1: sed labels ended by CR, VT or FF > f-e85a0b50b3c9 reports the trigger scripts of a worker sed call with a raw CR, VT or FF"
      - "integrations/specsmd/src/hook/sed-label-whitespace.test.ts::sed-label-whitespace#AC-1: sed labels ended by CR, VT or FF > f-0ebf1edd39f9 property: any label ended by CR, VT or FF before a text command or a writer is a problem"
  "sed-label-whitespace#AC-2":
    tests:
      - "integrations/specsmd/src/hook/sed-label-whitespace.test.ts::sed-label-whitespace#AC-2: named sed labels followed by blanks and a closing brace > f-72362571037b reports a write or run after a named label and allows scripts that only print"
      - "integrations/specsmd/src/hook/sed-label-whitespace.test.ts::sed-label-whitespace#AC-2: named sed labels followed by blanks and a closing brace > f-72362571037b reports the same scripts through the sed read rule and allows print-only calls"
      - "integrations/specsmd/src/hook/sed-label-whitespace.test.ts::sed-label-whitespace#AC-2: named sed labels followed by blanks and a closing brace > f-72362571037b property: a named label before a print command is allowed and before a writer is a problem"
properties:
  - { ref: "sed-label-whitespace#AC-1", test: "integrations/specsmd/src/hook/sed-label-whitespace.test.ts::sed-label-whitespace#AC-1: sed labels ended by CR, VT or FF > f-0ebf1edd39f9 property: any label ended by CR, VT or FF before a text command or a writer is a problem" }
  - { ref: "sed-label-whitespace#AC-2", test: "integrations/specsmd/src/hook/sed-label-whitespace.test.ts::sed-label-whitespace#AC-2: named sed labels followed by blanks and a closing brace > f-72362571037b property: a named label before a print command is allowed and before a writer is a problem" }
extensions: {}
```

## Properties

- `sed-label-whitespace#AC-1`: For any label command in `b`, `t`, `T`, `:`, any name of letters and digits (empty
  included), any separator in CR, VT, FF, any text command in `a`, `i`, `c`, any writer and any prefix,
  `sedScriptProblem` SHALL report a problem for `<prefix><label><name><separator><text>;<writer>` and for
  `<prefix><label><name><separator><direct writer>` -
  `integrations/specsmd/src/hook/sed-label-whitespace.test.ts::sed-label-whitespace#AC-1: sed labels ended by CR, VT or FF > f-0ebf1edd39f9 property: any label ended by CR, VT or FF before a text command or a writer is a problem`;
  generator: prefix from `""`, `p;`, `1d;`; label from `b t T :`; name `/^[a-z0-9]{0,6}$/`; separator from CR, VT, FF;
  text from `a i c`; writer from `w f`, `W f`, `e ls`, `s/x/y/w f`; direct writer from `wout`, `Wout`, `e`, `e id`,
  `s/x/y/wout`, `s/x/y/e`.
- `sed-label-whitespace#AC-2`: For any named label built from a label command, blanks and a name, ended by blank, tab,
  `;`, newline, CR, VT or FF, or by `}` that closes a block (`1{<label><blanks><name>};<tail>`), `sedScriptProblem`
  SHALL return `null` when the tail only prints and SHALL report a problem when the tail writes or runs -
  `integrations/specsmd/src/hook/sed-label-whitespace.test.ts::sed-label-whitespace#AC-2: named sed labels followed by blanks and a closing brace > f-72362571037b property: a named label before a print command is allowed and before a writer is a problem`;
  generator: prefix from `""`, `p;`, `1d;`; label from `b t T :`; blanks from `""`, blank, tab, two blanks; name
  `/^[a-z][a-z0-9]{0,5}$/`; end from blank, tab, `;`, newline, CR, VT, FF, `}`; print tail from `p`, `=`, `N;P;D`,
  `$!N`, `x;G`; writer tail from the direct writers above.

Both properties are stated more broadly than the property lines of `vc-01-plan.md`. The plan's AC-1 text form
(`<label><name><sep><text>;<writer>`) is already reported by the current code, because the current reading takes
CR, VT and FF into the label and ends it at `;`. The direct-writer form is the trigger of f-0ebf1edd39f9 and
f-e85a0b50b3c9, and it is what makes the tests fail before the change. The plan's AC-2 property (print-only scripts
give `null`) is kept as the print half of the AC-2 property, and the writer half adds the detection side of the
criterion.

## Manual Criteria

none

## Extensions

none
