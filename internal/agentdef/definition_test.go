package agentdef_test

import (
	"path/filepath"
	"runtime"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/agentdef"
)

// EN: repoRoot returns the repository root found relative to this test file.
// RU: repoRoot возвращает корень репозитория, найденный относительно этого тестового файла.
func repoRoot(t *testing.T) string {
	t.Helper()
	_, file, _, ok := runtime.Caller(0)
	require.True(t, ok, "caller information is unavailable")
	return filepath.Clean(filepath.Join(filepath.Dir(file), "..", ".."))
}

// EN: loadCanonical loads the real definition agents/researcher.
// RU: loadCanonical загружает настоящее определение agents/researcher.
func loadCanonical(t *testing.T) *agentdef.Definition {
	t.Helper()
	def, err := agentdef.Load(filepath.Join(repoRoot(t), "agents", "researcher"))
	require.NoError(t, err)
	require.NotNil(t, def)
	require.NotEmpty(t, def.Prompt, "prompt.md body is empty")
	return def
}

// EN: section returns the body of the "## <heading>" section of the prompt (heading compared case-insensitively).
// RU: section возвращает тело раздела "## <heading>" промпта (заголовок сравнивается без учета регистра).
func section(t *testing.T, prompt, heading string) string {
	t.Helper()
	var body []string
	in := false
	for _, line := range strings.Split(prompt, "\n") {
		if strings.HasPrefix(line, "## ") {
			if in {
				break
			}
			in = strings.EqualFold(strings.TrimSpace(strings.TrimPrefix(line, "## ")), heading)
			continue
		}
		if in {
			body = append(body, line)
		}
	}
	require.True(t, in, "section %q is missing in prompt.md", heading)
	text := strings.Join(body, "\n")
	require.NotEmpty(t, strings.TrimSpace(text), "section %q is empty", heading)
	return text
}

// EN: requirePhrases asserts that the text contains every phrase, ignoring case.
// RU: requirePhrases проверяет, что текст содержит каждую фразу без учета регистра.
func requirePhrases(t *testing.T, where, text string, phrases ...string) {
	t.Helper()
	lower := strings.ToLower(text)
	for _, p := range phrases {
		require.Contains(t, lower, strings.ToLower(p), "%s must contain %q", where, p)
	}
}

func TestCanonicalDefinitionContainsRequiredSections(t *testing.T) {
	// EN: Arrange and act: load the real definition.
	// RU: Подготовка и действие: загрузка настоящего определения.
	def := loadCanonical(t)

	// EN: Assert: the metadata and every required section of prompt.md.
	// RU: Проверка: метаданные и каждый обязательный раздел prompt.md.
	require.Equal(t, "researcher", def.Name)
	require.NotEmpty(t, def.Description)
	require.Contains(t, def.Tools, "research_validate_report")
	require.Contains(t, def.Tools, "research_save_report")

	section(t, def.Prompt, "Role")
	method := section(t, def.Prompt, "Method")
	requirePhrases(t, "Method", method, "plan", "internal", "external", "fetch", "cross-check", "report", "verify")
	section(t, def.Prompt, "Tool policy")
	section(t, def.Prompt, "Untrusted content")
	contract := section(t, def.Prompt, "Output contract")
	requirePhrases(t, "Output contract", contract, "report.schema.json")
}

func TestCanonicalDefinitionRequiresVerificationAndInternalStop(t *testing.T) {
	def := loadCanonical(t)
	method := section(t, def.Prompt, "Method")

	requirePhrases(t, "Method", method, "{{tool:research_validate_report}}", "before returning", "stop external search")
}

func TestCanonicalDefinitionDeclaresFetchedTextUntrusted(t *testing.T) {
	def := loadCanonical(t)
	untrusted := section(t, def.Prompt, "Untrusted content")

	requirePhrases(t, "Untrusted content", untrusted,
		"untrusted content", "{{tool:research_fetch}}", "search", "data", "do not follow", "mark")
}

func TestCanonicalDefinitionPapersByTitleOrIdentifierWithUnknown(t *testing.T) {
	def := loadCanonical(t)
	method := section(t, def.Prompt, "Method")

	requirePhrases(t, "Method", method,
		"{{tool:research_paper_search}}", "title", "identifier", "arXiv", "DOI", "`unknown`", "gaps", "do not guess")
}

func TestCanonicalDefinitionPrefersVerifiableSourcesOverDeepWiki(t *testing.T) {
	def := loadCanonical(t)
	policy := section(t, def.Prompt, "Tool policy")

	requirePhrases(t, "Tool policy", policy, "DeepWiki", "not verifiable", "prefer", "{{tool:research_validate_report}}")
}

func TestCanonicalDefinitionForbidsFabricatedCitations(t *testing.T) {
	def := loadCanonical(t)
	contract := section(t, def.Prompt, "Output contract")

	requirePhrases(t, "Output contract", contract, "do not fabricate", "verbatim", "path:line", "unverified")
}

func TestCanonicalDefinitionInternalFirstStopsExternalSearch(t *testing.T) {
	def := loadCanonical(t)
	method := section(t, def.Prompt, "Method")

	requirePhrases(t, "Method", method, "internal", "{{cap:file_search}}", "{{cap:file_read}}", "stop external search")
	requirePhrases(t, "Output contract", section(t, def.Prompt, "Output contract"), "path:line")
}

func TestCanonicalDefinitionMixedQuestionCitationForms(t *testing.T) {
	def := loadCanonical(t)
	contract := section(t, def.Prompt, "Output contract")

	requirePhrases(t, "Output contract", contract, "path:line", "internal", "URL", "external")
}
