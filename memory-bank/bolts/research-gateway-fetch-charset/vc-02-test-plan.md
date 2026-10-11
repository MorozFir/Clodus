---
stage: test
bolt: research-gateway-fetch-charset
created: 2026-10-10T21:00:00Z
---

# Test Plan - research-gateway

## Summary

28 new test functions in 5 new test files (4 in `internal/research/fetch/`, 1 in `internal/research/tools/`), 3 of them property tests with
fixed `math/rand` seeds (no extra dependency), 0 manual criteria. Three existing tests are amended (see "Amended Tests"), because their
oracle required that text cut after decoding growth is returned with `Truncated` false, which contradicts the decision "`truncated` is
true whenever the returned text is incomplete". Tests are written from the criteria of `vc-01-plan.md` and the story, and from the
triggers of the five deferred findings of `research-gateway-routing`. All tests are hermetic: loopback `httptest` servers allowed
through `fetch.WithPolicy`, a real `state.Open` database in a temporary directory, no network. Subtests carry literal names.

Fixtures in `internal/research/fetch/testdata/` are generated deterministically with `golang.org/x/text` encoders and committed as
files: `windows-1251.html`, `iso-8859-1.html`, `shift_jis.html` (about 2 KiB of natural text, no charset declaration),
`undeclared-utf8-ascii-kib.html` and `.txt` (1440 bytes of ASCII, then Cyrillic; no BOM, no meta).

Unplanned regression guards (kept in the files, not in the traceability block because they pass today and must keep passing): `TestFetch_DeclaredCharsetFromHeaderWins`, `TestFetch_DeclaredCharsetFromBOMWins`, `TestFetch_DeclaredCharsetFromMetaWins`, `TestFetch_UndeclaredShortUTF8CyrillicPlain`, `TestFetch_UndeclaredShortUTF8CyrillicHTML`, `TestFetch_UndeclaredISO88591HTMLIsSniffed`, `TestFetch_UndeclaredISO88591PlainIsSniffed` (the windows-1252 fallback of the current code is identical to ISO-8859-1 for printable letters, so this fixture cannot fail; AC-3 is carried by the windows-1251 and Shift_JIS tests), `TestFetch_DegenerateBodiesDecodeWithoutError`, `TestFetch_TextCutOnRuneBoundary`, `TestFetch_CompleteTextIsNotTruncated`, `TestFetch_CutInsideMultibyteSequenceKeepsUTF8AndIsTruncated`, `TestFetch_HTMLCutInsideMultibyteSequenceIsTruncated`. EC-1 asserts the literal edge case (invalid sequences are replaced by U+FFFD; the current code drops them), so it fails now.

Against the stub (`Entry.Truncated` field only; `Record` and `Entries` unchanged; no migration 00002; no fix in `fetch.go` and
`extract.go`) 17 of the new test functions fail by assertion (no build error, panic or timeout) and all pre-existing tests pass. The
remaining new tests are regression guards of behavior that already works and that the fix must keep: declared charset by header, BOM and
meta (AC-1), a short undeclared UTF-8 page (AC-2), the ISO-8859-1 fixture (AC-3), degenerate bodies, declared UTF-8 with a windows-1251 body
(EC-1), cut inside a multi-byte sequence for declared UTF-8 (EC-2), complete text and rune-boundary cuts (AC-4).

## Tests

- `internal/research/fetch/charset_declared_test.go` - declared charset by header, BOM (UTF-8, UTF-16 LE/BE) and meta (charset, http-equiv); English UTF-8 with 1-3 multibyte characters not re-decoded (fetch and `Extract`); declared UTF-8 with a windows-1251 body (fetch-charset-and-truncation#AC-1, #AC-5, #EC-1) - 6 tests
- `internal/research/fetch/charset_undeclared_test.go` - undeclared UTF-8 with ASCII first KiB (HTML, plain text), short undeclared UTF-8, property for valid UTF-8, sniffing of windows-1251, ISO-8859-1, Shift_JIS fixtures as separate HTML and plain text tests, degenerate bodies (empty, BOM only, odd UTF-16, binary-looking) (fetch-charset-and-truncation#AC-2, #AC-3, #AC-5) - 12 tests
- `internal/research/fetch/truncation_flag_test.go` - text grown by decoding and cut, extracted text over the limit, rune-boundary cut, complete text, cut inside multi-byte sequences (declared, HTML, undeclared), property for the flag (fetch-charset-and-truncation#AC-4, #AC-5, #EC-2) - 8 tests
- `internal/research/fetch/log_truncated_test.go` - `Truncated` recorded and returned (true, false, property), migration adds column `truncated` with default false, existing rows survive the new migration (fetch-charset-and-truncation#AC-6) - 5 tests
- `internal/research/tools/fetch_truncated_log_test.go` - `Service.Fetch` logs the `Truncated` flag of a cut and of a complete page (fetch-charset-and-truncation#AC-7) - 1 test
- `internal/research/fetch/testdata/{windows-1251,iso-8859-1,shift_jis,undeclared-utf8-ascii-kib}.html`, `undeclared-utf8-ascii-kib.txt` - new fixtures

## Amended Tests

Existing tests whose oracle contradicted "`truncated` is true whenever the returned text is incomplete":

- `internal/research/fetch/legacy_charset_test.go::TestFetch_DecodedGrowthWithinLimitIsNotTruncated` renamed to `TestFetch_DecodedGrowthOverLimitIsTruncated`: a windows-1251 body exactly at the limit whose decoded text is about twice as long is now expected to be returned cut on a rune boundary with `Truncated` true (was false; this is the locked oracle of f-bd6e8e50a72e).
- `internal/research/fetch/truncation_utf8_test.go::TestFetch_InvalidUTF8BodyWithinLimitIsTruncatedOnlyWhenDecodedTextOverflows`: renamed to `TestFetch_InvalidUTF8BodyWithinLimitIsTruncatedOnlyWhenDecodedTextOverflows`; limits of three cases raised so that the decoded text fits, and two cases added where the decoded text overflows the limit and `Truncated` must be true (fails now).
- `internal/research/fetch/truncation_utf8_test.go::TestFetch_PropertyArbitraryBytesTruncationAndTextBound`: the equality `Truncated == (len(body) > limit)` became the implication `len(body) > limit => Truncated`; for a body within the limit the flag must equal `text differs from the text fetched with a roomy limit` (fails now when decoding growth cuts the text); the bound on the text length is unchanged.

`fetch_test.go` and the other existing tests are unchanged.

## Stubs

- `internal/research/fetch/log.go` - field `Entry.Truncated bool`; `Record` and `Entries` are unchanged and do not persist it, so the tests fail by assertion. The migration `00002_fetch_log_truncated.sql` is not a stub; the implementer writes it.
- `internal/research/tools/service.go` - not stubbed (the extension of one line is the implementer's work); `TestFetchTool_LogsTruncatedFlag` fails by assertion.

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "fetch-charset-and-truncation#AC-1":
    tests:
      - "internal/research/fetch/charset_declared_test.go::TestFetch_EnglishUTF8WithFewMultibyteCharsIsNotReDecoded"
      - "internal/research/fetch/charset_declared_test.go::TestExtract_EnglishUTF8WithFewMultibyteCharsKeepsThem"
  "fetch-charset-and-truncation#AC-2":
    tests:
      - "internal/research/fetch/charset_undeclared_test.go::TestFetch_UndeclaredUTF8HTMLWithASCIIFirstKiB"
      - "internal/research/fetch/charset_undeclared_test.go::TestFetch_UndeclaredUTF8PlainWithASCIIFirstKiB"
      - "internal/research/fetch/charset_undeclared_test.go::TestFetch_PropertyUndeclaredValidUTF8PlainIsUnchanged"
  "fetch-charset-and-truncation#AC-3":
    tests:
      - "internal/research/fetch/charset_undeclared_test.go::TestFetch_UndeclaredWindows1251HTMLIsSniffed"
      - "internal/research/fetch/charset_undeclared_test.go::TestFetch_UndeclaredWindows1251PlainIsSniffed"
      - "internal/research/fetch/charset_undeclared_test.go::TestFetch_UndeclaredShiftJISHTMLIsSniffed"
      - "internal/research/fetch/charset_undeclared_test.go::TestFetch_UndeclaredShiftJISPlainIsSniffed"
  "fetch-charset-and-truncation#AC-4":
    tests:
      - "internal/research/fetch/truncation_flag_test.go::TestFetch_TextGrownByDecodingAndCutIsTruncated"
      - "internal/research/fetch/truncation_flag_test.go::TestFetch_ExtractedTextOverLimitIsTruncated"
      - "internal/research/fetch/truncation_flag_test.go::TestFetch_PropertyTruncatedIffTextIncomplete"
      - "internal/research/fetch/legacy_charset_test.go::TestFetch_DecodedGrowthOverLimitIsTruncated"
      - "internal/research/fetch/truncation_utf8_test.go::TestFetch_InvalidUTF8BodyWithinLimitIsTruncatedOnlyWhenDecodedTextOverflows"
      - "internal/research/fetch/truncation_utf8_test.go::TestFetch_PropertyArbitraryBytesTruncationAndTextBound"
  "fetch-charset-and-truncation#AC-5":
    tests:
      - "internal/research/fetch/charset_undeclared_test.go::TestFetch_UndeclaredUTF8HTMLWithASCIIFirstKiB"
      - "internal/research/fetch/charset_undeclared_test.go::TestFetch_UndeclaredUTF8PlainWithASCIIFirstKiB"
      - "internal/research/fetch/charset_declared_test.go::TestFetch_EnglishUTF8WithFewMultibyteCharsIsNotReDecoded"
      - "internal/research/fetch/charset_declared_test.go::TestExtract_EnglishUTF8WithFewMultibyteCharsKeepsThem"
      - "internal/research/fetch/truncation_flag_test.go::TestFetch_TextGrownByDecodingAndCutIsTruncated"
      - "internal/research/fetch/truncation_flag_test.go::TestFetch_ExtractedTextOverLimitIsTruncated"
      - "internal/research/fetch/legacy_charset_test.go::TestFetch_DecodedGrowthOverLimitIsTruncated"
  "fetch-charset-and-truncation#AC-6":
    tests:
      - "internal/research/fetch/log_truncated_test.go::TestLog_RecordsAndReturnsTruncatedTrue"
      - "internal/research/fetch/log_truncated_test.go::TestLog_RecordsAndReturnsTruncatedFalse"
      - "internal/research/fetch/log_truncated_test.go::TestLog_PropertyEntriesReturnRecordedTruncated"
      - "internal/research/fetch/log_truncated_test.go::TestLog_MigrationAddsTruncatedColumnDefaultFalse"
      - "internal/research/fetch/log_truncated_test.go::TestLog_MigrationKeepsExistingRows"
  "fetch-charset-and-truncation#AC-7":
    tests:
      - "internal/research/tools/fetch_truncated_log_test.go::TestFetchTool_LogsTruncatedFlag"
  "fetch-charset-and-truncation#EC-1":
    tests:
      - "internal/research/fetch/charset_declared_test.go::TestFetch_DeclaredUTF8ButBodyWindows1251ReplacesInvalidSequences"
  "fetch-charset-and-truncation#EC-2":
    tests:
      - "internal/research/fetch/truncation_flag_test.go::TestFetch_UndeclaredUTF8CutMidSequenceStaysUTF8"
properties:
  - { ref: "fetch-charset-and-truncation#AC-4", test: "internal/research/fetch/truncation_flag_test.go::TestFetch_PropertyTruncatedIffTextIncomplete" }
  - { ref: "fetch-charset-and-truncation#AC-2", test: "internal/research/fetch/charset_undeclared_test.go::TestFetch_PropertyUndeclaredValidUTF8PlainIsUnchanged" }
  - { ref: "fetch-charset-and-truncation#AC-6", test: "internal/research/fetch/log_truncated_test.go::TestLog_PropertyEntriesReturnRecordedTruncated" }
extensions:
  "f-3c72f2a7232e": { tests: ["internal/research/fetch/charset_round1_test.go::TestFetch_MetaContentWithInvalidBytesBeforeCharsetIsDecoded", "internal/research/fetch/charset_round1_test.go::TestFetch_MetaContentWithCaseExpandingLetterBeforeCharsetIsDecoded", "internal/research/fetch/charset_round1_test.go::TestFetch_PropertyMetaContentBytesNeverPanic"], epoch: 3 }
  "f-57764475dfa8": { tests: ["internal/research/fetch/charset_round1_test.go::TestFetch_UndeclaredLegacyTextAfterLongASCIIHeadIsSniffed"], epoch: 3 }
```

## Properties

- `fetch-charset-and-truncation#AC-4`: for any plain text body in a declared charset and limit L >= 1, `Fetch` returns valid UTF-8 text of at most L bytes that is a prefix of the whole text, and `Truncated` is true exactly when the returned text is shorter than the whole decoded text - `internal/research/fetch/truncation_flag_test.go::TestFetch_PropertyTruncatedIffTextIncomplete`; generator: 80 bodies of 1..60 random runes of the alphabet of UTF-8, windows-1251, ISO-8859-1 or UTF-16 with BOM, L from 1 to the text length plus 7 (seed 20261032)
- `fetch-charset-and-truncation#AC-2`: for any valid UTF-8 text without a declared charset, `Fetch` returns it unchanged as plain text wherever the first non-ASCII byte lies - `internal/research/fetch/charset_undeclared_test.go::TestFetch_PropertyUndeclaredValidUTF8PlainIsUnchanged`; generator: 60 bodies, ASCII head of 0..2499 bytes, then 1..120 random runes of one of five alphabets (seed 20261031)
- `fetch-charset-and-truncation#AC-6`: for any entry, `Entries` returns the `Truncated` value passed to `Record` - `internal/research/fetch/log_truncated_test.go::TestLog_PropertyEntriesReturnRecordedTruncated`; generator: 60 entries over three sessions with random flags and texts (seed 20261033)

## Manual Criteria

None.

## Extensions

Round 1, lock epoch 3 (new test file only; existing tests unchanged):

- `f-3c72f2a7232e` (epoch 3): `charsetParam` slices the original string by an index computed on its lower-cased copy; panic or wrong label with invalid UTF-8 or case-expanding letters before `charset` - `internal/research/fetch/charset_round1_test.go::TestFetch_MetaContentWithInvalidBytesBeforeCharsetIsDecoded`, `internal/research/fetch/charset_round1_test.go::TestFetch_MetaContentWithCaseExpandingLetterBeforeCharsetIsDecoded`, `internal/research/fetch/charset_round1_test.go::TestFetch_PropertyMetaContentBytesNeverPanic` (property, seed 20261041, 300 contents; the panic is recovered and reported as an assertion error)
- `f-57764475dfa8` (epoch 3): `sniffLegacy` scores only the first 32 KiB, so Shift_JIS and ISO-8859-1 text after a 40 KiB ASCII head is decoded as windows-1251 - `internal/research/fetch/charset_round1_test.go::TestFetch_UndeclaredLegacyTextAfterLongASCIIHeadIsSniffed` (subtests `ShiftJISPlain`, `ShiftJISHTML`, `ISO88591Plain`, `ISO88591HTML`)
- `f-dad5830feb38` (documentation only, no repro test, no extension entry): the declared-charset guards `charset_declared_test.go::TestFetch_DeclaredCharsetFromHeaderWins`, `::TestFetch_DeclaredCharsetFromBOMWins`, `::TestFetch_DeclaredCharsetFromMetaWins` belong to `fetch-charset-and-truncation#AC-1`, and `charset_undeclared_test.go::TestFetch_UndeclaredISO88591HTMLIsSniffed`, `::TestFetch_UndeclaredISO88591PlainIsSniffed` belong to `fetch-charset-and-truncation#AC-3`. They pass today and must keep passing, so they stay outside the traceability block, which lists only tests that fail before the fix; the new `f-57764475dfa8` test covers the ISO-8859-1 branch of AC-3 with a failing case.

Amendment (conflict `c-cbc03bb3a611`, test-wrong): in `charset_undeclared_test.go` the helper-created and table-driven dynamic subtests (names with spaces) were replaced by separate top-level tests and literal subtest names. Assertions are unchanged. `TestFetch_UndeclaredWindows1251IsSniffed` became `...Windows1251HTMLIsSniffed` and `...Windows1251PlainIsSniffed`; `TestFetch_UndeclaredShiftJISIsSniffed` became `...ShiftJISHTMLIsSniffed` and `...ShiftJISPlainIsSniffed`; `TestFetch_UndeclaredISO88591IsSniffed` and `TestFetch_UndeclaredShortUTF8Cyrillic` were split the same way.

Finding repro tests of the deferred findings of `research-gateway-routing` (criterion `#AC-5`; they fail against the current code and must pass after the fix):

- `f-75967623a111`, `f-fc2c1da09f64` (undeclared UTF-8 with an ASCII first KiB): `charset_undeclared_test.go::TestFetch_UndeclaredUTF8HTMLWithASCIIFirstKiB`, `::TestFetch_UndeclaredUTF8PlainWithASCIIFirstKiB`
- `f-d12c814b5dde` (readability re-detects the charset of UTF-8 HTML): `charset_declared_test.go::TestFetch_EnglishUTF8WithFewMultibyteCharsIsNotReDecoded`, `::TestExtract_EnglishUTF8WithFewMultibyteCharsKeepsThem`
- `f-b9b91c41c875`, `f-bd6e8e50a72e` (text cut after decoding growth, `Truncated` false): `truncation_flag_test.go::TestFetch_TextGrownByDecodingAndCutIsTruncated`, `::TestFetch_ExtractedTextOverLimitIsTruncated`, `legacy_charset_test.go::TestFetch_DecodedGrowthOverLimitIsTruncated`
