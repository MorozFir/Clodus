package tools

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/MorozFir/clodus/internal/mcp"
)

// EN: Names and schemas of the report tools.
// RU: Имена и схемы инструментов отчетов.
const (
	validateReportToolName = "research_validate_report"
	saveReportToolName     = "research_save_report"

	validateReportInputSchema = `{"type":"object","additionalProperties":false,"required":["report"],"properties":{` +
		`"report":{"type":"object","description":"The research report as a JSON object; its structure is checked by the tool."},` +
		`"verify":{"type":"boolean","description":"Check citations against the session fetch log and the working directory."},` +
		`"fix":{"type":"boolean","description":"Remove failed citations and mark findings left without citations as unverified; implies verify."},` +
		`"session_id":{"type":"string","minLength":1,"description":"Fetch log session; defaults to the session of this connection."}}}`
	validateReportOutputSchema = `{"type":"object","additionalProperties":false,"required":["valid","violations","failures"],"properties":{` +
		`"valid":{"type":"boolean"},` +
		`"violations":{"type":"array","items":{"type":"object","additionalProperties":false,"required":["path","message"],` +
		`"properties":{"path":{"type":"string"},"message":{"type":"string"}}}},` +
		`"failures":{"type":"array","items":{"type":"object","additionalProperties":false,"required":["finding","citation","reason"],` +
		`"properties":{"finding":{"type":"integer","minimum":0},"citation":{"type":"integer","minimum":0},` +
		`"reason":{"type":"string","enum":["not-fetched","quote-not-found","quote-not-found-truncated","file-not-found","invalid-location"]}}}},` +
		`"report":{"type":"object"}}}`

	saveReportInputSchema = `{"type":"object","additionalProperties":false,"required":["report"],"properties":{` +
		`"report":{"type":"object","description":"The research report as a JSON object; it is validated before it is saved."},` +
		`"slug":{"type":"string","pattern":"^[a-z0-9][a-z0-9-]*$","description":"File name without extension; derived from the question when omitted."},` +
		`"overwrite":{"type":"boolean","description":"Replace an existing file instead of adding a numeric suffix."}}}`
	saveReportOutputSchema = `{"type":"object","additionalProperties":false,"required":["path","slug"],"properties":{` +
		`"path":{"type":"string","description":"Path of the saved file relative to the working directory."},"slug":{"type":"string"}}}`
)

// EN: validateReportTool builds the read-only report validation tool.
// RU: validateReportTool строит инструмент проверки отчета, не изменяющий данные.
func validateReportTool(get serviceGetter) mcp.Tool {
	return mcp.Tool{
		Name:        validateReportToolName,
		Description: "Validate a research report against its schema and optionally verify its citations against the session fetch log and the working directory.",
		Input:       json.RawMessage(validateReportInputSchema),
		Output:      json.RawMessage(validateReportOutputSchema),
		Handler: func(ctx context.Context, args json.RawMessage) (any, error) {
			svc, err := get()
			if err != nil {
				return nil, err
			}
			var in ValidateReportInput
			if err := json.Unmarshal(args, &in); err != nil {
				return nil, fmt.Errorf("decode validate report arguments: %w", err)
			}
			return svc.ValidateReport(ctx, in)
		},
	}
}

// EN: saveReportTool builds the write tool that saves a validated report under memory-bank/research.
// RU: saveReportTool строит инструмент записи, сохраняющий проверенный отчет в memory-bank/research.
func saveReportTool(get serviceGetter) mcp.Tool {
	return mcp.Tool{
		Name:        saveReportToolName,
		Description: "Validate a research report and save it as Markdown under memory-bank/research of the working directory.",
		Input:       json.RawMessage(saveReportInputSchema),
		Output:      json.RawMessage(saveReportOutputSchema),
		Write:       true,
		Handler: func(ctx context.Context, args json.RawMessage) (any, error) {
			svc, err := get()
			if err != nil {
				return nil, err
			}
			var in SaveReportInput
			if err := json.Unmarshal(args, &in); err != nil {
				return nil, fmt.Errorf("decode save report arguments: %w", err)
			}
			return svc.SaveReport(ctx, in)
		},
	}
}

// EN: NewReportTools builds the report tools; they are not part of NewTools yet, the implementation wires them in.
// RU: NewReportTools строит инструменты отчетов; в NewTools они пока не входят, их подключит реализация.
func NewReportTools(svc *Service) []mcp.Tool {
	get := fixedService(svc)
	return []mcp.Tool{validateReportTool(get), saveReportTool(get)}
}
