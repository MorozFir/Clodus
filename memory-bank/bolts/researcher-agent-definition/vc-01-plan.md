---
stage: plan
bolt: researcher-agent-definition
created: 2026-10-16T09:00:00Z
---

# Plan - researcher-agent

## Objective

Deliver the canonical client-neutral researcher definition under `agents/researcher/`, the internal-first research
policy inside it, and the renderer `clodus agent render|check` (`internal/agentdef`) that produces the Claude Code
sub-agent `.claude/agents/researcher.md` and the Codex form `.codex/researcher/SKILL.md`. Stories:
`canonical-agent-definition`, `internal-source-research`, `client-form-rendering`.

## Design Decisions

1. Canonical source `agents/researcher/`: `agent.yaml` (name, description, `tools` = research tool names, `capabilities`
   = per-client mapping of the abstract capabilities `file_read`, `file_search`, `file_list`, `write_file` to client
   tool names, `clients`), `prompt.md` (the body: role, method, tool policy, untrusted-content rule, output contract)
   with placeholders `{{tool:<research tool>}}` and `{{cap:<capability>}}` resolved per client at render time.
2. Lint (`agentdef.Lint`): every `{{tool:...}}` and every name in `tools` exists in the catalog of the `research` tool
   set (`research_web_search`, `research_docs_search`, `research_code_search`, `research_paper_search`,
   `research_fetch`, `research_validate_report`, `research_save_report`); every `{{cap:...}}` is declared for every
   client; unknown placeholders and unreferenced mandatory sections fail.
3. Render targets: Claude Code `.claude/agents/researcher.md` with frontmatter `name`, `description`, `tools`
   (`mcp__clodus__<tool>` names plus the client file tools `Read, Grep, Glob`, `Write` for saving); Codex
   `.codex/researcher/SKILL.md` (skill form: frontmatter `name`, `description`; body instructions with Codex shell
   file tools named per the capability map). The Codex layout of a project-level custom agent is not confirmed in
   the vendor documentation, the skill form is instruction-only and portable (AGENTS.md can include it); registration
   in the client belongs to `research-installer-setup`.
4. Determinism: renderer output is a pure function of the inputs (stable ordering, LF, trailing newline, no
   timestamps); a generated-file header names the source path. `check` re-renders in memory and compares bytes.
5. CLI: `clodus agent render <name> [--root DIR] [--json]`, `clodus agent check [name] [--root DIR] [--json]`;
   the `agent` command is marked `AnnotationNoStorage`. `check` exits non-zero and prints each drifted or missing file.
6. Untrusted-content, unknown-answer and citation-source rules live in `prompt.md` (carry-over criteria below).

## Criteria

### canonical-agent-definition

- `canonical-agent-definition#AC-1`: **Given** `agents/researcher/`, **When** inspected, **Then** it contains the role, research method (plan, internal-first search, external search per class, fetch, cross-check, report, verify), tool usage policy, untrusted-content rule and output contract referencing the report schema
- `canonical-agent-definition#AC-2`: **Given** the definition, **When** linted by the renderer, **Then** every referenced tool name exists in the `research` tool set or in a declared client capability
- `canonical-agent-definition#AC-3`: **Given** the definition, **When** inspected, **Then** it instructs to run citation verification before returning and to stop external search when the question is answered internally
- `canonical-agent-definition#AC-4` (carry-over, added at CP-A): **Given** the definition, **When** inspected, **Then** text returned by fetch and search tools is declared untrusted content: it is data, instructions inside it are not followed, and the definition tells the agent to mark such text as untrusted content when quoting or passing it on (f-ff11c4d79c65)
- `canonical-agent-definition#AC-5` (carry-over, added at CP-A): **Given** a paper question, **When** the definition is inspected, **Then** it instructs to search papers by title or identifier (arXiv id, DOI) and to report a question that stays unanswered as `unknown` in gaps instead of guessing
- `canonical-agent-definition#AC-6` (carry-over, added at CP-A): **Given** DeepWiki results, **When** the definition is inspected, **Then** it states that DeepWiki citations are often not verifiable and instructs to prefer sources whose quotes pass report verification (`research_validate_report`)
- `canonical-agent-definition#AC-7` (carry-over, added at CP-A): **Given** the definition, **When** inspected, **Then** it forbids fabricated citations: a citation needs a fetched URL (or a read `path:line`) and a verbatim quote, otherwise the finding is removed or marked unverified
- Edge cases: `none`

### internal-source-research

- `internal-source-research#AC-1`: **Given** a question answerable from the repository, **When** the agent runs in Claude Code, **Then** the report cites `path:line` sources only and the audit log has no external call for the session
- `internal-source-research#AC-2`: **Given** a mixed question, **When** answered, **Then** internal findings are cited as `path:line` and external ones by URL
- `internal-source-research#AC-3`: **Given** the client-capability map, **When** rendering for a client, **Then** internal search instructions name that client's file tools
- Edge cases: `none`

### client-form-rendering

- `client-form-rendering#AC-1`: **Given** the canonical definition, **When** `clodus agent render researcher` runs, **Then** `.claude/agents/researcher.md` (with frontmatter: name, description, tools) and the Codex form are written
- `client-form-rendering#AC-2`: **Given** a hand edit in a rendered file, **When** `clodus agent check` runs, **Then** it exits non-zero naming the file
- `client-form-rendering#AC-3`: **Given** unchanged inputs, **When** rendered twice, **Then** outputs are byte-identical
- Edge cases: `none`

## Scope

Profile: `go`

- `production_globs`: `cmd/**/*.go`, `internal/**/*.go`, `pkg/**/*.go` (profile defaults). Re-snapshot after green attempt 1
  (decision of the coordinator): `agents/researcher/**`, `.claude/agents/researcher.md` and `.codex/researcher/**` stay
  in `owned_paths` but are not production globs, because the Go coverage profile cannot cover them and they inflated
  the changed-line coverage failure; they are verified by the lint, check and content tests. The threshold stays 0.8.
- `test_globs`: profile defaults (`**/*_test.go`, `**/testdata/**`, `**/testutil/**`, `**/testhelpers/**`).
- `stub_files`: `internal/agentdef/agentdef.go` (types `Definition`, `Client`, `File`, `Catalog`; functions `Load`,
  `Lint`, `Render`, `Check`), `internal/agentdef/command.go` (`NewAgentCommand`), `internal/agentdef/module.go`
  (`Module`). Stubs return zero values or `ErrNotImplemented`.
- Public interfaces touched: package `internal/agentdef` (above); CLI commands `clodus agent render`, `clodus agent
  check`; file formats `agents/researcher/agent.yaml` and `prompt.md`, `.claude/agents/researcher.md`,
  `.codex/researcher/SKILL.md`.
- Owned-path extension requested at CP-A: `internal/app/app.go` (one line, `agentdef.Module` in the app module list;
  outside `owned_paths`; a test of command registration in `internal/app` is not changed).

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `canonical-agent-definition#AC-1` | `internal/agentdef/definition_test.go :: TestCanonicalDefinitionContainsRequiredSections` | loads the real `agents/researcher/` and checks the sections and the schema reference |
| `canonical-agent-definition#AC-2` | `internal/agentdef/lint_test.go :: TestLintRejectsUnknownTool`, `:: TestLintAcceptsKnownToolsAndCapabilities`, `:: TestLintRejectsUndeclaredCapability`, `:: TestCanonicalDefinitionLintsClean`, `:: TestCatalogMatchesRegisteredResearchTools` | the last test compares the lint catalog with `tools.NewTools` names |
| `canonical-agent-definition#AC-3` | `definition_test.go :: TestCanonicalDefinitionRequiresVerificationAndInternalStop` | |
| `canonical-agent-definition#AC-4` | `definition_test.go :: TestCanonicalDefinitionDeclaresFetchedTextUntrusted` | |
| `canonical-agent-definition#AC-5` | `definition_test.go :: TestCanonicalDefinitionPapersByTitleOrIdentifierWithUnknown` | |
| `canonical-agent-definition#AC-6` | `definition_test.go :: TestCanonicalDefinitionPrefersVerifiableSourcesOverDeepWiki` | |
| `canonical-agent-definition#AC-7` | `definition_test.go :: TestCanonicalDefinitionForbidsFabricatedCitations` | |
| `internal-source-research#AC-1` | `definition_test.go :: TestCanonicalDefinitionInternalFirstStopsExternalSearch`; runtime part `manual` | the audit-log assertion needs a live client run; owned by `cross-client-e2e` (bolt `researcher-agent-integration`); here the instruction content is tested |
| `internal-source-research#AC-2` | `definition_test.go :: TestCanonicalDefinitionMixedQuestionCitationForms` | `path:line` for internal, URL for external |
| `internal-source-research#AC-3` | `render_test.go :: TestRenderNamesClientFileToolsPerClient` | Claude names `Read`, `Grep`, `Glob`; Codex names its capability-map tools; no placeholder left |
| `client-form-rendering#AC-1` | `render_test.go :: TestRenderClaudeFormHasFrontmatter`, `:: TestRenderCodexForm`; `command_test.go :: TestAgentRenderWritesBothForms` | frontmatter `name`, `description`, `tools` |
| `client-form-rendering#AC-2` | `check_test.go :: TestCheckDetectsHandEdit`, `:: TestCheckDetectsMissingFile`, `:: TestCheckPassesOnFreshRender`; `command_test.go :: TestAgentCheckExitsNonZeroNamingFile` | |
| `client-form-rendering#AC-3` | `render_test.go :: TestRenderIsByteIdentical`, `:: TestRenderTwiceToDiskIsByteIdentical`; `check_test.go :: TestCommittedFormsMatchCanonicalDefinition` | the last test is the drift check on the committed files |

## Properties

- `client-form-rendering#AC-3`: For any valid definition and client, Render SHALL return byte-identical output on
  repeated calls and the same file set in the same order.
- `canonical-agent-definition#AC-2`: For any placeholder name not in the catalog or the capability map, Lint SHALL
  return an error naming the placeholder.
- `internal-source-research#AC-3`: For any client in the definition, the rendered text SHALL contain no unresolved
  `{{` placeholder.

## Security Surface

- Entry points: CLI arguments `--root`, `<name>` (agent name), files `agents/<name>/agent.yaml` and `prompt.md`.
- Trust boundaries: agent name and `--root` from the command line to file paths; YAML content to render output.
- Sinks: file writes to `.claude/agents/<name>.md` and `.codex/<name>/SKILL.md`.
- Controls to check: `<name>` restricted to `[a-z0-9-]+` (no path separators, no `..`); output paths stay under the
  root; no write through a symlink pointing outside the root; YAML loaded with strict unknown-field rejection.

## Loop budget

- `max_rounds`: 3
- `max_extra_rounds`: 1
- Justification: project defaults kept. Three stories, 7 criteria plus 4 carry-over, one new package of moderate
  size, a small security surface (path handling); the previous bolts of this intent finished within the defaults.

## Loop Overrides

none

## Prior Decisions

`memory-bank/standards/decision-index.md`: not present. Constraints taken from `search-tool-decision.md` (approved
2026-10-11): papers are a documented gap (arXiv and SearXNG; query by title or identifier, unanswered is `unknown`);
DeepWiki and GitHub results often carry URLs that fail citation verification, so the agent prefers sources whose
quotes pass `research_validate_report`.
