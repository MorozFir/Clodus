package setup

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"io"
	"io/fs"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gopkg.in/yaml.v3"

	appconfig "github.com/MorozFir/clodus/internal/config"
	rconfig "github.com/MorozFir/clodus/internal/research/config"
	"github.com/MorozFir/clodus/internal/research/fetch/backends"
	"github.com/MorozFir/clodus/internal/secrets"
)

// EN: hOldTime is the modification time that tests give to files so that a rewrite becomes visible.
// RU: hOldTime - время изменения, которое тесты задают файлам, чтобы перезапись стала заметной.
var hOldTime = time.Date(2020, 1, 2, 3, 4, 5, 0, time.UTC)

// EN: hRunCall is one recorded call of the fake runner.
// RU: hRunCall - один записанный вызов поддельного запуска программ.
type hRunCall struct {
	Dir         string
	Name        string
	Args        []string
	Deadline    time.Time
	HasDeadline bool
}

// EN: Line returns the command line of the call for messages.
// RU: Line возвращает командную строку вызова для сообщений.
func (c hRunCall) Line() string { return strings.Join(append([]string{c.Name}, c.Args...), " ") }

// EN: hFakeRunner records every call and answers through Handler (nil means empty output and no error).
// RU: hFakeRunner записывает каждый вызов и отвечает через Handler (nil означает пустой вывод без ошибки).
type hFakeRunner struct {
	mu      sync.Mutex
	calls   []hRunCall
	Handler func(c hRunCall) ([]byte, error)
}

func (r *hFakeRunner) Run(ctx context.Context, dir, name string, args ...string) ([]byte, error) {
	call := hRunCall{Dir: dir, Name: name, Args: append([]string(nil), args...)}
	call.Deadline, call.HasDeadline = ctx.Deadline()
	r.mu.Lock()
	r.calls = append(r.calls, call)
	handler := r.Handler
	r.mu.Unlock()
	if handler == nil {
		return nil, nil
	}
	return handler(call)
}

// EN: Calls returns a copy of the recorded calls.
// RU: Calls возвращает копию записанных вызовов.
func (r *hFakeRunner) Calls() []hRunCall {
	r.mu.Lock()
	defer r.mu.Unlock()
	return append([]hRunCall(nil), r.calls...)
}

// EN: Lines returns the command lines of the recorded calls.
// RU: Lines возвращает командные строки записанных вызовов.
func (r *hFakeRunner) Lines() []string {
	var out []string
	for _, c := range r.Calls() {
		out = append(out, c.Line())
	}
	return out
}

// EN: hFakeKeys is an in-memory keychain with call records and injectable failures.
// RU: hFakeKeys - хранилище ключей в памяти с записью вызовов и подставляемыми сбоями.
type hFakeKeys struct {
	mu      sync.Mutex
	items   map[string]string
	sets    []string
	gets    []string
	deletes []string
	SetFn   func(service, account, value string) error
	GetErr  error
	DelErr  error
}

func newHFakeKeys() *hFakeKeys { return &hFakeKeys{items: map[string]string{}} }

func (k *hFakeKeys) Set(service, account, value string) error {
	k.mu.Lock()
	defer k.mu.Unlock()
	k.sets = append(k.sets, service+"/"+account)
	if k.SetFn != nil {
		if err := k.SetFn(service, account, value); err != nil {
			return err
		}
	}
	k.items[service+"/"+account] = value
	return nil
}

func (k *hFakeKeys) Get(service, account string) (string, error) {
	k.mu.Lock()
	defer k.mu.Unlock()
	k.gets = append(k.gets, service+"/"+account)
	if k.GetErr != nil {
		return "", k.GetErr
	}
	v, ok := k.items[service+"/"+account]
	if !ok {
		return "", secrets.ErrNotFound
	}
	return v, nil
}

func (k *hFakeKeys) Delete(service, account string) error {
	k.mu.Lock()
	defer k.mu.Unlock()
	k.deletes = append(k.deletes, service+"/"+account)
	if k.DelErr != nil {
		return k.DelErr
	}
	if _, ok := k.items[service+"/"+account]; !ok {
		return secrets.ErrNotFound
	}
	delete(k.items, service+"/"+account)
	return nil
}

// EN: Put stores a value without recording a call.
// RU: Put сохраняет значение без записи вызова.
func (k *hFakeKeys) Put(service, account, value string) {
	k.mu.Lock()
	defer k.mu.Unlock()
	k.items[service+"/"+account] = value
}

// EN: Has reports whether the entry exists.
// RU: Has сообщает, существует ли запись.
func (k *hFakeKeys) Has(service, account string) bool {
	k.mu.Lock()
	defer k.mu.Unlock()
	_, ok := k.items[service+"/"+account]
	return ok
}

// EN: Value returns the stored value of an entry.
// RU: Value возвращает сохраненное значение записи.
func (k *hFakeKeys) Value(service, account string) string {
	k.mu.Lock()
	defer k.mu.Unlock()
	return k.items[service+"/"+account]
}

// EN: Sets returns the entries written so far, as service/account.
// RU: Sets возвращает записи, сохраненные к этому моменту, в виде service/account.
func (k *hFakeKeys) Sets() []string {
	k.mu.Lock()
	defer k.mu.Unlock()
	return append([]string(nil), k.sets...)
}

// EN: Deletes returns the entries deleted so far, as service/account.
// RU: Deletes возвращает удаленные к этому моменту записи в виде service/account.
func (k *hFakeKeys) Deletes() []string {
	k.mu.Lock()
	defer k.mu.Unlock()
	return append([]string(nil), k.deletes...)
}

// EN: hFakeProbe records the settings it is asked about and answers with Health; OnCall runs before the answer.
// RU: hFakeProbe записывает настройки, о которых его спрашивают, и отвечает Health; OnCall вызывается до ответа.
type hFakeProbe struct {
	mu     sync.Mutex
	calls  []rconfig.SearXNGSettings
	Health backends.Health
	OnCall func()
}

func newHFakeProbe() *hFakeProbe {
	return &hFakeProbe{Health: backends.Health{Status: backends.StatusOK, Message: "searxng answers json"}}
}

// EN: Func is the Env.Probe function of the fake.
// RU: Func - функция Env.Probe поддельного объекта.
func (p *hFakeProbe) Func(_ context.Context, s rconfig.SearXNGSettings) backends.Health {
	p.mu.Lock()
	p.calls = append(p.calls, s)
	onCall, health := p.OnCall, p.Health
	p.mu.Unlock()
	if onCall != nil {
		onCall()
	}
	return health
}

// EN: Calls returns the settings the probe was asked about.
// RU: Calls возвращает настройки, о которых спрашивали проверку.
func (p *hFakeProbe) Calls() []rconfig.SearXNGSettings {
	p.mu.Lock()
	defer p.mu.Unlock()
	return append([]rconfig.SearXNGSettings(nil), p.calls...)
}

// EN: hPathSet is a fake executable lookup: only the names in the set are found; every queried name is recorded.
// RU: hPathSet - поддельный поиск исполняемых файлов: находятся только имена из набора; каждое запрошенное имя записывается.
type hPathSet struct {
	mu      sync.Mutex
	found   map[string]bool
	queried []string
}

func newHPathSet(names ...string) *hPathSet {
	p := &hPathSet{found: map[string]bool{}}
	for _, n := range names {
		p.found[n] = true
	}
	return p
}

// EN: Remove makes the name unavailable.
// RU: Remove делает имя недоступным.
func (p *hPathSet) Remove(name string) {
	p.mu.Lock()
	defer p.mu.Unlock()
	delete(p.found, name)
}

// EN: LookPath is the Env.LookPath function of the fake.
// RU: LookPath - функция Env.LookPath поддельного объекта.
func (p *hPathSet) LookPath(name string) (string, error) {
	p.mu.Lock()
	defer p.mu.Unlock()
	p.queried = append(p.queried, name)
	if p.found[name] {
		return "/fake/bin/" + name, nil
	}
	return "", errors.New("executable file not found in $PATH")
}

// EN: Queried returns the names that were looked up.
// RU: Queried возвращает имена, которые искали.
func (p *hPathSet) Queried() []string {
	p.mu.Lock()
	defer p.mu.Unlock()
	return append([]string(nil), p.queried...)
}

// EN: hFixture is a complete hermetic setup environment: temporary project root, Codex directory and source directory,
// EN: and fakes for every port.
// RU: hFixture - полное герметичное окружение setup: временные корень проекта, каталог Codex и каталог источника
// RU: и поддельные реализации всех портов.
type hFixture struct {
	Root     string
	Source   string
	CodexDir string
	Out, Err *bytes.Buffer
	Runner   *hFakeRunner
	Keys     *hFakeKeys
	Probe    *hFakeProbe
	Path     *hPathSet
	EnvVars  map[string]string
	Secret   func() (string, error)
	In       io.Reader
	// EN: ProbeFn replaces the probe fake when set.
	// RU: ProbeFn заменяет поддельную проверку, если задан.
	ProbeFn func(context.Context, rconfig.SearXNGSettings) backends.Health
}

// EN: hNewFixture builds a fixture where docker, claude, codex, gh and clodus are on the path, the probe answers ok and the
// EN: source directory holds a copy of agents/researcher and a deploy/compose.yaml.
// RU: hNewFixture строит окружение, где docker, claude, codex, gh и clodus найдены, проверка отвечает ok, а каталог
// RU: источника содержит копию agents/researcher и deploy/compose.yaml.
func hNewFixture(t *testing.T) *hFixture {
	t.Helper()
	base := t.TempDir()
	f := &hFixture{
		Root:     filepath.Join(base, "project"),
		Source:   filepath.Join(base, "source"),
		CodexDir: filepath.Join(base, "codex"),
		Out:      &bytes.Buffer{},
		Err:      &bytes.Buffer{},
		Runner:   &hFakeRunner{},
		Keys:     newHFakeKeys(),
		Probe:    newHFakeProbe(),
		Path:     newHPathSet("docker", "claude", "codex", "gh", "clodus"),
		EnvVars:  map[string]string{},
		In:       strings.NewReader(""),
	}
	for _, dir := range []string{f.Root, f.CodexDir, filepath.Join(f.Source, "deploy"), filepath.Join(f.Source, "agents", "researcher")} {
		require.NoError(t, os.MkdirAll(dir, 0o755))
	}
	for _, name := range []string{"agent.yaml", "prompt.md"} {
		data, err := os.ReadFile(filepath.Join("..", "..", "agents", "researcher", name))
		require.NoError(t, err)
		require.NoError(t, os.WriteFile(filepath.Join(f.Source, "agents", "researcher", name), data, 0o644))
	}
	require.NoError(t, os.WriteFile(filepath.Join(f.Source, "deploy", "compose.yaml"), []byte("services: {}\n"), 0o644))
	f.Runner.Handler = func(c hRunCall) ([]byte, error) {
		if c.Name == "gh" {
			return []byte("gh-token-from-cli\n"), nil
		}
		return []byte("ok\n"), nil
	}
	return f
}

// EN: Env returns the Env over the fakes of the fixture.
// RU: Env возвращает Env над поддельными реализациями окружения.
func (f *hFixture) Env() Env {
	probe := f.Probe.Func
	if f.ProbeFn != nil {
		probe = f.ProbeFn
	}
	return Env{
		Root:        f.Root,
		Source:      f.Source,
		CodexConfig: filepath.Join(f.CodexDir, "config.toml"),
		LookPath:    f.Path.LookPath,
		LookupEnv: func(name string) (string, bool) {
			v, ok := f.EnvVars[name]
			return v, ok
		},
		Runner:     f.Runner,
		Keys:       f.Keys,
		Probe:      probe,
		ReadSecret: f.Secret,
		In:         f.In,
		Out:        f.Out,
		Err:        f.Err,
		Now:        func() time.Time { return time.Date(2026, 10, 16, 12, 0, 0, 0, time.UTC) },
	}
}

// EN: ConfigPath is the path of .clodus/config.yaml in the project root.
// RU: ConfigPath - путь .clodus/config.yaml в корне проекта.
func (f *hFixture) ConfigPath() string { return filepath.Join(f.Root, ".clodus", "config.yaml") }

// EN: Dirs are the directories that setup may write to.
// RU: Dirs - каталоги, в которые setup может писать.
func (f *hFixture) Dirs() []string { return []string{f.Root, f.CodexDir} }

// EN: Output returns everything written to the output and error streams.
// RU: Output возвращает все, что записано в потоки вывода и ошибок.
func (f *hFixture) Output() string { return f.Out.String() + f.Err.String() }

// EN: hWrite writes a file with its parent directories.
// RU: hWrite записывает файл вместе с родительскими каталогами.
func hWrite(t *testing.T, path, content string) {
	t.Helper()
	require.NoError(t, os.MkdirAll(filepath.Dir(path), 0o755))
	require.NoError(t, os.WriteFile(path, []byte(content), 0o644))
}

// EN: hFileState is the observable state of one entry of a tree: content hash, modification time, mode.
// RU: hFileState - наблюдаемое состояние одной записи дерева: хеш содержимого, время изменения, режим.
type hFileState struct {
	Dir   bool
	Sum   string
	Mtime int64
	Mode  fs.FileMode
}

// EN: hSnapshot records every entry under the directories; keys are the directory index and the relative path.
// RU: hSnapshot записывает каждую запись под каталогами; ключи - номер каталога и относительный путь.
func hSnapshot(t *testing.T, dirs ...string) map[string]hFileState {
	t.Helper()
	out := map[string]hFileState{}
	for i, dir := range dirs {
		err := filepath.WalkDir(dir, func(path string, d fs.DirEntry, err error) error {
			if err != nil {
				return err
			}
			rel, rerr := filepath.Rel(dir, path)
			if rerr != nil {
				return rerr
			}
			info, ierr := os.Lstat(path)
			if ierr != nil {
				return ierr
			}
			key := string(rune('0'+i)) + ":" + filepath.ToSlash(rel)
			if d.IsDir() {
				out[key] = hFileState{Dir: true, Mode: info.Mode()}
				return nil
			}
			data, rerr := os.ReadFile(path)
			if rerr != nil {
				return rerr
			}
			sum := sha256.Sum256(data)
			out[key] = hFileState{Sum: hex.EncodeToString(sum[:]), Mtime: info.ModTime().UnixNano(), Mode: info.Mode()}
			return nil
		})
		require.NoError(t, err)
	}
	return out
}

// EN: hContents drops the modification times of a snapshot so that two trees compare by content, mode and layout only.
// RU: hContents отбрасывает времена изменения снимка, чтобы два дерева сравнивались только по содержимому, режиму и составу.
func hContents(s map[string]hFileState) map[string]hFileState {
	out := make(map[string]hFileState, len(s))
	for k, v := range s {
		v.Mtime = 0
		out[k] = v
	}
	return out
}

// EN: hAgeFiles sets the modification time of every file under the directories to hOldTime.
// RU: hAgeFiles задает время изменения каждого файла под каталогами равным hOldTime.
func hAgeFiles(t *testing.T, dirs ...string) {
	t.Helper()
	for _, dir := range dirs {
		err := filepath.WalkDir(dir, func(path string, d fs.DirEntry, err error) error {
			if err != nil {
				return err
			}
			if d.IsDir() {
				return nil
			}
			return os.Chtimes(path, hOldTime, hOldTime)
		})
		require.NoError(t, err)
	}
}

// EN: hFilesContaining returns the files under the directories whose content contains needle.
// RU: hFilesContaining возвращает файлы под каталогами, содержимое которых содержит needle.
func hFilesContaining(t *testing.T, needle string, dirs ...string) []string {
	t.Helper()
	var hits []string
	for _, dir := range dirs {
		err := filepath.WalkDir(dir, func(path string, d fs.DirEntry, err error) error {
			if err != nil || d.IsDir() {
				return err
			}
			data, rerr := os.ReadFile(path)
			if rerr != nil {
				return rerr
			}
			if bytes.Contains(data, []byte(needle)) {
				hits = append(hits, path)
			}
			return nil
		})
		require.NoError(t, err)
	}
	return hits
}

// EN: hRequireFailure requires a real rejection: an error that is not the stub sentinel and mentions every part (case-insensitive).
// RU: hRequireFailure требует настоящего отказа: ошибку, не являющуюся заглушкой, которая упоминает каждую часть (без учета регистра).
func hRequireFailure(t *testing.T, err error, parts ...string) {
	t.Helper()
	require.Error(t, err)
	require.NotErrorIs(t, err, ErrNotImplemented)
	for _, p := range parts {
		require.Contains(t, strings.ToLower(err.Error()), strings.ToLower(p))
	}
}

// EN: hContainsNumber reports whether text holds n as a whole number.
// RU: hContainsNumber сообщает, содержит ли text число n целиком.
func hContainsNumber(text, n string) bool {
	return regexp.MustCompile(`(^|\D)` + regexp.QuoteMeta(n) + `(\D|$)`).MatchString(text)
}

// EN: hSearXNGServer starts a loopback server that answers every request with status and body.
// RU: hSearXNGServer запускает loopback-сервер, отвечающий на каждый запрос статусом status и телом body.
func hSearXNGServer(t *testing.T, status int, body string) *httptest.Server {
	t.Helper()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(status)
		_, _ = io.WriteString(w, body)
	}))
	t.Cleanup(srv.Close)
	return srv
}

// EN: hRealProbe checks a SearXNG instance with the real provider health check over the network of the test host.
// RU: hRealProbe проверяет экземпляр SearXNG настоящей проверкой здоровья провайдера через сеть хоста тестов.
func hRealProbe(ctx context.Context, s rconfig.SearXNGSettings) backends.Health {
	p, err := backends.NewSearXNG(backends.SearXNGSettings{BaseURL: s.BaseURL, AllowPublic: s.AllowPublic, TimeoutSeconds: s.TimeoutSeconds})
	if err != nil {
		return backends.Health{Status: backends.StatusMisconfigured, Message: err.Error()}
	}
	return p.Check(ctx)
}

// EN: hResearchMap decodes the research section of the project configuration as plain data.
// RU: hResearchMap декодирует секцию research конфигурации проекта как обычные данные.
func hResearchMap(t *testing.T, path string) map[string]any {
	t.Helper()
	data, err := os.ReadFile(path)
	require.NoError(t, err)
	var doc map[string]any
	require.NoError(t, yaml.Unmarshal(data, &doc))
	research, ok := doc["research"].(map[string]any)
	require.True(t, ok, "section research is missing in %s", path)
	return research
}

// EN: hLoadResearch loads the written configuration through the production loader of the research section.
// RU: hLoadResearch загружает записанную конфигурацию производственным загрузчиком секции research.
func hLoadResearch(t *testing.T, path string) rconfig.Settings {
	t.Helper()
	cfg, err := appconfig.Load(path)
	require.NoError(t, err)
	settings, err := rconfig.Load(cfg)
	require.NoError(t, err)
	return settings
}

// EN: hStringList converts a decoded YAML sequence to strings.
// RU: hStringList преобразует декодированную последовательность YAML в строки.
func hStringList(t *testing.T, v any) []string {
	t.Helper()
	if v == nil {
		return nil
	}
	items, ok := v.([]any)
	require.True(t, ok, "not a sequence: %v", v)
	out := make([]string, 0, len(items))
	for _, it := range items {
		s, ok := it.(string)
		require.True(t, ok, "not a string: %v", it)
		out = append(out, s)
	}
	return out
}

// EN: hRegisterClaudeByHand writes the Claude Code registration the way the clients do, without calling them.
// RU: hRegisterClaudeByHand записывает регистрацию Claude Code так, как это делают клиенты, не вызывая их.
func hRegisterClaudeByHand(t *testing.T, f *hFixture) {
	t.Helper()
	hWrite(t, filepath.Join(f.Root, ".mcp.json"), `{"mcpServers":{"clodus":{"type":"stdio","command":"clodus","args":["serve","--mcp"]}}}`+"\n")
	hWrite(t, filepath.Join(f.Root, ".claude", "agents", "researcher.md"), "---\nname: researcher\n---\n")
}

// EN: hRegisterCodexByHand writes the Codex registration by hand.
// RU: hRegisterCodexByHand записывает регистрацию Codex вручную.
func hRegisterCodexByHand(t *testing.T, f *hFixture) {
	t.Helper()
	hWrite(t, filepath.Join(f.CodexDir, "config.toml"), "[mcp_servers.clodus]\ncommand = \"clodus\"\nargs = [\"serve\", \"--mcp\"]\n")
	hWrite(t, filepath.Join(f.Root, ".codex", "researcher", "SKILL.md"), "---\nname: researcher\n---\n")
}

// EN: hCountingReader counts the bytes read from it.
// RU: hCountingReader считает прочитанные из него байты.
type hCountingReader struct {
	r io.Reader
	n int
}

func (c *hCountingReader) Read(p []byte) (int, error) {
	n, err := c.r.Read(p)
	c.n += n
	return n, err
}

// EN: hWriteConfig writes the project configuration with the given text and returns its path.
// RU: hWriteConfig записывает конфигурацию проекта с указанным текстом и возвращает ее путь.
func hWriteConfig(t *testing.T, f *hFixture, text string) string {
	t.Helper()
	hWrite(t, f.ConfigPath(), text)
	return f.ConfigPath()
}

// EN: hMustApply applies the answers and requires success.
// RU: hMustApply применяет ответы и требует успеха.
func hMustApply(t *testing.T, f *hFixture, a Answers, opts ApplyOptions) Result {
	t.Helper()
	res, err := Apply(context.Background(), f.Env(), a, opts)
	require.NoError(t, err)
	return res
}

// EN: hAnswers builds valid answers with the given providers and clients and no SearXNG.
// RU: hAnswers строит корректные ответы с указанными провайдерами и клиентами без SearXNG.
func hAnswers(providers []string, clients ...string) Answers {
	return Answers{Version: 1, SearXNG: SearXNGChoice{Mode: "none"}, Providers: providers, Clients: clients}
}

// EN: hNoDockerCalls asserts that the fake runner never started docker.
// RU: hNoDockerCalls проверяет, что поддельный запуск ни разу не запускал docker.
func hNoDockerCalls(t *testing.T, f *hFixture) {
	t.Helper()
	for _, line := range f.Runner.Lines() {
		assert.NotContains(t, line, " up ", "docker compose up must not run")
	}
}
