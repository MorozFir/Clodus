// EN: Package schema holds the JSON Schema of the research report.
// RU: Пакет schema содержит JSON Schema отчета об исследовании.
package schema

import (
	_ "embed" // EN: embed carries report.schema.json. RU: embed подключает report.schema.json.
	"encoding/json"
	"fmt"
	"sync"

	"github.com/google/jsonschema-go/jsonschema"
)

// EN: ReportSchema is the JSON Schema (2020-12) of the research report; it is the content of report.schema.json
// EN: in this directory.
// RU: ReportSchema - JSON Schema (2020-12) отчета об исследовании; это содержимое report.schema.json в этом
// RU: каталоге.
//
//go:embed report.schema.json
var ReportSchema []byte

// EN: Compiled returns the report schema compiled for validation; the compilation runs once.
// RU: Compiled возвращает схему отчета, скомпилированную для проверки; компиляция выполняется один раз.
var Compiled = sync.OnceValues(func() (*jsonschema.Resolved, error) {
	var s jsonschema.Schema
	if err := json.Unmarshal(ReportSchema, &s); err != nil {
		return nil, fmt.Errorf("decode report schema: %w", err)
	}
	resolved, err := s.Resolve(nil)
	if err != nil {
		return nil, fmt.Errorf("resolve report schema: %w", err)
	}
	return resolved, nil
})
