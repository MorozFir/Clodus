---
stage: implement
bolt: tool-guards-mcp-policy-6d7e2dab
created: 2026-11-07T18:35:00Z
---

# Implementation Notes - tool-guards

## Summary

MCP calls now pass through a strict read-only policy before other hook rules. Unlisted calls and errors in root discovery, policy loading or evaluation return a deny naming the requested tool and policy file; listed calls preserve the normal permission flow without emitting a decision.

## Files Changed

- `.claude/settings.json`: registers the anchored MCP matcher with the existing pre-tool-use command.
- `integrations/specsmd/src/hook/pre-tool-use.ts`: checks MCP calls independently of caller, permission mode and active bolt state, with a fail-closed exception boundary.
- `integrations/specsmd/src/hook/mcp-policy.ts`: loads YAML and validates it against the imported JSON schema using the narrow object, array, string and constant keyword checker, rejects unknown keys with their names, and matches complete names using literal segments separated by wildcard stars.
- `integrations/specsmd/src/schema/mcp-policy.schema.json`: supplies the runtime validation rules for the required version and string-array allowlist, rejecting extra properties.
- `memory-bank/mcp-policy.yaml`: lists six research read tools explicitly, excluding report persistence.

## Decisions

- Match the entire supplied tool name, preserving ordinary and scoped namespaces. Only the star is special; other characters are literal. Matching scans literal segments sequentially without regular-expression execution or recursive backtracking.
- Validate every entry before evaluating any match, so an invalid document never partially authorizes a call. YAML aliases are disabled.
- Read the policy for each call, so edits and removal take effect immediately without stale cached authorization.
- Include root discovery in the exception boundary, since a lookup failure must not fall through to the general hook error behavior.

## Deviations

None. Documentation synchronization belongs to the dependent documentation bolt. Grants remain outside this bolt.

## Conflicts Raised

Conflict `c-913a9e2439b6` recorded four mandatory lint violations in numeric template interpolations in the two generated-case tests (unlisted names at line 139, malformed policies at line 204). The exact equivalent string conversions were applied through the approved test correction procedure; expected behavior is unchanged. The coordinator reported successful amendment lock epoch 2 with 679 files and phase implementing. Command discovery timed out under load, so the lock used its static scan fallback (runner 0, scan 679), retaining warnings without threshold or timeout changes.

## Green Gate

Green attempt 1 executed by the bolt worker under the shared test-run lock: exit_code 3, tamper/build/typecheck/lint passed, ten e2e tests failed, and stability/coverage/mutation were skipped after failure. Report: `verification/gates/green-0-1.json`. The gate recorded a 51611 ms wait for a test slot. All child validation processes ended before the resource window was released. No extra test/list/coverage run is authorized until the coordinator grants a resource window.

## Baseline Evidence

The coordinator reported red-0-1 exit 0 with nine linked accepted assertion failures. A separate pre-implementation invocation of the two checks selected by `listed tools leave|never emits ask`, using Vitest with six maximum workers and the shared execution-limit lock, exited 0: two passed, nine deselected, duration 2.12 seconds. The stdout was captured at 18:28:53Z. This records initially passing behavior for mcp-write-denied AC-3 and AC-4; it does not substitute for live AC-5 evidence, which remains pending. Test-lock epoch 1 includes 679 files.

## Dependencies Added

None. YAML loading uses the existing dependency.

## Developer Notes

The schema and runtime validator accept only the required version and nonempty string patterns. No permission decision of ask or explicit allow is produced for MCP calls. Final validation command `npm run build && npm run typecheck && npm run lint && npm run format:check` exited 0. All four checks passed, including the full configured formatting scope; no direct tests were run.


## Settings fixture correction

Conflict `c-fc355b534c1c` was resolved as test-wrong by coordinator recommendation. The original e2e settings contract did not include the required MCP matcher; the shared settings-command helper treated repeated identical command strings as conflicting registrations. The coordinator extended owned paths only to `integrations/specsmd/test/e2e/settings.test.ts` and `integrations/specsmd/test/e2e/harness.ts`. The authorized correction updates the expected matcher group and deduplicates identical command strings while retaining rejection of missing commands and multiple distinct commands. Executable single/duplicate/distinct/missing cases are required.

Amendment rights apply to the settings test file. The helper has no assertion/test names and uses scan provenance; its narrowly scoped helper change is an additive extension under the existing lock rules, not a fabricated test conflict identifier. The initial genuine red remains `red-0-1.json`; no new red is claimed for these compatibility tests against existing implementation. Direct relock in the coordinated exclusive window passed with exit_code 0, epoch 3, amendment true and 679 locked files. Discovery completed with runner 496 / scan 183, without a list timeout; unchanged-file name-comparison warnings from the prior static-only epoch were retained. Four additive executable checks cover duplicate identical commands, a single matching command, distinct matching commands and a missing matching command. Assertions outside the approved settings amendment remain unchanged.


## Final green result

Green attempt 2 passed with exit_code 0, no failing tests, no flaky tests and no problems. Report: `verification/gates/green-0-2.json`; reviewed tree: `611b70ffbcc43cf5861f7ac543299f83628f5100`. Tamper, build, typecheck, lint, full suite, stability (three runs, nine linked tests, zero unreported) and coverage passed. Mutation was skipped because it is not configured. Full format:check passed immediately before green. Validation descendants were confirmed stopped before the exclusive window was released. Manual runtime AC-5 remains pending.
