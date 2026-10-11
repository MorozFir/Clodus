// EN: Package schema holds the JSON Schema of the research report.
// RU: Пакет schema содержит JSON Schema отчета об исследовании.
package schema

import _ "embed" // EN: embed carries report.schema.json. RU: embed подключает report.schema.json.

// EN: ReportSchema is the JSON Schema (2020-12) of the research report; it is the content of report.schema.json
// EN: in this directory.
// RU: ReportSchema - JSON Schema (2020-12) отчета об исследовании; это содержимое report.schema.json в этом
// RU: каталоге.
//
//go:embed report.schema.json
var ReportSchema []byte
