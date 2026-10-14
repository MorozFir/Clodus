---
stage: plan
bolt: lock-test-names-runner-list
created: 2026-10-09T20:40:00Z
---

# Plan - lock-test-names

## Objective

`aidlc-gate lock` records the test names the runner lists (`commands.list`, ts profile `npx vitest list --json={out}`),
falls back per file to the static scanner with a recorded `names_source` and an `unresolved_titles` count, the static
scanner keeps `.each` levels, and the additive check of later epochs compares names only within the same name source.
Stories: runner-listed-lock-names (FR-1), lock-names-source-fallback (FR-3), additive-check-name-source (FR-5).

## Criteria

### runner-listed-lock-names

- `runner-listed-lock-names#AC-1`: **Given** a vitest test file with `describe.each(table)("$name case", ...)`, `it.each(table)("adds %i", ...)`, `test.each` and `it(`title ${x}`)` inside a `for` loop, **When** `aidlc-gate lock` runs, **Then** the locked `tests` of that file equal, as a set, the names of a `vitest run --reporter=json` of the file (titles joined with ` > `)
- `runner-listed-lock-names#AC-2`: **Given** the ts profile with `commands.list: [npx, vitest, list, "--json={out}"]`, **When** `lock` runs, **Then** the list command runs once as an argument array with the configured command timeout, no test is executed, and every listed file inside `test_globs` gets `names_source: runner`
- `runner-listed-lock-names#AC-3`: **Given** a red gate that accepted planned ids including `it.each` tests, **When** `lock` runs, **Then** every accepted planned id is in the lock
- `runner-listed-lock-names#AC-4`: **Given** an unchanged work tree, **When** `lock` is computed twice, **Then** the `files` section is byte-identical (names sorted deterministically)
- `runner-listed-lock-names#EC-1`: The list output names a file outside `test_globs` -> ignored
- `runner-listed-lock-names#EC-2`: Two tests with the same full name in one file -> recorded once (set semantics, as today)

### lock-names-source-fallback

- `lock-names-source-fallback#AC-1`: **Given** a profile with `commands.list: null`, a failing list command, or a list command that times out, **When** `lock` runs, **Then** the lock is still written, every scanned file has `names_source: scan`, and the lock result carries a warning naming the reason
- `lock-names-source-fallback#AC-2`: **Given** a scanned vitest file with `describe.each(t)("group", () => { it("a", ...) })`, **When** it is scanned statically, **Then** the name is `group > a` with the `.each` level kept, not `a` alone
- `lock-names-source-fallback#AC-3`: **Given** a scanned file with `.each` calls or titles that are template literals with substitutions, **When** it is scanned statically, **Then** `unresolved_titles` equals the number of such calls whose titles cannot be resolved
- `lock-names-source-fallback#AC-4`: **Given** a lock written before this change (no `names_source`, no `unresolved_titles`), **When** `green`, `complete-check` or `conflict` reads it, **Then** it is treated as `names_source: scan`, `unresolved_titles: 0`, and tamper detection still compares hashes
- `lock-names-source-fallback#EC-1`: Runner lists some files but not a file in `test_globs` -> that file only falls back to `scan`
- `lock-names-source-fallback#EC-2`: Non-test file in `test_globs` (helper, fixture) -> `tests: []`, `names_source: scan`, as today

### additive-check-name-source

- `additive-check-name-source#AC-1`: **Given** epoch 1 with `names_source: scan` for an unchanged file and a new lock with `names_source: runner`, **When** the additive check runs, **Then** no "test removed" violation is reported for that file and the entry notes the source transition
- `additive-check-name-source#AC-2`: **Given** both epochs with `names_source: runner` and a test removed from the file, **When** the additive check runs, **Then** the "test removed" violation is reported as today
- `additive-check-name-source#AC-3`: **Given** a source transition on a changed file, **When** the additive check runs, **Then** the assertion-count and skip-marker checks still apply
- `additive-check-name-source#EC-1`: Transition `runner` -> `scan` (list command broke) -> names not compared; warning in the lock result

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default)
- `test_globs`: profile defaults (`integrations/specsmd/**/*.test.ts`, `integrations/specsmd/testdata/**`,
  `integrations/specsmd/**/test-helpers.*`, `integrations/specsmd/test/**`, `integrations/specsmd/vitest.config.*`)
- `stub_files` (snapshotted at init):
  - `integrations/specsmd/src/gate/tests/list-tests.ts` (new module)
  - `integrations/specsmd/src/gate/tests/types.ts` (new optional type fields, `list` in `COMMAND_NAMES`)
  - `integrations/specsmd/src/gate/tests/lock.ts` (new options of `createLock`, if the tests need stub exports)
  - `integrations/specsmd/src/gate/tests/test-scan.ts` (new `unresolved_titles` field of `TestFileScan`)
- Production files changed in stage 3: `test-scan.ts`, `lock.ts`, `list-tests.ts` (new), `types.ts`, `config.ts`
  (only if `list` needs validation beyond `COMMAND_NAMES`), `loop/commands-gates.ts` (`runLock`),
  `src/schema/test-lock.schema.json`, `src/schema/verification-config.schema.json`; plus
  `memory-bank/verification.yaml` (`commands.list` of the ts profile, `list: null` of the go profile) after the code
  accepts the key.
- Deviation from the owned paths of `bolt.md`: `integrations/specsmd/src/gate/tests/types.ts` and the new module
  `integrations/specsmd/src/gate/tests/list-tests.ts`. `COMMAND_NAMES`, `LockedFile`, `LockAmendment` live in
  `types.ts`; the list command runner is a separate module to keep `lock.ts` focused.

### Public interfaces (contract for the test author and the implementer)

1. `types.ts`
   - `COMMAND_NAMES` gains `"list"`; `ProfileConfig.commands.list: Command | null` (absent = `null`).
   - `export type NamesSource = "runner" | "scan";`
   - `LockedFile` gains `readonly names_source?: NamesSource` and `readonly unresolved_titles?: number`. Written by
     the new gate for every file; absent in locks written before the change.
   - `LockAmendment` gains `readonly source_transitions?: readonly { file: string; from: NamesSource; to: NamesSource }[]`
     (sorted by `file`; written only when non-empty).
2. `test-scan.ts`
   - `TestFileScan` gains `readonly unresolved_titles: number`.
   - JS scan recognises `describe|suite|it|test` with modifiers followed by `.each(<table>)(<title>, ...)` and
     `.for(<table>)(...)`. A title is resolved when it is a string literal or a template literal without
     substitutions and, for `.each`/`.for` calls, contains no vitest format placeholder (`%s %d %i %f %j %o %# %$`,
     `$<identifier>`). A title written as a template literal with substitutions, or an `.each`/`.for` title with a
     placeholder, is unresolved: `unresolved_titles` counts each such call once. An unresolved test call records no
     name; an unresolved suite call keeps its level with the title text as written, so that names of nested tests
     keep the level. A resolved `.each` suite level is kept as written (`group > a`).
   - Names returned in sorted order, deduplicated.
3. `list-tests.ts` (new)
   - `export type ListOutcome = { readonly ok: true; readonly files: ReadonlyMap<string, readonly string[]> } | { readonly ok: false; readonly reason: string };`
   - `export function parseVitestList(content: string, root: string): Map<string, string[]>` - parses
     `[{ "name", "file", "projectName"? }]`; `file` absolute or relative to `root`; keys are repository-relative POSIX
     paths; entries outside `root` are dropped; names deduplicated and sorted. Invalid JSON or shape throws.
   - `export async function listTestNames(options: { cwd: string; profile: ProfileConfig; timeoutMs?: number }): Promise<ListOutcome>` -
     `commands.list` null -> `{ ok: false, reason }` naming `commands.list`; runs the command once through `runStep`
     (`read: "out"`, argument array, `timeoutMs`); timeout, non-zero exit, a command that cannot start, missing or
     invalid output -> `{ ok: false, reason }` (never throws). `report_format` other than `vitest-json` -> `ok: false`
     (Go is the next bolt).
4. `lock.ts`
   - `CreateLockOptions` gains `readonly timeoutMs?: number` and `readonly onWarning?: (message: string) => void`.
   - `snapshotTestFiles(cwd, config, listed?: ReadonlyMap<string, readonly string[]>)`: a file present in `listed`
     gets the runner names (sorted, unique), `names_source: "runner"`, `unresolved_titles: 0`; any other file the
     scanner result with `names_source: "scan"`. Hash, assertions and skip markers always from the file content.
   - `createLock` calls `listTestNames` once, warns through `onWarning` with the reason when it is not `ok`, and also
     warns for every `runner` -> `scan` transition against `previous`.
   - Additive check: names are compared only when both epochs have the same source (`names_source` absent = `scan`);
     assertion and skip checks always apply. Every source change is recorded in `source_transitions` of the new
     amendment entry.
   - `validateTestLock` accepts the new optional keys (`names_source` in `runner|scan`, `unresolved_titles` integer
     `>= 0`, `source_transitions` items).
   - `export function namesSourceOf(file: LockedFile): NamesSource` and
     `export function unresolvedTitlesOf(file: LockedFile): number` - reader defaults for old locks.
5. `commands-gates.ts` `runLock`: passes the configured command timeout (`commandTimeout(ctx, cmd)`) to `createLock`;
   the result gains `warnings: string[]` and `names_sources: { runner: number; scan: number }`; each warning is also a
   text line `warning: <message>`.
6. Schemas: `test-lock.schema.json` (new optional keys), `verification-config.schema.json` (`commands.list`).

## Planned Traceability

Test files (new, owned by the test author):

- `integrations/specsmd/src/gate/tests/list-tests.test.ts`
- `integrations/specsmd/src/gate/tests/lock-names.test.ts`
- `integrations/specsmd/src/gate/tests/test-scan-each.test.ts`
- `integrations/specsmd/src/gate/loop/lock-command-names.test.ts`
- fixtures under `integrations/specsmd/testdata/lock-test-names/` (excluded from the vitest include)

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `runner-listed-lock-names#AC-1` | lock-names.test.ts :: runner names of a parametrised fixture equal the names of a vitest json run | real `vitest list` and `vitest run --reporter=json` of a fixture file |
| `runner-listed-lock-names#AC-2` | lock-names.test.ts :: list command runs once as an argument array with the timeout; list-tests.test.ts :: passes the timeout and the argument array; lock-names.test.ts :: listing does not execute test bodies | fixture command counting its invocations; fixture test body writing a marker |
| `runner-listed-lock-names#AC-3` | lock-names.test.ts :: every accepted planned id of the red report is in the lock | red report fixture with `it.each` ids |
| `runner-listed-lock-names#AC-4` | lock-names.test.ts :: two locks of an unchanged tree have byte-identical files sections | canonical JSON comparison; property: for any listing order SHALL produce the same section |
| `runner-listed-lock-names#EC-1` | list-tests.test.ts :: drops files outside the root; lock-names.test.ts :: ignores listed files outside test_globs | |
| `runner-listed-lock-names#EC-2` | list-tests.test.ts :: deduplicates repeated names | |
| `lock-names-source-fallback#AC-1` | lock-command-names.test.ts :: null, failing and timed-out list commands write the lock with scan names and a warning | three cases |
| `lock-names-source-fallback#AC-2` | test-scan-each.test.ts :: keeps the describe.each level | |
| `lock-names-source-fallback#AC-3` | test-scan-each.test.ts :: counts unresolved titles | |
| `lock-names-source-fallback#AC-4` | lock-names.test.ts :: reads a lock without names_source as scan; lock-command-names.test.ts :: green, complete-check and conflict accept an old lock | |
| `lock-names-source-fallback#EC-1` | lock-names.test.ts :: an unlisted file falls back to scan | |
| `lock-names-source-fallback#EC-2` | lock-names.test.ts :: a helper file has no tests and source scan | |
| `additive-check-name-source#AC-1` | lock-names.test.ts :: scan to runner on an unchanged file is not a removal and is recorded | |
| `additive-check-name-source#AC-2` | lock-names.test.ts :: removing a runner-listed test is a violation | |
| `additive-check-name-source#AC-3` | lock-names.test.ts :: assertion and skip checks apply on a source transition of a changed file | |
| `additive-check-name-source#EC-1` | lock-names.test.ts :: runner to scan is not compared and warns | |

The test author sets the final titles; test ids follow `<repo-relative file>::<titles joined with " > ">`.

## Approved Deviations

- 2026-10-09, conflict `c-cce965a777ba` (test-wrong, approved by Egor Morozov): pre-existing expectations in
  `test-scan.test.ts` (source order) amended to sorted order in lock epoch 2; pre-approved second conflict for
  `lock.test.ts` (`names_source`/`unresolved_titles` in the expected entry, sorted names).
- 2026-10-09, requirement change (approved by Egor Morozov): the additive check does not compare names of a file whose
  sha256 is unchanged, regardless of `names_source`; assertion and skip checks still apply; recorded in the amendment
  entry as `unchanged_name_changes` (sorted paths) and as a warning. Cause: `lock` epoch 2 was refused for the unchanged
  `schema.test.ts`, whose `describe.each` level the old scanner dropped. Covered by
  `lock-names.test.ts::additive check by name source > an unchanged file whose scanned names changed is not a removal`
  (extension of `additive-check-name-source#AC-1`). FR-5 of `requirements.md` updated.
- 2026-10-10, green-0-1 stability failure (approved by Egor Morozov, conflict `c-889e84e26de8` test-wrong): the
  locked id `test-scan.test.ts::scanTestFile (TypeScript) > lists tests with ancestors joined by ' > '` was reported
  flaky because `selectionFor` (`integrations/specsmd/src/gate/tests/select.ts`, outside the owned paths) replaced the
  ` > ` inside the title with a space. Fix in this bolt: each separator becomes the regex fragment `(?: | > )`;
  `select.test.ts` pinned regex amended and one test added (`selectionFor > matches a title that contains the vitest
  separator`, mapped to `runner-listed-lock-names#AC-3`).
- 2026-10-10, conflicts `c-27348fa76146` (`lock.test.ts`), `c-2965e13733d9` (`lock-names.test.ts` AC-2 previous
  content) and `c-07220bcadf36` (`lock-command-names.test.ts` timeout set after the red gate): test-wrong, approved
  by Egor Morozov.

## Properties

- `runner-listed-lock-names#AC-4`: For any permutation of the list output entries, `snapshotTestFiles` SHALL produce
  the same canonical JSON of the `files` section.
- `runner-listed-lock-names#EC-2`: For any list output, the recorded names of a file SHALL be the sorted set of its
  listed names.

Property tests start with a plain example check before `fc.assert`.

## Security Surface

- Entry points: `aidlc-gate lock` (CLI), `commands.list` from `memory-bank/verification.yaml` / `bolt.md` override,
  the JSON written by the list command, test file contents.
- Trust boundaries: the list command output is produced by repository code (vitest config, test files) and is parsed
  as untrusted JSON; `file` values may point outside the work tree.
- Sinks: subprocess execution (argument array through `runStep`, no shell, configured timeout); lock file write
  (`writeAtomic`, canonical JSON); names copied into the lock and later into `-t` regexes of `test_selected`.
- Paths from the list output are normalised and confined to the work tree; entries outside it are dropped.

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `profile` | `ts` | explicit; the default profile |
| `stub_files` | 4 files above | required before init (snapshotted) |

## Prior Decisions

- `memory-bank/standards/decision-index.md` does not exist; none.
- Constraint from the intent: the root `vitest.config.ts` (fix/gate-checkpoint-reject) is merged into this branch
  (merge commit before `init`), so `npx vitest list` from the repository root succeeds (2073 tests, 22 s).
- The bolt's own lock runs with the configuration snapshotted at `init` (no `commands.list`), so its own lock uses the
  scanner; this is expected.
