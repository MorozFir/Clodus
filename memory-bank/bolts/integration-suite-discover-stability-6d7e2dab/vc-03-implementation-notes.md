---
stage: implement
bolt: integration-suite-discover-stability-6d7e2dab
created: 2026-11-06T20:36:46Z
---

# Implementation Notes - integration-suite

Describe what changed and why, without code: no snippets, signatures or line-by-line explanations. The functional
verifier compares these notes with the diff after its own tracing, so state facts that can be checked.

## Summary

The candidate parsers of `aidlc-models discover` (candidate file, plain list output, JSON list output) now reject the
reserved ids `__proto__`, `constructor` and `prototype` at parse time, with the same error path as other invalid ids:
the parser issue names the path of the id and the id itself, and the command exits with code 5 before any write. The
later check in the discover orchestration is kept unchanged. The change is one check in the candidate id validation,
so the locked tests in `candidates.test.ts` are expected to pass; the vitest run was not executed in this session (see
Developer Notes).

## Counterexample of the random failure (discover-reserved-ids#AC-1)

Recorded from the failing property run, copied from `vc-02-test-plan.md`. Reproduced with the recorded seed against the
property as it stood before this bolt (oracle: exit 0 and the id stored for every id matching the id pattern without a
leading dash; 25 runs):

```
Property failed after 4 tests
{ seed: -1702337130, path: "3", endOnFailure: true }
Counterexample: ["__proto__"]
```

Analysis: `__proto__` matches the id pattern, so the oracle expected exit 0 and the id stored under the fast tier; the
command rejected the id with exit 5 in the later check of the discover orchestration. The generator yields `__proto__`
only for some seeds, which made the failure appear at random. The same holds for `constructor` and `prototype` when
generated. The fix moves the rejection to candidate parsing and makes the property oracle expect exit 5 and unchanged
files for the three reserved ids, so the result no longer depends on the seed.

## Files Changed

- [x] `integrations/specsmd/src/models/discover/candidates.ts` - candidate id validation now also rejects the reserved
  keys, so candidate files and list output (plain and JSON) fail at parse time with the path of the id; the import of
  the reserved key set from the configuration check module is added for this check.

No other production file is changed. Test files, `verification/` and the other bolt documents are unchanged.

## Decisions

- **Reserved ids are rejected, not stored**: the three ids are never real model ids and a rejected id cannot reach an
  object key. The plan's design decision is followed; the stored catalogue readers are not changed.
- **Check placed in the id validation of the candidate parsers**: the same check covers the candidate file entries
  (path `models[n].id`), the plain list lines and the JSON list items (string and object forms), because all of them
  go through one validation function. The message format follows the existing `-` prefix check of the same function.
- **Ids containing a reserved word stay valid**: the check compares the whole id, so `constructor-1`, `my-prototype`
  and `__proto__x` pass; this is what the locked tests expect.
- **Later check kept**: the existing check in `models/discover/discover.ts` over the merged candidate set is not
  modified. It still covers ids that reach the set through other paths, such as the profile candidates of personal
  mode.

## Deviations

None. The change is inside `integrations/specsmd/src/models/discover/`, as the plan names; no interface, dependency or
stub changed.

## Conflicts Raised

None.

## Green Gate

- Last green report: not applicable; this is round 0 and the green gate is run by the coordinator.
- Attempts in this round: 1

## Dependencies Added

None.

## Developer Notes

- Checks run in this session: `npm run typecheck` in `integrations/specsmd` passed with no output errors; `npm run lint`
  (eslint with `--max-warnings 0`) passed with no output.
- Not run: `npx vitest run src/models`. The permission profile of this bolt denied the bash command in this session, so
  the locked tests were not executed here. The expected result (12 reserved-id tests in `candidates.test.ts` passing,
  the CLI reserved-id tests, the updated property test and `reserved-ids.test.ts` still passing) is unverified until the
  coordinator's green gate runs.
- The reserved-key set is defined once in the configuration check module and reused; a future change to that set
  reaches the candidate parsers and the orchestration check together.
