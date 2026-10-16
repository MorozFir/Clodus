---
stage: implement
bolt: model-resolution-cli
created: 2026-10-14T19:10:00Z
---

# Implementation Notes - model-resolution

## Summary

The command line `aidlc-models` (`resolve`, `freeze`, `complexity`, `doctor`) is built on the shared CLI framework
and the resolution core, with a POSIX launcher, an entry module and a `package.json` `bin` entry. The legacy
`executor:` reading rule lives in `src/models/resolve/pin.ts`, and the five findings carried from bolt
`model-resolution-core` are fixed in `resolve.ts`, `freeze.ts` and `rubric.ts`. All locked tests of `src/models` pass
locally; two test-side contradictions were resolved as `test-wrong` (lock amendments, epochs 2 and 3).

## Files Changed

- [x] `integrations/specsmd/bin/aidlc-models` - launcher (same structure as `bin/aidlc-gate`), mode 755
- [x] `integrations/specsmd/package.json` - `bin` entry `aidlc-models` -> `dist/bin/aidlc-models.js` only
- [x] `integrations/specsmd/src/bin/aidlc-models.ts` - process entry; runs the command line and sets the exit code
- [x] `integrations/specsmd/src/models/cli/main.ts` - command specification and the in-process runner `runModelsCli`
- [x] `integrations/specsmd/src/models/cli/context.ts` - root discovery (D1), layer loading, bolt id check and bolt
  reading (D2), legacy pin integration, frozen file read with the requested bolt id (D16)
- [x] `integrations/specsmd/src/models/cli/resolve.ts` - `resolve`: unknown stage key with close matches (D5), bare
  sorted assignment JSON (D3) or a two-column table (D4)
- [x] `integrations/specsmd/src/models/cli/freeze.ts` - `freeze` over `freezeBolt` (D20)
- [x] `integrations/specsmd/src/models/cli/complexity.ts` - `complexity`: rubric or override block written by a
  round-trip frontmatter edit, frozen bolt refused (D11, D12)
- [x] `integrations/specsmd/src/models/cli/doctor.ts` - `doctor`: stage x level table, flags, catalogue-only mode,
  warnings (D8-D10)
- [x] `integrations/specsmd/src/models/cli/errors.ts` - `ModelsInputError` (exit 5) for invalid command input
- [x] `integrations/specsmd/src/models/resolve/pin.ts` - legacy `executor` reading rule (D13)
- [x] `integrations/specsmd/src/models/resolve/types.ts` - `ModelSource` gains `pin(legacy)`; `BoltModels` gains
  optional `legacyPin` and `notes`
- [x] `integrations/specsmd/src/models/resolve/resolve.ts` - bolt notes appended to assignment notes, `pin(legacy)`
  model provenance, combined clamp and dropped notes on the definition path and in the discovery error (D14);
  `chooseClient` and `effectiveProfile` exported for the CLI
- [x] `integrations/specsmd/src/models/resolve/freeze.ts` - symlink guard on `models/` and `assignment.json` (D15),
  optional expected bolt id in `readFrozenAssignment` (D16), wrapped non-`EEXIST` link failure (D18), `pin(legacy)`
  accepted in frozen provenance
- [x] `integrations/specsmd/src/models/complexity/rubric.ts` - `risk: null` treated as no flags (D17)

## Decisions

- **Bare JSON for `resolve --json`**: the shared framework always wraps `--json` output in its envelope and cannot be
  changed by this bolt; the runner removes `--json` for `resolve` and runs a specification variant whose resolve
  command prints `serializeAssignment` output, so parsing, help and exit-code mapping still come from
  `src/shared/cli.ts`.
- **Separate input error type**: invalid bolt ids, unknown stage keys and invalid `--set`/`--reason` combinations
  raise `ModelsInputError` (exit 5) instead of `ModelConfigError`, because no configuration file is at fault.

## Deviations

- `readBoltPin` options gained an optional `client`, used to name the client in the ignored-executor note (D13).
- `BoltModels` gained optional `legacyPin` and `notes`, so resolution can set the `pin(legacy)` provenance and carry
  the ignored-executor note without a second reader.

## Conflicts Raised

- `c-f029d7722e3b`: `complexity.test.ts::complexity command > complexity writes the rubric block and keeps the rest of
  bolt.md` (`complexity-command#AC-1`) expected the rationale `-> high` for score 7 with one flag; design section 4
  and the locked rubric tests fix `<base>+1`. Resolved `test-wrong` by Egor Morozov (delegated); lock epoch 2.
- `c-ed4f6cacb8d2`: `carried-findings.test.ts::carried findings of the resolution core > frozen file of another bolt
  is refused` (`carried-findings#AC-3`) expected `master.route` to be frozen for a tdd-verified bolt, which does not
  freeze that stage. Resolved `test-wrong` by Egor Morozov (delegated); lock epoch 3.

## Round 1 Fixes

Files (all under `integrations/specsmd/src/models/`):

- `cli/freeze.ts` - reads an existing frozen file with the requested bolt id before refusing or replacing it (D21);
  errors of the core named `bolt.md` are re-raised with the bolt file path (D28)
- `cli/doctor.ts` - warnings printed after the table under `Warnings:` on stdout, still logged on stderr (D22); the
  both-fields warning for a bolt of any status, the legacy-only warning for `planned` and `in-progress` (D23); legacy
  `executor` presence rule shared with `readBoltPin` (D24); warning for an unparseable `discovered_at` (D27);
  symbolic-link `bolt.md` skipped
- `cli/complexity.ts` - `--risk` flags validated as command input, `ModelsInputError` naming `--risk` (D25)
- `cli/context.ts` - symbolic link at `memory-bank/bolts/<id>` or at `bolt.md` refused with the path (D26);
  asynchronous variant of the bolt-file error rewrap (D28)
- `cli/main.ts` - summary line no longer names the methodology
- `resolve/freeze.ts` - directory creation, temporary file, write, link and atomic rename failures wrapped in
  `ModelConfigError` naming the target with the original error as `cause` (D29)

Decisions: D21-D29 of `vc-01-plan.md`. Deviation: the doctor warnings are written to both stdout (D22) and stderr,
because the earlier locked doctor and legacy tests read them from stderr. Deferred: `f-970fd6cad5a8`. Test strength
`f-35a98a31cad9` is covered by the new locked tests.

## Green Gate

- Last green report: `verification/gates/green-1-1.json`
- Attempts in this round: 1

## Dependencies Added

None.

## Developer Notes

The doctor scans `memory-bank/bolts/*/bolt.md` for warnings only; unreadable bolt files become warnings and never
change the exit code.
