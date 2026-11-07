---
stage: test
bolt: tool-guards-mcp-policy-6d7e2dab
created: 2026-11-07T18:30:00Z
---

# Test Plan - tool-guards

## Summary

Eleven tests in one new file, including two bounded deterministic generated invariants. No stubs. The existing pre-tool-use.test.ts MCP allow-all assertion now expects deny, matching the new boundary. No other baseline assertions changed.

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
  "mcp-write-denied#AC-5": { manual: "Pending coordinator live-client evidence: start a session with --dangerously-skip-permissions, attempt an unlisted external write, record hook denial before completion at CP-C. No external write or client session is launched by this test suite." }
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

No tests were executed during authoring: the shared repository test-run lock is owned by the coordinator. The coordinator must append actual selected-test command, report path, pass/fail counts and initially passing test names after the red gate. This is pending evidence, not a claim of a successful or failed run. Formatting was applied to the two owned TypeScript files with the local Prettier executable.

## Extensions

None.
