---
stage: plan
bolt: research-report-contract
created: 2026-10-10T18:10:00Z
---

# Plan - research-report

## Objective

Deliver the research report contract as a Go package: a JSON Schema 2020-12 for the report, a validator, deterministic
Markdown rendering with a lossless parse back, citation verification against the session fetch log and against files
(with `--fix` semantics as an option), and persistence to `memory-bank/research/<slug>.md`. Covers stories
`report-schema-and-validation`, `citation-verification` and `report-persistence`. The bolt delivers a pure Go API;
the bolt also registers the MCP tools `research_validate_report` and `research_save_report` and the CLI commands
`clodus research validate` and `clodus research save` (see Scope decisions).

## Criteria

### report-schema-and-validation

- `report-schema-and-validation#AC-1`: **Given** the report JSON Schema, **When** inspected, **Then** it defines question, short answer, findings (claim, citations, confidence low/medium/high), gaps, contradictions, providers used and estimated cost
- `report-schema-and-validation#AC-2`: **Given** a report with a finding without citations, **When** `research_validate_report` or `clodus research validate` runs, **Then** validation fails naming the finding
- `report-schema-and-validation#AC-3`: **Given** a citation, **When** validated, **Then** it is either an external citation (URL, retrieved_at, quote) or an internal one (`path:line`, quote)
- `report-schema-and-validation#AC-4`: **Given** a valid report, **When** rendered to Markdown, **Then** a deterministic layout is produced and parsing it back yields the same JSON
- Edge cases: `none`

### citation-verification

- `citation-verification#AC-1`: **Given** an external citation whose URL is not in the session fetch log, **When** verified, **Then** it fails with `not-fetched`
- `citation-verification#AC-2`: **Given** a fetched URL whose text does not contain the quote after whitespace and case normalization, **When** verified, **Then** it fails with `quote-not-found`
- `citation-verification#AC-3`: **Given** an internal citation `path:line`, **When** verified, **Then** the quote must occur in the file within ±3 lines of `line`
- `citation-verification#AC-4`: **Given** `--fix`, **When** verification fails for some citations, **Then** they are removed and findings left without citations are marked `unverified`
- Edge cases: `none`

### report-persistence

- `report-persistence#AC-1`: **Given** a verified report and save requested, **When** saved, **Then** the file is written with frontmatter (question, created, providers, cost) and the Markdown body
- `report-persistence#AC-2`: **Given** an existing file with the same slug, **When** saved, **Then** a suffix is added unless overwrite is requested
- `report-persistence#AC-3`: **Given** a saved file, **When** validated, **Then** it passes the same validation as the JSON report
- Edge cases: `none`

## Scope

Profile: `go`

- `production_globs`: `cmd/**/*.go`, `internal/**/*.go`, `pkg/**/*.go` (profile defaults); changes are confined to `internal/research/report/**` and `internal/research/schema/**`.
- `test_globs`: `**/*_test.go`, `**/testdata/**`, `**/testutil/**`, `**/testhelpers/**` (profile defaults).
- `stub_files`: `internal/research/report/{types,validate,markdown,verify,source,persist}.go`, `internal/research/schema/schema.go` (declared in `bolt.md`).
- Owned paths: `internal/research/report/**`, `internal/research/schema/report.schema.json`.

Scope decisions (each needs approval at CP-A):

1. **Schema embedding.** `go:embed` cannot reach a file outside the package directory, so `internal/research/schema/schema.go` (package `schema`, exports `ReportSchema []byte` embedded from `report.schema.json`) is added next to the schema file. Deviation: one Go file in `internal/research/schema/` that is not in `owned_paths` literally; the directory is otherwise owned.
2. **Truncation (option B, approved).** `fetch.Entry` has no truncation flag; the bolt `research-gateway-fetch-charset` adds `Entry.Truncated` and its migration. The package defines `Source` (lookup of a fetched page by session and URL returning text and a `Truncated` flag) and a fetch-log adapter over `*fetch.Log` (`Entries`, read-only). The adapter sets `Truncated` in exactly one place (a literal `false` today; switching to `Entry.Truncated` is a one-line change once the fetch bolt is merged). A quote absent from a truncated page fails with the distinct reason `quote-not-found-truncated`; the behaviour is tested through test sources.
3. **Tool and CLI wiring now (approved).** `internal/research/tools` and the module wiring are extended in this bolt:
   - MCP tool `research_validate_report` (read-only): input `{report, verify?, fix?, session_id?}`, output `{valid, violations[{path,message}], failures[{finding,citation,reason}], report}`; an invalid report is a normal result with `valid=false` (the violations name the finding), not a protocol error. With `verify` the report is checked against the fetch log of the session (default session of the connection) and, for internal citations, against files under the working directory; with `fix` failed citations are removed and findings left without citations are marked `unverified`.
   - MCP tool `research_save_report` (write tool, `Write: true`, therefore not registered with `--read-only`): input `{report, slug?, overwrite?}`, output `{path, slug}`; saves under `memory-bank/research/` of the working directory; the report is validated first.
   - CLI `clodus research validate <file|-> [--verify] [--fix] [--session <id>] [--json]` (exit code 1 when the report is invalid or citations fail) and `clodus research save <file|-> [--slug] [--overwrite] [--json]`; `--json` prints the same JSON as the tool result.
   - Each call writes one audit event (tool name, argument hash, no report content), as the other research tools do.
   - Files: new `tools/report_service.go`, `tools/report_tools.go`, `tools/report_commands.go`; wiring lines in `tools/tools.go` (`NewTools`, `toolOptions`) and `tools/commands.go` (`newCommand`). Existing tests that list the exact tool set or subcommand set (`tools/tools_test.go` read-only listing, `tools/commands_test.go` subcommand listing) are amended by the test author; no other existing test changes.
   - `owned_paths` extended with: `internal/research/tools/report_*.go`, `internal/research/tools/tools.go`, `internal/research/tools/commands.go`, and the two test files above (reason: the approved wiring of the report tool and command into the research tool set; approved by Egor Morozov through the coordinator). `stub_files` extended with the three new files plus `tools.go` and `commands.go`.

Public interfaces touched (new): package `report`

- types `Report` (question, short answer, created, findings, gaps, contradictions, providers, estimated cost), `Finding` (claim, citations, confidence, unverified), `Citation` (external: url, retrieved_at, quote; internal: `location` = `path:line`, quote), `Confidence` (`low|medium|high`);
- `Validate(data []byte) (Report, error)` and `ValidateReport(Report) error`; error type `*ValidationError` with `Violations []Violation{Path, Message}`; a finding without citations (and not `unverified`) is named as `findings[i]` with its claim;
- `Render(Report) (string, error)` and `Parse(string) (Report, error)`; `Parse(Render(r))` equals `r` for every valid report;
- `Source` interface, `NewFetchLogSource(*fetch.Log, session string) Source`;
- `Verify(ctx, Report, VerifyOptions{Source, Files fs.FS, Fix bool}) (VerifyResult, error)` with `VerifyResult{Report, Failures []CitationFailure}` and reasons `not-fetched`, `quote-not-found`, `quote-not-found-truncated`, and for internal citations `file-not-found`, `quote-not-found`, `invalid-location`;
- `Save(ctx, Report, SaveOptions{Dir string, Slug string, Overwrite bool}) (path string, err error)`; `Load(path)`/`Parse` plus `Validate` give the saved-file check.
- Embedded schema `schema.ReportSchema` (JSON Schema 2020-12, `oneOf` external/internal citation).

Behavioural decisions that fix the ambiguous parts of the criteria:

- A finding passes validation when it has at least one citation, or when it carries `unverified: true` (the state `--fix` produces); every other finding without citations fails.
- Normalization for quote matching: Unicode case folding and collapsing of every whitespace run (including newlines and non-breaking space) to one space, applied to both quote and text; an empty (after normalization) quote fails with `quote-not-found`.
- Internal citation: `location` is `path:line` with a 1-based line; the path must be relative, clean, without `..`, resolved only through the supplied `fs.FS`; the quote is searched in the joined lines `[line-3, line+3]`, clipped to the file (a quote spanning several lines is allowed when it lies in the window).
- External citation matches an entry of the session fetch log by `url` equal to the logged `URL` or `FinalURL`; entries with status other than `ok` carry no text, so the quote is `quote-not-found`.
- `Fix`: failed citations are removed; a finding left with no citations gets `unverified: true`; the input report is not mutated; the result lists the removed citations.
- Persistence: slug derives from the question (lowercase letters and digits of any script, other runs become `-`, at most 60 runes, fallback `report`); an explicit `Slug` must match `^[a-z0-9][a-z0-9-]*$` (non-ASCII letters allowed in derived slugs only through the derivation); the file name is `<slug>.md` under `Dir`, an existing file gets suffix `-2`, `-3`, ... (creation is exclusive, so a race cannot overwrite); `Overwrite` replaces the file atomically (temp file and rename); `Save` refuses a report that fails `Validate`; frontmatter holds question, created, providers, cost; the body is the Markdown from `Render`.

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `report-schema-and-validation#AC-1` | `schema/schema_test.go`, `report/validate_test.go` :: schema defines the listed properties, required fields, confidence enum | schema compiled with the same library the validator uses |
| `report-schema-and-validation#AC-2` | `report/validate_test.go` :: uncited finding named, unverified finding accepted, malformed JSON, unknown fields, empty claim, bad confidence; `tools/report_tools_test.go` :: MCP `research_validate_report` and CLI `research validate` name the finding (CLI exit code 1) | error text contains finding index and claim |
| `report-schema-and-validation#AC-3` | `report/validate_test.go` :: external fields required, internal `path:line` forms, mixed/neither rejected, bad timestamp, bad line | |
| `report-schema-and-validation#AC-4` | `report/markdown_test.go`, `report/property_test.go` :: golden layout, determinism, round trip including hostile strings | property with fixed seed |
| `citation-verification#AC-1` | `report/verify_test.go` :: not-fetched, other session, FinalURL match | test sources, no network |
| `citation-verification#AC-2` | `report/verify_test.go` :: whitespace and case normalization, quote-not-found, truncated page distinct reason, unsupported-content entry | |
| `citation-verification#AC-3` | `report/verify_test.go` :: window ±3 inclusive, outside window, file edges, missing file, `..` and absolute paths, multi-line quote | `fstest.MapFS` |
| `citation-verification#AC-4` | `report/verify_test.go` :: fix removes failed, marks unverified, keeps valid, input not mutated, no-fix leaves report | |
| `report-persistence#AC-1` | `report/persist_test.go` :: frontmatter keys, body equals Render, directory created | `t.TempDir` |
| `report-persistence#AC-2` | `report/persist_test.go` :: suffix, repeated suffix, overwrite, concurrent saves yield distinct files | |
| `report-persistence#AC-3` | `report/persist_test.go` :: saved file parses and validates; invalid report refused | |
| tool and CLI wiring | `tools/report_tools_test.go`, `tools/report_commands_test.go` :: listing (validate in read-only mode, save not), verify and fix over a recorded fetch log, save and overwrite, JSON equals tool result, audit event without content, usage errors | amended: `tools_test.go` read-only listing, `commands_test.go` subcommand listing |
| fetch-log adapter | `report/source_test.go` :: over an in-memory state database, entries by session | covers the adapter |

## Properties

- `report-schema-and-validation#AC-4`: For any valid report, `Parse(Render(r))` SHALL equal `r`, and `Render(r)` SHALL be byte-identical on repeated calls.
- `citation-verification#AC-2`: For any text and any substring of it, rewritten with arbitrary case and whitespace runs, the quote SHALL be found.
- `citation-verification#AC-4`: For any report and any set of failing citations, `Verify` with `Fix` SHALL return a report that passes `ValidateReport` and contains no failing citation.

## Security Surface

- Entry points: MCP tools `research_validate_report` / `research_save_report`, CLI `research validate` / `research save` (file or stdin), `Validate` and `Parse` (report JSON and saved Markdown, untrusted), citation `url`, `location` and `quote` fields, `SaveOptions.Slug`.
- Trust boundaries: report content from a model; the file system root passed as `fs.FS`; fetch log text (remote content).
- Sinks: file writes under `Dir` (path traversal through slug or question), file reads through `fs.FS` for internal citations (traversal through `location`), regular-expression or quadratic matching on large quote and text, error text that echoes untrusted strings.
- Not applicable: network (none), shell execution (none), SQL beyond the existing parameterized `fetch.Log.Entries`.

## Loop Overrides

none

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist. Constraints carried from `research-gateway-routing`: the fetch log is read-only here; client-facing failures use `mcp.ToolError`; strict tool input schemas; an audit event per call; free search only (no paid services).
