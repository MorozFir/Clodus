package tools_test

import (
	"os"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/tools"
)

// EN: TestReportTools_ValidateAcceptsSavedMarkdownWithCRLF checks that a saved report whose line endings were converted
// EN: to CRLF passes the validate service.
// RU: TestReportTools_ValidateAcceptsSavedMarkdownWithCRLF проверяет, что сохраненный отчет с окончаниями строк,
// RU: преобразованными в CRLF, проходит сервис validate.
func TestReportTools_ValidateAcceptsSavedMarkdownWithCRLF(t *testing.T) {
	e := newReportEnv(t)
	saved := structured(t, e.save(t, doc{"report": reportDoc(), "slug": "crlf"}))
	path, _ := saved["path"].(string)
	require.NotEmpty(t, path)
	data, err := os.ReadFile(path) //nolint:gosec // G304: the path is inside a test directory.
	require.NoError(t, err)
	converted := []byte(strings.ReplaceAll(string(data), "\n", "\r\n"))

	out, err := e.h.svc.ValidateReport(bgCtx(t), tools.ValidateReportInput{Report: converted})

	require.NoError(t, err)
	assert.True(t, out.Valid)
	assert.Empty(t, out.Violations)
}
