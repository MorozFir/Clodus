package tools

import (
	"context"
	"encoding/json"
	"errors"

	"github.com/MorozFir/clodus/internal/research/report"
)

// EN: ErrNotImplemented marks behavior that is not implemented yet.
// RU: ErrNotImplemented помечает поведение, которое еще не реализовано.
var ErrNotImplemented = errors.New("not implemented")

// EN: ValidateReportInput is the input of the validate tool: the report as raw JSON and the verification switches.
// RU: ValidateReportInput - вход инструмента проверки: отчет в виде сырого JSON и переключатели проверки цитат.
type ValidateReportInput struct {
	Report    json.RawMessage `json:"report"`
	Verify    bool            `json:"verify,omitempty"`
	Fix       bool            `json:"fix,omitempty"`
	SessionID string          `json:"session_id,omitempty"`
}

// EN: ValidateReportOutput is the output of the validate tool.
// RU: ValidateReportOutput - вывод инструмента проверки.
type ValidateReportOutput struct {
	Valid      bool                     `json:"valid"`
	Violations []report.Violation       `json:"violations"`
	Failures   []report.CitationFailure `json:"failures"`
	Report     *report.Report           `json:"report,omitempty"`
}

// EN: SaveReportInput is the input of the save tool.
// RU: SaveReportInput - вход инструмента сохранения.
type SaveReportInput struct {
	Report    json.RawMessage `json:"report"`
	Slug      string          `json:"slug,omitempty"`
	Overwrite bool            `json:"overwrite,omitempty"`
}

// EN: SaveReportOutput is the output of the save tool: the path relative to the working directory and the final slug.
// RU: SaveReportOutput - вывод инструмента сохранения: путь относительно рабочего каталога и итоговый slug.
type SaveReportOutput struct {
	Path string `json:"path"`
	Slug string `json:"slug"`
}

// EN: ValidateReport validates a report, optionally verifies its citations, and writes one audit event.
// RU: ValidateReport проверяет отчет, при необходимости проверяет его цитаты и пишет одно событие аудита.
func (s *Service) ValidateReport(_ context.Context, _ ValidateReportInput) (ValidateReportOutput, error) {
	return ValidateReportOutput{}, ErrNotImplemented
}

// EN: SaveReport validates a report and saves it under memory-bank/research of the working directory.
// RU: SaveReport проверяет отчет и сохраняет его в memory-bank/research рабочего каталога.
func (s *Service) SaveReport(_ context.Context, _ SaveReportInput) (SaveReportOutput, error) {
	return SaveReportOutput{}, ErrNotImplemented
}
