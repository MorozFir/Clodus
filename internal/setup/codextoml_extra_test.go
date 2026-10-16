package setup

import (
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// EN: An existing clodus definition written in a TOML shape other than the `[mcp_servers.clodus]` header is replaced or
// EN: merged, never duplicated: the result holds one definition, keeps the other content and is stable under a second merge.
// RU: Существующее определение clodus в форме TOML, отличной от заголовка `[mcp_servers.clodus]`, заменяется или
// RU: сливается, но не дублируется: в результате одно определение, прочее содержимое сохранено, повторное слияние стабильно.
func TestMergeCodexTOML_ExistingDefinitionInOtherShapesIsNotDuplicated(t *testing.T) {
	entry := MCPEntry{Command: "cld", Args: []string{"serve", "--mcp"}}
	cases := []struct {
		name string
		old  string
	}{
		{
			name: "inline table of mcp_servers",
			old:  "model = \"keep-model\"\nmcp_servers = { clodus = { command = \"old-cmd\", args = [\"x\"] }, other = { command = \"keep-me\" } }\n",
		},
		{
			name: "dotted keys",
			old:  "model = \"keep-model\"\nmcp_servers.clodus.command = \"old-cmd\"\nmcp_servers.clodus.args = [\"x\"]\nmcp_servers.other.command = \"keep-me\"\n",
		},
		{
			name: "mcp_servers table with inline clodus",
			old:  "model = \"keep-model\"\n\n[mcp_servers]\nclodus = { command = \"old-cmd\", args = [\"x\"] }\nother = { command = \"keep-me\" }\n",
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			once, err := MergeCodexTOML([]byte(tc.old), entry)
			require.NoError(t, err)
			text := string(once)

			assert.Equal(t, 1, strings.Count(text, "clodus"), "exactly one definition of clodus:\n%s", text)
			assert.Contains(t, text, `command = "cld"`, "the new entry is present:\n%s", text)
			assert.NotContains(t, text, "old-cmd", "the old definition is gone:\n%s", text)
			assert.Contains(t, text, `model = "keep-model"`)
			assert.Contains(t, text, "keep-me", "the other server is preserved")

			twice, err := MergeCodexTOML(once, entry)
			require.NoError(t, err)
			assert.Equal(t, text, string(twice), "merging twice equals merging once")
		})
	}
}
