package schema_test

import (
	"encoding/json"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/report"
	"github.com/MorozFir/clodus/internal/research/schema"
)

// EN: TestReportSchema_LocationAgreesWithValidate checks that the schema rejects the location forms that Validate
// EN: rejects, and that both give the same verdict on them.
// RU: TestReportSchema_LocationAgreesWithValidate проверяет, что схема отклоняет формы расположения, которые отклоняет
// RU: Validate, и что оба дают один и тот же вердикт.
func TestReportSchema_LocationAgreesWithValidate(t *testing.T) {
	tests := []struct {
		name     string
		location string
	}{
		{name: "dot slash prefix", location: "./x:1"},
		{name: "double slash", location: "a//b:1"},
		{name: "dot segment", location: "a/./b:1"},
		{name: "parent segment", location: "a/../b:1"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			d := validReport()
			findings, _ := d["findings"].([]any)
			finding, _ := findings[0].(doc)
			citations, _ := finding["citations"].([]any)
			citation, _ := citations[1].(doc)
			citation["location"] = tt.location
			data, err := json.Marshal(d)
			require.NoError(t, err)
			resolved, err := schema.Compiled()
			require.NoError(t, err)

			serr := resolved.Validate(instance(t, d))
			_, verr := report.Validate(data)

			assert.Error(t, verr, "Validate rejects the location")
			assert.Error(t, serr, "the schema rejects what Validate rejects")
		})
	}
}
