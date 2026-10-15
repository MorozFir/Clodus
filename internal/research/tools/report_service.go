package tools

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/MorozFir/clodus/internal/audit"
	"github.com/MorozFir/clodus/internal/mcp"
	"github.com/MorozFir/clodus/internal/research/report"
)

const (
	// EN: reportDirName and reportDirChild are the location of saved reports under the working directory.
	// RU: reportDirName и reportDirChild - расположение сохраненных отчетов в рабочем каталоге.
	reportDirName  = "memory-bank"
	reportDirChild = "research"
	// EN: reportFileExt is the extension of saved report files.
	// RU: reportFileExt - расширение файлов сохраненных отчетов.
	reportFileExt = ".md"
)

// EN: ErrNotImplemented marks behavior that is not supported.
// RU: ErrNotImplemented помечает неподдерживаемое поведение.
var ErrNotImplemented = errors.New("not implemented")

// EN: ValidateReportInput is the input of the validate tool: the report as raw JSON and the verification switches.
// RU: ValidateReportInput - вход инструмента проверки: отчет в виде сырого JSON и переключатели проверки цитат.
type ValidateReportInput struct {
	Report    json.RawMessage `json:"report"`
	Verify    bool            `json:"verify,omitempty"`
	Fix       bool            `json:"fix,omitempty"`
	SessionID string          `json:"session_id,omitempty"`
}

// EN: ValidateReportOutput is the output of the validate tool. Report is set when the report passed validation: the
// EN: report as given, or, with fix, the repaired one.
// RU: ValidateReportOutput - вывод инструмента проверки. Report задан, когда отчет прошел проверку: отчет как он был
// RU: передан или, при fix, исправленный.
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

// EN: ValidateReport validates a report, optionally verifies its citations, and writes one audit event. An invalid
// EN: report is a normal result with Valid false; the audit event carries a hash of the arguments, never the report.
// RU: ValidateReport проверяет отчет, при необходимости проверяет его цитаты и пишет одно событие аудита. Недопустимый
// RU: отчет - обычный результат с Valid false; событие аудита содержит хеш аргументов, но не сам отчет.
func (s *Service) ValidateReport(ctx context.Context, in ValidateReportInput) (ValidateReportOutput, error) {
	out, err := s.validateReport(ctx, in)
	hash := audit.HashArgs([]byte(fmt.Sprintf("%s\x00%s\x00%t\x00%t\x00%q", validateReportToolName, in.Report, in.Verify, in.Fix, in.SessionID)))
	if err = s.finish(ctx, validateReportToolName, hash, err); err != nil {
		return ValidateReportOutput{}, err
	}
	return out, nil
}

// EN: validateReport checks the report and, on request, its citations against the session fetch log and the working directory.
// RU: validateReport проверяет отчет и по запросу его цитаты по журналу загрузок сессии и рабочему каталогу.
func (s *Service) validateReport(ctx context.Context, in ValidateReportInput) (ValidateReportOutput, error) {
	out := ValidateReportOutput{Violations: []report.Violation{}, Failures: []report.CitationFailure{}}
	rep, err := parseReport(in.Report)
	var verr *report.ValidationError
	if errors.As(err, &verr) {
		out.Violations = verr.Violations
		return out, nil
	}
	if errors.Is(err, report.ErrMarkdown) {
		out.Violations = []report.Violation{{Path: "report", Message: err.Error()}}
		return out, nil
	}
	if err != nil {
		return ValidateReportOutput{}, fmt.Errorf("validate report: %w", err)
	}
	out.Valid, out.Report = true, &rep
	if !in.Verify && !in.Fix {
		return out, nil
	}
	res, err := s.verifyCitations(ctx, rep, in)
	if err != nil {
		return ValidateReportOutput{}, err
	}
	out.Failures, out.Report = res.Failures, &res.Report
	out.Valid = len(res.Failures) == 0 || in.Fix
	return out, nil
}

// EN: parseReport reads a report given as JSON or as the saved Markdown form: a document that starts with a frontmatter
// EN: fence or a heading is read as Markdown, every other input as JSON.
// RU: parseReport читает отчет в виде JSON или сохраненной Markdown-формы: документ, начинающийся с ограды frontmatter
// RU: или заголовка, читается как Markdown, любой другой ввод - как JSON.
func parseReport(data []byte) (report.Report, error) {
	trimmed := bytes.TrimLeft(data, " \t\r\n")
	if bytes.HasPrefix(trimmed, []byte("---")) || bytes.HasPrefix(trimmed, []byte("#")) {
		rep, err := report.Parse(string(trimmed))
		if err != nil {
			return report.Report{}, fmt.Errorf("parse saved report: %w", err)
		}
		return rep, nil
	}
	rep, err := report.Validate(data)
	if err != nil {
		return report.Report{}, fmt.Errorf("validate report: %w", err)
	}
	return rep, nil
}

// EN: verifyCitations verifies the citations of a valid report. External citations are looked up in the fetch log of the
// EN: requested session (the session of this connection by default); internal ones are read through a root bound to the
// EN: working directory, which also refuses links that lead out of it.
// RU: verifyCitations проверяет цитаты допустимого отчета. Внешние цитаты ищутся в журнале загрузок запрошенной сессии
// RU: (по умолчанию сессии этого соединения); внутренние читаются через корень, привязанный к рабочему каталогу, который
// RU: к тому же не пускает по ссылкам за его пределы.
func (s *Service) verifyCitations(ctx context.Context, rep report.Report, in ValidateReportInput) (report.VerifyResult, error) {
	session := in.SessionID
	if session == "" {
		session = s.sessionID
	}
	workDir, err := os.Getwd()
	if err != nil {
		return report.VerifyResult{}, fmt.Errorf("working directory: %w", err)
	}
	root, err := os.OpenRoot(workDir)
	if err != nil {
		return report.VerifyResult{}, fmt.Errorf("open working directory: %w", err)
	}
	defer func() { _ = root.Close() }()
	res, err := report.Verify(ctx, rep, report.VerifyOptions{
		Source:  report.NewFetchLogSource(s.log, session),
		Files:   root.FS(),
		WorkDir: workDir,
		Fix:     in.Fix,
	})
	if err != nil {
		return report.VerifyResult{}, fmt.Errorf("verify citations: %w", err)
	}
	return res, nil
}

// EN: SaveReport validates a report and saves it under memory-bank/research of the working directory, then writes one
// EN: audit event without the report.
// RU: SaveReport проверяет отчет и сохраняет его в memory-bank/research рабочего каталога, затем пишет одно событие
// RU: аудита без отчета.
func (s *Service) SaveReport(ctx context.Context, in SaveReportInput) (SaveReportOutput, error) {
	out, err := s.saveReport(ctx, in)
	hash := audit.HashArgs([]byte(fmt.Sprintf("%s\x00%s\x00%q\x00%t", saveReportToolName, in.Report, in.Slug, in.Overwrite)))
	if err = s.finish(ctx, saveReportToolName, hash, err); err != nil {
		return SaveReportOutput{}, err
	}
	return out, nil
}

// EN: saveReport validates, saves and reports where the file went. Problems with the report or the slug are client-facing;
// EN: file system failures stay internal, so local paths are not revealed to the client.
// RU: saveReport проверяет, сохраняет и сообщает, куда попал файл. Проблемы отчета или slug видны клиенту; сбои файловой
// RU: системы остаются внутренними, чтобы не раскрывать клиенту локальные пути.
func (s *Service) saveReport(ctx context.Context, in SaveReportInput) (SaveReportOutput, error) {
	rep, err := report.Validate(in.Report)
	var verr *report.ValidationError
	if errors.As(err, &verr) {
		return SaveReportOutput{}, mcp.NewToolError(verr.Error())
	}
	if err != nil {
		return SaveReportOutput{}, fmt.Errorf("validate report: %w", err)
	}
	cwd, err := os.Getwd()
	if err != nil {
		return SaveReportOutput{}, fmt.Errorf("working directory: %w", err)
	}
	path, err := report.Save(ctx, rep, report.SaveOptions{
		Root:      cwd,
		Dir:       filepath.Join(cwd, reportDirName, reportDirChild),
		Slug:      in.Slug,
		Overwrite: in.Overwrite,
	})
	if errors.Is(err, report.ErrInvalidSlug) {
		return SaveReportOutput{}, mcp.NewToolError(err.Error())
	}
	if err != nil {
		return SaveReportOutput{}, fmt.Errorf("save report: %w", err)
	}
	rel, err := filepath.Rel(cwd, path)
	if err != nil {
		return SaveReportOutput{}, fmt.Errorf("relative report path: %w", err)
	}
	return SaveReportOutput{Path: filepath.ToSlash(rel), Slug: strings.TrimSuffix(filepath.Base(path), reportFileExt)}, nil
}
