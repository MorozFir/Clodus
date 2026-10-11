// EN: Package schema embeds the JSON Schema of the research report.
// RU: Пакет schema встраивает JSON Schema отчета об исследовании.
package schema

import _ "embed"

// EN: ReportSchema is the JSON Schema (2020-12) of the research report.
// RU: ReportSchema - JSON Schema (2020-12) отчета об исследовании.
//
//go:embed report.schema.json
var ReportSchema []byte
