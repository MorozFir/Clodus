package report

import (
	"context"
	"io/fs"
)

// EN: Reason is the code of a citation failure.
// RU: Reason - код причины отказа цитаты.
type Reason string

// EN: Failure reasons.
// RU: Причины отказа.
const (
	ReasonNotFetched             Reason = "not-fetched"
	ReasonQuoteNotFound          Reason = "quote-not-found"
	ReasonQuoteNotFoundTruncated Reason = "quote-not-found-truncated"
	ReasonFileNotFound           Reason = "file-not-found"
	ReasonInvalidLocation        Reason = "invalid-location"
)

// EN: CitationFailure names a failed citation by the indexes of its finding and of the citation in the input report.
// RU: CitationFailure называет отказавшую цитату индексами находки и цитаты во входном отчете.
type CitationFailure struct {
	Finding  int    `json:"finding"`
	Citation int    `json:"citation"`
	Reason   Reason `json:"reason"`
}

// EN: VerifyOptions select the sources of verification and the fix mode.
// RU: VerifyOptions выбирают источники проверки и режим исправления.
type VerifyOptions struct {
	Source Source
	Files  fs.FS
	Fix    bool
}

// EN: VerifyResult holds the report after verification and the failed citations.
// RU: VerifyResult содержит отчет после проверки и отказавшие цитаты.
type VerifyResult struct {
	Report   Report
	Failures []CitationFailure
}

// EN: Verify checks every citation of the report.
// RU: Verify проверяет каждую цитату отчета.
func Verify(_ context.Context, _ Report, _ VerifyOptions) (VerifyResult, error) {
	return VerifyResult{}, ErrNotImplemented
}
