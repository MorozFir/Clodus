package agentdef_test

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/agentdef"
)

const validAgentYAML = "name: demo\ndescription: Demo.\nclients: [claude]\ntools: [research_fetch]\n" +
	"capabilities:\n  claude:\n    file_read: Read\n"

// EN: writeAgentDir creates an agent directory; an empty yaml or prompt argument skips that file.
// RU: writeAgentDir создает каталог агента; пустой аргумент yaml или prompt пропускает соответствующий файл.
func writeAgentDir(t *testing.T, yamlText, prompt string) string {
	t.Helper()
	dir := t.TempDir()
	if yamlText != "" {
		require.NoError(t, os.WriteFile(filepath.Join(dir, "agent.yaml"), []byte(yamlText), 0o644))
	}
	if prompt != "" {
		require.NoError(t, os.WriteFile(filepath.Join(dir, "prompt.md"), []byte(prompt), 0o644))
	}
	return dir
}

// EN: requireLoadFails asserts a real load failure: an error that is not the sentinel and no definition.
// RU: requireLoadFails проверяет настоящий отказ загрузки: ошибка, не являющаяся sentinel, и отсутствие определения.
func requireLoadFails(t *testing.T, dir string) error {
	t.Helper()
	def, err := agentdef.Load(dir)
	require.Error(t, err)
	require.NotErrorIs(t, err, agentdef.ErrNotImplemented, "the behavior is not implemented yet")
	require.Nil(t, def)
	return err
}

func TestLoadReadsDefinitionFiles(t *testing.T) {
	dir := writeAgentDir(t, validAgentYAML, "## Role\n\nBody {{tool:research_fetch}}\n")

	def, err := agentdef.Load(dir)

	require.NoError(t, err)
	require.NotNil(t, def)
	require.Equal(t, "demo", def.Name)
	require.Equal(t, "Demo.", def.Description)
	require.Equal(t, []agentdef.Client{agentdef.ClientClaude}, def.Clients)
	require.Equal(t, []string{"research_fetch"}, def.Tools)
	require.Equal(t, map[agentdef.Client]map[string]string{agentdef.ClientClaude: {"file_read": "Read"}}, def.Capabilities)
	require.Equal(t, "## Role\n\nBody {{tool:research_fetch}}\n", def.Prompt, "the prompt is kept raw, with placeholders")
}

func TestLoadRejectsBrokenAgentDirectory(t *testing.T) {
	cases := []struct {
		name string
		dir  func(t *testing.T) string
	}{
		{"directory does not exist", func(t *testing.T) string { return filepath.Join(t.TempDir(), "absent") }},
		{"agent.yaml missing", func(t *testing.T) string { return writeAgentDir(t, "", "body\n") }},
		{"prompt.md missing", func(t *testing.T) string { return writeAgentDir(t, validAgentYAML, "") }},
		{"unknown yaml key", func(t *testing.T) string { return writeAgentDir(t, validAgentYAML+"extra_field: 1\n", "body\n") }},
		{"invalid yaml", func(t *testing.T) string { return writeAgentDir(t, "name: [unterminated\n", "body\n") }},
		{"empty name", func(t *testing.T) string {
			return writeAgentDir(t, "name: \"\"\ndescription: Demo.\nclients: [claude]\n", "body\n")
		}},
		{"name key absent", func(t *testing.T) string {
			return writeAgentDir(t, "description: Demo.\nclients: [claude]\n", "body\n")
		}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			requireLoadFails(t, tc.dir(t))
		})
	}
}

func TestLoadNamesUnknownYAMLKey(t *testing.T) {
	err := requireLoadFails(t, writeAgentDir(t, validAgentYAML+"tols: [x]\n", "body\n"))

	require.Contains(t, err.Error(), "tols")
}
