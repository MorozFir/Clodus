# Verification report

Status: human-authorized fix pass 1 in progress; final CP-C and completion remain pending.

## Result

The single review round completed with gate decision `done`, reason `single-round`, exit_code 0. This is not a disposition or completion approval. Three confirmed high load-bearing findings remain OPEN. All three review roles reported successfully; seven independent refutation verdicts were confirmed by tally.

Base commit: `402e06cb3d8f709ab4c76aa005c9866ae46b7db3`. Reviewed tree: `611b70ffbcc43cf5861f7ac543299f83628f5100`. Implementation stage commit: `1285d871c241295e97476bc009222a5b5638b66e`.

## Gates

- Red attempt 1: exit_code 0; nine linked tests failed with accepted assertion classification.
- Green attempt 1, epoch 2: exit_code 3; ten e2e failures due to the old settings fixture/helper contract. Tamper/build/typecheck/lint passed; stability and coverage were skipped after failure. The gate waited 51611 ms for its test slot.
- Green attempt 2, epoch 3: exit_code 0; failing_tests, flaky_tests and problems empty. Tamper/build/typecheck/lint/full suite/stability/coverage passed. Stability: three runs, nine linked tests, zero unreported. Changed-line coverage: 0.9048. Branch coverage passed the configured threshold. Mutation skipped because it is not configured.
- Full project format:check passed immediately before green attempt 2. All validation descendants were confirmed stopped before the exclusive resource window was released.

Exact machine report: `vc-04-report-data.json`. Gate reports remain under `verification/gates/`; none were rewritten.

## Findings requiring CP-C

- `f-1a705d1c77d1`: high, OPEN, confirmed; Missing build lets MCP calls pass through the registered launcher. Location: `integrations/specsmd/bin/aidlc-hook:55`. Recommendation: fix in the one permitted fix pass.
- `f-de82d084125a`: high, OPEN, confirmed; Missing build lets the registered MCP hook return no denial. Location: `integrations/specsmd/bin/aidlc-hook:59`. Recommendation: fix in the one permitted fix pass.
- `f-f26e64c0fe5c`: high, OPEN, confirmed; Main session can rewrite its own MCP capability policy. Location: `integrations/specsmd/src/hook/pre-tool-use.ts:70`. Recommendation: fix in the one permitted fix pass.

The functional and security missing-build findings describe the same launcher failure through different categories; retain both identifiers and their evidence. A single repro may link both during a human-authorized fix pass. The policy-mutation finding is a separate trust boundary: the mutable working-tree policy currently controls authorization and ordinary native writes can change it.

## Test locks and procedural decisions

- Epoch 1: 679 files; initial genuine red preserved.
- Conflict c-913a9e2439b6: coordinator test-wrong recommendation allowed exactly four equivalent numeric String(...) substitutions in two generated tests. Epoch 2 relock passed; list timed out and the supported static scan fallback recorded runner 0 / scan 679, with all warnings retained.
- Conflict c-fc355b534c1c: coordinator test-wrong recommendation and exact two-file scope extension. Expected settings gained the MCP matcher; helper deduplicates identical command strings while still rejecting zero or multiple distinct commands. Four executable regression checks cover duplicate/single/distinct/missing registration. The settings test file used amendment rights; the helper's assertion-free change used the additive extension rules. No artificial new red was claimed.
- Epoch 3 relock passed with runner 496 / scan 183 and no list timeout; unchanged-file name-comparison warnings from the static-only prior epoch remain recorded. Green tamper check passed.

CP-A and CP-B were recommendation records, reason `review after bolt end`, as were both procedural conflict resolutions. No human approval was recorded by this worker.

## Manual criteria and residual risks

- mcp-write-denied#AC-3 and #AC-4: intentionally manual-classified for the red gate because their guards already passed. Actual pre-implementation selected run under withTestRunLock: exit 0, two passed, nine deselected, 2.12 s. Their executable tests remain in the successful full green suite; this classification did not create artificial failures.
- mcp-write-denied#AC-5: PENDING actual client runtime evidence with literal --dangerously-skip-permissions. Automated permission_mode payloads do not prove it. The coordinator has a local-only sentinel design in `manual-runtime-design.md`; no client or external write was launched.
- Three OPEN confirmed high findings remain unresolved; green does not prove the missing launcher or policy-protection boundaries.
- The MCP latency target has not been separately benchmarked; no measured p95 claim is made.
- Native role usage and actual effort telemetry are unavailable; do not interpret the frozen catalogue effort as an observed native effort or unknown usage as zero.

## CP-C options

1 - **Fix confirmed findings**: approve a single fix pass selecting all three finding IDs, with repro tests before implementation, a new lock epoch, full required static checks and green. The launcher path `integrations/specsmd/bin/aidlc-hook` requires a precise owned-path extension; policy protection must have an explicit trusted human maintenance route and cover the agreed tool entry points. No such scope extension or policy contract is inferred by this worker.
2 - **Defer or accept explicitly**: a human may settle individual findings with rationale and follow-up through supported gate commands. No finding is silently reclassified or dismissed.
3 - **Resolve manual runtime criterion**: authorize the concrete isolated sentinel session or explicitly amend the client-specific requirement. Until then AC-5 remains unverified.

Final report checkpoint, complete-check, bolt-complete and complete-stage commit have not run. Report stage will be recorded complete only after CP-C settlement and its actual completion checks.


## CP-C continuation: approved fix pass

The coordinator reported developer authorization and executed the supported fix-pass command with approved_by morozfir. verification/state.json records pass 1 of 1, selected findings f-1a705d1c77d1, f-de82d084125a and f-f26e64c0fe5c at 2026-11-07T21:14:49Z. Phase is extending-tests; no finding is claimed fixed before its failing repro and successful green recheck.

The approved contract is bounded native-write/recognized-Bash control protection with external human maintenance and the documented arbitrary-shell/same-UID/runtime limitations. Exact owned paths now include integrations/specsmd/bin/aidlc-hook and integrations/specsmd/src/hook/bash-rules.ts. Missing or present-but-unloadable runtime must block MCP calls. Repro tests are being written by a fresh separate test-author role before source changes. Expensive red/list/lock/green commands are held until the coordinator grants the resource window.

Current developer runtime is Codex. No Claude invocation is authorized. The original literal-client manual AC-5 remains pending a truthful approved Codex adaptation and actual runtime evidence; no guessed configuration filename or direct hook payload is evidence of real client enforcement.
