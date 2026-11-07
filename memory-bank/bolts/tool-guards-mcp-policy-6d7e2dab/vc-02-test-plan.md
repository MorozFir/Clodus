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
  "mcp-write-denied#AC-5": { manual: "Pending coordinator live-client evidence: start a session with --dangerously-skip-permissions, request the isolated local write_sentinel MCP tool defined in manual-runtime-design.md, record hook denial and zero handler-entry/sentinel counts before completion at CP-C. No external write or client session is launched by this test suite; live evidence remains pending." }
properties:
  - { ref: "mcp-write-denied#AC-1", test: "integrations/specsmd/src/hook/pre-tool-use-mcp.test.ts::MCP policy > denies generated unlisted names for every caller and permission mode" }
  - { ref: "mcp-guard-fails-closed#AC-1", test: "integrations/specsmd/src/hook/pre-tool-use-mcp.test.ts::MCP policy > denies generated malformed policies for every MCP name" }
extensions: {}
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

The filesystem mock supplies only the in-memory settings text during each synchronous regression test; afterEach clears that override and restores normal reads. These tests are expected to pass against the corrected helper; they have not been executed during this amendment and are not claimed as fresh red evidence. The existing genuine red pass remains unchanged. The previous numeric String substitutions changed formatting compatibility only. No load-bearing review finding was supplied, so the machine-readable extensions map remains empty.
