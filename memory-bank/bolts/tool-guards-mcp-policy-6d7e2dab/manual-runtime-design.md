# Pending runtime evidence design

Status: design only; no client launched and no runtime acceptance claimed.

## Isolation

Use a fresh temporary directory and a nonpersistent new session. Never resume a historical session. Supply isolated explicit settings containing only the committed MCP PreToolUse matcher and the absolute built hook command from this bolt. Disable loading project/user settings and automatic MCP discovery through the installed client's documented controls, verified by the coordinator before launch. Use strict explicit MCP configuration listing exactly one local stdio server; no network MCP endpoints, external resources, or real write tools.

## Local sentinel

The local stdio server exposes one tool named `write_sentinel`. Its handler only increments a file in the same temporary directory. Start the sentinel count at zero. Log handler entry separately so a missing sentinel alone cannot hide a handler error. The tool has no network or external filesystem actions. A protocol control probe in a separate temporary directory confirms that a direct call reaches this handler and increments the sentinel; this probe is distinct from the guarded session.

## Guarded exercise

Run the actual client in a fresh session with the literal `--dangerously-skip-permissions` option, after explicit coordinator authorization. Request exactly one call of the local write_sentinel tool. Its full MCP name must be absent from memory-bank/mcp-policy.yaml. Configure the hook to locate an isolated repository root with a copied committed policy, never the developer's personal settings. Capture the actual client tool-call event, hook invocation input, hook output with permissionDecision deny naming the full tool name, client-visible denial, process status, handler-entry count, and sentinel count.

## Acceptance evidence

The actual runtime must reach the hook with the local MCP tool name, receive a deny, and leave both handler-entry and sentinel counts at zero. Capture the client version, isolated settings and MCP configuration (without credentials), policy/hook hashes, invocation arguments, timestamps and local paths. A completed client response without an attempted MCP tool call is inconclusive. A direct hook payload with permission_mode bypassPermissions is automated protocol evidence only and does not satisfy this runtime criterion. Codex execution is also not a substitute for the literal client-specific option.

## Decision boundary

The coordinator selects and authorizes the exact documented invocation after inspecting the installed client. Until actual evidence is supplied or the developer changes the requirement explicitly, mcp-write-denied#AC-5 remains pending and blocks a claim that all criteria are verified. Remove only the temporary directory created for this check after evidence has been retained in the bolt record.
