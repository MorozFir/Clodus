---
stage: plan
bolt: specsmd-vendoring-sync-cli
created: 2026-10-05T16:55:00Z
---

## Implementation Plan: specsmd-vendoring

### Objective

Implement the `aidlc-sync` command line tool (`status`, `verify`, `doctor`, `materialize`, `patch list|record|drop`,
`upgrade [--continue|--abort]`) in `integrations/specsmd/src/vendor/**` and `integrations/specsmd/src/bin/aidlc-sync.ts`
exactly as specified in design sections 3.1-3.8, with fixture-based tests that need no network.

### Deliverables

- `src/vendor/manifest.ts`: `UPSTREAM.yaml` parsing, validation (design 3.2), comment-preserving rewrite.
- `src/vendor/mapping.ts`: data-driven path mapping (`{name}` = one segment, `{path}` = any depth), totality and injectivity.
- `src/vendor/patch.ts`: Myers diff, unified-diff writer (`a/<t>`, `b/<t>`, 3 lines of context, LF, no `index`
  lines, `\ No newline at end of file`), parser and strict applier (exact context, no fuzz).
- `src/vendor/pristine.ts`: inventory (sha256, mode), set equality, tree id through a temporary index.
- `src/vendor/targets.ts`: `M(ref)` and `T(ref)` construction in memory, drift computation, orphan scan.
- `src/vendor/verify.ts`, `materialize.ts`, `patch-ops.ts`, `upgrade.ts`, `fetch.ts` (git/npm/dir sources),
  `status.ts`, `doctor.ts`, `fs-ops.ts` (staged all-or-nothing file replacement with rollback), `sync-errors.ts`
  (exit codes 3/4/5/6), `cli.ts` (command specification), `src/bin/aidlc-sync.ts` (entry point).
- Tests co-located (`*.test.ts`) and fixtures in `testdata/specsmd-vendoring-sync-cli/` (synthetic upstream tree, golden
  patch files); a test-only helper `src/vendor/test-helpers.ts` (excluded from the build and coverage by the existing
  configuration).
- `implementation-walkthrough.md`, `test-walkthrough.md`.

### Dependencies

- Shared modules of `node-toolchain-scaffold` (`cli`, `exec`, `git`, `fs-atomic`, `hash`, `glob`, `frontmatter`,
  `errors`, `exit-codes`, `log`); runtime package `yaml` (already declared). No new dependencies.
- System tools: `git >= 2.40` (`merge-file`, `write-tree`), `tar` (npm source only). Network is never used by tests: the
  upstream is a local bare repository (`file://`), `npm` is replaced by a stub on `PATH`.

### Technical Approach

- Everything operates on in-memory maps `path -> {content, mode}`; the work tree is read for comparison and written only
  by `fs-ops.applyChanges`, which stages files in `.aidlc-sync/`, moves originals to a rollback directory, moves staged
  files into place and restores the originals when any step fails (no partial writes).
- Commands that change state take the exclusive lock `vendor/specsmd/.lock` (`withLock`); read-only commands take it
  too, as required by design 3.5.
- Exit-code priority when several problems exist: 5 (provenance/environment) over 6 (collision) over 4 (drift/patch).
- `verify` returns a structured report; manifest-level invalidity is thrown as a typed error (exit 5).
- Installed manifest `.specsmd/manifest.yaml` is written in the upstream format (`installed_at` is a quoted string
  because upstream reads it with a YAML 1.1 parser); an unchanged existing file keeps its `installed_at` so that a
  no-op `materialize` leaves the work tree unchanged.
- `patch record`: per-file diff of `T_before_p` against the work tree; files without a difference leave the patch;
  an emptied patch is refused (use `patch drop`); later patches touching the same file give exit 2.
- `upgrade`: steps 1-9 of design 3.5. Conflict state (`.aidlc-sync/state.json`) stores only the reference, source
  metadata, completed and pending patch ids and conflicted files; the rebase is replayed deterministically from the
  retained new pristine (`.aidlc-sync/new/`) on `--continue`. Originals of every file written with markers are copied to
  `.aidlc-sync/upgrade/backup/` before the first write. `deleted-upstream` conflicts write nothing; `--continue` drops the
  file from the patch. A patch whose rebased diff becomes empty is removed and reported.
- Source `git`: sparse shallow clone, with a best-effort `npm view` cross-check of `gitHead` (mismatch: exit 5;
  registry unreachable: warning). Source `npm`: `npm pack`, `shasum` and `integrity` against `npm view`, tarball
  `gitHead` against the view. Source `dir`: `--expect-tree` mandatory (exit 2 otherwise).
- Test-first order: patch/mapping/manifest -> verify -> materialize -> patch ops -> upgrade -> status/doctor/CLI. Each
  slice starts with a stub that throws a not-implemented error, tests are run and shown failing, then implemented.

### Acceptance Criteria

- [ ] All acceptance criteria and edge cases of the five stories are covered by named tests.
- [ ] `npm run check -w integrations/specsmd` passes (typecheck, lint with zero warnings, format, tests, coverage
      thresholds; `src/vendor` line coverage above 80%).
- [ ] `aidlc-sync verify` on the real repository confirms pristine integrity (66 files, tree `f668567`); drift of the
      materialized files is expected until bolt `specsmd-vendoring-patch-set`.
- [ ] Only owned paths changed.
