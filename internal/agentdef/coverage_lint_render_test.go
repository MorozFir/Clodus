package agentdef_test

import (
	"testing"

	"github.com/stretchr/testify/require"
	"gopkg.in/yaml.v3"

	"github.com/MorozFir/clodus/internal/agentdef"
)

func TestLintRejectsMalformedDeclarations(t *testing.T) {
	cases := []struct {
		name   string
		mutate func(d *agentdef.Definition)
		named  string
	}{
		{"unknown client in clients", func(d *agentdef.Definition) { d.Clients = append(d.Clients, "gemini") }, "gemini"},
		{"unknown client in capabilities", func(d *agentdef.Definition) {
			d.Capabilities["gemini"] = map[string]string{"file_read": "cat"}
		}, "gemini"},
		{"unknown capability name in map", func(d *agentdef.Definition) {
			d.Capabilities[agentdef.ClientClaude]["teleport"] = "Warp"
		}, "teleport"},
		{"duplicate tool", func(d *agentdef.Definition) { d.Tools = append(d.Tools, "research_fetch") }, "research_fetch"},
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

func TestLintRejectsMalformedPlaceholders(t *testing.T) {
	for _, bad := range []string{"{{tool:}}", "{{cap:}}", "{{tool}}", "{{tool:research_fetch", "{{ }}"} {
		t.Run(bad, func(t *testing.T) {
			def := validDef()
			def.Prompt += "Use " + bad + " here.\n"

			err := agentdef.Lint(def, researchCatalog)

			require.Error(t, err)
			require.NotErrorIs(t, err, agentdef.ErrNotImplemented, "the behavior is not implemented yet")
		})
	}
}

func TestLintRejectsUnsafeName(t *testing.T) {
	for _, name := range []string{"../evil", "a/b", "Demo", "demo name", ""} {
		t.Run(name, func(t *testing.T) {
			def := validDef()
			def.Name = name

			err := agentdef.Lint(def, researchCatalog)

			require.Error(t, err)
			require.NotErrorIs(t, err, agentdef.ErrNotImplemented, "the behavior is not implemented yet")
		})
	}
}

func TestRenderRejectsInvalidInput(t *testing.T) {
	cases := []struct {
		name   string
		client agentdef.Client
		mutate func(d *agentdef.Definition)
		named  string
	}{
		{"unknown client", "gemini", func(d *agentdef.Definition) {}, "gemini"},
		{"unsafe name", agentdef.ClientClaude, func(d *agentdef.Definition) { d.Name = "../evil" }, "evil"},
		{"unresolved tool placeholder", agentdef.ClientClaude, func(d *agentdef.Definition) {
			d.Prompt += "{{tool:research_mindread}}\n"
		}, "research_mindread"},
		{"capability missing for the rendered client", agentdef.ClientCodex, func(d *agentdef.Definition) {
			delete(d.Capabilities[agentdef.ClientCodex], "file_list")
			d.Prompt += "{{cap:file_list}}\n"
		}, "file_list"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			def := validDef()
			tc.mutate(def)

			files, err := agentdef.Render(def, tc.client)

			requireRejected(t, err, tc.named)
			require.Empty(t, files)
		})
	}
}

func TestRenderQuotesSpecialCharactersInFrontmatter(t *testing.T) {
	def := validDef()
	def.Description = "Finds: \"facts\" # not a comment, in {braces}"
	for _, c := range def.Clients {
		file := renderOne(t, def, c)

		fm, _ := splitFrontmatter(t, string(file.Content))

		require.Equal(t, def.Description, fm["description"], string(c))
		var again map[string]any
		require.NoError(t, yaml.Unmarshal(file.Content[len("---\n"):indexAfterFrontmatter(t, file.Content)], &again))
		require.Equal(t, "demo", again["name"])
	}
}

// EN: indexAfterFrontmatter returns the offset of the closing fence of the frontmatter.
// RU: indexAfterFrontmatter возвращает смещение закрывающей границы frontmatter.
func indexAfterFrontmatter(t *testing.T, content []byte) int {
	t.Helper()
	text := string(content)
	rest := text[len("---\n"):]
	end := len("---\n")
	for i := 0; i+5 <= len(rest); i++ {
		if rest[i:i+5] == "\n---\n" {
			return end + i + 1
		}
	}
	require.Fail(t, "frontmatter is not closed")
	return 0
}

func TestRenderClaudeToolsOmitsUndeclaredCapabilities(t *testing.T) {
	def := validDef()
	def.Tools = []string{"research_fetch"}
	// EN: The prompt must not use a capability that the claude map no longer declares.
	// RU: Промпт не должен использовать возможность, которой больше нет в карте claude.
	def.Prompt = "## Method\n\nFetch with {{tool:research_fetch}}.\n"
	def.Capabilities[agentdef.ClientClaude] = map[string]string{"write_file": "Write", "file_read": "Read"}

	fm, _ := splitFrontmatter(t, string(renderOne(t, def, agentdef.ClientClaude).Content))

	require.Equal(t, "mcp__clodus__research_fetch, Read, Write", fm["tools"], "capability tools follow the fixed order")
}
