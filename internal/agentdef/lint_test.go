package agentdef_test

import (
	"fmt"
	"math/rand"
	"sort"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/agentdef"
	"github.com/MorozFir/clodus/internal/research/tools"
)

// EN: researchCatalog is the explicit catalog of the research tool set.
// RU: researchCatalog - явный каталог набора инструментов исследований.
var researchCatalog = agentdef.Catalog{
	"research_web_search", "research_docs_search", "research_code_search", "research_paper_search",
	"research_fetch", "research_validate_report", "research_save_report",
}

// EN: validDef returns a definition that passes the lint.
// RU: validDef возвращает определение, проходящее проверку.
func validDef() *agentdef.Definition {
	return &agentdef.Definition{
		Name:        "demo",
		Description: "Demo agent.",
		Clients:     []agentdef.Client{agentdef.ClientClaude, agentdef.ClientCodex},
		Tools:       []string{"research_fetch", "research_validate_report"},
		Capabilities: map[agentdef.Client]map[string]string{
			agentdef.ClientClaude: {"file_read": "Read", "file_search": "Grep", "file_list": "Glob", "write_file": "Write"},
			agentdef.ClientCodex:  {"file_read": "sed -n", "file_search": "rg", "file_list": "ls", "write_file": "apply_patch"},
		},
		Prompt: "## Method\n\nSearch with {{cap:file_search}}, fetch with {{tool:research_fetch}}.\n",
	}
}

// EN: requireRejected asserts a real lint rejection that names the offending item.
// RU: requireRejected проверяет настоящий отказ проверки, называющий проблемный элемент.
func requireRejected(t *testing.T, err error, named string) {
	t.Helper()
	require.Error(t, err)
	require.NotErrorIs(t, err, agentdef.ErrNotImplemented, "the behavior is not implemented yet")
	require.Contains(t, err.Error(), named)
}

func TestLintRejectsUnknownTool(t *testing.T) {
	cases := []struct {
		name   string
		mutate func(d *agentdef.Definition)
		named  string
	}{
		{"unknown tool in tools list", func(d *agentdef.Definition) { d.Tools = append(d.Tools, "research_telepathy") }, "research_telepathy"},
		{"unknown tool placeholder", func(d *agentdef.Definition) { d.Prompt += "Use {{tool:research_mindread}}.\n" }, "research_mindread"},
		{"unknown placeholder kind", func(d *agentdef.Definition) { d.Prompt += "Use {{shell:ls}}.\n" }, "shell"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			def := validDef()
			tc.mutate(def)

			err := agentdef.Lint(def, researchCatalog)

			requireRejected(t, err, tc.named)
		})
	}
}

func TestLintAcceptsKnownToolsAndCapabilities(t *testing.T) {
	def := validDef()
	def.Prompt += "Verify with {{tool:research_validate_report}}, read with {{cap:file_read}}, list with {{cap:file_list}}, " +
		"save with {{cap:write_file}}, papers with {{tool:research_paper_search}}.\n"

	require.NoError(t, agentdef.Lint(def, researchCatalog))
}

func TestLintRejectsUndeclaredCapability(t *testing.T) {
	cases := []struct {
		name   string
		mutate func(d *agentdef.Definition)
		named  string
	}{
		{"capability unknown to every client", func(d *agentdef.Definition) { d.Prompt += "{{cap:teleport}}\n" }, "teleport"},
		{"capability missing for one client", func(d *agentdef.Definition) {
			delete(d.Capabilities[agentdef.ClientCodex], "file_list")
			d.Prompt += "{{cap:file_list}}\n"
		}, "file_list"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			def := validDef()
			tc.mutate(def)

			err := agentdef.Lint(def, researchCatalog)

			requireRejected(t, err, tc.named)
		})
	}
}

func TestCanonicalDefinitionLintsClean(t *testing.T) {
	def := loadCanonical(t)

	require.NoError(t, agentdef.Lint(def, agentdef.DefaultCatalog()))
}

func TestCatalogMatchesRegisteredResearchTools(t *testing.T) {
	registered := tools.NewTools(nil)
	want := make([]string, 0, len(registered))
	for _, tl := range registered {
		want = append(want, tl.Name)
	}
	sort.Strings(want)
	got := append([]string(nil), agentdef.DefaultCatalog()...)
	sort.Strings(got)

	assert.Equal(t, want, got)
	assert.NotEmpty(t, got)
}

// EN: Property: for any placeholder name outside the catalog and the capability map, Lint names it in the error.
// RU: Свойство: для любого имени плейсхолдера вне каталога и карты возможностей Lint называет его в ошибке.
func TestLintNamesAnyUnknownPlaceholder(t *testing.T) {
	rng := rand.New(rand.NewSource(7))
	letters := []rune("abcdefghijklmnopqrstuvwxyz")
	for i := 0; i < 60; i++ {
		n := 3 + rng.Intn(10)
		b := make([]rune, n)
		for j := range b {
			b[j] = letters[rng.Intn(len(letters))]
		}
		name := "zz" + string(b)
		for _, kind := range []string{"tool", "cap"} {
			t.Run(fmt.Sprintf("%s/%s", kind, name), func(t *testing.T) {
				def := validDef()
				def.Prompt += fmt.Sprintf("{{%s:%s}}\n", kind, name)

				err := agentdef.Lint(def, researchCatalog)

				requireRejected(t, err, name)
			})
		}
	}
}
