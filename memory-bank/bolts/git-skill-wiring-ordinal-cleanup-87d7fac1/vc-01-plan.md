---
stage: plan
bolt: git-skill-wiring-ordinal-cleanup-87d7fac1
created: 2026-10-10T14:50:00Z
---

# Plan - git-skill-wiring

## Objective

Remove ordinal id examples from the materialized `.specsmd/aidlc/` flow, make `bolt-complete.cjs` and
`artifact-validator.cjs` reject numeric ids with a message naming the symbolic format, and describe the R10 id format
in `CLAUDE.md` section 4, `memory-bank.yaml` naming and the id instructions of `intent-create`, `units`,
`story-create` and `bolt-plan`. Covers stories `replace-ordinal-examples`, `reject-numeric-ids-in-scripts`,
`hashed-id-rules-in-project-docs` (FR-3, R10, A12). Every change of an upstream-named file is recorded through the
`aidlc-sync` patch set.

## Criteria

### replace-ordinal-examples

- `replace-ordinal-examples#AC-1`: **Given** materialized `.specsmd/aidlc/`, **When** the test scans it, **Then** no `001-{...}`, `001-<slug>` or similar id example remains in `skills/construction/bolt-list.md`, `skills/inception/navigator.md`, `skills/inception/story-create.md`, `README.md` or elsewhere
- `replace-ordinal-examples#AC-2`: **Given** stage artifact names such as `ddd-01-domain-model.md`, **When** the test scans, **Then** they are not reported (stage order, not ids)
- `replace-ordinal-examples#AC-3`: **Given** the patches, **When** `aidlc-sync verify` runs, **Then** pass
- Edge cases: `none`

### reject-numeric-ids-in-scripts

- `reject-numeric-ids-in-scripts#AC-1`: **Given** `bolt-complete.cjs 016`, **When** it runs, **Then** non-zero exit with a message naming the symbolic format
- `reject-numeric-ids-in-scripts#AC-2`: **Given** `artifact-validator.cjs` on `001-name`, **When** it runs, **Then** it reports the id as invalid
- `reject-numeric-ids-in-scripts#AC-3`: **Given** a symbolic or hashed id, **When** they run, **Then** existing behavior
- Edge cases: `none`

### hashed-id-rules-in-project-docs

- `hashed-id-rules-in-project-docs#AC-1`: **Given** `CLAUDE.md` section 4, **When** it is read, **Then** intent `<slug>-<hash>`, bolt `<unit-slug>-<bolt-slug>-<intent-hash>`, units and stories slug-only, single hash at the end of branch names, legacy ids
- `hashed-id-rules-in-project-docs#AC-2`: **Given** `.specsmd/aidlc/memory-bank.yaml` `naming`, **When** it is read, **Then** the same formats and examples
- `hashed-id-rules-in-project-docs#AC-3`: **Given** intent-create, units, story-create, bolt-plan, **When** they are read, **Then** id format text matches; generation is `aidlc-git id new`
- Edge cases: `none`

## Scope

Profile: `ts`

- `production_globs`: `vendor/specsmd/patches/**`, `vendor/specsmd/UPSTREAM.yaml`, `.specsmd/aidlc/**`, `CLAUDE.md` (bolt override in `bolt.md`)
- `test_globs`: profile defaults (`integrations/specsmd/**/*.test.ts`, `integrations/specsmd/test/**`, ...); new tests in `integrations/specsmd/test/vendored-ids*.test.ts`
- `stub_files`: none. The tests read and execute materialized files; nothing has to compile against a stub.
- Public interfaces touched: CLI of `bolt-complete.cjs <bolt-id>` and `artifact-validator.cjs` (exit codes, messages); text contracts of `memory-bank.yaml` `naming`, `CLAUDE.md` section 4 and the id instructions of four skills.

Pinned wording that the tests and the implementation share (so the oracle is checkable):

- id format names in text: intent `{intent-slug}-{intent-hash}` (`<intent-slug>-<hash>` in `CLAUDE.md`), bolt `{unit-slug}-{bolt-slug}-{intent-hash}`, unit `{unit-slug}`, story `{story-slug}.md`.
- `<hash>` / `{intent-hash}`: 8 lowercase hex characters; generation by `aidlc-git id new`; uniqueness check by `aidlc-git id check`.
- the word `legacy` for existing ids without hash (`verification-agents`), and the rule that the hash appears once, at the end of a branch name.
- numeric id rejection pattern: an id starting with digits followed by `-` or consisting only of digits (`016`, `001-name`); the message names the symbolic format `{unit-slug}-{bolt-slug}-{intent-hash}` (bolt) or kebab-case slug (artifact validator).
- ordinal scan pattern of the test: `\b\d{3}-\{`, `\b0\d\d-[a-z]`, `\b\d{3}-<`, `{NNN}`, `{UUU}`, `{SSS}`, `{BBB}`; stage artifact names `ddd-NN-*`, `vc-NN-*` and `adr-NNN-*` are excluded.
- patch id `ordinal-ids-cleanup` (new, appended; changes to files already owned by `symbolic-ids` are recorded into the last patch touching the file, per vendoring.md 6.1).

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `replace-ordinal-examples#AC-1` | `integrations/specsmd/test/vendored-ids-scan.test.ts` :: scans every file of `.specsmd/aidlc/` for ordinal id patterns and finds none | fails today: story-create, bolt-list, navigator, README, scripts |
| `replace-ordinal-examples#AC-2` | manual | The assertion passes before any change (stage artifact names are excluded by the scanner); proved by an unplanned regression test in the same file; CP-C shows it |
| `replace-ordinal-examples#AC-3` | `integrations/specsmd/test/vendored-ids-scan.test.ts` :: patch `ordinal-ids-cleanup` is listed in `UPSTREAM.yaml` and `aidlc-sync verify` exits 0 | fails today: patch missing |
| `reject-numeric-ids-in-scripts#AC-1` | `integrations/specsmd/test/vendored-ids-scripts.test.ts` :: bolt-complete rejects a numeric bolt id with the symbolic format message | runs the script in a temporary directory |
| `reject-numeric-ids-in-scripts#AC-2` | `integrations/specsmd/test/vendored-ids-scripts.test.ts` :: artifact-validator reports an ordinal intent folder as invalid | temporary `memory-bank/` |
| `reject-numeric-ids-in-scripts#AC-3` | manual | Existing behaviour passes before the change; proved by unplanned regression tests (symbolic and hashed ids complete a bolt and validate); CP-C shows it |
| `hashed-id-rules-in-project-docs#AC-1` | `integrations/specsmd/test/vendored-ids-docs.test.ts` :: CLAUDE.md section 4 describes the R10 formats | section extracted by heading |
| `hashed-id-rules-in-project-docs#AC-2` | `integrations/specsmd/test/vendored-ids-docs.test.ts` :: memory-bank.yaml naming carries the R10 formats and examples | parsed with js-yaml |
| `hashed-id-rules-in-project-docs#AC-3` | `integrations/specsmd/test/vendored-ids-docs.test.ts` :: intent-create, units, story-create and bolt-plan state the id format and aidlc-git id new | one test per skill |

## Properties

- `reject-numeric-ids-in-scripts#AC-1`: For any bolt id that consists only of digits or starts with digits followed by `-`, `bolt-complete.cjs` SHALL exit non-zero and name the symbolic format.
- `reject-numeric-ids-in-scripts#AC-2`: For any intent, unit, story or bolt folder name that starts with digits followed by `-`, `artifact-validator.cjs` SHALL report it as invalid.

## Security Surface

- Entry points: `argv[2]` of `bolt-complete.cjs` (bolt id), folder and file names under `memory-bank/` read by `artifact-validator.cjs`.
- Trust boundaries: the bolt id from the command line is joined into a path under `memory-bank/bolts/`; the rejection runs before any path is built.
- Sinks: file reads and writes under `memory-bank/` (bolt, story, unit and intent status updates), console output.
- Not applicable: no network, no shell execution in the changed code.

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `thresholds.changed_line_coverage` | 0 | Production files are markdown, yaml, patches and vendored scripts outside `integrations/specsmd/src/`; line coverage of TypeScript does not apply (set in `bolt.md`) |

## Prior Decisions

`memory-bank/standards/decision-index.md` is not present: none.
