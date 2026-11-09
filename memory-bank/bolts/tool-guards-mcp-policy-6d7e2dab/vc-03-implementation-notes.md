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

## Approved correction pass after recovery

The same round-1 correction pass addresses all three approved high findings. Updated genuine reproduction evidence is `verification/gates/red-1-2.json`; the separate test-author role applied the two approved stale no-bolt stash expectation amendments and relocked epoch 6 with 680 files and no warnings. Conflicts `c-2dddf5e5e2a1` and `c-5345741179d0` belong to the supported amendment history; no locked tests were changed by this implementation role.

Production changes:

- `integrations/specsmd/bin/aidlc-hook` buffers PreToolUse stdin, blocks MCP calls with exit 2 when the runtime entry is missing independently of active bolt state, and maps a nonzero runtime start/import/execution result to blocking exit 2 for MCP calls. Diagnostics identify the requested tool and runtime problem. Existing active-bolt native-write fallback and ordinary non-MCP behavior are retained.
- `integrations/specsmd/src/hook/mcp-controls.ts` protects the policy, legacy hook settings and both persistent project control files. Both lexical names and symlink-resolved targets are compared, including every containing directory. Resolution errors and excessive link chains deny. No caller, role, permission mode, ownership entry or approval-looking payload grants an exemption.
- `integrations/specsmd/src/hook/bash-rules.ts` uses the existing parser, recognized write-target enumeration, wildcard expansion and directory tracking before the no-active-bolt return. Tree-wide mutation classifications deny because they can replace controls. Unrelated reads and writes retain their existing guards.
- `integrations/specsmd/src/hook/mcp-patch.ts` validates the complete native patch envelope and enumerates all Add/Delete/Update paths and both sides of Move-to operations. Missing, malformed, incomplete and empty-operation payloads deny. All targets are known before evaluating permissions.
- `integrations/specsmd/src/hook/pre-tool-use.ts` checks native controls before worker/bolt shortcuts and routes each native patch target through the existing write rules, with removal checks for deleted/moved sources. Existing ownership, locked-test and managed-verification protection remains applicable to unrelated valid patches.
- `.codex/hooks.json` is a canonical tracked source with separate anchored MCP and native mutation/Bash groups; the command resolves the Git repository and blocks on root discovery failure without a legacy project environment variable. `.codex/config.toml` enables native hooks. Exact-file staging leaves shared excludes and the coordinator checkout unchanged.

The protected boundary is native hook calls and the shell forms recognized by the existing parser. It does not contain arbitrary interpreters, mutable invoked scripts, package tasks, indirect or encoded writes, hard links, filesystem/rename races, direct Git metadata changes, runtime replacement or arbitrary same-UID processes. Interactive `write_stdin` does not generate another hook event. Trusted runtime/dependency deployment, project trust and exact hook-definition trust remain operational assumptions. Control maintenance is external developer editing outside the tool API; no writable approval marker or maintenance bypass was introduced. No runtime client/model was launched during implementation, and manual AC-5 remains pending separate final-green inventory review and actual local runtime evidence.

Separate guarded build, typecheck, lint and full configured format:check passed before green. A preliminary lint run caught one unnecessary regular-expression escape; it was corrected in production code before green. Across these static runs the maximum recorded process-tree peak was 1920 MiB and the minimum published sampled available memory was 10441 MiB. No resource abort occurred.

Supported guarded `green-1-1` ran from 2026-11-09T13:12:55Z to 13:24:28Z with command-local `AIDLC_GATE_COMMAND_TIMEOUT_MS=1800000`. It exited 3. Tamper, build, typecheck and lint passed; the full suite reported exactly two failing tests, both additional stale no-bolt `git stash` allowances:

- `integrations/specsmd/src/hook/pre-tool-use.test.ts::git rules without an active bolt (git-guards wiring) > protected-branch-guard AC-4 regression: commands that are not git rules stay allowed without a bolt` includes `git stash` among allowed commands.
- `integrations/specsmd/src/hook/hook-cli.test.ts::contract fixtures > pre-bash-no-active-bolt.json` consumes `integrations/specsmd/testdata/verification-gates-hooks/contract/pre-bash-no-active-bolt.json`, whose command is `rm -rf src; git stash` and expected stdout is empty.

These allowances contradict the approved unconditional tree-wide control protection. The new native/control/launcher cases are absent from the failing-test list. Stability, coverage and mutation were skipped after suite failure; no result is claimed for them. The exact report is preserved at `verification/gates/green-1-1.json`. Guard peak was 1830 MiB, minimum published sampled available memory 10560 MiB, final available memory 12317 MiB, with no abort. Work stops for the supported conflict procedure; tests and fixtures remain untouched, and no gate retry or client/model launch occurred. No dependency, suite scope, threshold, timeout snapshot, test budget or fix-pass count was changed.

## Final correction-pass validation

The coordinator resolved `c-daa2cca761b5` as test-wrong. The separate test-author role preserved unrelated allows in the existing regression and added an explicit protected-control deny. The original `pre-bash-no-active-bolt.json` contract identity now retains its unrelated removal allow, while new `pre-bash-controls-no-active-bolt.json` records the tree-wide stash deny under the same story. This was an authorized fixture-data amendment; the generic contract runner remained unchanged. Direct supported relock passed at epoch 7 with 681 files. Its dynamic-discovery warning truthfully records changed fixture-derived names in unchanged `hook-cli.test.ts`; those names were not compared. No additional red failure was manufactured, and the original genuine reproduction reports remain preserved.

After the amendment, guarded build, typecheck, lint and full format:check all passed again, with no production edits. Their process-tree peaks were 414, 769, 1729 and 302 MiB respectively; minimum published sampled available memory was 10656 MiB, with no resource abort.

The single authorized supported retry `green-1-2` passed with exit 0 at 2026-11-09T14:04:02.549Z against lock epoch 7. Report: `verification/gates/green-1-2.json`; reviewed tree: `ede3400f545fba2caf21917407a3158ab3fe3fb8`. Tamper, build, typecheck, lint, full suite, stability (three runs, 22 tests, zero unreported) and coverage passed. Mutation was skipped because it is not configured. There were no failing tests, flaky tests or problems. All three selected high findings were marked fixed: `f-1a705d1c77d1`, `f-de82d084125a` and `f-f26e64c0fe5c`.

The retry ran from 13:32:26Z to 14:04:02Z under the mandatory outer memory guard, unchanged shared test lock and command-local `AIDLC_GATE_COMMAND_TIMEOUT_MS=1800000`. Recorded process-tree peak was 1834 MiB, minimum published sampled available memory 10584 MiB and final available memory 11948 MiB. No resource abort occurred. Failed `green-1-1` remains immutable evidence. This passes automated correction validation only; manual runtime AC-5, effective inventory review and final human checkpoint remain pending. No runtime client/model, completion, integration, push or new review round was invoked by this role.
