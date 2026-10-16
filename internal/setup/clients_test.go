package setup_test

import (
	"bytes"
	"encoding/json"
	"errors"
	"math/rand"
	"os"
	"path/filepath"
	"runtime"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/agentdef"
	"github.com/MorozFir/clodus/internal/setup"
)

// EN: bRepoRoot walks up from this file to the directory that holds go.mod.
// RU: bRepoRoot поднимается от этого файла до каталога с go.mod.
func bRepoRoot(t testing.TB) string {
	t.Helper()
	_, file, _, ok := runtime.Caller(0)
	require.True(t, ok, "caller information is unavailable")
	dir := filepath.Dir(file)
	for {
		if _, err := os.Stat(filepath.Join(dir, "go.mod")); err == nil {
			return dir
		}
		parent := filepath.Dir(dir)
		require.NotEqual(t, dir, parent, "go.mod not found above the test file")
		dir = parent
	}
}

// EN: bDef loads the canonical researcher definition of the repository.
// RU: bDef загружает каноническое определение researcher из репозитория.
func bDef(t testing.TB) *agentdef.Definition {
	t.Helper()
	def, err := agentdef.Load(filepath.Join(bRepoRoot(t), "agents", "researcher"))
	require.NoError(t, err)
	require.NotNil(t, def)
	return def
}

// EN: bFixture is a project root and a Codex config path inside one temporary directory, with a hermetic Env.
// RU: bFixture - корень проекта и путь конфигурации Codex в одном временном каталоге с герметичным Env.
type bFixture struct {
	env   setup.Env
	root  string
	home  string
	codex string
	out   *bytes.Buffer
	errs  *bytes.Buffer
}

// EN: bNewFixture builds a fixture; the Codex config path points into a directory that does not exist yet.
// RU: bNewFixture строит фикстуру; путь конфигурации Codex указывает в каталог, которого еще нет.
func bNewFixture(t testing.TB) *bFixture {
	t.Helper()
	tmp := t.TempDir()
	f := &bFixture{
		root:  filepath.Join(tmp, "project"),
		home:  filepath.Join(tmp, "home"),
		codex: filepath.Join(tmp, "codexdir", "config.toml"),
		out:   &bytes.Buffer{},
		errs:  &bytes.Buffer{},
	}
	require.NoError(t, os.MkdirAll(f.root, 0o755))
	require.NoError(t, os.MkdirAll(f.home, 0o755))
	t.Setenv("HOME", f.home)
	t.Setenv("CODEX_HOME", "")
	f.env = setup.Env{
		Root:        f.root,
		Source:      bRepoRoot(t),
		CodexConfig: f.codex,
		LookPath:    func(string) (string, error) { return "", errors.New("not found") },
		LookupEnv: func(key string) (string, bool) {
			if key == "HOME" {
				return f.home, true
			}
			return "", false
		},
		Out: f.out,
		Err: f.errs,
		Now: func() time.Time { return time.Date(2026, 10, 16, 12, 0, 0, 0, time.UTC) },
	}
	return f
}

// EN: bWrite creates the parent directories and writes the file.
// RU: bWrite создает родительские каталоги и записывает файл.
func bWrite(t testing.TB, path string, data []byte, mode os.FileMode) {
	t.Helper()
	require.NoError(t, os.MkdirAll(filepath.Dir(path), 0o755))
	require.NoError(t, os.WriteFile(path, data, mode))
}

// EN: bRead returns the file content.
// RU: bRead возвращает содержимое файла.
func bRead(t testing.TB, path string) []byte {
	t.Helper()
	data, err := os.ReadFile(path)
	require.NoError(t, err)
	return data
}

// EN: bDecode decodes JSON text into a generic value.
// RU: bDecode декодирует JSON-текст в обобщенное значение.
func bDecode(t testing.TB, data []byte) any {
	t.Helper()
	var v any
	require.NoError(t, json.Unmarshal(data, &v), "not valid JSON: %q", data)
	return v
}

// EN: bClodusJSON is the expected generic form of the clodus entry in .mcp.json.
// RU: bClodusJSON - ожидаемая обобщенная форма записи clodus в .mcp.json.
func bClodusJSON(command string, args ...string) map[string]any {
	list := make([]any, 0, len(args))
	for _, a := range args {
		list = append(list, a)
	}
	return map[string]any{"type": "stdio", "command": command, "args": list}
}

// EN: bRealError asserts an error that is not the stub sentinel and mentions every fragment.
// RU: bRealError проверяет ошибку, не являющуюся сентинелом заглушки и содержащую каждый фрагмент.
func bRealError(t testing.TB, err error, fragments ...string) {
	t.Helper()
	require.Error(t, err)
	require.NotErrorIs(t, err, setup.ErrNotImplemented, "the error must describe the failure, not a stub")
	for _, fr := range fragments {
		assert.Contains(t, err.Error(), fr)
	}
}

// EN: bServers returns mcpServers of a decoded .mcp.json document.
// RU: bServers возвращает mcpServers декодированного документа .mcp.json.
func bServers(t testing.TB, doc any) map[string]any {
	t.Helper()
	top, ok := doc.(map[string]any)
	require.True(t, ok, "top level is not an object: %v", doc)
	servers, ok := top["mcpServers"].(map[string]any)
	require.True(t, ok, "mcpServers is not an object: %v", top["mcpServers"])
	return servers
}

// EN: The default entry starts the installed binary as a stdio MCP server.
// RU: Запись по умолчанию запускает установленный бинарный файл как stdio MCP-сервер.
func TestDefaultMCPEntry_UsesServeMCPArguments(t *testing.T) {
	t.Run("binary name", func(t *testing.T) {
		got := setup.DefaultMCPEntry("clodus")

		assert.Equal(t, setup.MCPEntry{Command: "clodus", Args: []string{"serve", "--mcp"}}, got)
	})
	t.Run("absolute path", func(t *testing.T) {
		got := setup.DefaultMCPEntry("/opt/clodus/bin/clodus")

		assert.Equal(t, setup.MCPEntry{Command: "/opt/clodus/bin/clodus", Args: []string{"serve", "--mcp"}}, got)
	})
}

// EN: Merging keeps every other top-level key and every other server and adds the clodus entry.
// RU: Слияние сохраняет все прочие ключи верхнего уровня и все прочие серверы и добавляет запись clodus.
func TestMergeMCPJSON_PreservesOtherServersAndKeys(t *testing.T) {
	entry := setup.DefaultMCPEntry("clodus")
	old := []byte(`{
  "theme": "dark",
  "limits": {"a": [1, 2, {"b": null}], "c": 1.5},
  "mcpServers": {
    "github": {"type": "http", "url": "https://example.org/mcp"},
    "local": {"command": "tool", "args": ["--x"], "env": {"K": "V"}}
  }
}`)

	got, err := setup.MergeMCPJSON(old, entry)

	require.NoError(t, err)
	doc := bDecode(t, got)
	want := bDecode(t, []byte(`{
  "theme": "dark",
  "limits": {"a": [1, 2, {"b": null}], "c": 1.5},
  "mcpServers": {
    "github": {"type": "http", "url": "https://example.org/mcp"},
    "local": {"command": "tool", "args": ["--x"], "env": {"K": "V"}},
    "clodus": {"type": "stdio", "command": "clodus", "args": ["serve", "--mcp"]}
  }
}`))
	assert.Equal(t, want, doc)
}

// EN: A missing file and a document without mcpServers both yield a document with the clodus server only.
// RU: Отсутствующий файл и документ без mcpServers дают документ только с сервером clodus.
func TestMergeMCPJSON_CreatesDocumentWhenAbsent(t *testing.T) {
	entry := setup.DefaultMCPEntry("clodus")
	t.Run("no content", func(t *testing.T) {
		got, err := setup.MergeMCPJSON(nil, entry)

		require.NoError(t, err)
		assert.Equal(t, map[string]any{"mcpServers": map[string]any{"clodus": bClodusJSON("clodus", "serve", "--mcp")}}, bDecode(t, got))
	})
	t.Run("object without mcpServers", func(t *testing.T) {
		got, err := setup.MergeMCPJSON([]byte(`{"theme":"dark"}`), entry)

		require.NoError(t, err)
		assert.Equal(t, map[string]any{
			"theme":      "dark",
			"mcpServers": map[string]any{"clodus": bClodusJSON("clodus", "serve", "--mcp")},
		}, bDecode(t, got))
	})
}

// EN: An existing clodus entry is replaced, not duplicated or merged field by field.
// RU: Существующая запись clodus заменяется, а не дублируется и не сливается по полям.
func TestMergeMCPJSON_ReplacesExistingClodusEntry(t *testing.T) {
	old := []byte(`{"mcpServers":{"clodus":{"type":"http","url":"https://old.example","command":"old","args":["a","b","c"]},"keep":{"command":"k"}}}`)

	got, err := setup.MergeMCPJSON(old, setup.DefaultMCPEntry("/abs/clodus"))

	require.NoError(t, err)
	assert.Equal(t, map[string]any{"mcpServers": map[string]any{
		"clodus": bClodusJSON("/abs/clodus", "serve", "--mcp"),
		"keep":   map[string]any{"command": "k"},
	}}, bDecode(t, got))
}

// EN: Merging the merged document again gives the same bytes.
// RU: Повторное слияние уже слитого документа дает те же байты.
func TestMergeMCPJSON_IsIdempotent(t *testing.T) {
	entry := setup.DefaultMCPEntry("clodus")
	once, err := setup.MergeMCPJSON([]byte(`{"mcpServers":{"a":{"command":"x"}},"z":1}`), entry)
	require.NoError(t, err)

	twice, err := setup.MergeMCPJSON(once, entry)

	require.NoError(t, err)
	assert.Equal(t, string(once), string(twice))
}

// EN: Text that is not a JSON object, or whose mcpServers is not an object, is an error.
// RU: Текст, не являющийся JSON-объектом, или с mcpServers не объектом, является ошибкой.
func TestMergeMCPJSON_InvalidJSONIsNotOverwritten(t *testing.T) {
	entry := setup.DefaultMCPEntry("clodus")
	cases := []struct {
		name string
		old  string
	}{
		{"truncated object", `{"mcpServers": {`},
		{"plain text", `not json`},
		{"top level array", `[]`},
		{"servers is array", `{"mcpServers":[]}`},
		{"servers is string", `{"mcpServers":"x"}`},
		{"servers is null", `{"mcpServers":null}`},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, err := setup.MergeMCPJSON([]byte(tc.old), entry)

			bRealError(t, err)
			assert.Empty(t, got, "no merged document is returned with an error")
		})
	}
	t.Run("file stays byte for byte", func(t *testing.T) {
		f := bNewFixture(t)
		path := filepath.Join(f.root, ".mcp.json")
		bWrite(t, path, []byte(`{"mcpServers": [1, 2`), 0o644)

		_, err := setup.RegisterClaude(f.env, bDef(t), entry)

		bRealError(t, err, ".mcp.json")
		assert.Equal(t, `{"mcpServers": [1, 2`, string(bRead(t, path)))
	})
}

// EN: Claude Code registration writes the stdio entry and renders the Claude form of the agent only.
// RU: Регистрация Claude Code записывает stdio-запись и отображает только форму агента для Claude.
func TestRegisterClaude_WritesMCPEntryAndRendersAgent(t *testing.T) {
	f := bNewFixture(t)
	def := bDef(t)
	bWrite(t, filepath.Join(f.root, ".mcp.json"), []byte(`{"mcpServers":{"other":{"command":"o"}},"theme":"dark"}`), 0o644)

	changed, err := setup.RegisterClaude(f.env, def, setup.DefaultMCPEntry("clodus"))

	require.NoError(t, err)
	assert.ElementsMatch(t, []string{".mcp.json", ".claude/agents/researcher.md"}, changed)
	assert.Equal(t, map[string]any{
		"theme": "dark",
		"mcpServers": map[string]any{
			"other":  map[string]any{"command": "o"},
			"clodus": bClodusJSON("clodus", "serve", "--mcp"),
		},
	}, bDecode(t, bRead(t, filepath.Join(f.root, ".mcp.json"))))
	files, rerr := agentdef.Render(def, agentdef.ClientClaude)
	require.NoError(t, rerr)
	require.Len(t, files, 1)
	assert.Equal(t, string(files[0].Content), string(bRead(t, filepath.Join(f.root, ".claude", "agents", "researcher.md"))))
	_, statErr := os.Stat(filepath.Join(f.root, ".codex"))
	assert.ErrorIs(t, statErr, os.ErrNotExist, "the Codex form is not rendered for Claude Code")
}

// EN: With an absolute binary path the entry carries that path as the command.
// RU: С абсолютным путем бинарного файла запись содержит этот путь как команду.
func TestRegisterClaude_UsesAbsoluteBinaryPath(t *testing.T) {
	f := bNewFixture(t)

	_, err := setup.RegisterClaude(f.env, bDef(t), setup.DefaultMCPEntry("/opt/clodus/bin/clodus"))

	require.NoError(t, err)
	servers := bServers(t, bDecode(t, bRead(t, filepath.Join(f.root, ".mcp.json"))))
	assert.Equal(t, bClodusJSON("/opt/clodus/bin/clodus", "serve", "--mcp"), servers["clodus"])
}

// EN: A different researcher form that is already present is replaced because it is a generated file.
// RU: Уже существующая иная форма researcher заменяется, так как это сгенерированный файл.
func TestRegisterClaude_ReplacesDifferentGeneratedForm(t *testing.T) {
	f := bNewFixture(t)
	def := bDef(t)
	form := filepath.Join(f.root, ".claude", "agents", "researcher.md")
	bWrite(t, form, []byte("hand edited form\n"), 0o644)

	changed, err := setup.RegisterClaude(f.env, def, setup.DefaultMCPEntry("clodus"))

	require.NoError(t, err)
	assert.Contains(t, changed, ".claude/agents/researcher.md")
	files, rerr := agentdef.Render(def, agentdef.ClientClaude)
	require.NoError(t, rerr)
	assert.Equal(t, string(files[0].Content), string(bRead(t, form)))
}

// EN: Registering again changes no file and leaves the modification times.
// RU: Повторная регистрация не меняет файлы и оставляет времена изменения.
func TestRegisterClaude_RerunChangesNothing(t *testing.T) {
	f := bNewFixture(t)
	def := bDef(t)
	entry := setup.DefaultMCPEntry("clodus")
	_, err := setup.RegisterClaude(f.env, def, entry)
	require.NoError(t, err)
	paths := []string{filepath.Join(f.root, ".mcp.json"), filepath.Join(f.root, ".claude", "agents", "researcher.md")}
	old := time.Date(2020, 1, 2, 3, 4, 5, 0, time.UTC)
	before := make([][]byte, len(paths))
	for i, p := range paths {
		require.NoError(t, os.Chtimes(p, old, old))
		before[i] = bRead(t, p)
	}

	changed, err := setup.RegisterClaude(f.env, def, entry)

	require.NoError(t, err)
	assert.Empty(t, changed)
	for i, p := range paths {
		info, serr := os.Stat(p)
		require.NoError(t, serr)
		assert.True(t, info.ModTime().Equal(old), "%s was rewritten", p)
		assert.Equal(t, string(before[i]), string(bRead(t, p)))
	}
}

// EN: A symlinked target is refused and nothing is written through the link.
// RU: Целевой файл-ссылка отклоняется, и через ссылку ничего не записывается.
func TestRegisterClaude_RefusesSymlinkedTarget(t *testing.T) {
	t.Run("mcp json is a symlink", func(t *testing.T) {
		f := bNewFixture(t)
		outside := filepath.Join(t.TempDir(), "outside.json")
		bWrite(t, outside, []byte(`{"mcpServers":{}}`), 0o644)
		require.NoError(t, os.Symlink(outside, filepath.Join(f.root, ".mcp.json")))

		_, err := setup.RegisterClaude(f.env, bDef(t), setup.DefaultMCPEntry("clodus"))

		bRealError(t, err, ".mcp.json")
		assert.Equal(t, `{"mcpServers":{}}`, string(bRead(t, outside)))
	})
	t.Run("agents directory is a symlink", func(t *testing.T) {
		f := bNewFixture(t)
		outsideDir := t.TempDir()
		require.NoError(t, os.MkdirAll(filepath.Join(f.root, ".claude"), 0o755))
		require.NoError(t, os.Symlink(outsideDir, filepath.Join(f.root, ".claude", "agents")))

		_, err := setup.RegisterClaude(f.env, bDef(t), setup.DefaultMCPEntry("clodus"))

		bRealError(t, err)
		assert.ErrorIs(t, err, agentdef.ErrUnsafePath)
		entries, derr := os.ReadDir(outsideDir)
		require.NoError(t, derr)
		assert.Empty(t, entries, "nothing is written through the link")
	})
}

// EN: A client is detected when its executable name resolves on the path.
// RU: Клиент обнаруживается, когда имя его исполняемого файла находится в пути.
func TestDetectClients_ReportsEachClientByLookPath(t *testing.T) {
	t.Run("only claude", func(t *testing.T) {
		f := bNewFixture(t)
		var asked []string
		f.env.LookPath = func(name string) (string, error) {
			asked = append(asked, name)
			if name == "claude" {
				return "/usr/local/bin/claude", nil
			}
			return "", errors.New("not found")
		}

		got := setup.DetectClients(f.env)

		assert.Equal(t, map[agentdef.Client]bool{agentdef.ClientClaude: true, agentdef.ClientCodex: false}, got)
		assert.ElementsMatch(t, []string{"claude", "codex"}, asked)
	})
	t.Run("both", func(t *testing.T) {
		f := bNewFixture(t)
		f.env.LookPath = func(name string) (string, error) { return "/bin/" + name, nil }

		got := setup.DetectClients(f.env)

		assert.Equal(t, map[agentdef.Client]bool{agentdef.ClientClaude: true, agentdef.ClientCodex: true}, got)
	})
	t.Run("none", func(t *testing.T) {
		f := bNewFixture(t)

		got := setup.DetectClients(f.env)

		assert.Equal(t, map[agentdef.Client]bool{agentdef.ClientClaude: false, agentdef.ClientCodex: false}, got)
	})
}

// EN: bRandJSON builds a random JSON-compatible value of limited depth.
// RU: bRandJSON строит случайное JSON-совместимое значение ограниченной глубины.
func bRandJSON(r *rand.Rand, depth int) any {
	words := []string{"", "a", "b c", "quote\"d", "back\\slash", "line\nbreak", "юникод", "#hash"}
	kind := r.Intn(6)
	if depth <= 0 && kind >= 4 {
		kind = r.Intn(4)
	}
	switch kind {
	case 0:
		return words[r.Intn(len(words))]
	case 1:
		return float64(r.Intn(1000)) / 4
	case 2:
		return r.Intn(2) == 0
	case 3:
		return nil
	case 4:
		n := r.Intn(4)
		list := make([]any, 0, n)
		for range n {
			list = append(list, bRandJSON(r, depth-1))
		}
		return list
	default:
		keys := []string{"k1", "k2", "k3", "clodus", "mcpServers"}
		obj := map[string]any{}
		for range r.Intn(4) {
			obj[keys[r.Intn(len(keys))]] = bRandJSON(r, depth-1)
		}
		return obj
	}
}

// EN: For any object with an mcpServers object, every other key and server keeps its value.
// RU: Для любого объекта с объектом mcpServers все прочие ключи и серверы сохраняют значение.
func TestMergeMCPJSON_PropertyKeepsOtherKeysAndServers(t *testing.T) {
	r := rand.New(rand.NewSource(20261016))
	entry := setup.DefaultMCPEntry("clodus")
	serverNames := []string{"alpha", "beta", "gamma", "clodus", "delta"}
	topNames := []string{"theme", "a", "b", "nested", "list"}

	for i := 0; i < 200; i++ {
		servers := map[string]any{}
		for range r.Intn(5) {
			servers[serverNames[r.Intn(len(serverNames))]] = bRandJSON(r, 2)
		}
		doc := map[string]any{"mcpServers": servers}
		for range r.Intn(4) {
			doc[topNames[r.Intn(len(topNames))]] = bRandJSON(r, 2)
		}
		raw, err := json.Marshal(doc)
		require.NoError(t, err)
		before := bDecode(t, raw).(map[string]any)

		got, err := setup.MergeMCPJSON(raw, entry)

		require.NoError(t, err, "case %d: %s", i, raw)
		after, ok := bDecode(t, got).(map[string]any)
		require.True(t, ok)
		for k, v := range before {
			if k == "mcpServers" {
				continue
			}
			assert.Equal(t, v, after[k], "case %d: top-level key %s", i, k)
		}
		afterServers := bServers(t, after)
		beforeServers := before["mcpServers"].(map[string]any)
		for name, v := range beforeServers {
			if name == "clodus" {
				continue
			}
			assert.Equal(t, v, afterServers[name], "case %d: server %s", i, name)
		}
		assert.Equal(t, bClodusJSON("clodus", "serve", "--mcp"), afterServers["clodus"], "case %d", i)
		wantCount := len(beforeServers)
		if _, had := beforeServers["clodus"]; !had {
			wantCount++
		}
		assert.Len(t, afterServers, wantCount, "case %d", i)
	}
}
