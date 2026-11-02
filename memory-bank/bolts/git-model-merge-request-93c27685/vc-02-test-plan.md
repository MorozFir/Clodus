---
stage: test
bolt: git-model-merge-request-93c27685
created: 2026-11-03T00:00:00Z
---

# Test Plan - git-model

## Summary

Two test files carry the 59 new tests (three of them property tests), plus one line changed in an existing test
file. `finish/pull-request-file.test.ts` gets three new describe blocks with 15 tests: condensation, the bound on the
body, and the full per-file list in the file. The new `config/merge-request-limit.test.ts` has 44 tests: the
`merge_request` section of the loader, its agreement with `git-config.schema.json`, and the committed
`memory-bank/git.yaml`. The existing `config/project-config.test.ts` (git-config-schema AC-5) now has
`merge_request` in its exact key list of the committed `memory-bank/git.yaml`. The plan changes that file (design
item 1), and without this edit that locked test would block green.

Each new test was run with `npx vitest run <file>` against the stubs and fails on an assertion. The failures are a
wrong value, a resolved promise where a refusal was expected, a missing throw, or the property counterexample
`body.length > limit`. No test fails on build, import, timeout or crash. There are no manual criteria, and no CLI test
for `intent finish`. The callers `commands/topic-file.ts` and `commands/flow.ts` are outside `owned_paths` until the
coordinator adds them, so a CLI test could not go green inside the bolt. The composer and file contract that those
callers use is covered at the unit level. No fixtures were needed: every input is built inline.

Interface choices the tests fix:

- `composeMergeRequest` returns `{ title, body, condensed, files? }`. `files` is the full list `<kind> <path>` in diff
  order, and only when `condensed` is true. When the body is within the limit, `files` is absent.
- A counts line has the form `<module>: A n, M n, D n, T n` and is not indented. It lists the kinds present, in the
  order A, M, D, T.
- The summary line is `memory-bank bolts and intents outside <scope>: N files (A n, M n, D n)`.
- `limits` is `{ bodyMaxLength, moduleFilesThreshold }`, both required when the object is given.
- `GitConfig.merge_request` is `{ body_max_length, module_files_threshold }`.

## Tests

- `integrations/specsmd/src/git/finish/pull-request-file.test.ts`:
  - Limit boundary: a body of exactly the limit is not condensed, and a limit one shorter condenses it.
  - The defaults 65536 and 20 apply at 65536 and 65537 characters: a module of 20 files keeps its list, modules of
    21 and 1500 files become counts.
  - Threshold boundary: 5 files above a threshold of 4 become counts, 4 files keep the list.
  - Rule 3: every module becomes counts.
  - Rule 1: the summary line of foreign `memory-bank/` bolts and intents. Own bolts (`-1a2b3c4d` suffix) and the own
    intent directory stay per file. `-01a2b3c4d` and `alpha-1a2b3c4d-old` are foreign.
  - The release and hotfix scopes own nothing. A legacy intent owns only its intent directory (AC-1).
  - Rule 4: one total line. Refusal with exit 3 naming the limit. UTF-16 counting. Property on the bound (AC-3).
  - Written `files` in the frontmatter in diff order, the condensed body, and the round trip. No `files` key when the
    body is within the limit. Round-trip property for arbitrary entries. Property: compose, write and read together
    (AC-2).
- `integrations/specsmd/src/git/config/merge-request-limit.test.ts` (AC-1):
  - Defaults without the file and without the section. Custom and partial values.
  - Invalid values refused with exit 7 and the path `merge_request.<key>`. A section that is not an object is
    refused naming `merge_request`. An unknown key gives `merge_request.<key>: unknown key` alongside the other
    errors.
  - The schema declares the section with the loader defaults. Schema and loader accept and reject the same 17
    documents, checked with a small evaluator of the schema keywords.
  - The committed `memory-bank/git.yaml` sets both keys and the loader returns them.
- `integrations/specsmd/src/git/config/project-config.test.ts`: existing test of git-config-schema AC-5; its key list
  now includes `merge_request` (not linked, it belongs to another story).

## Stubs

- `integrations/specsmd/src/git/finish/pull-request-file.ts`: new `MergeRequestLimits`, `ComposeInput.limits?`,
  `ComposedMergeRequest` (`condensed`, `files?`) and `MergeRequestFile.files?`. `composeMergeRequest` returns the
  uncondensed body, `condensed: false` and no `files`. `writeMergeRequestFile` and `readMergeRequestFile` ignore
  `files`.
- `integrations/specsmd/src/git/config/config.ts`: new `MergeRequestRules` and `GitConfig.merge_request`, with
  `DEFAULT_GIT_CONFIG.merge_request` set to zero values. The loader accepts the top-level key `merge_request` without
  parsing it and returns the default (zero) values.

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
  "merge-request-size-limit#AC-1": { tests: [
    "integrations/specsmd/src/git/finish/pull-request-file.test.ts::merge request size limit: condensation of the body > merge-request-size-limit#AC-1 a body of exactly the limit is unchanged and not condensed, a limit one character shorter condenses it within the limit",
    "integrations/specsmd/src/git/finish/pull-request-file.test.ts::merge request size limit: condensation of the body > merge-request-size-limit#AC-1 without limits the defaults 65536 characters and 20 files apply at 65536 and 65537 characters",
    "integrations/specsmd/src/git/finish/pull-request-file.test.ts::merge request size limit: condensation of the body > merge-request-size-limit#AC-1 a module above the threshold is listed as counts per status, a module of exactly the threshold keeps its file list",
    "integrations/specsmd/src/git/finish/pull-request-file.test.ts::merge request size limit: condensation of the body > merge-request-size-limit#AC-1 when counts of the large modules are not enough every module is listed as counts per status",
    "integrations/specsmd/src/git/finish/pull-request-file.test.ts::merge request size limit: condensation of the body > merge-request-size-limit#AC-1 memory-bank bolts and intents outside the intent are one summary line, own bolt and intent files stay per file",
    "integrations/specsmd/src/git/finish/pull-request-file.test.ts::merge request size limit: condensation of the body > merge-request-size-limit#AC-1 the scope release-1.2.0 without a hash owns no bolt and no intent",
    "integrations/specsmd/src/git/finish/pull-request-file.test.ts::merge request size limit: condensation of the body > merge-request-size-limit#AC-1 the scope hotfix-login-fix without a hash owns no bolt and no intent",
    "integrations/specsmd/src/git/finish/pull-request-file.test.ts::merge request size limit: condensation of the body > merge-request-size-limit#AC-1 a legacy intent without a hash owns its intent directory and no bolt",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of memory-bank/git.yaml > merge-request-size-limit#AC-1 without memory-bank/git.yaml the limits are 65536 characters and 20 files",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of memory-bank/git.yaml > merge-request-size-limit#AC-1 a file without the section takes the default limits",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of memory-bank/git.yaml > merge-request-size-limit#AC-1 custom values are read from 'both keys', missing keys take the defaults",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of memory-bank/git.yaml > merge-request-size-limit#AC-1 custom values are read from 'only body_max_length', missing keys take the defaults",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of memory-bank/git.yaml > merge-request-size-limit#AC-1 custom values are read from 'only module_files_threshold', missing keys take the defaults",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of memory-bank/git.yaml > merge-request-size-limit#AC-1 custom values are read from 'an empty section', missing keys take the defaults",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of memory-bank/git.yaml > merge-request-size-limit#AC-1 the value '0' of 'body_max_length' is refused with exit 7 naming its JSON path",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of memory-bank/git.yaml > merge-request-size-limit#AC-1 the value '-5' of 'body_max_length' is refused with exit 7 naming its JSON path",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of memory-bank/git.yaml > merge-request-size-limit#AC-1 the value '1.5' of 'body_max_length' is refused with exit 7 naming its JSON path",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of memory-bank/git.yaml > merge-request-size-limit#AC-1 the value '\"65536\"' of 'body_max_length' is refused with exit 7 naming its JSON path",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of memory-bank/git.yaml > merge-request-size-limit#AC-1 the value 'true' of 'body_max_length' is refused with exit 7 naming its JSON path",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of memory-bank/git.yaml > merge-request-size-limit#AC-1 the value '~' of 'body_max_length' is refused with exit 7 naming its JSON path",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of memory-bank/git.yaml > merge-request-size-limit#AC-1 the value '0' of 'module_files_threshold' is refused with exit 7 naming its JSON path",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of memory-bank/git.yaml > merge-request-size-limit#AC-1 the value '-1' of 'module_files_threshold' is refused with exit 7 naming its JSON path",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of memory-bank/git.yaml > merge-request-size-limit#AC-1 the value '2.5' of 'module_files_threshold' is refused with exit 7 naming its JSON path",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of memory-bank/git.yaml > merge-request-size-limit#AC-1 the value '\"20\"' of 'module_files_threshold' is refused with exit 7 naming its JSON path",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of memory-bank/git.yaml > merge-request-size-limit#AC-1 a section of value 100 is refused with exit 7 naming merge_request",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of memory-bank/git.yaml > merge-request-size-limit#AC-1 a section of value [1, 2] is refused with exit 7 naming merge_request",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of memory-bank/git.yaml > merge-request-size-limit#AC-1 a section of value text is refused with exit 7 naming merge_request",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of memory-bank/git.yaml > merge-request-size-limit#AC-1 an unknown key of the section is refused with its JSON path together with the other errors",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of git-config.schema.json > merge-request-size-limit#AC-1 the schema declares merge_request with the defaults of the loader",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of git-config.schema.json > merge-request-size-limit#AC-1 the schema and the loader agree on 'an empty section'",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of git-config.schema.json > merge-request-size-limit#AC-1 the schema and the loader agree on 'both keys'",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of git-config.schema.json > merge-request-size-limit#AC-1 the schema and the loader agree on 'a limit of 1'",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of git-config.schema.json > merge-request-size-limit#AC-1 the schema and the loader agree on 'a threshold of 1'",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of git-config.schema.json > merge-request-size-limit#AC-1 the schema and the loader agree on 'a large limit'",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of git-config.schema.json > merge-request-size-limit#AC-1 the schema and the loader agree on 'a limit of 0'",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of git-config.schema.json > merge-request-size-limit#AC-1 the schema and the loader agree on 'a negative limit'",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of git-config.schema.json > merge-request-size-limit#AC-1 the schema and the loader agree on 'a fractional limit'",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of git-config.schema.json > merge-request-size-limit#AC-1 the schema and the loader agree on 'a limit as text'",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of git-config.schema.json > merge-request-size-limit#AC-1 the schema and the loader agree on 'a null limit'",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of git-config.schema.json > merge-request-size-limit#AC-1 the schema and the loader agree on 'a threshold of 0'",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of git-config.schema.json > merge-request-size-limit#AC-1 the schema and the loader agree on 'a fractional threshold'",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of git-config.schema.json > merge-request-size-limit#AC-1 the schema and the loader agree on 'a boolean threshold'",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of git-config.schema.json > merge-request-size-limit#AC-1 the schema and the loader agree on 'an unknown key'",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of git-config.schema.json > merge-request-size-limit#AC-1 the schema and the loader agree on 'a number as the section'",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of git-config.schema.json > merge-request-size-limit#AC-1 the schema and the loader agree on 'a list as the section'",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of git-config.schema.json > merge-request-size-limit#AC-1 the schema and the loader agree on 'null as the section'",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of git-config.schema.json > merge-request-size-limit#AC-1 the schema accepts a valid section that the loader accepts",
    "integrations/specsmd/src/git/config/merge-request-limit.test.ts::merge_request section of the committed memory-bank/git.yaml > merge-request-size-limit#AC-1 the project file sets both limits and the loader reads them"
    ] }
  "merge-request-size-limit#AC-2": { tests: [
    "integrations/specsmd/src/git/finish/pull-request-file.test.ts::merge request size limit: full per-file list in the file > merge-request-size-limit#AC-2 the written file holds the full list in files in diff order and the condensed body, reading returns both, and a body within the limit has no files",
    "integrations/specsmd/src/git/finish/pull-request-file.test.ts::merge request size limit: full per-file list in the file > merge-request-size-limit#AC-2 property: written files of any text are read back unchanged and in order",
    "integrations/specsmd/src/git/finish/pull-request-file.test.ts::merge request size limit: full per-file list in the file > merge-request-size-limit#AC-2 property: for any file list and limit a condensed body comes with every change once in diff order and the file returns it"
    ] }
  "merge-request-size-limit#AC-3": { tests: [
    "integrations/specsmd/src/git/finish/pull-request-file.test.ts::merge request size limit: bound of the body > merge-request-size-limit#AC-3 when the counts of every module exceed the limit the changes section is one total line",
    "integrations/specsmd/src/git/finish/pull-request-file.test.ts::merge request size limit: bound of the body > merge-request-size-limit#AC-3 summary text alone above the limit is refused with exit 3 naming the limit",
    "integrations/specsmd/src/git/finish/pull-request-file.test.ts::merge request size limit: bound of the body > merge-request-size-limit#AC-3 the length is counted in UTF-16 code units",
    "integrations/specsmd/src/git/finish/pull-request-file.test.ts::merge request size limit: bound of the body > merge-request-size-limit#AC-3 property: for any file list and any limit not below the text without changes the body never exceeds the limit"
    ] }
properties:
  - { ref: "merge-request-size-limit#AC-3", test: "integrations/specsmd/src/git/finish/pull-request-file.test.ts::merge request size limit: bound of the body > merge-request-size-limit#AC-3 property: for any file list and any limit not below the text without changes the body never exceeds the limit" }
  - { ref: "merge-request-size-limit#AC-2", test: "integrations/specsmd/src/git/finish/pull-request-file.test.ts::merge request size limit: full per-file list in the file > merge-request-size-limit#AC-2 property: for any file list and limit a condensed body comes with every change once in diff order and the file returns it" }
  - { ref: "merge-request-size-limit#AC-2", test: "integrations/specsmd/src/git/finish/pull-request-file.test.ts::merge request size limit: full per-file list in the file > merge-request-size-limit#AC-2 property: written files of any text are read back unchanged and in order" }
extensions: {}
```

## Properties

- `merge-request-size-limit#AC-3`: For any list of changes and any limit not below the length of the text without
  changes, `composeMergeRequest` SHALL return a body of at most the limit characters.
  - Test: `pull-request-file.test.ts::merge request size limit: bound of the body > merge-request-size-limit#AC-3 property: for any file list and any limit not below the text without changes the body never exceeds the limit`.
  - Generator: 0..300 changes of the kinds A, M, D, T, U, X. Paths have 1..5 segments drawn from `memory-bank`,
    `bolts`, `intents`, own and foreign ids, astral and non-ASCII names, a segment with a newline, and arbitrary
    ASCII strings with control characters. Thresholds are 1..30. The limit is the empty-changes body + 256 + 0..4000.
    80 runs.
  - Also asserts: `condensed` iff the full body exceeds the limit; the full body is unchanged when it fits; the fixed
    sections are unchanged when it does not.
- `merge-request-size-limit#AC-2`: For any list of changes and any limit, the `files` written to the file SHALL list
  every change once, in diff order, and reading the file SHALL return the same list.
  - Test: `pull-request-file.test.ts::merge request size limit: full per-file list in the file > merge-request-size-limit#AC-2 property: for any file list and limit a condensed body comes with every change once in diff order and the file returns it`.
  - Generator: 0..200 changes with paths from a fixed segment pool, threshold 10, and limit = base + 256 + 0..3000.
    40 runs.
- `merge-request-size-limit#AC-2` (file format): any list of entries is read back unchanged.
  - Test: `pull-request-file.test.ts::merge request size limit: full per-file list in the file > merge-request-size-limit#AC-2 property: written files of any text are read back unchanged and in order`.
  - Generator: 1..30 entries of arbitrary ASCII strings, control characters included, plus YAML-sensitive constants
    (`---`, `- item`, `key: value`, `#comment`, quotes, astral). 40 runs.

## Manual Criteria

none.

## Extensions

none yet.
