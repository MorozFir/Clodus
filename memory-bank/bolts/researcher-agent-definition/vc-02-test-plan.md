---
stage: test
bolt: researcher-agent-definition
created: 2026-10-16T10:00:00Z
---

# Test Plan - researcher-agent

## Summary

Five test files in `internal/agentdef` (27 top-level tests, 2 of them property tests with a seeded generator), plus a
fixture root `internal/agentdef/testdata/fixture-root/agents/demo/` (`agent.yaml`, `prompt.md`). Content checks on the
canonical definition load the real `agents/researcher/` (repository root found relative to the test file); lint,
render, check and command tests use the fixture or in-code definitions. Stubs `agentdef.go`, `command.go`, `module.go`
return zero values or `ErrNotImplemented`. All tests currently fail with an assertion or the sentinel error.

## Contract fixed by the tests (for the implementer)

- `agents/researcher/agent.yaml` keys: `name`, `description`, `clients` (`claude`, `codex`), `tools` (research tool
  names), `capabilities` (client -> capability -> client tool name; capabilities `file_read`, `file_search`,
  `file_list`, `write_file`). Unknown keys are rejected. `prompt.md` is the body.
- Types: `Definition{Name, Description, Clients, Tools, Capabilities, Prompt}` (`Prompt` is the raw `prompt.md`),
  `Client` (`claude`, `codex`), `File{Path, Content}` (root-relative, forward slashes), `Catalog []string`.
  `DefaultCatalog()` returns the names of `tools.NewTools` (the seven `research_*` tools).
- `Load(dir)`, `Lint(def, catalog)` (error names the offending tool, capability or placeholder kind),
  `Render(def, client)` returns exactly one file, `Check(root, def)` returns the sorted root-relative paths of missing
  or differing rendered files (empty when clean).
- Placeholders: `{{tool:<name>}}`, `{{cap:<name>}}`; any other kind is a lint error. Claude: tool -> `mcp__clodus__<name>`,
  cap -> the claude mapping. Codex: tool -> bare `<name>`, cap -> the codex mapping.
- Claude form `.claude/agents/<name>.md`: frontmatter `name`, `description`, `tools` as one comma-separated string
  `mcp__clodus__<tool>` for each `tools` entry in order, then the distinct claude capability tools in the order
  `file_read, file_search, file_list, write_file` (`Read, Grep, Glob, Write`). Codex form `.codex/<name>/SKILL.md`:
  frontmatter `name`, `description` only. Both: after the frontmatter a header comment containing
  `agents/<name>/agent.yaml`, then the resolved prompt; LF, exactly one trailing newline, no timestamps.
- CLI: `clodus agent render <name> [--root DIR]` writes both files under root (agent read from
  `<root>/agents/<name>/`); `clodus agent check [name] [--root DIR]` (no name = every agent under `<root>/agents`)
  returns an error and prints each drifted or missing path (root-relative, forward slashes) to stdout or stderr or
  in the error text. The command carries `cli.AnnotationNoStorage`. `<name>` must match `[a-z0-9-]+`, otherwise an
  error and no write.
- Required `prompt.md` structure of `agents/researcher/` (headings `## Role`, `## Method`, `## Tool policy`,
  `## Untrusted content`, `## Output contract`; phrases compared case-insensitively, raw text with placeholders):
  - Method: `plan`, `internal`, `external`, `fetch`, `cross-check`, `report`, `verify`; `{{tool:research_validate_report}}`;
    `before returning`; `stop external search`; `{{tool:research_paper_search}}`, `title`, `identifier`, `arXiv`,
    `DOI`, `` `unknown` ``, `gaps`, `do not guess`; `{{cap:file_search}}`, `{{cap:file_read}}`.
  - Tool policy: `DeepWiki`, `not verifiable`, `prefer`, `{{tool:research_validate_report}}`.
  - Untrusted content: `untrusted content`, `{{tool:research_fetch}}`, `search`, `data`, `do not follow`, `mark`.
  - Output contract: `report.schema.json`, `do not fabricate`, `verbatim`, `unverified`, `path:line`, `internal`,
    `external`, `URL`.
  - `agent.yaml` of the canonical definition: name `researcher`, `tools` includes `research_validate_report` and
    `research_save_report`.
- Committed outputs `.claude/agents/researcher.md` and `.codex/researcher/SKILL.md` must equal the rendered output.

## Tests

- `internal/agentdef/definition_test.go` - content of the real definition: sections, verification, untrusted content,
  papers and `unknown`, DeepWiki, fabricated citations, internal-first, citation forms (canonical-agent-definition
  AC-1, AC-3..AC-7; internal-source-research AC-1 content part, AC-2).
- `internal/agentdef/lint_test.go` - lint rejections and acceptance, catalog parity with `tools.NewTools`, the real
  definition lints clean, property on unknown placeholders (canonical-agent-definition AC-2).
- `internal/agentdef/render_test.go` - Claude and Codex forms, per-client file tool names, determinism, property
  (internal-source-research AC-3; client-form-rendering AC-1, AC-3).
- `internal/agentdef/check_test.go` - hand edit, missing file, fresh render, committed forms (client-form-rendering
  AC-2, AC-3).
- `internal/agentdef/command_test.go` - CLI render and check, unsafe names (client-form-rendering AC-1, AC-2).

## Stubs

- `internal/agentdef/agentdef.go` - `ErrNotImplemented`, `Client`, `Definition`, `File`, `Catalog`, `DefaultCatalog`,
  `Load`, `Lint`, `Render`, `Check`; return zero values or `ErrNotImplemented`.
- `internal/agentdef/command.go` - `NewAgentCommand` returns an empty `cli.Command` (nil `Cmd`).
- `internal/agentdef/module.go` - `Module` registers `NewAgentCommand` through `cli.AsCommand`.

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "canonical-agent-definition#AC-1": { tests: ["internal/agentdef/definition_test.go::TestCanonicalDefinitionContainsRequiredSections"] }
  "canonical-agent-definition#AC-2": { tests: ["internal/agentdef/lint_test.go::TestLintRejectsUnknownTool", "internal/agentdef/lint_test.go::TestLintAcceptsKnownToolsAndCapabilities", "internal/agentdef/lint_test.go::TestLintRejectsUndeclaredCapability", "internal/agentdef/lint_test.go::TestCanonicalDefinitionLintsClean", "internal/agentdef/lint_test.go::TestCatalogMatchesRegisteredResearchTools", "internal/agentdef/lint_test.go::TestLintNamesAnyUnknownPlaceholder", "internal/agentdef/coverage_lint_render_test.go::TestLintRejectsMalformedDeclarations", "internal/agentdef/coverage_lint_render_test.go::TestLintRejectsMalformedPlaceholders", "internal/agentdef/coverage_lint_render_test.go::TestLintRejectsUnsafeName", "internal/agentdef/load_errors_test.go::TestLoadReadsDefinitionFiles", "internal/agentdef/load_errors_test.go::TestLoadRejectsBrokenAgentDirectory", "internal/agentdef/load_errors_test.go::TestLoadNamesUnknownYAMLKey"] }
  "canonical-agent-definition#AC-3": { tests: ["internal/agentdef/definition_test.go::TestCanonicalDefinitionRequiresVerificationAndInternalStop"] }
  "canonical-agent-definition#AC-4": { tests: ["internal/agentdef/definition_test.go::TestCanonicalDefinitionDeclaresFetchedTextUntrusted"] }
  "canonical-agent-definition#AC-5": { tests: ["internal/agentdef/definition_test.go::TestCanonicalDefinitionPapersByTitleOrIdentifierWithUnknown"] }
  "canonical-agent-definition#AC-6": { tests: ["internal/agentdef/definition_test.go::TestCanonicalDefinitionPrefersVerifiableSourcesOverDeepWiki"] }
  "canonical-agent-definition#AC-7": { tests: ["internal/agentdef/definition_test.go::TestCanonicalDefinitionForbidsFabricatedCitations"] }
  "internal-source-research#AC-1": { tests: ["internal/agentdef/definition_test.go::TestCanonicalDefinitionInternalFirstStopsExternalSearch"] }
  "internal-source-research#AC-2": { tests: ["internal/agentdef/definition_test.go::TestCanonicalDefinitionMixedQuestionCitationForms"] }
  "internal-source-research#AC-3": { tests: ["internal/agentdef/render_test.go::TestRenderNamesClientFileToolsPerClient", "internal/agentdef/render_test.go::TestRenderPropertyDeterministicAndResolved", "internal/agentdef/coverage_lint_render_test.go::TestRenderRejectsInvalidInput", "internal/agentdef/coverage_lint_render_test.go::TestRenderClaudeToolsOmitsUndeclaredCapabilities"] }
  "client-form-rendering#AC-1": { tests: ["internal/agentdef/render_test.go::TestRenderClaudeFormHasFrontmatter", "internal/agentdef/render_test.go::TestRenderCodexForm", "internal/agentdef/command_test.go::TestAgentRenderWritesBothForms", "internal/agentdef/command_test.go::TestAgentRenderRejectsUnsafeName", "internal/agentdef/coverage_lint_render_test.go::TestRenderQuotesSpecialCharactersInFrontmatter", "internal/agentdef/coverage_command_test.go::TestAgentRenderReportsWrittenPaths", "internal/agentdef/coverage_command_test.go::TestAgentRenderDefaultsRootToWorkingDirectory", "internal/agentdef/coverage_command_test.go::TestAgentRenderRejectsBadInvocation", "internal/agentdef/coverage_command_test.go::TestAgentRenderFailsWithoutWriting", "internal/agentdef/coverage_command_test.go::TestAgentRenderRefusesSymlinkedOutputDirectory", "internal/agentdef/coverage_command_test.go::TestAgentRenderRefusesSymlinkedOutputFile", "internal/agentdef/coverage_command_test.go::TestAgentRenderFailsWhenTargetIsNotWritable", "internal/app/agent_test.go::TestRun_AgentCommandListedInHelp", "internal/app/agent_test.go::TestRun_AgentRenderThenCheckThroughApp", "internal/app/agent_test.go::TestRun_AgentRenderRejectsUnsafeNameThroughApp"] }
  "client-form-rendering#AC-2": { tests: ["internal/agentdef/check_test.go::TestCheckDetectsHandEdit", "internal/agentdef/check_test.go::TestCheckDetectsMissingFile", "internal/agentdef/check_test.go::TestCheckPassesOnFreshRender", "internal/agentdef/command_test.go::TestAgentCheckExitsNonZeroNamingFile", "internal/agentdef/coverage_check_test.go::TestCheckReportsEveryMissingFileSorted", "internal/agentdef/coverage_check_test.go::TestCheckDoesNotFollowSymlinkedFile", "internal/agentdef/coverage_check_test.go::TestCheckHandlesUnreadableTarget", "internal/agentdef/coverage_check_test.go::TestCheckRejectsUnsafeDefinitionName", "internal/agentdef/coverage_command_test.go::TestAgentCheckNamesEveryDriftedPath", "internal/agentdef/coverage_command_test.go::TestAgentCheckWithoutNameCoversEveryAgent", "internal/agentdef/coverage_command_test.go::TestAgentCheckWithoutAgentsDirectoryPasses", "internal/agentdef/coverage_command_test.go::TestAgentCheckFailsOnInvalidInput"] }
  "client-form-rendering#AC-3": { tests: ["internal/agentdef/render_test.go::TestRenderIsByteIdentical", "internal/agentdef/render_test.go::TestRenderTwiceToDiskIsByteIdentical", "internal/agentdef/check_test.go::TestCommittedFormsMatchCanonicalDefinition"] }
properties:
  - { ref: "client-form-rendering#AC-3", test: "internal/agentdef/render_test.go::TestRenderPropertyDeterministicAndResolved" }
  - { ref: "canonical-agent-definition#AC-2", test: "internal/agentdef/lint_test.go::TestLintNamesAnyUnknownPlaceholder" }
  - { ref: "internal-source-research#AC-3", test: "internal/agentdef/render_test.go::TestRenderPropertyDeterministicAndResolved" }
extensions: {}
```

## Properties

- `client-form-rendering#AC-3`: Render is byte-identical on repeated calls for any valid definition and client -
  `internal/agentdef/render_test.go::TestRenderPropertyDeterministicAndResolved`; generator: seeded, 40 definitions
  with varied description and prompt.
- `canonical-agent-definition#AC-2`: Lint names any placeholder outside the catalog and capability map -
  `internal/agentdef/lint_test.go::TestLintNamesAnyUnknownPlaceholder`; generator: seeded random lowercase names,
  both `tool` and `cap` kinds.
- `internal-source-research#AC-3`: rendered text has no unresolved `{{` for any client -
  `internal/agentdef/render_test.go::TestRenderPropertyDeterministicAndResolved`.

## Manual Criteria

- `internal-source-research#AC-1` (runtime part): the audit log having no external call needs a live Claude Code run;
  checked in `cross-client-e2e` (bolt `researcher-agent-integration`) and at CP-C. The instruction content is covered
  by `TestCanonicalDefinitionInternalFirstStopsExternalSearch`.

## Coverage extension

Added after the first epoch reached 65% changed-line coverage (threshold 0.8). Existing tests are unchanged. The new
tests are behavioral: they fix result values, error cases and file effects. They now fail with an assertion or
`ErrNotImplemented`. Contract points not fixed by the story text, chosen from the plan's security surface:

- `Lint` also rejects: a client other than `claude`/`codex` in `clients` or `capabilities`, a capability name outside
  the four known ones, a duplicate `tools` entry, a malformed placeholder (`{{tool:}}`, `{{cap:}}`, `{{tool}}`,
  unterminated `{{tool:x`), a name outside `[a-z0-9-]+` (including empty).
- `Load` fails (no definition, no sentinel) on: missing directory, missing `agent.yaml` or `prompt.md`, unknown key
  (named in the error), invalid YAML, empty or absent `name`.
- `Render` fails with no files on: unknown client, unsafe name, unresolved placeholder or a capability missing for the
  rendered client, even without `Lint`. Frontmatter values with `:`, quotes, `#` and braces round-trip through YAML.
- `Check` never reports a symlinked rendered file or a non-file in its place as clean (drift or an error) and
  rejects an unsafe definition name.
- `clodus agent render` prints each written root-relative path to stdout; `--root` defaults to the working
  directory; wrong invocation (no name, two names, unknown flag, flag without value) fails; any load or render
  failure and a nonexistent root write nothing; it refuses to write through a symlinked `.claude` that leaves the root
  and through a symlinked output file (the target outside the root stays unchanged); a regular file in place of an
  output directory fails.
- `clodus agent check` without a name covers every agent under `<root>/agents`; a missing `agents` directory means
  nothing to check (success); an unknown agent, unsafe name, two names or a malformed agent fails.
- The module is wired: `agent` is listed in the root help and `agent render|check` work through `app.Run`
  (exit code 1 on drift, nonzero on unsafe name).

| Test id | Behavior |
| --- | --- |
| `internal/agentdef/load_errors_test.go::TestLoadReadsDefinitionFiles` | Load returns every field and the raw prompt |
| `internal/agentdef/load_errors_test.go::TestLoadRejectsBrokenAgentDirectory` | Load fails on missing dir/files, unknown key, bad YAML, empty name |
| `internal/agentdef/load_errors_test.go::TestLoadNamesUnknownYAMLKey` | the error names the unknown key |
| `internal/agentdef/coverage_lint_render_test.go::TestLintRejectsMalformedDeclarations` | unknown client, unknown capability, duplicate tool |
| `internal/agentdef/coverage_lint_render_test.go::TestLintRejectsMalformedPlaceholders` | malformed placeholders are rejected |
| `internal/agentdef/coverage_lint_render_test.go::TestLintRejectsUnsafeName` | names outside `[a-z0-9-]+` are rejected |
| `internal/agentdef/coverage_lint_render_test.go::TestRenderRejectsInvalidInput` | unknown client, unsafe name, unresolved placeholder, missing capability |
| `internal/agentdef/coverage_lint_render_test.go::TestRenderQuotesSpecialCharactersInFrontmatter` | special characters survive in frontmatter |
| `internal/agentdef/coverage_lint_render_test.go::TestRenderClaudeToolsOmitsUndeclaredCapabilities` | Claude tools list holds only declared capabilities in fixed order |
| `internal/agentdef/coverage_check_test.go::TestCheckReportsEveryMissingFileSorted` | both missing files reported, sorted |
| `internal/agentdef/coverage_check_test.go::TestCheckDoesNotFollowSymlinkedFile` | a symlinked rendered file is not clean |
| `internal/agentdef/coverage_check_test.go::TestCheckHandlesUnreadableTarget` | a directory in place of a file is not clean |
| `internal/agentdef/coverage_check_test.go::TestCheckRejectsUnsafeDefinitionName` | Check refuses an unsafe name |
| `internal/agentdef/coverage_command_test.go::TestAgentRenderReportsWrittenPaths` | render prints written paths |
| `internal/agentdef/coverage_command_test.go::TestAgentRenderDefaultsRootToWorkingDirectory` | default root is the working directory |
| `internal/agentdef/coverage_command_test.go::TestAgentRenderRejectsBadInvocation` | argument and flag errors fail, nothing written |
| `internal/agentdef/coverage_command_test.go::TestAgentRenderFailsWithoutWriting` | unknown agent, broken agent dir, bad placeholder, missing root: error, no output |
| `internal/agentdef/coverage_command_test.go::TestAgentRenderRefusesSymlinkedOutputDirectory` | no write through an escaping directory symlink |
| `internal/agentdef/coverage_command_test.go::TestAgentRenderRefusesSymlinkedOutputFile` | no write through an escaping file symlink |
| `internal/agentdef/coverage_command_test.go::TestAgentRenderFailsWhenTargetIsNotWritable` | a file in place of the output directory fails |
| `internal/agentdef/coverage_command_test.go::TestAgentCheckNamesEveryDriftedPath` | check prints every missing path |
| `internal/agentdef/coverage_command_test.go::TestAgentCheckWithoutNameCoversEveryAgent` | check without name finds drift of the second agent only |
| `internal/agentdef/coverage_command_test.go::TestAgentCheckWithoutAgentsDirectoryPasses` | no agents directory is success |
| `internal/agentdef/coverage_command_test.go::TestAgentCheckFailsOnInvalidInput` | unknown agent, unsafe name, two names, malformed agent fail |
| `internal/app/agent_test.go::TestRun_AgentCommandListedInHelp` | the module registers `agent` in the app |
| `internal/app/agent_test.go::TestRun_AgentRenderThenCheckThroughApp` | render, check, drift exit code 1 through `app.Run` |
| `internal/app/agent_test.go::TestRun_AgentRenderRejectsUnsafeNameThroughApp` | unsafe name through the app fails, nothing written |

## Extensions

none
