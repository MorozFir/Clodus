package tools_test

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/tools"
)

// EN: requireNoEscape asserts that a directory outside the workspace received no entries.
// RU: requireNoEscape проверяет, что каталог вне рабочей области не получил записей.
func requireNoEscape(t *testing.T, outside string) {
	t.Helper()
	entries, err := os.ReadDir(outside)
	require.NoError(t, err)
	assert.Empty(t, entries, "nothing is written outside the workspace")
}

// EN: citationLocation sets the location of the internal citation of reportDoc.
// RU: citationLocation задает расположение внутренней цитаты reportDoc.
func citationLocation(d doc, location string) doc {
	citation, _ := d["findings"].([]any)[1].(doc)["citations"].([]any)[0].(doc)
	citation["location"] = location
	return d
}

// EN: TestReportTools_ValidateKeepsAcceptedLocationsVerifiable checks that a location form that validation accepts is
// EN: not reported as an invalid location by verification.
// RU: TestReportTools_ValidateKeepsAcceptedLocationsVerifiable проверяет, что форма расположения, принятая проверкой
// RU: отчета, не объявляется недопустимым расположением при проверке цитат.
func TestReportTools_ValidateKeepsAcceptedLocationsVerifiable(t *testing.T) {
	for _, tt := range []struct {
		name     string
		location func(work string) string
	}{
		{name: "dot slash prefix", location: func(string) string { return "./" + reportFileName + ":2" }},
		{name: "absolute path inside the working directory", location: func(work string) string {
			return filepath.Join(work, filepath.FromSlash(reportFileName)) + ":2"
		}},
	} {
		t.Run(tt.name, func(t *testing.T) {
			e := newReportEnv(t)

			out := structured(t, e.validate(t, doc{"report": citationLocation(reportDoc(), tt.location(e.work)), "verify": true}))

			if out["valid"] == false && len(asList(t, out, "violations")) > 0 {
				return
			}
			assert.Empty(t, asList(t, out, "failures"), "validation accepted the location, verification must read the file")
			assert.Equal(t, true, out["valid"])
		})
	}
}

// EN: TestReportTools_SaveRefusesToWriteThroughSymlinks checks that a symlink in the report path never redirects the
// EN: write outside the working directory.
// RU: TestReportTools_SaveRefusesToWriteThroughSymlinks проверяет, что символическая ссылка в пути отчета не
// RU: перенаправляет запись за пределы рабочего каталога.
func TestReportTools_SaveRefusesToWriteThroughSymlinks(t *testing.T) {
	t.Run("symlinked research directory", func(t *testing.T) {
		e := newReportEnv(t)
		outside := t.TempDir()
		require.NoError(t, os.MkdirAll(filepath.Join(e.work, "memory-bank"), 0o750))
		require.NoError(t, os.Symlink(outside, filepath.Join(e.work, "memory-bank", "research")))

		res := e.save(t, doc{"report": reportDoc(), "slug": "review", "overwrite": true})

		assert.True(t, res.IsError)
		requireNoEscape(t, outside)
	})
	t.Run("symlinked memory-bank directory", func(t *testing.T) {
		e := newReportEnv(t)
		outside := t.TempDir()
		require.NoError(t, os.Symlink(outside, filepath.Join(e.work, "memory-bank")))

		res := e.save(t, doc{"report": reportDoc(), "slug": "review"})

		assert.True(t, res.IsError)
		requireNoEscape(t, outside)
	})
	t.Run("symlinked target file", func(t *testing.T) {
		e := newReportEnv(t)
		outside := t.TempDir()
		target := filepath.Join(outside, "target.md")
		require.NoError(t, os.WriteFile(target, []byte("original"), 0o600))
		dir := filepath.Join(e.work, "memory-bank", "research")
		require.NoError(t, os.MkdirAll(dir, 0o750))
		require.NoError(t, os.Symlink(target, filepath.Join(dir, "review.md")))

		e.save(t, doc{"report": reportDoc(), "slug": "review", "overwrite": true})

		content, err := os.ReadFile(target) //nolint:gosec // G304: the path is inside a test directory.
		require.NoError(t, err)
		assert.Equal(t, "original", string(content), "the file behind the link is untouched")
	})
}

// EN: TestReportTools_SaveTooLongSlugIsClientError checks that a slug beyond the file-name limit is reported to the
// EN: client like any other invalid slug, not as an internal failure.
// RU: TestReportTools_SaveTooLongSlugIsClientError проверяет, что slug длиннее предела имени файла сообщается клиенту
// RU: как любой другой недопустимый slug, а не как внутренний сбой.
func TestReportTools_SaveTooLongSlugIsClientError(t *testing.T) {
	e := newReportEnv(t)

	res := e.save(t, doc{"report": reportDoc(), "slug": strings.Repeat("a", 300)})

	require.True(t, res.IsError)
	text := resultText(t, res)
	assert.NotContains(t, text, "internal error")
	assert.Contains(t, text, "slug")
}

// EN: TestReportTools_ValidateAcceptsSavedMarkdown checks that a saved Markdown report passes the validate entry points.
// RU: TestReportTools_ValidateAcceptsSavedMarkdown проверяет, что сохраненный Markdown-отчет проходит через точки входа
// RU: validate.
func TestReportTools_ValidateAcceptsSavedMarkdown(t *testing.T) {
	e := newReportEnv(t)
	saved := structured(t, e.save(t, doc{"report": reportDoc(), "slug": "saved"}))
	path, _ := saved["path"].(string)
	require.NotEmpty(t, path)

	t.Run("service", func(t *testing.T) {
		data, err := os.ReadFile(path) //nolint:gosec // G304: the path is inside a test directory.
		require.NoError(t, err)

		out, err := e.h.svc.ValidateReport(bgCtx(t), tools.ValidateReportInput{Report: data})

		require.NoError(t, err)
		assert.True(t, out.Valid)
		assert.Empty(t, out.Violations)
	})
	t.Run("command", func(t *testing.T) {
		stdout, _, err := runReportCLI(t, e.h, "", "validate", path)

		require.NoError(t, err)
		assert.True(t, strings.HasPrefix(stdout, "valid"), "stdout: %s", stdout)
	})
}
