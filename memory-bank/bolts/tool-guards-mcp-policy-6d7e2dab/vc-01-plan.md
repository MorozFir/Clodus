# Verification Plan

## Criteria

- `mcp-policy-file#AC-1`: **Given** `memory-bank/mcp-policy.yaml` with a pattern, **When** a tool name in the plain, `mcp__plugin_` or `mcp__claude_ai_` form is matched, **Then** the match follows the pattern
- `mcp-policy-file#AC-2`: **Given** the shipped file, **When** the `clodus` research tools are matched, **Then** the read tools are listed and `research_save_report` is not
- `mcp-policy-file#AC-3`: **Given** a file with an unknown key, **When** it is validated, **Then** validation fails and names the key
- `mcp-write-denied#AC-1`: **Given** an unlisted tool, **When** `aidlc-hook pre-tool-use` runs in the main session, a subagent or a worker, **Then** the output is `permissionDecision: "deny"` naming the tool
- `mcp-write-denied#AC-2`: **Given** `permission_mode` `bypassPermissions` or `dontAsk`, **When** an unlisted tool is called, **Then** the decision is the same deny
- `mcp-write-denied#AC-3`: **Given** a listed tool, **When** the hook runs, **Then** it prints no decision
- `mcp-write-denied#AC-4`: **Given** any MCP tool, **When** the hook runs, **Then** the output never contains `ask`
- `mcp-write-denied#AC-5`: **Given** a fresh ephemeral Codex session started with `--dangerously-bypass-approvals-and-sandbox` and reviewed native hooks, **When** an unlisted local sentinel MCP write is actually attempted, **Then** the hook denial, zero handler calls, client version, effective isolated configuration and runtime evidence are recorded in the bolt
- `mcp-guard-fails-closed#AC-1`: **Given** a missing, unreadable or invalid policy file, **When** an MCP tool is called, **Then** it is denied and the reason names the file and the error
- `mcp-guard-fails-closed#AC-2`: **Given** an unexpected exception in the rule, **When** an MCP tool is called, **Then** the output is a deny

## Scope

Production paths: `integrations/specsmd/src/hook/mcp-*.ts`, `integrations/specsmd/src/hook/pre-tool-use.ts`, `integrations/specsmd/src/schema/mcp-policy*`, `memory-bank/mcp-policy.yaml`, `.claude/settings.json`.
Test paths: `integrations/specsmd/src/hook/pre-tool-use*.test.ts`.
Profile defaults remain unchanged; owned paths narrow actual writes. No stub files are required: tests exercise the existing preToolUse public interface and filesystem policy input.

## Planned traceability

Policy AC-1: exact and wildcard entries across plain and scoped names; deny near misses.
Policy AC-2: shipped research allowlist excludes report persistence.
Policy AC-3: unknown-key errors identify the key.
Deny AC-1/2/4: caller and permission-mode matrix, always deny unlisted tools without ask.
Deny AC-3: listed tools preserve normal permission flow.
Deny AC-5: manual live Codex session check with --dangerously-bypass-approvals-and-sandbox; actual local sentinel attempt and handler count zero required.
Fail-closed AC-1: missing, unreadable and invalid policy files deny with file and error.
Fail-closed AC-2: injected unexpected rule exception yields deny.
Initially passing checks must be retained truthfully with manual evidence classification where red classification requires it; never manufacture a regression.

## Properties

For any unlisted MCP name, caller and permission mode, the rule SHALL deny without ask.
For any malformed policy, every MCP call SHALL be denied.
Use bounded deterministic generated cases and retain counterexamples.

## Security surface

Entry point is the ^mcp__ PreToolUse matcher. Policy YAML is a trust boundary; tool names and policy patterns are untrusted strings. The sink is the permission decision. Load and evaluation failures deny, including unavailable project roots. Patterns must be bounded and avoid executable regex supplied by configuration. Grants belong to the dependent bolt and are not implemented here.

## Loop settings

One review round after green; max_fix_passes retains project default 1. Three stories share a security boundary and fit one bounded correction pass. No threshold, timeout or suite-definition overrides.

## Operational notes

Tests and gates use the shared test-run lock. Build, typecheck, lint and full format:check are required before green/completion. Project documentation synchronization belongs to the dependent guards-docs-sync bolt. No decision-index.md exists. CP-A/CP-B recommendation commands and final CP-C belong to the coordinator. No implementation is written before red and lock.


## Approved client migration for manual AC-5

Coordinator instruction dated 2026-11-08 explicitly adapts the manual criterion to the developer's current Codex runtime. This is a client migration, not evidence that the original Claude-only flag was checked. A fresh ephemeral gpt-6.1-sol invocation with explicit high effort must use the real reviewed native hook and normally exposed local-only sentinel tool. Actual hook input, denial and zero handler calls, client version, isolated effective hooks/MCP configuration and invocation evidence are required. No Claude invocation is authorized. The exact isolated CLI/config and inventory must be reviewed by the coordinator before launch; no guessed .codex configuration or CLAUDE_PROJECT_DIR dependency is accepted. Persistent Codex wiring is a separately scoped proposal, not inferred from ignored generated files. Until verified evidence exists, the migrated criterion remains pending.
