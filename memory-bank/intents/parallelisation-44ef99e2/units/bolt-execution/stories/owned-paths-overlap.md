---
id: owned-paths-overlap
unit: bolt-execution
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: bolt-execution-scheduler-44ef99e2
implemented: true
---

# Story: owned-paths-overlap

## User Story

**As a** coordinator session running bolts concurrently
**I want** bolts whose `owned_paths` overlap never to run at the same time
**So that** concurrent bolts do not edit the same files and integration does not produce avoidable conflicts

## Acceptance Criteria

- [ ] **Given** two `owned_paths` patterns, **When** the overlap function is evaluated, **Then** it returns `true` for
  `src/run/**` vs `src/run/plan.ts`, `docs/en/*.md` vs `docs/*/run.md`, `a/b.ts` vs `a/b.ts`, `a/**` vs `a/**/x/*.ts`,
  and `false` for `src/run/**` vs `src/git/**`, `src/**/*.test.ts` vs `src/run/plan.ts`, `docs/en/*.md` vs
  `docs/ru/*.md`
- [ ] **Given** the overlap function, **When** a property test generates two patterns and a path, **Then** for any path
  that matches both patterns (`globMatch`) the function returns `true` (no false negative)
- [ ] **Given** bolts A and B ready at the same time with overlapping `owned_paths`, **When**
  `aidlc-run next --intent <intent> --json` runs, **Then** A is in `ready` and B is in `blocked` with reason
  `overlap:A:<pattern of B>~<pattern of A>` (the first in id order is ready); `aidlc-run plan` lists the pair in
  `result.overlaps`
- [ ] **Given** bolt A running (started, not integrated) and bolt B overlapping it, **When**
  `aidlc-run start B` runs (with or without `--backend`), **Then** it exits 3 naming A and the overlapping patterns,
  and creates nothing; after A is integrated into the topic branch, `next` lists B in `ready`
- [ ] **Given** a bolt with no `owned_paths` or an empty list, **When** `next` runs while another bolt of the intent is
  running, **Then** the bolt is blocked with reason `owned-paths-missing` (it runs only alone), and `plan` adds note
  `owned-paths-missing:<id>`
- [ ] **Given** implicit paths that every bolt touches (its own `memory-bank/bolts/<id>/`, and the unit directory
  `memory-bank/intents/<intent>/units/<unit>/` shared by bolts of the same unit), **When** overlap is computed,
  **Then** the bolt directory is never compared (unique per bolt) and the unit directory is excluded, as documented in
  the function docstring

## Technical Notes

- Glob helpers: `integrations/specsmd/src/shared/glob.ts` (`expandBraces` `:12`, `compileGlob` `:103`, `globMatch`
  `:120`, `globMatchAny` `:128`); there is no intersection function. Intersection of two globs: expand braces, then
  compare segment by segment with `**` matching zero or more segments and `*`/`?` within a segment; a conservative
  `true` for undecidable pairs is acceptable (false positives block, false negatives are forbidden).
- `owned_paths` are repository-relative; entries are validated as in `toPathspec`
  (`src/git/commands/commit-paths.ts:55`): absolute paths, `..`, leading `:` or `-` are refused (exit 3).
- Shared files not declared in `owned_paths` (for example `integrations/specsmd/package.json` bin entries) are
  resolved at integration on the topic branch (`units.md` "Notes"; story `integration-conflict-on-topic`).

## Dependencies

### Requires
- bolt-dag-plan

### Enables
- loop-state-resume
- git-model: integration-conflict-on-topic (fewer conflicts by construction)

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Pattern with braces `src/{run,git}/**` vs `src/git/x.ts` | Overlap `true` (braces expanded) |
| Trailing slash `src/run/` vs `src/run/**` | Normalized; overlap `true` |
| Case difference `Docs/a.md` vs `docs/a.md` | No overlap (paths are case-sensitive) |
| Three bolts pairwise overlapping | One ready, two blocked, each reason names the first conflicting bolt |
| Overlap with a bolt of another intent running in the same repository | Out of scope; only bolts of the same intent are compared |

## Out of Scope

- Overlap with work outside the intent
- Automatic conflict resolution at integration (unit `git-model`)
