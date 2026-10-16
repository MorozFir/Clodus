package agentdef_test

import (
	"fmt"
	"math/rand"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"
	"gopkg.in/yaml.v3"

	"github.com/MorozFir/clodus/internal/agentdef"
)

// EN: copyFixture copies testdata/fixture-root into a temporary directory and returns it.
// RU: copyFixture копирует testdata/fixture-root во временный каталог и возвращает его.
func copyFixture(t *testing.T) string {
	t.Helper()
	src := filepath.Join("testdata", "fixture-root")
	dst := t.TempDir()
	err := filepath.WalkDir(src, func(path string, d os.DirEntry, err error) error {
		if err != nil {
			return err
		}
		rel, err := filepath.Rel(src, path)
		if err != nil {
			return err
		}
		target := filepath.Join(dst, rel)
		if d.IsDir() {
			return os.MkdirAll(target, 0o755)
		}
		data, err := os.ReadFile(path)
		if err != nil {
			return err
		}
		return os.WriteFile(target, data, 0o644)
	})
	require.NoError(t, err)
	return dst
}

// EN: loadFixture loads the fixture definition "demo".
// RU: loadFixture загружает определение "demo" из фикстуры.
func loadFixture(t *testing.T) *agentdef.Definition {
	t.Helper()
	def, err := agentdef.Load(filepath.Join("testdata", "fixture-root", "agents", "demo"))
	require.NoError(t, err)
	require.NotNil(t, def)
	return def
}

// EN: renderOne renders one client and returns its single file.
// RU: renderOne отображает одного клиента и возвращает его единственный файл.
func renderOne(t *testing.T, def *agentdef.Definition, c agentdef.Client) agentdef.File {
	t.Helper()
	files, err := agentdef.Render(def, c)
	require.NoError(t, err)
	require.Len(t, files, 1)
	return files[0]
}

// EN: splitFrontmatter splits a document into the parsed frontmatter map and the body after it.
// RU: splitFrontmatter разбивает документ на разобранную карту frontmatter и тело после нее.
func splitFrontmatter(t *testing.T, content string) (map[string]any, string) {
	t.Helper()
	require.True(t, strings.HasPrefix(content, "---\n"), "document must start with a frontmatter fence")
	rest := content[len("---\n"):]
	end := strings.Index(rest, "\n---\n")
	require.GreaterOrEqual(t, end, 0, "frontmatter is not closed")
	var fm map[string]any
	require.NoError(t, yaml.Unmarshal([]byte(rest[:end]), &fm))
	return fm, rest[end+len("\n---\n"):]
}

func TestRenderClaudeFormHasFrontmatter(t *testing.T) {
	def := loadFixture(t)

	file := renderOne(t, def, agentdef.ClientClaude)

	require.Equal(t, ".claude/agents/demo.md", file.Path)
	fm, body := splitFrontmatter(t, string(file.Content))
	require.Equal(t, "demo", fm["name"])
	require.Equal(t, "Demo agent used by renderer tests.", fm["description"])
	require.Equal(t, "mcp__clodus__research_fetch, mcp__clodus__research_validate_report, Read, Grep, Glob, Write", fm["tools"])
	require.Contains(t, body, "agents/demo/agent.yaml", "the generated-file header must name the source")
	require.Contains(t, body, "You answer questions from the repository first.")
}

func TestRenderCodexForm(t *testing.T) {
	def := loadFixture(t)

	file := renderOne(t, def, agentdef.ClientCodex)

	require.Equal(t, ".codex/demo/SKILL.md", file.Path)
	fm, body := splitFrontmatter(t, string(file.Content))
	require.Equal(t, "demo", fm["name"])
	require.Equal(t, "Demo agent used by renderer tests.", fm["description"])
	require.NotContains(t, fm, "tools")
	require.Contains(t, body, "agents/demo/agent.yaml")
	require.Contains(t, body, "You answer questions from the repository first.")
}

func TestRenderNamesClientFileToolsPerClient(t *testing.T) {
	def := loadFixture(t)

	claude := string(renderOne(t, def, agentdef.ClientClaude).Content)
	codex := string(renderOne(t, def, agentdef.ClientCodex).Content)

	require.Contains(t, claude, "Search with Grep, list with Glob, read with Read.")
	require.Contains(t, claude, "Fetch pages with mcp__clodus__research_fetch and verify with mcp__clodus__research_validate_report.")
	require.Contains(t, claude, "Save the result with Write.")
	require.Contains(t, codex, "Search with rg, list with ls, read with sed -n.")
	require.Contains(t, codex, "Fetch pages with research_fetch and verify with research_validate_report.")
	require.Contains(t, codex, "Save the result with apply_patch.")
	require.NotContains(t, codex, "Grep")
	require.NotContains(t, claude, "{{")
	require.NotContains(t, codex, "{{")
}

func TestRenderIsByteIdentical(t *testing.T) {
	def := loadFixture(t)
	for _, c := range []agentdef.Client{agentdef.ClientClaude, agentdef.ClientCodex} {
		t.Run(string(c), func(t *testing.T) {
			first := renderOne(t, def, c)
			second := renderOne(t, def, c)

			require.Equal(t, first, second)
			text := string(first.Content)
			require.NotContains(t, text, "\r")
			require.True(t, strings.HasSuffix(text, "\n") && !strings.HasSuffix(text, "\n\n"), "exactly one trailing newline")
		})
	}
}

func TestRenderTwiceToDiskIsByteIdentical(t *testing.T) {
	root := copyFixture(t)
	paths := []string{".claude/agents/demo.md", ".codex/demo/SKILL.md"}

	_, _, err := runAgent(t, "render", "demo", "--root", root)
	require.NoError(t, err)
	var first [][]byte
	for _, p := range paths {
		data, err := os.ReadFile(filepath.Join(root, filepath.FromSlash(p)))
		require.NoError(t, err)
		first = append(first, data)
	}
	_, _, err = runAgent(t, "render", "demo", "--root", root)
	require.NoError(t, err)

	for i, p := range paths {
		data, err := os.ReadFile(filepath.Join(root, filepath.FromSlash(p)))
		require.NoError(t, err)
		require.Equal(t, first[i], data, p)
	}
}

// EN: randomDef builds a valid definition whose text varies with the generator.
// RU: randomDef строит корректное определение, текст которого зависит от генератора.
func randomDef(rng *rand.Rand) *agentdef.Definition {
	def := validDef()
	def.Description = fmt.Sprintf("Agent number %d.", rng.Intn(1000))
	def.Prompt = fmt.Sprintf("## Method\n\nStep %d: {{cap:file_search}} then {{tool:research_fetch}}.\n", rng.Intn(1000))
	if rng.Intn(2) == 0 {
		def.Prompt += "\nRead with {{cap:file_read}}.\n"
	}
	return def
}

// EN: Property: Render is deterministic and leaves no placeholder for any valid definition and client.
// RU: Свойство: Render детерминирован и не оставляет плейсхолдеров для любого корректного определения и клиента.
func TestRenderPropertyDeterministicAndResolved(t *testing.T) {
	rng := rand.New(rand.NewSource(11))
	for i := 0; i < 40; i++ {
		def := randomDef(rng)
		for _, c := range def.Clients {
			a, err := agentdef.Render(def, c)
			require.NoError(t, err)
			b, err := agentdef.Render(def, c)
			require.NoError(t, err)

			require.Equal(t, a, b)
			require.NotEmpty(t, a)
			for _, f := range a {
				require.NotContains(t, string(f.Content), "{{", "%s %s", c, f.Path)
			}
		}
	}
}
