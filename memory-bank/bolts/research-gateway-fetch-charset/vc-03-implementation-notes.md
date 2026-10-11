---
stage: implement
bolt: research-gateway-fetch-charset
created: 2026-10-11T00:00:00Z
---

# Implementation Notes - research-gateway

## Summary

Charset selection moved into a new file and now follows the agreed order: a declared charset (Content-Type parameter,
byte order mark, meta element of an HTML page) wins, an undeclared body that is valid UTF-8 stays unchanged, and only
otherwise a legacy charset is sniffed. HTML is parsed as UTF-8 without a second detection, the truncation flag is set
whenever the returned text is incomplete, and the flag is persisted in the fetch log. `go test -race ./internal/research/...`
passes; coverage of `internal/research/fetch` is 90.0%; `make lint` reports 0 issues.

## Files Changed

- [x] `internal/research/fetch/charset.go` - new; `toUTF8` (declared charset, undeclared valid UTF-8, sniffing), meta prescan including http-equiv, scoring of legacy candidates.
- [x] `internal/research/fetch/fetch.go` - old `toUTF8` removed; `readPage` no longer cuts the raw body on a rune boundary (decoding does it per charset), passes the media type to `toUTF8`, and sets `Truncated` when the decoded or extracted text is cut at the limit.
- [x] `internal/research/fetch/extract.go` - HTML is parsed with `html.Parse` and passed to readability as a document, so readability runs no charset detection.
- [x] `internal/research/fetch/log.go` - `Record` writes and `Entries` reads the `truncated` column.
- [x] `internal/research/fetch/migrations/00002_fetch_log_truncated.sql` - adds `truncated INTEGER NOT NULL DEFAULT 0`; Down drops the column.
- [x] `internal/research/tools/service.go` - one line in `recordPage`: `Truncated: page.Truncated`.

## Decisions

- **Own sniffing instead of a detector library**: the plan allows no new dependency. Candidates (windows-1251, Shift_JIS, EUC-JP, KOI8-R, windows-1252) are decoded from the first 32 KiB; a candidate with any replacement character is dropped, the rest are scored by script coherence (mixed Latin and non-Latin letters, runs of accented Latin letters, mid-word case changes, symbols, controls, half-width katakana). windows-1252 is the fallback and covers ISO-8859-1.
- **Meta only for HTML and XHTML**: plain text is not scanned for meta; meta is read from the first 1024 bytes with the HTML tokenizer; UTF-16 in meta is read as UTF-8.
- **Declared UTF-8 decoding** uses the replacing UTF-8 decoder; for a cut body an incomplete trailing sequence is removed first, for multi-byte legacy charsets a trailing replacement left by the cut is removed.
- **Truncated** is true when the body exceeded the limit or when the decoded text was cut at the limit; cuts are on rune boundaries.

## Deviations

None. The other charsets (GBK, Big5, EUC-KR) are not sniffed; they are decoded when declared.

## Conflicts Raised

None.

## Green Gate

- Last green report: not run by this attempt (the orchestrator runs the gate).
- Attempts in this round: 1

## Dependencies Added

None (`golang.org/x/net/html`, `golang.org/x/text/encoding/...` are already in `go.mod`).

## Developer Notes

Sniffing is heuristic; an undeclared legacy page in a charset outside the candidate list is decoded as windows-1252.

## Fix Round 1

- `internal/research/fetch/charset.go` only.
- f-3c72f2a7232e: `charsetParam` located "charset" in a lower-cased copy and sliced the original string with that index, which panics or misreads for invalid UTF-8 and for letters whose lower-case form has a different length. It now searches the original bytes with an ASCII-only case-insensitive helper (`indexFoldASCII`).
- f-57764475dfa8: legacy sniffing scored only the first 32 KiB, so non-ASCII text after a long ASCII head was ignored. The scored sample now starts at the first non-ASCII byte (`firstNonASCII`) and spans up to 32 KiB from there; the cut flag is computed relative to that sample. Order of precedence is unchanged: declared, valid UTF-8, sniffed.
- Checks: `go test -race ./internal/research/fetch/` passes, `make lint` reports 0 issues.
