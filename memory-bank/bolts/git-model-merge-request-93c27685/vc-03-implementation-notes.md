---
stage: implement
bolt: git-model-merge-request-93c27685
created: 2026-11-03T00:00:00Z
---

# Implementation Notes - git-model

## Summary

The merge request body is kept within a configurable length. `composeMergeRequest` condenses the changes section
step by step when the full body is longer than `merge_request.body_max_length`, returns the full per-file list, and the
merge request file stores that list in the frontmatter key `files`. The section `merge_request` is parsed by the
configuration loader, declared in the JSON schema and set in the project `git.yaml`. Tests of
`finish/pull-request-file.test.ts`, `config/merge-request-limit.test.ts` and `config/project-config.test.ts` pass, as do
the tests of `src/git/config` and `src/git/commands`.

## Files Changed

- [x] `integrations/specsmd/src/git/finish/pull-request-file.ts` - `composeMergeRequest` applies the limits; new
  condensation steps; `writeMergeRequestFile` writes `files`; `readMergeRequestFile` reads and validates `files`.
- [x] `integrations/specsmd/src/git/config/config.ts` - defaults 65536 and 20; parsing of the section `merge_request`
  with positive-integer checks and unknown-key refusal by JSON path.
- [x] `integrations/specsmd/src/schema/git-config.schema.json` - property `merge_request` with `body_max_length` and
  `module_files_threshold` (integers, minimum 1, defaults), no additional properties.
- [x] `memory-bank/git.yaml` - section `merge_request` with bilingual comments and the default values.
- [x] `integrations/specsmd/src/git/commands/topic-file.ts` - passes `config.merge_request` as limits and `files` to the
  file writer (finish, prepare).
- [x] `integrations/specsmd/src/git/commands/flow.ts` - the same for release and hotfix documents.

## Decisions

- **Condensation order**: files of other bolts and intents of `memory-bank/` first, then modules above the threshold,
  then every module as counts, then one total line; each step is applied only if the previous result is still too long.
  This follows design item 3 of the plan.
- **Ownership of `memory-bank/` paths**: a bolt belongs to the scope when its id ends with `-` and the scope hash; an
  intent directory belongs only when its name equals the scope. Scopes without a hash own no bolt.
- **Counts format**: kinds are printed in the order A, M, D, T, U, X and kinds without changes are omitted.
- **Refusal**: when the total line still does not fit, a refusal (exit 3) names the limit and `body_max_length`.
- **`files` entries** hold the raw path (`<kind> <path>`), not the quoted form of the body.

## Deviations

None. The two command files were added to the scope by the coordinator, as the plan anticipated.

## Conflicts Raised

None.

## Green Gate

- Last green report: not run in this attempt (the green gate is run by the orchestrator)
- Attempts in this round: 1

## Dependencies Added

None.

## Developer Notes

Prettier, the type checker and the linter were not run in this attempt (the commands are outside the permission
profile of the bolt); they remain for the green gate.
