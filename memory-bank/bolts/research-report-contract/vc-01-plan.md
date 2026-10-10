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
registration of the MCP tool `research_validate_report` and of the CLI command `clodus research validate` is outside
the owned paths (see Scope decisions).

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
2. **Truncation (option B, pending coordinator answer).** `fetch.Entry` has no truncation flag. The package defines `Source` (lookup of a fetched page by session and URL returning text and a `Truncated` flag) and a fetch-log adapter over `*fetch.Log` read-only (`Entries`); the adapter reports `Truncated=false` until the log persists the flag (follow-up for the fetch unit). Verification maps a quote absent from a truncated page to the distinct reason `quote-not-found-truncated`, so the behaviour is tested through test sources and becomes live once the log stores the flag.
3. **Tool and CLI wiring deferred.** `research_validate_report` and `clodus research validate` live in `internal/research/tools` and `internal/app`, outside the owned paths; the bolt delivers `report.Validate`, `report.Verify`, `report.Render`, `report.Parse`, `report.Save` and the schema. Wiring is a follow-up for `researcher-agent-definition` or a small separate bolt. AC-2 of `report-schema-and-validation` is checked at the package level (`Validate` returns an error naming the finding).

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
| `report-schema-and-validation#AC-2` | `report/validate_test.go` :: uncited finding named, unverified finding accepted, malformed JSON, unknown fields, empty claim, bad confidence | error text contains finding index and claim |
| `report-schema-and-validation#AC-3` | `report/validate_test.go` :: external fields required, internal `path:line` forms, mixed/neither rejected, bad timestamp, bad line | |
| `report-schema-and-validation#AC-4` | `report/markdown_test.go`, `report/property_test.go` :: golden layout, determinism, round trip including hostile strings | property with fixed seed |
| `citation-verification#AC-1` | `report/verify_test.go` :: not-fetched, other session, FinalURL match | test sources, no network |
| `citation-verification#AC-2` | `report/verify_test.go` :: whitespace and case normalization, quote-not-found, truncated page distinct reason, unsupported-content entry | |
| `citation-verification#AC-3` | `report/verify_test.go` :: window ±3 inclusive, outside window, file edges, missing file, `..` and absolute paths, multi-line quote | `fstest.MapFS` |
| `citation-verification#AC-4` | `report/verify_test.go` :: fix removes failed, marks unverified, keeps valid, input not mutated, no-fix leaves report | |
| `report-persistence#AC-1` | `report/persist_test.go` :: frontmatter keys, body equals Render, directory created | `t.TempDir` |
| `report-persistence#AC-2` | `report/persist_test.go` :: suffix, repeated suffix, overwrite, concurrent saves yield distinct files | |
| `report-persistence#AC-3` | `report/persist_test.go` :: saved file parses and validates; invalid report refused | |
| fetch-log adapter | `report/source_test.go` :: over an in-memory state database, entries by session | covers the adapter |

## Properties

- `report-schema-and-validation#AC-4`: For any valid report, `Parse(Render(r))` SHALL equal `r`, and `Render(r)` SHALL be byte-identical on repeated calls.
- `citation-verification#AC-2`: For any text and any substring of it, rewritten with arbitrary case and whitespace runs, the quote SHALL be found.
- `citation-verification#AC-4`: For any report and any set of failing citations, `Verify` with `Fix` SHALL return a report that passes `ValidateReport` and contains no failing citation.

## Security Surface

- Entry points: `Validate` and `Parse` (report JSON and saved Markdown, untrusted), citation `url`, `location` and `quote` fields, `SaveOptions.Slug`.
- Trust boundaries: report content from a model; the file system root passed as `fs.FS`; fetch log text (remote content).
- Sinks: file writes under `Dir` (path traversal through slug or question), file reads through `fs.FS` for internal citations (traversal through `location`), regular-expression or quadratic matching on large quote and text, error text that echoes untrusted strings.
- Not applicable: network (none), shell execution (none), SQL beyond the existing parameterized `fetch.Log.Entries`.

## Loop Overrides

none

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist. Constraints carried from `research-gateway-routing`: the fetch log is read-only here; `mcp.ToolError` surfacing is not needed in this bolt; free search only (no paid services).
