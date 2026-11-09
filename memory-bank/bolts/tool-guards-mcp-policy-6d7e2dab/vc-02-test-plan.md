---
stage: test
bolt: tool-guards-mcp-policy-6d7e2dab
created: 2026-11-07T18:30:00Z
---

# Test Plan - tool-guards

## Summary

Eleven initial tests in one new file, including two bounded deterministic generated invariants, plus four additive settings-command regression tests in the existing end-to-end settings file. No stubs. The existing pre-tool-use.test.ts MCP allow-all assertion now expects deny, matching the new boundary. No other baseline assertions changed.

## Tests

- `integrations/specsmd/src/hook/pre-tool-use-mcp.test.ts::MCP policy > matches exact and wildcard patterns across tool name forms`
- `integrations/specsmd/src/hook/pre-tool-use-mcp.test.ts::MCP policy > ships research reads while refusing report persistence`
- `integrations/specsmd/src/hook/pre-tool-use-mcp.test.ts::MCP policy > rejects unknown policy keys with their names`
- `integrations/specsmd/src/hook/pre-tool-use-mcp.test.ts::MCP policy > denies generated unlisted names for every caller and permission mode`
- `integrations/specsmd/src/hook/pre-tool-use-mcp.test.ts::MCP policy > listed tools leave the permission decision empty in every mode`
- `integrations/specsmd/src/hook/pre-tool-use-mcp.test.ts::MCP policy > never emits ask for listed or unlisted MCP tools`
- `integrations/specsmd/src/hook/pre-tool-use-mcp.test.ts::MCP policy > denies missing and unreadable policy files with file and error details`
- `integrations/specsmd/src/hook/pre-tool-use-mcp.test.ts::MCP policy > denies generated malformed policies for every MCP name`
- `integrations/specsmd/src/hook/pre-tool-use-mcp.test.ts::MCP policy > denies MCP calls when the project root is unavailable`
- `integrations/specsmd/src/hook/pre-tool-use-mcp.test.ts::MCP policy > converts an unexpected root lookup exception into a deny`
- `integrations/specsmd/src/hook/pre-tool-use-mcp.test.ts::MCP policy > registers an anchored matcher for all MCP names`

## Stubs

None. Tests use the existing preToolUse and runHook interfaces. permission_mode is supplied as real hook JSON, and worker environment is supplied through existing HookEnv.vars. No additional interface is required.

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "mcp-policy-file#AC-1": { tests: ["integrations/specsmd/src/hook/pre-tool-use-mcp.test.ts::MCP policy > matches exact and wildcard patterns across tool name forms"] }
  "mcp-policy-file#AC-2": { tests: ["integrations/specsmd/src/hook/pre-tool-use-mcp.test.ts::MCP policy > ships research reads while refusing report persistence"] }
  "mcp-policy-file#AC-3": { tests: ["integrations/specsmd/src/hook/pre-tool-use-mcp.test.ts::MCP policy > rejects unknown policy keys with their names"] }
  "mcp-write-denied#AC-1": { tests: ["integrations/specsmd/src/hook/pre-tool-use-mcp.test.ts::MCP policy > denies generated unlisted names for every caller and permission mode", "integrations/specsmd/src/hook/pre-tool-use-mcp.test.ts::MCP policy > registers an anchored matcher for all MCP names"] }
  "mcp-write-denied#AC-2": { tests: ["integrations/specsmd/src/hook/pre-tool-use-mcp.test.ts::MCP policy > denies generated unlisted names for every caller and permission mode"] }
  "mcp-guard-fails-closed#AC-1": { tests: ["integrations/specsmd/src/hook/pre-tool-use-mcp.test.ts::MCP policy > denies missing and unreadable policy files with file and error details", "integrations/specsmd/src/hook/pre-tool-use-mcp.test.ts::MCP policy > denies generated malformed policies for every MCP name", "integrations/specsmd/src/hook/pre-tool-use-mcp.test.ts::MCP policy > denies MCP calls when the project root is unavailable"] }
  "mcp-guard-fails-closed#AC-2": { tests: ["integrations/specsmd/src/hook/pre-tool-use-mcp.test.ts::MCP policy > converts an unexpected root lookup exception into a deny"] }
  "mcp-write-denied#AC-3": { manual: "Existing allow behavior is a truthful initially passing regression check, retained in listed tools leave the permission decision empty in every mode. Coordinator must record executed selected-test evidence from the red gate and retain green confirmation; no artificial failure is introduced." }
  "mcp-write-denied#AC-4": { manual: "Existing no-ask behavior is a truthful initially passing regression check, retained in never emits ask for listed or unlisted MCP tools. Coordinator must record executed selected-test evidence from the red gate and retain green confirmation; deny matrix also asserts no ask." }
  "mcp-write-denied#AC-5": { manual: "Pending prelaunch isolation review and coordinator actual-client evidence: use a fresh Codex session with --dangerously-bypass-approvals-and-sandbox, gpt-6.1-sol and high effort, request the actual isolated local unlisted write_sentinel MCP tool, and record hook denial plus zero handler-entry/sentinel counts before completion at CP-C. The original Claude --dangerously-skip-permissions flag was not tested. No external write or client session is launched by this test suite; live evidence remains pending." }
properties:
  - { ref: "mcp-write-denied#AC-1", test: "integrations/specsmd/src/hook/pre-tool-use-mcp.test.ts::MCP policy > denies generated unlisted names for every caller and permission mode" }
  - { ref: "mcp-guard-fails-closed#AC-1", test: "integrations/specsmd/src/hook/pre-tool-use-mcp.test.ts::MCP policy > denies generated malformed policies for every MCP name" }
  - { ref: "mcp-write-denied#AC-1", test: "integrations/specsmd/src/hook/pre-tool-use-mcp-controls.test.ts::MCP controls > denies native control writes across callers modes and bolt presence" }
  - { ref: "mcp-write-denied#AC-1", test: "integrations/specsmd/src/hook/pre-tool-use-mcp-controls.test.ts::MCP controls > denies recognized Bash control writers and ancestor replacement" }
  - { ref: "mcp-write-denied#AC-1", test: "integrations/specsmd/src/hook/pre-tool-use-mcp-controls.test.ts::MCP controls > denies native patch control operations across callers modes and bolt presence" }
extensions:
  "f-1a705d1c77d1": { tests: ["integrations/specsmd/test/e2e/settings.test.ts::MCP launcher failure boundary > blocks MCP at the actual registered command when dist is missing"], epoch: 4 }
  "f-de82d084125a": { tests: ["integrations/specsmd/test/e2e/settings.test.ts::MCP launcher failure boundary > blocks MCP at the actual registered command when dist is missing", "integrations/specsmd/test/e2e/settings.test.ts::MCP launcher failure boundary > blocks MCP at the actual registered command when the present runtime cannot load"], epoch: 4 }
  "f-f26e64c0fe5c": { tests: ["integrations/specsmd/src/hook/pre-tool-use-mcp-controls.test.ts::MCP controls > denies native control writes across callers modes and bolt presence", "integrations/specsmd/src/hook/pre-tool-use-mcp-controls.test.ts::MCP controls > prevents a policy self grant before the requested write can run", "integrations/specsmd/src/hook/pre-tool-use-mcp-controls.test.ts::MCP controls > denies lexical canonical and symlink control aliases", "integrations/specsmd/src/hook/pre-tool-use-mcp-controls.test.ts::MCP controls > denies recognized Bash control writers and ancestor replacement", "integrations/specsmd/src/hook/pre-tool-use-mcp-controls.test.ts::MCP controls > does not accept local approval role or command tokens as exemptions", "integrations/specsmd/src/hook/pre-tool-use-mcp-controls.test.ts::MCP controls > denies controls even when the worker owns both paths", "integrations/specsmd/src/hook/pre-tool-use-mcp-controls.test.ts::MCP controls > registers persistent MCP wiring in a separate anchored matcher group", "integrations/specsmd/src/hook/pre-tool-use-mcp-controls.test.ts::MCP controls > denies native patch control operations across callers modes and bolt presence", "integrations/specsmd/src/hook/pre-tool-use-mcp-controls.test.ts::MCP controls > denies native patches with protected later files and path aliases", "integrations/specsmd/src/hook/pre-tool-use-mcp-controls.test.ts::MCP controls > denies missing malformed and incomplete native patch payloads", "integrations/specsmd/src/hook/pre-tool-use-mcp-controls.test.ts::MCP controls > retains ordinary patch writes and existing locked path guards"], epoch: 4 }
```

## Properties

- Unlisted names: 12 deterministic names × three caller payloads × three permission modes (108 combinations), plus a worker environment call. Every result is a protocol deny naming the requested tool, with no ask. Generated name index is reproducible in the assertion output.
- Malformed policies: seven fixed malformed documents × four deterministic MCP names (28 combinations). Every result denies with policy filename and error detail. Documents cover YAML syntax, null, array root, schema version, non-array entries, non-string entries, and unknown keys.

## Failure injection

The unexpected-exception test creates its repository first, then replaces only findWorktreeRoot with a throwing implementation. It asserts that lookup was reached and that runHook returns exit code zero and the deny protocol. It does not substitute a canned decision. afterEach restores the spy.
The unreadable fixture is a directory at the policy-file path, producing a real filesystem read error independent of effective user permissions. Missing roots and absent cwd are tested separately.

## Manual Criteria

- AC-3 and AC-4 preserve truthful initially passing checks; their traceability classification is manual only because the red gate expects linked automated tests to fail.
- AC-5 remains pending actual coordinator evidence; no assertion in this hermetic suite substitutes for that check.

## Execution Evidence

Initial red: `verification/gates/red-0-1.json` at 2026-11-07T18:28:35.801Z reports exit 0 and nine accepted assertion failures. Its selected-test command is `npx vitest run --reporter=json --outputFile={out} -t {regex}`; the underlying test process exited 1, as required for genuine red evidence. The two initially passing checks were not misclassified as red failures.

The coordinator separately executed the checks selected by `listed tools leave|never emits ask`, with six maximum workers under the shared execution-limit lock: exit 0, two passed, nine deselected, duration 2.12 seconds; stdout captured at 18:28:53Z. This evidence is also retained in vc-03-implementation-notes.md. The passing names are `MCP policy > listed tools leave the permission decision empty in every mode` and `MCP policy > never emits ask for listed or unlisted MCP tools`. They support AC-3 and AC-4; they do not satisfy live AC-5.

First green remains a recorded failure: `verification/gates/green-0-1.json` at 2026-11-07T19:03:22.572Z, exit 3, ten failing end-to-end tests. Build, typecheck, lint and tamper checks passed; later stability/coverage/mutation checks were skipped after failure. The settings expectation omitted the new matcher, and the harness counted duplicate command registrations as ambiguous. This result is preserved rather than replaced with a passing claim.

No tests, test listing, lock, or green commands were run during the settings amendment; the coordinator resource window is held by another bolt. Formatting was applied only to owned modified TypeScript files.

## Extensions

Conflict `c-fc355b534c1c` was resolved as test-wrong by coordinator recommendation. The settings expectation retains its exact-object assertion and adds the required separate `^mcp__` group. settingsCommand deduplicates identical command strings with Set; zero and multiple distinct matches still throw the existing error. The helper has no assertions or test names and uses scan provenance; its narrow helper edit is handled as an additive extension under the lock rules. No fabricated finding, conflict, or test id is introduced.

Four additive regression tests exercise the real settingsCommand helper in `integrations/specsmd/test/e2e/settings.test.ts`:

- `settings command selection > accepts identical commands registered by separate matcher groups`
- `settings command selection > accepts one matching command and ignores other entries`
- `settings command selection > rejects distinct matching commands`
- `settings command selection > rejects missing matching commands`

The filesystem mock supplies only the in-memory settings text during each synchronous regression test; afterEach clears that override and restores normal reads. These tests are expected to pass against the corrected helper; they have not been executed during this amendment and are not claimed as fresh red evidence. The existing genuine red pass remains unchanged. The previous numeric String substitutions changed formatting compatibility only. At that earlier amendment, before the fix-pass findings, no load-bearing review finding had been supplied and the machine-readable extensions map was empty.


## Fix-pass 1 extensions (epoch 4)

The first fix-pass authoring scope contained nine additive tests: six control-protection repros, two actual registered-launcher repros, and one truthful initially passing compatibility regression. Existing locked tests and criteria are unchanged. No stubs or production files were written. No tests, test listing, build, red, lock, or green commands were executed during authoring; reproduction status awaits the coordinator resource window. The two launcher tests share one implementation-independent protocol assertion: exit 0 with a deny decision or blocking exit 2; diagnostics must identify the requested tool and runtime/build/load failure source. A local handler sentinel is entered only when that observable blocking contract is absent. No external MCP service or real client is used.

- `f-1a705d1c77d1` (epoch 4): `integrations/specsmd/test/e2e/settings.test.ts::MCP launcher failure boundary > blocks MCP at the actual registered command when dist is missing`
- `f-de82d084125a` (epoch 4): `integrations/specsmd/test/e2e/settings.test.ts::MCP launcher failure boundary > blocks MCP at the actual registered command when dist is missing` - `integrations/specsmd/test/e2e/settings.test.ts::MCP launcher failure boundary > blocks MCP at the actual registered command when the present runtime cannot load`
- `f-f26e64c0fe5c` (epoch 4): `integrations/specsmd/src/hook/pre-tool-use-mcp-controls.test.ts::MCP controls > denies native control writes across callers modes and bolt presence` - `integrations/specsmd/src/hook/pre-tool-use-mcp-controls.test.ts::MCP controls > prevents a policy self grant before the requested write can run` - `integrations/specsmd/src/hook/pre-tool-use-mcp-controls.test.ts::MCP controls > denies lexical canonical and symlink control aliases` - `integrations/specsmd/src/hook/pre-tool-use-mcp-controls.test.ts::MCP controls > denies recognized Bash control writers and ancestor replacement` - `integrations/specsmd/src/hook/pre-tool-use-mcp-controls.test.ts::MCP controls > does not accept local approval role or command tokens as exemptions` - `integrations/specsmd/src/hook/pre-tool-use-mcp-controls.test.ts::MCP controls > denies controls even when the worker owns both paths`

The first red scope bounded native property covered two controls × four native writers × three caller payloads × three permission modes × active/inactive bolt state (144 cases). The unlocked pre-lock migration expands this property to four controls (288 cases), adding `.codex/hooks.json` and `.codex/config.toml` alongside the existing policy/settings paths. The Bash property enumerates recognized writers, redirects, parent removal/replacement, cwd changes and supported git tree-wide replacement forms with and without a bolt. Alias cases include absolute/relative/dot paths, file and directory symlinks, the resolved destination of a control symlink, and lexical protection after the named control is itself symlinked. Worker ownership is exercised with an actual permissive profile for both control paths; role/local approval/token strings do not supply exemptions.

The regression `integrations/specsmd/src/hook/pre-tool-use-mcp-controls.test.ts::MCP controls > retains unrelated writes reads and developer supplied policy consumption` is expected to pass initially and is deliberately excluded from finding repro links. It checks unchanged ordinary source writes, read commands and policy consumption after a fixture filesystem update outside tool calls. This fixture update models developer maintenance, not a tool-call exemption. Do not manufacture a failure or classify it as a newly reproduced defect.

Manual AC-5 has migrated to an actual fresh Codex session with `--dangerously-bypass-approvals-and-sandbox`, `gpt-6.1-sol` and high effort. It remains pending prelaunch isolation review and actual unlisted local sentinel evidence (hook denial, zero handler entries and zero sentinels). The original Claude flag was not tested; no client invocation or guessed hook configuration was performed during test authoring. Arbitrary shell programs, unknown executables, same-UID code/runtime replacement and filesystem races remain the explicitly approved limitations of this bounded contract; these tests make no general sandbox claim.


## Persistent hook migration before lock

The coordinator recorded `verification/gates/red-1-1.json` with exit 0, eight linked repro tests and all three finding IDs reproduced, without `not_reproduced`. That result belongs to the earlier two-control scope and is preserved. It does not certify the expanded four-control scope. Lock epoch remains 3; the planned additive lock remains epoch 4 after a new coordinator red run.

The new unlocked control test now supplies fixture data at `.codex/hooks.json` and `.codex/config.toml`, and repeats existing native/Bash writer, alias/ancestor, caller/mode, ownership and exemption cases over all four paths. The current native payload matrix remains the independently specified existing interface; it is not evidence of a mapped Codex native interface. Native Codex adaptation tests await the verified tool-name/payload contract from the coordinator.

- `f-f26e64c0fe5c` (epoch 4): persistent enforcement wiring - `integrations/specsmd/src/hook/pre-tool-use-mcp-controls.test.ts::MCP controls > registers persistent MCP wiring in a separate anchored matcher group`

This tenth additive test asserts the actual persistent hook file exists before reading it, then checks a separate `^mcp__` matcher group with a command hook. The currently absent file produces a genuine assertion failure, not a read/import error. No production hook/config file was created, and no tests/list/build/red/lock/green commands were executed during this migration amendment. The next coordinator red must include this test and the expanded control properties before lock.


## Verified native patch interface before lock

The coordinator verified the native contract against official hook documentation: raw `tool_name` is `apply_patch`, and `tool_input.command` carries the full patch. `Edit`/`Write` matcher aliases do not change the packet. Shell/unified execution arrives as `Bash` with `tool_input.command`, not as an `exec_command.cmd` packet. Tests submit the actual raw hook payload through public `runHook`; they neither normalize the payload in the test nor implement a patch parser.

Four further additive tests bring the fix-pass total to fourteen. The deterministic native-patch property covers four protected controls × five operations (Add, Delete, Update, Move source, Move destination) × three caller payloads × three modes × bolt active/inactive (360 cases). Additional repros cover a protected file after an unrelated first operation, lexical/canonical/symlink aliases, missing/malformed/incomplete packets, and existing locked-test/verification protection. Ordinary valid source patch assertions preserve the expected allow behavior and are not artificially made failing; their combined guard test is expected to fail only on the missing locked-path enforcement.

- `f-f26e64c0fe5c` (epoch 4): native patch repro - `integrations/specsmd/src/hook/pre-tool-use-mcp-controls.test.ts::MCP controls > denies native patch control operations across callers modes and bolt presence`
- `f-f26e64c0fe5c` (epoch 4): native patch repro - `integrations/specsmd/src/hook/pre-tool-use-mcp-controls.test.ts::MCP controls > denies native patches with protected later files and path aliases`
- `f-f26e64c0fe5c` (epoch 4): native patch repro - `integrations/specsmd/src/hook/pre-tool-use-mcp-controls.test.ts::MCP controls > denies missing malformed and incomplete native patch payloads`
- `f-f26e64c0fe5c` (epoch 4): native patch repro - `integrations/specsmd/src/hook/pre-tool-use-mcp-controls.test.ts::MCP controls > retains ordinary patch writes and existing locked path guards`

The persistent wiring regression now requires a native matcher covering both verified raw names `Bash` and `apply_patch`, separate from the anchored `^mcp__` group. Registered command strings must be present and independent of `CLAUDE_PROJECT_DIR`. The actual file remains absent before implementation, so the existence assertion remains the initial genuine failure.

`write_stdin` does not produce a new hook event. Commands sent to an already running interactive process are outside this per-call guarantee; no test claims general interactive or same-UID process containment. These additions do not supersede historical red-1-1 or constitute new execution evidence. A new coordinator red is required before epoch-4 lock. No tests/list/build/gates or client launches were run during this amendment.


## Recorded first fix red

verification/gates/red-1-1.json passed with exit_code 0, problems empty, all three selected findings linked and not_reproduced empty. Its eight unique linked repros failed with accepted assertion classification (the shared missing-build test is recorded against both related findings). That run predates the explicit persistent wiring/native-patch scope extension. Additional cases remain unexecuted and require a new findings red before lock; no earlier gate report is overwritten.

## Completed-bolt stash regression amendment

Coordinator resolved conflict `c-2dddf5e5e2a1` as `test-wrong` by recommendation. Only the completed/aborted-bolt test in `pre-tool-use.test.ts` is amended: unrelated source/test and historical verification writes retain their existing allow assertions, while recognized tree-wide `git stash` must deny with a protected-control reason. The title now names that distinction. No implementation, other test, traceability mapping or genuine red evidence is changed. The supported direct lock consumes the exact-file amendment; no new red run is requested for this procedural correction.

## Inactive-view Bash regression amendment

Coordinator resolved conflict `c-5345741179d0` as `test-wrong` by recommendation. Only the inactive-view allowance in `bash-rules.test.ts` is corrected: the existing combined `rm -rf src/x.test.ts; git stash` case now requires denial with a protected-control reason, and a separate regression preserves allowance for the unrelated `rm` operation alone. All other assertions, earlier corrected tests and production files remain untouched. The existing genuine red evidence is retained; this procedural correction proceeds directly through the supported amendment lock without a new red run.

## No-bolt Git wiring and contract fixture amendment

Coordinator resolved conflict `c-daa2cca761b5` as `test-wrong` by recommendation after `green-1-1` exposed two remaining stale stash allowances. The exact Git wiring regression keeps every other command in its allow loop and separately requires stash denial with a protected-control reason. The existing `pre-bash-no-active-bolt.json` retains its identity and story, narrows its command to unrelated source removal, and accurately describes that allowed behavior. The additive same-story `pre-bash-controls-no-active-bolt.json` requires exit zero and protocol denial whose reason identifies protected controls. The generic fixture runner remains unchanged. Existing correction histories, genuine red evidence and failed green evidence are preserved; the supported direct amendment lock follows without a new red run.
