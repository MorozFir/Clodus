---
stage: test
bolt: research-report-contract
created: 2026-10-11T16:00:00Z
---

# Test Plan - research-report

## Summary

96 test functions in 9 test files (plus the shared helper file `report/helpers_test.go`), all mapped to criteria, 3 of them property tests with fixed
`math/rand` seeds (no extra dependency), 0 manual criteria, 0 end-to-end subprocess tests. Tests are written from the criteria of `vc-01-plan.md` and the
stories. Hermetic: `fstest.MapFS` and a recording file system for internal citations, test `Source` doubles plus a real fetch log over a temporary state
database for the adapter, `t.TempDir` for saves and for the working directory of the tool and CLI tests (`t.Chdir`), in-memory MCP transport. Error branches
are covered: bad JSON, unknown fields, bad confidence, bad timestamps, bad lines, traversal paths, missing file, truncated page, unsupported-content entry,
nonexistent session, invalid report on save, slug validation, exclusive-create race, overwrite, unwritable directory, stdin and file input of the CLI, usage
errors, audit event, no report content in the audit log.

Four existing tests are amended (the last two with the approved procedural extension):  `tools/tools_test.go::TestTools_AvailableInReadOnlyMode` (read-only keeps `research_validate_report`, drops
`research_save_report`) and `tools/commands_test.go::TestCLI_CommandGroupAndSubcommands` (adds `validate`, `save`), `internal/research/module_test.go::TestModule_RegistersProvidersToolsCommandsAndMigration` (the two report tools are registered, `research_save_report` is the only write tool) and `internal/research/module_test.go::TestModule_CLIGroupIsResearch` (subcommands include `validate`, `save`).

Against the stubs every planned test fails by assertion or by the sentinel (no build error, panic or timeout), including the schema tests (the stub
`schema.ReportSchema` is empty), the tool listing, read-only and subcommand tests (the stubs do not register the new tools and commands) and the four amended
existing tests. The tests were also run against a throwaway reference implementation (kept outside the repository, not part of the bolt): all new tests
passed there, `-race` clean, 94% (report) and 86% (tools) statement coverage from in-process tests.


## Tests

- `internal/research/schema/schema_test.go` - embedded schema: 2020-12 document, defined fields, required list, confidence enum, citation `oneOf`, accepted and rejected instances (report-schema-and-validation#AC-1, AC-3) - 4 tests
- `internal/research/report/validate_test.go` - `Validate` / `ValidateReport`: uncited finding named, unverified finding accepted, malformed input, unknown and missing fields, confidence, citation forms, timestamps, `path:line` (report-schema-and-validation#AC-1, AC-2, AC-3) - 10 tests
- `internal/research/report/markdown_test.go` - `Render` / `Parse`: determinism, content order, refusal of invalid reports, round trip including hostile text, leading frontmatter, malformed documents (report-schema-and-validation#AC-4) - 7 tests
- `internal/research/report/verify_test.go` - `Verify`: not-fetched, normalization, quote-not-found, truncated page reason, +-3 line window, invalid locations, missing file, source independence, failure order, fix semantics (citation-verification#AC-1..AC-4) - 20 tests
- `internal/research/report/source_test.go` - fetch-log adapter over a real test state database: session, URL and final URL match, unsupported-content entry, latest page with text, storage failure, end-to-end verification (citation-verification#AC-1, AC-2) - 7 tests
- `internal/research/report/persist_test.go` - `Save` / `Load`: frontmatter and body, directory creation, slug derivation and validation, suffix, overwrite, concurrent saves, invalid report, unwritable directory, saved file validation (report-persistence#AC-1..AC-3) - 18 tests
- `internal/research/report/property_test.go` - three property tests with fixed seeds (report-schema-and-validation#AC-4, citation-verification#AC-2, AC-4) - 3 tests
- `internal/research/tools/report_tools_test.go` - MCP tools `research_validate_report` and `research_save_report`: strict schemas, write flag, validation result, verify and fix over a recorded fetch log and the working directory, save, suffix, overwrite, rejection, unwritable directory, audit events without report content (report-schema-and-validation#AC-2; citation-verification#AC-1..AC-4; report-persistence#AC-1) - 15 tests
- `internal/research/tools/report_commands_test.go` - CLI `research validate` and `research save`: file and stdin input, exit codes, JSON equals the tool result, verify, fix and session flag, usage errors, unreadable input, audit events (report-schema-and-validation#AC-2; citation-verification#AC-1, AC-4; report-persistence#AC-1) - 12 tests
- `internal/research/tools/tools_test.go`, `internal/research/tools/commands_test.go`, `internal/research/module_test.go` - four amended existing tests (listing in read-only mode, subcommand listing, module tool and command registration)

## Stubs

- `internal/research/report/types.go` - types `Report`, `Finding`, `Citation`, `Cost`, `Confidence` and `ErrNotImplemented`; types only
- `internal/research/report/validate.go` - `Violation`, `ValidationError` (with its `Error` text), `Validate`, `ValidateReport` return `ErrNotImplemented`
- `internal/research/report/markdown.go` - `Render`, `Parse` return `ErrNotImplemented`
- `internal/research/report/verify.go` - reasons, `CitationFailure`, `VerifyOptions`, `VerifyResult`; `Verify` returns `ErrNotImplemented`
- `internal/research/report/source.go` - `Page`, `Source`, `NewFetchLogSource`; `Lookup` returns `ErrNotImplemented`
- `internal/research/report/persist.go` - `SaveOptions`, `ErrInvalidSlug`; `Save`, `Load` return `ErrNotImplemented`
- `internal/research/schema/schema.go` - `ReportSchema` is an empty `[]byte`; the contract file `report.schema.json` is on disk and is embedded by the implementation
- `internal/research/tools/report_service.go` - input and output types, `Service.ValidateReport`, `Service.SaveReport` return `ErrNotImplemented` (tools-package sentinel)
- `internal/research/tools/report_tools.go` - both tools with real strict schemas (handlers decode and call the service); `NewReportTools` is not wired into `NewTools`
- `internal/research/tools/report_commands.go` - `validate` and `save` with their flags; `RunE` returns `ErrNotImplemented`, argument count is not enforced yet; `NewReportCommands` is not wired into the research group
- `internal/research/tools/tools.go`, `internal/research/tools/commands.go` - unchanged in the stub phase; the implementation registers the two tools (`research_save_report` with `Write: true`) and the two subcommands

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "report-schema-and-validation#AC-1":
    tests:
      - "internal/research/schema/schema_test.go::TestReportSchema_IsJSONSchema2020"
      - "internal/research/schema/schema_test.go::TestReportSchema_DefinesTheReportFields"
      - "internal/research/schema/schema_test.go::TestReportSchema_CitationIsExternalOrInternal"
      - "internal/research/schema/schema_test.go::TestReportSchema_AcceptsAndRejectsDocuments"
      - "internal/research/report/validate_test.go::TestValidate_AcceptsValidReport"
      - "internal/research/report/validate_test.go::TestValidate_RejectsUnknownAndMissingFields"
      - "internal/research/report/validate_test.go::TestValidate_ConfidenceIsLowMediumOrHigh"
  "report-schema-and-validation#AC-2":
    tests:
      - "internal/research/report/validate_test.go::TestValidate_UncitedFindingIsNamed"
      - "internal/research/report/validate_test.go::TestValidate_ReportsEveryViolation"
      - "internal/research/report/validate_test.go::TestValidate_UnverifiedFindingWithoutCitationsIsAccepted"
      - "internal/research/report/validate_test.go::TestValidate_UnverifiedFindingMayKeepCitations"
      - "internal/research/report/validate_test.go::TestValidate_RejectsMalformedInput"
      - "internal/research/tools/report_tools_test.go::TestReportTools_ListedWithStrictSchemas"
      - "internal/research/tools/report_tools_test.go::TestReportTools_ValidateAcceptsValidReport"
      - "internal/research/tools/report_tools_test.go::TestReportTools_ValidateNamesUncitedFinding"
      - "internal/research/tools/report_tools_test.go::TestReportTools_ValidateReportsSchemaViolationsAsResult"
      - "internal/research/tools/report_tools_test.go::TestReportTools_ValidateRejectsMalformedArguments"
      - "internal/research/tools/report_commands_test.go::TestReportCLI_ValidateReadsFileAndStdin"
      - "internal/research/tools/report_commands_test.go::TestReportCLI_ValidateNamesUncitedFindingAndExitsWithCode1"
      - "internal/research/tools/report_commands_test.go::TestReportCLI_ValidateReportsMalformedJSONAsInvalidReport"
      - "internal/research/tools/report_commands_test.go::TestReportCLI_ValidateJSONEqualsMCPResult"
      - "internal/research/tools/tools_test.go::TestTools_AvailableInReadOnlyMode"
      - "internal/research/module_test.go::TestModule_RegistersProvidersToolsCommandsAndMigration"
      - "internal/research/module_test.go::TestModule_CLIGroupIsResearch"
      - "internal/research/tools/commands_test.go::TestCLI_CommandGroupAndSubcommands"
  "report-schema-and-validation#AC-3":
    tests:
      - "internal/research/report/validate_test.go::TestValidate_CitationIsExternalOrInternal"
      - "internal/research/report/validate_test.go::TestValidate_InternalLocationIsPathAndLine"
      - "internal/research/schema/schema_test.go::TestReportSchema_CitationIsExternalOrInternal"
      - "internal/research/schema/schema_test.go::TestReportSchema_AcceptsAndRejectsDocuments"
  "report-schema-and-validation#AC-4":
    tests:
      - "internal/research/report/markdown_test.go::TestRender_IsDeterministic"
      - "internal/research/report/markdown_test.go::TestRender_ShowsTheReportContentInOrder"
      - "internal/research/report/markdown_test.go::TestRender_DiffersWhenTheReportDiffers"
      - "internal/research/report/markdown_test.go::TestRender_RefusesInvalidReport"
      - "internal/research/report/markdown_test.go::TestParse_RoundTripYieldsTheSameJSON"
      - "internal/research/report/markdown_test.go::TestParse_AcceptsLeadingFrontmatter"
      - "internal/research/report/markdown_test.go::TestParse_RejectsDocumentsThatAreNotReports"
      - "internal/research/report/property_test.go::TestRender_PropertyParseOfRenderEqualsReport"
  "citation-verification#AC-1":
    tests:
      - "internal/research/report/verify_test.go::TestVerify_FetchedUrlWithQuotePasses"
      - "internal/research/report/verify_test.go::TestVerify_UrlMissingFromFetchLogFailsAsNotFetched"
      - "internal/research/report/verify_test.go::TestVerify_NotFetchedWinsOverQuoteCheck"
      - "internal/research/report/verify_test.go::TestVerify_SourceErrorIsReturned"
      - "internal/research/report/verify_test.go::TestVerify_FailuresAreListedInReportOrder"
      - "internal/research/report/source_test.go::TestFetchLogSource_FindsPageOfTheSession"
      - "internal/research/report/source_test.go::TestFetchLogSource_MatchesFinalURL"
      - "internal/research/report/source_test.go::TestFetchLogSource_IgnoresOtherSessionsAndUnknownURLs"
      - "internal/research/report/source_test.go::TestFetchLogSource_ReportsStorageFailure"
      - "internal/research/report/source_test.go::TestFetchLogSource_FeedsVerification"
      - "internal/research/tools/report_tools_test.go::TestReportTools_VerifyChecksCitationsAgainstTheFetchLog"
      - "internal/research/tools/report_commands_test.go::TestReportCLI_VerifyFailuresExitWithCode1AndFixRepairs"
  "citation-verification#AC-2":
    tests:
      - "internal/research/report/verify_test.go::TestVerify_QuoteMatchesAfterWhitespaceAndCaseNormalization"
      - "internal/research/report/verify_test.go::TestVerify_QuoteAbsentFromFetchedPageFails"
      - "internal/research/report/verify_test.go::TestVerify_TruncatedPageHasItsOwnReason"
      - "internal/research/report/source_test.go::TestFetchLogSource_UnsupportedContentEntryHasNoText"
      - "internal/research/report/source_test.go::TestFetchLogSource_PrefersTheLatestPageWithText"
      - "internal/research/report/property_test.go::TestVerify_PropertyNormalizedSubstringIsFound"
  "citation-verification#AC-3":
    tests:
      - "internal/research/report/verify_test.go::TestVerify_InternalQuoteMustBeWithinThreeLinesOfTheCitedLine"
      - "internal/research/report/verify_test.go::TestVerify_InternalLocationWithUnusableFormIsInvalid"
      - "internal/research/report/verify_test.go::TestVerify_InternalFileMissingFails"
      - "internal/research/report/verify_test.go::TestVerify_InternalCitationDoesNotUseTheFetchLog"
      - "internal/research/report/verify_test.go::TestVerify_ExternalCitationDoesNotReadFiles"
      - "internal/research/tools/report_tools_test.go::TestReportTools_VerifyChecksInternalCitationsInTheWorkingDirectory"
  "citation-verification#AC-4":
    tests:
      - "internal/research/report/verify_test.go::TestVerify_WithoutFixKeepsFailedCitations"
      - "internal/research/report/verify_test.go::TestVerify_FixRemovesFailedCitationsAndMarksUncitedFindings"
      - "internal/research/report/verify_test.go::TestVerify_FixLeavesNoFailingCitation"
      - "internal/research/report/verify_test.go::TestVerify_FixDoesNotMutateTheInput"
      - "internal/research/report/verify_test.go::TestVerify_FixOnCleanReportChangesNothing"
      - "internal/research/report/verify_test.go::TestVerify_FixKeepsAnAlreadyUnverifiedFinding"
      - "internal/research/report/verify_test.go::TestVerify_FixRepairsInternalCitations"
      - "internal/research/report/property_test.go::TestVerify_PropertyFixLeavesAValidReportWithoutFailingCitations"
      - "internal/research/tools/report_tools_test.go::TestReportTools_FixRemovesFailedCitations"
      - "internal/research/tools/report_commands_test.go::TestReportCLI_VerifyFailuresExitWithCode1AndFixRepairs"
  "report-persistence#AC-1":
    tests:
      - "internal/research/module_test.go::TestModule_RegistersProvidersToolsCommandsAndMigration"
      - "internal/research/module_test.go::TestModule_CLIGroupIsResearch"
      - "internal/research/report/persist_test.go::TestSave_WritesFrontmatterAndMarkdownBody"
      - "internal/research/report/persist_test.go::TestSave_CreatesMissingDirectories"
      - "internal/research/report/persist_test.go::TestSave_FrontmatterKeepsHostileQuestionIntact"
      - "internal/research/report/persist_test.go::TestSave_UsesExplicitSlug"
      - "internal/research/report/persist_test.go::TestSave_DerivesSlugFromQuestion"
      - "internal/research/report/persist_test.go::TestSave_RejectsInvalidExplicitSlug"
      - "internal/research/tools/report_tools_test.go::TestReportTools_SaveWritesTheReportUnderMemoryBank"
      - "internal/research/tools/report_tools_test.go::TestReportTools_SaveRejectsMalformedArguments"
      - "internal/research/tools/report_tools_test.go::TestReportTools_SaveRefusesInvalidReport"
      - "internal/research/tools/report_tools_test.go::TestReportTools_SaveReportsUnwritableMemoryBank"
      - "internal/research/tools/report_commands_test.go::TestReportCLI_SaveWritesTheReport"
      - "internal/research/tools/report_commands_test.go::TestReportCLI_SaveJSONEqualsMCPResult"
      - "internal/research/tools/report_commands_test.go::TestReportCLI_SaveRefusesInvalidReport"
  "report-persistence#AC-2":
    tests:
      - "internal/research/report/persist_test.go::TestSave_ExistingFileGetsNumericSuffix"
      - "internal/research/report/persist_test.go::TestSave_SuffixAlsoAppliesToDerivedSlug"
      - "internal/research/report/persist_test.go::TestSave_SuffixSkipsNamesThatAreTaken"
      - "internal/research/report/persist_test.go::TestSave_OverwriteReplacesTheFile"
      - "internal/research/report/persist_test.go::TestSave_OverwriteCreatesTheFileWhenAbsent"
      - "internal/research/report/persist_test.go::TestSave_ConcurrentSavesGetDistinctFiles"
      - "internal/research/report/persist_test.go::TestSave_ReportsUnwritableDirectory"
  "report-persistence#AC-3":
    tests:
      - "internal/research/report/persist_test.go::TestSave_SavedFileValidatesLikeTheJSONReport"
      - "internal/research/report/persist_test.go::TestSave_SavedFileKeepsUnverifiedFinding"
      - "internal/research/report/persist_test.go::TestSave_HostileReportSurvivesTheFile"
      - "internal/research/report/persist_test.go::TestSave_RefusesInvalidReport"
      - "internal/research/report/persist_test.go::TestLoad_ReportsUnreadableFiles"
properties:
  - { ref: "report-schema-and-validation#AC-4", test: "internal/research/report/property_test.go::TestRender_PropertyParseOfRenderEqualsReport" }
  - { ref: "citation-verification#AC-2", test: "internal/research/report/property_test.go::TestVerify_PropertyNormalizedSubstringIsFound" }
  - { ref: "citation-verification#AC-4", test: "internal/research/report/property_test.go::TestVerify_PropertyFixLeavesAValidReportWithoutFailingCitations" }
extensions:
  "f-514e6b60028b": { tests: ["internal/research/report/review_round1_test.go::TestVerify_DotSlashLocationIsConsistentWithValidate", "internal/research/tools/review_round1_test.go::TestReportTools_ValidateKeepsAcceptedLocationsVerifiable/dot_slash_prefix", "internal/research/tools/review_round1_test.go::TestReportTools_ValidateKeepsAcceptedLocationsVerifiable/absolute_path_inside_the_working_directory"], epoch: 3 }
  "f-563d066d8d4b": { tests: ["internal/research/report/review_round1_test.go::TestVerify_FullCaseFoldingMatchesQuote"], epoch: 3 }
  "f-bcd41c0099e1": { tests: ["internal/research/tools/review_round1_test.go::TestReportTools_ValidateAcceptsSavedMarkdown/service", "internal/research/tools/review_round1_test.go::TestReportTools_ValidateAcceptsSavedMarkdown/command"], epoch: 3 }
  "f-b6b2c34bdf99": { tests: ["internal/research/tools/review_round1_test.go::TestReportTools_SaveRefusesToWriteThroughSymlinks/symlinked_research_directory", "internal/research/tools/review_round1_test.go::TestReportTools_SaveRefusesToWriteThroughSymlinks/symlinked_memory-bank_directory", "internal/research/tools/review_round1_test.go::TestReportTools_SaveRefusesToWriteThroughSymlinks/symlinked_target_file"], epoch: 3 }
  "f-f641b22a608e": { tests: ["internal/research/report/review_round1_test.go::TestRender_BareCarriageReturnDoesNotStartNewLines"], epoch: 3 }
  "f-724a445fd2ac": { tests: ["internal/research/report/review_round1_unix_test.go::TestVerify_InternalCitationOfNamedPipeReturnsPromptly"], epoch: 3 }
  "f-dfad1c3d5f82": { tests: ["internal/research/report/review_round1_test.go::TestCheckSlug_TooLongSlugIsInvalid", "internal/research/tools/review_round1_test.go::TestReportTools_SaveTooLongSlugIsClientError"], epoch: 3 }
  "f-850f2595a8d7": { tests: ["internal/research/report/review_round1_test.go::TestParse_SavedDocumentThatViolatesReportRulesIsRefused/Parse", "internal/research/report/review_round1_test.go::TestParse_SavedDocumentThatViolatesReportRulesIsRefused/Load"], epoch: 3 }
  "f-dab4c8a02f3e": { tests: ["internal/research/report/review_round1_test.go::TestValidate_OutOfRangeAmountIsReportedAtItsPath"], epoch: 3 }
  "f-0cc75d5f96ab": { tests: ["internal/research/report/review_round2_test.go::TestValidate_BareCarriageReturnIsRejectedAtItsPath/quote_in_the_middle", "internal/research/report/review_round2_test.go::TestValidate_BareCarriageReturnIsRejectedAtItsPath/quote_at_the_end", "internal/research/report/review_round2_test.go::TestValidate_BareCarriageReturnIsRejectedAtItsPath/claim_before_CRLF", "internal/research/report/review_round2_test.go::TestValidate_BareCarriageReturnIsRejectedAtItsPath/short_answer", "internal/research/report/review_round2_test.go::TestRender_PropertyRoundTripWithCarriageReturns"], epoch: 5 }
  "f-8b0e3e16290e": { tests: ["internal/research/report/review_round2_test.go::TestValidate_BareCarriageReturnIsRejectedAtItsPath/quote_in_the_middle", "internal/research/report/review_round2_test.go::TestValidate_BareCarriageReturnIsRejectedAtItsPath/quote_at_the_end", "internal/research/report/review_round2_test.go::TestValidate_BareCarriageReturnIsRejectedAtItsPath/claim_before_CRLF", "internal/research/report/review_round2_test.go::TestValidate_BareCarriageReturnIsRejectedAtItsPath/short_answer", "internal/research/report/review_round2_test.go::TestRender_PropertyRoundTripWithCarriageReturns"], epoch: 5 }
  "f-93635ee5eca4": { tests: ["internal/research/report/review_round2_test.go::TestParse_SavedReportWithCRLFLineEndingsEqualsTheOriginal/Parse", "internal/research/report/review_round2_test.go::TestParse_SavedReportWithCRLFLineEndingsEqualsTheOriginal/Load", "internal/research/tools/review_round2_test.go::TestReportTools_ValidateAcceptsSavedMarkdownWithCRLF"], epoch: 5 }
  "f-0991ade8c5cb": { tests: ["internal/research/report/review_round2_test.go::TestVerify_DottedCapitalIMatchesI/dotted_capital_on_the_page,_i_in_the_quote", "internal/research/report/review_round2_test.go::TestVerify_DottedCapitalIMatchesI/i_on_the_page,_dotted_capital_in_the_quote", "internal/research/report/review_round2_test.go::TestVerify_DottedCapitalIMatchesI/dotted_capital_on_the_page,_plain_capital_in_the_quote"], epoch: 5 }
  "f-0ea8fab4e83f": { tests: ["internal/research/schema/review_round2_test.go::TestReportSchema_LocationAgreesWithValidate/dot_slash_prefix", "internal/research/schema/review_round2_test.go::TestReportSchema_LocationAgreesWithValidate/double_slash", "internal/research/schema/review_round2_test.go::TestReportSchema_LocationAgreesWithValidate/dot_segment", "internal/research/schema/review_round2_test.go::TestReportSchema_LocationAgreesWithValidate/parent_segment"], epoch: 5 }
  "f-2d416b24fbbd": { tests: ["internal/research/schema/review_round2_test.go::TestReportSchema_LocationAgreesWithValidate/dot_slash_prefix", "internal/research/schema/review_round2_test.go::TestReportSchema_LocationAgreesWithValidate/double_slash", "internal/research/schema/review_round2_test.go::TestReportSchema_LocationAgreesWithValidate/dot_segment", "internal/research/schema/review_round2_test.go::TestReportSchema_LocationAgreesWithValidate/parent_segment"], epoch: 5 }
  "f-74f76b520719": { tests: ["internal/research/report/review_round2_test.go::TestValidate_NonCleanRelativeLocationIsRejected/double_slash", "internal/research/report/review_round2_test.go::TestValidate_NonCleanRelativeLocationIsRejected/dot_segment", "internal/research/report/review_round2_test.go::TestValidate_NonCleanRelativeLocationIsRejected/parent_segment"], epoch: 5 }
```

## Properties

- `report-schema-and-validation#AC-4`: for any valid report, `Parse(Render(r))` equals `r` and repeated `Render(r)` is byte-identical - `internal/research/report/property_test.go::TestRender_PropertyParseOfRenderEqualsReport`; generator: 150 reports of up to 5 findings with strings built from Markdown-hostile fragments, mixed citation forms, unverified findings, random costs, seed 20261011
- `citation-verification#AC-2`: for any text and any run of its words rewritten with arbitrary case and whitespace runs, the quote is found; a quote with a foreign word is not - `internal/research/report/property_test.go::TestVerify_PropertyNormalizedSubstringIsFound`; generator: 200 texts of 3-22 words over Latin and Cyrillic letters, separators of spaces, tabs, newlines, CRLF and non-breaking space, seed 20261012
- `citation-verification#AC-4`: for any report and any set of failing citations, `Verify` with `Fix` returns a report that passes `ValidateReport` and contains no failing citation - `internal/research/report/property_test.go::TestVerify_PropertyFixLeavesAValidReportWithoutFailingCitations`; generator: 200 reports of 1-5 findings with 1-4 citations drawn from seven kinds (good and failing external and internal ones), seed 20261013

## Manual Criteria

none

## Extensions

- `f-514e6b60028b` (epoch 3): Internal citation './path:N' or absolute in-tree path validates but fails verification - `internal/research/report/review_round1_test.go::TestVerify_DotSlashLocationIsConsistentWithValidate`, `internal/research/tools/review_round1_test.go::TestReportTools_ValidateKeepsAcceptedLocationsVerifiable/dot_slash_prefix`, `internal/research/tools/review_round1_test.go::TestReportTools_ValidateKeepsAcceptedLocationsVerifiable/absolute_path_inside_the_working_directory`
- `f-563d066d8d4b` (epoch 3): Quote matching uses simple case folding instead of full folding - `internal/research/report/review_round1_test.go::TestVerify_FullCaseFoldingMatchesQuote`
- `f-bcd41c0099e1` (epoch 3): Validate entry points reject a saved Markdown report - `internal/research/tools/review_round1_test.go::TestReportTools_ValidateAcceptsSavedMarkdown/service`, `internal/research/tools/review_round1_test.go::TestReportTools_ValidateAcceptsSavedMarkdown/command`
- `f-b6b2c34bdf99` (epoch 3): Save writes through symlinked memory-bank/research - `internal/research/tools/review_round1_test.go::TestReportTools_SaveRefusesToWriteThroughSymlinks/symlinked_research_directory`, `internal/research/tools/review_round1_test.go::TestReportTools_SaveRefusesToWriteThroughSymlinks/symlinked_memory-bank_directory`, `internal/research/tools/review_round1_test.go::TestReportTools_SaveRefusesToWriteThroughSymlinks/symlinked_target_file`
- `f-f641b22a608e` (epoch 3): Bare CR in a value breaks out of the indented block - `internal/research/report/review_round1_test.go::TestRender_BareCarriageReturnDoesNotStartNewLines`
- `f-724a445fd2ac` (epoch 3): Internal citation naming a FIFO blocks verification - `internal/research/report/review_round1_unix_test.go::TestVerify_InternalCitationOfNamedPipeReturnsPromptly`
- `f-dfad1c3d5f82` (epoch 3): Over-long slug is an internal error - `internal/research/report/review_round1_test.go::TestCheckSlug_TooLongSlugIsInvalid`, `internal/research/tools/review_round1_test.go::TestReportTools_SaveTooLongSlugIsClientError`
- `f-850f2595a8d7` (epoch 3): No test covers refusal of an edited saved file (guard test, passes on current code) - `internal/research/report/review_round1_test.go::TestParse_SavedDocumentThatViolatesReportRulesIsRefused/Parse`, `internal/research/report/review_round1_test.go::TestParse_SavedDocumentThatViolatesReportRulesIsRefused/Load`
- `f-dab4c8a02f3e` (epoch 3): Out-of-range amount reported as 'not a JSON document' - `internal/research/report/review_round1_test.go::TestValidate_OutOfRangeAmountIsReportedAtItsPath`
- `f-0cc75d5f96ab` (epoch 5): A bare CR in a value no longer round-trips - `internal/research/report/review_round2_test.go::TestValidate_BareCarriageReturnIsRejectedAtItsPath/quote_in_the_middle`, `internal/research/report/review_round2_test.go::TestValidate_BareCarriageReturnIsRejectedAtItsPath/quote_at_the_end`, `internal/research/report/review_round2_test.go::TestValidate_BareCarriageReturnIsRejectedAtItsPath/claim_before_CRLF`, `internal/research/report/review_round2_test.go::TestValidate_BareCarriageReturnIsRejectedAtItsPath/short_answer`, `internal/research/report/review_round2_test.go::TestRender_PropertyRoundTripWithCarriageReturns`
- `f-8b0e3e16290e` (epoch 5): Bare CR in a value comes back as CRLF after Render and Parse - `internal/research/report/review_round2_test.go::TestValidate_BareCarriageReturnIsRejectedAtItsPath/quote_in_the_middle`, `internal/research/report/review_round2_test.go::TestValidate_BareCarriageReturnIsRejectedAtItsPath/quote_at_the_end`, `internal/research/report/review_round2_test.go::TestValidate_BareCarriageReturnIsRejectedAtItsPath/claim_before_CRLF`, `internal/research/report/review_round2_test.go::TestValidate_BareCarriageReturnIsRejectedAtItsPath/short_answer`, `internal/research/report/review_round2_test.go::TestRender_PropertyRoundTripWithCarriageReturns`
- `f-93635ee5eca4` (epoch 5): Saved report with CRLF line endings fails Parse, Load and validate - `internal/research/report/review_round2_test.go::TestParse_SavedReportWithCRLFLineEndingsEqualsTheOriginal/Parse`, `internal/research/report/review_round2_test.go::TestParse_SavedReportWithCRLFLineEndingsEqualsTheOriginal/Load`, `internal/research/tools/review_round2_test.go::TestReportTools_ValidateAcceptsSavedMarkdownWithCRLF`
- `f-0991ade8c5cb` (epoch 5): Full case folding no longer matches dotted capital I with i - `internal/research/report/review_round2_test.go::TestVerify_DottedCapitalIMatchesI/dotted_capital_on_the_page,_i_in_the_quote`, `internal/research/report/review_round2_test.go::TestVerify_DottedCapitalIMatchesI/i_on_the_page,_dotted_capital_in_the_quote`, `internal/research/report/review_round2_test.go::TestVerify_DottedCapitalIMatchesI/dotted_capital_on_the_page,_plain_capital_in_the_quote`
- `f-0ea8fab4e83f` (epoch 5): Report JSON Schema accepts './' locations that the validator now rejects - `internal/research/schema/review_round2_test.go::TestReportSchema_LocationAgreesWithValidate/dot_slash_prefix`, `internal/research/schema/review_round2_test.go::TestReportSchema_LocationAgreesWithValidate/double_slash`, `internal/research/schema/review_round2_test.go::TestReportSchema_LocationAgreesWithValidate/dot_segment`, `internal/research/schema/review_round2_test.go::TestReportSchema_LocationAgreesWithValidate/parent_segment`
- `f-2d416b24fbbd` (epoch 5): Schema accepts ./path:line locations that Validate now rejects - `internal/research/schema/review_round2_test.go::TestReportSchema_LocationAgreesWithValidate/dot_slash_prefix`, `internal/research/schema/review_round2_test.go::TestReportSchema_LocationAgreesWithValidate/double_slash`, `internal/research/schema/review_round2_test.go::TestReportSchema_LocationAgreesWithValidate/dot_segment`, `internal/research/schema/review_round2_test.go::TestReportSchema_LocationAgreesWithValidate/parent_segment`
- `f-74f76b520719` (epoch 5): Non-clean relative locations pass validation but always fail verification - `internal/research/report/review_round2_test.go::TestValidate_NonCleanRelativeLocationIsRejected/double_slash`, `internal/research/report/review_round2_test.go::TestValidate_NonCleanRelativeLocationIsRejected/dot_segment`, `internal/research/report/review_round2_test.go::TestValidate_NonCleanRelativeLocationIsRejected/parent_segment`
