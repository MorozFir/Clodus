---
stage: plan
bolt: research-gateway-fetch-charset
created: 2026-10-10T19:45:00Z
---

# Plan - research-gateway

## Objective

Fix charset decoding and the truncation flag of `fetch.Fetcher` (story `fetch-charset-and-truncation`), repro-test the five
deferred findings of `research-gateway-routing`, and persist the `Truncated` flag in the session fetch log (scope addition
approved by the developer on 2026-10-10 for `research-report-contract`, criteria `fetch-charset-and-truncation#AC-6` and
`#AC-7` below, defined by this plan).

## Criteria

### fetch-charset-and-truncation

- `fetch-charset-and-truncation#AC-1`: **Given** a page with a declared charset (Content-Type parameter, BOM or meta charset), **When** fetched, **Then** the declared charset is used for decoding
- `fetch-charset-and-truncation#AC-2`: **Given** a page without a declared charset whose whole body is valid UTF-8 (including a first KiB of pure ASCII followed by Cyrillic text), **When** fetched, **Then** it is decoded as UTF-8 and the Cyrillic text is preserved
- `fetch-charset-and-truncation#AC-3`: **Given** a page without a declared charset that is not valid UTF-8 (windows-1251, ISO-8859-1, Shift_JIS fixtures), **When** fetched, **Then** a legacy charset is sniffed and the text is preserved
- `fetch-charset-and-truncation#AC-4`: **Given** decoded text longer than the configured maximum, **When** returned, **Then** it is cut on a rune boundary and `truncated` is true; `truncated` is true whenever the returned text is incomplete for any reason
- `fetch-charset-and-truncation#AC-5`: **Given** the deferred findings f-75967623a111, f-d12c814b5dde, f-fc2c1da09f64, f-b9b91c41c875, f-bd6e8e50a72e of research-gateway-routing, **When** this bolt completes, **Then** each has a repro test that fails before and passes after the fix
- `fetch-charset-and-truncation#AC-6` (plan-defined, scope addition): **Given** a fetch, **When** the fetch log records it, **Then** the entry stores the `Truncated` flag of the page (new migration adds column `truncated`, default false) and `Log.Entries` returns it in `Entry.Truncated`
- `fetch-charset-and-truncation#AC-7` (plan-defined, scope addition): **Given** `tools.Service.Fetch` records a fetched page, **When** the page is truncated, **Then** the logged entry has `Truncated` true (and false for a complete page)
- `fetch-charset-and-truncation#EC-1`: declared charset contradicts the bytes (declared UTF-8, body windows-1251) -> declared charset is used; invalid sequences replaced; no panic
- `fetch-charset-and-truncation#EC-2`: body cut by the byte limit in the middle of a multi-byte sequence -> validity check ignores the incomplete trailing sequence; truncated is true

Finding to criterion map (triggers in `research-gateway-routing/review-findings.md`):

- `f-75967623a111`, `f-fc2c1da09f64`: undeclared UTF-8, first KiB ASCII, Cyrillic later (HTML and text/plain) -> `#AC-2`
- `f-d12c814b5dde`: English UTF-8 HTML with 1-3 multibyte characters re-decoded by the readability charset detector -> `#AC-1`/`#AC-2` (no second decoding of text already converted)
- `f-b9b91c41c875`, `f-bd6e8e50a72e`: text cut after decoding growth returned with `Truncated` false -> `#AC-4`

Order of decisions (developer, 2026-10-10): declared charset (Content-Type, BOM, meta) wins; undeclared and the whole
body valid UTF-8 stays UTF-8 (an incomplete trailing sequence of a body cut by the limit is ignored by the check); only
otherwise a legacy charset is sniffed.

## Scope

Profile: `go` (bolt frontmatter).

- `production_globs`: profile defaults; owned: `internal/research/fetch/*.go`, `internal/research/fetch/migrations/*.sql` (new migration `00002_fetch_log_truncated.sql`).
- `test_globs`: profile defaults; owned fixtures in `internal/research/fetch/testdata/**` (windows-1251 Cyrillic, ISO-8859-1, Shift_JIS, undeclared UTF-8 with an ASCII first KiB then Cyrillic).
- `stub_files`: `internal/research/fetch/log.go` (`Entry.Truncated` field; `Record` and `Entries` unchanged so the tests fail by assertion).
- Public interfaces touched: `fetch.Entry` (new field `Truncated bool`), `fetch.Log.Record`/`Entries` (persist and return it), `fetch.Fetcher.Fetch` / `fetch.Page.Text`, `Page.Truncated`, `fetch.Extract` (HTML parsed as UTF-8 without a second charset detection).
- Needs an owned-path extension (requested at CP-A): `internal/research/tools/service.go` (`recordPage`, one line `Truncated: page.Truncated`) and one test in `internal/research/tools` for `#AC-7`. Without it `Entry.Truncated` stays false for real fetches.

## Planned Traceability

Test ids are `<file>::<full test name>`; the test author finalizes names in `vc-02-test-plan.md`. Paths relative to
`internal/research/fetch/`. Existing tests in `legacy_charset_test.go`, `truncation_utf8_test.go`, `fetch_test.go` whose
oracle contradicts the approved decisions (text cut after decoding growth with `Truncated` false) are amended by the test author and
listed in the test plan.

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `#AC-1` | `charset_declared_test.go` :: `TestFetch_DeclaredCharsetFromHeaderWins`, `TestFetch_DeclaredCharsetFromBOMWins`, `TestFetch_DeclaredCharsetFromMetaWins`, `TestFetch_EnglishUTF8WithFewMultibyteCharsIsNotReDecoded` | header windows-1251, UTF-8/UTF-16 BOM, `<meta charset>` and `http-equiv`; last one is f-d12c814b5dde |
| `#AC-2` | `charset_undeclared_test.go` :: `TestFetch_UndeclaredUTF8HTMLWithASCIIFirstKiB`, `TestFetch_UndeclaredUTF8PlainWithASCIIFirstKiB`, `TestFetch_UndeclaredShortUTF8Cyrillic` | f-75967623a111, f-fc2c1da09f64; text, content hash and fetch-log text preserved |
| `#AC-3` | `charset_undeclared_test.go` :: `TestFetch_UndeclaredWindows1251IsSniffed`, `TestFetch_UndeclaredISO88591IsSniffed`, `TestFetch_UndeclaredShiftJISIsSniffed` | fixtures in `testdata/` |
| `#AC-4` | `truncation_flag_test.go` :: `TestFetch_TextGrownByDecodingAndCutIsTruncated`, `TestFetch_TextCutOnRuneBoundary`, `TestFetch_ExtractedTextOverLimitIsTruncated`, `TestFetch_CompleteTextIsNotTruncated`, `TestFetch_PropertyTruncatedIffTextIncomplete` | f-b9b91c41c875, f-bd6e8e50a72e |
| `#AC-5` | the tests above, one named per finding in the test plan | repro fails against the current code |
| `#AC-6` | `log_truncated_test.go` :: `TestLog_RecordsAndReturnsTruncatedTrue`, `TestLog_RecordsAndReturnsTruncatedFalse`, `TestLog_MigrationAddsTruncatedColumnDefaultFalse`, `TestLog_MigrationKeepsExistingRows` | real `state.Open`; old row reads as false |
| `#AC-7` | `internal/research/tools/fetch_truncated_log_test.go` :: `TestFetchTool_LogsTruncatedFlag` | needs the service.go extension |
| `#EC-1` | `charset_declared_test.go` :: `TestFetch_DeclaredUTF8ButBodyWindows1251ReplacesInvalidSequences` | no panic |
| `#EC-2` | `truncation_flag_test.go` :: `TestFetch_CutInsideMultibyteSequenceKeepsUTF8AndIsTruncated`, `TestFetch_UndeclaredUTF8CutMidSequenceStaysUTF8` | validity check ignores the incomplete tail |

Manual criteria: none.

## Properties

- `#AC-4`: For any body and limit L >= 1, `Fetch` SHALL return text of at most L bytes, valid UTF-8, and `Truncated` SHALL be true whenever the returned text is shorter than the full decoded and extracted text.
- `#AC-2`: For any valid UTF-8 text without declared charset, `Fetch` SHALL return that text unchanged (plain text), regardless of where the first non-ASCII byte lies.
- `#AC-6`: For any entry, `Entries` SHALL return the `Truncated` value passed to `Record`.

## Security Surface

- Entry points: bytes of a fetched page and its Content-Type header (untrusted).
- Trust boundaries: network bytes -> charset decoder -> HTML parser -> text stored in `state.db` and returned to the client.
- Sinks: `fetch_log` (parameterized SQL, new column), text returned to the client, content hash. Decoders come from `golang.org/x/text` (already pinned); no new dependency, no network in tests. Decompression and size limits are unchanged; sniffing is bounded by the already limited body.

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `profile` | `go` | bolt frontmatter |
| `stub_files` | `internal/research/fetch/log.go` | declared in `bolt.md` before `aidlc-gate init` |
| `thresholds.changed_line_coverage` | 0.8 (default) | error branches get their own tests |

## Prior Decisions

`decision-index.md` does not exist. Constraints: `coding-standards.md` (bilingual comments, strict lint), `data-stack.md` (goose migration per module, next number `00002`).
Decisions of the developer: charset order of 2026-10-10 (above); `truncated` is true whenever the returned text is incomplete (reading B, research-gateway-routing round 3); `Truncated` persisted in the fetch log (message of the coordinator, 2026-10-10).
Parallel bolts (guard, rate-limits, report-contract) must not receive file conflicts: only `internal/research/fetch/**` and the single `service.go` line are touched.
