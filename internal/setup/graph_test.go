package setup_test

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/spf13/cobra"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/agentdef"
	"github.com/MorozFir/clodus/internal/app"
	"github.com/MorozFir/clodus/internal/cli"
	rconfig "github.com/MorozFir/clodus/internal/research/config"
	"github.com/MorozFir/clodus/internal/research/fetch/backends"
	"github.com/MorozFir/clodus/internal/secrets"
	"github.com/MorozFir/clodus/internal/setup"
)

// EN: buildRoot builds the application graph the way the binary does and returns the root command.
// RU: buildRoot строит граф приложения так же, как бинарный файл, и возвращает корневую команду.
func buildRoot(t *testing.T) *cobra.Command {
	t.Helper()
	t.Chdir(t.TempDir())
	var root *cobra.Command
	application := fx.New(
		fx.NopLogger,
		fx.Supply(app.IO{In: bytes.NewReader(nil), Out: &bytes.Buffer{}, Err: &bytes.Buffer{}}),
		app.Module,
		fx.Populate(&root),
	)
	require.NoError(t, application.Err())
	return root
}

func TestAppGraph_RegistersSetupCommand(t *testing.T) {
	root := buildRoot(t)

	var found *cobra.Command
	for _, c := range root.Commands() {
		if c.Name() == "setup" {
			found = c
		}
	}

	require.NotNil(t, found, "clodus setup is registered in the application graph")
	assert.Equal(t, "true", found.Annotations[cli.AnnotationNoStorage])
	assert.False(t, cli.NeedsStorage(root, []string{"setup", "--check"}), "setup runs without the state store")
	for _, flag := range []string{
		"answers", "yes", "check", "json", "purge-credentials", "source", "root", "codex-config", "binary",
		"searxng", "allow-public-searxng", "providers", "clients",
	} {
		assert.NotNil(t, found.Flags().Lookup(flag), "flag --%s", flag)
	}
}

func TestSetupCommand_HelpWorksWithoutStorage(t *testing.T) {
	t.Chdir(t.TempDir())
	var out, errOut bytes.Buffer

	code := app.Run(context.Background(), []string{"setup", "--help"}, app.IO{In: bytes.NewReader(nil), Out: &out, Err: &errOut})

	assert.Equal(t, cli.ExitOK, code, errOut.String())
	assert.Contains(t, out.String(), "--answers")
	assert.Contains(t, out.String(), "--check")
	cwd, err := os.Getwd()
	require.NoError(t, err)
	_, serr := os.Stat(filepath.Join(cwd, ".clodus"))
	assert.True(t, os.IsNotExist(serr), "no state database or audit log is created for help")
}

// EN: xRunCall is one recorded program run of xFakeRunner.
// RU: xRunCall - один записанный запуск программы в xFakeRunner.
type xRunCall struct {
	Dir  string
	Name string
	Args []string
}

// EN: xFakeRunner records the runs and answers them through the optional handler.
// RU: xFakeRunner записывает запуски и отвечает на них через необязательный обработчик.
type xFakeRunner struct {
	mu      sync.Mutex
	calls   []xRunCall
	handler func(xRunCall) ([]byte, error)
}

func (r *xFakeRunner) Run(_ context.Context, dir, name string, args ...string) ([]byte, error) {
	call := xRunCall{Dir: dir, Name: name, Args: append([]string(nil), args...)}
	r.mu.Lock()
	r.calls = append(r.calls, call)
	h := r.handler
	r.mu.Unlock()
	if h != nil {
		return h(call)
	}
	return []byte("ok\n"), nil
}

func (r *xFakeRunner) names() []string {
	r.mu.Lock()
	defer r.mu.Unlock()
	var out []string
	for _, c := range r.calls {
		out = append(out, c.Name+" "+strings.Join(c.Args, " "))
	}
	return out
}

// EN: xFakeKeys is an in-memory keychain with injectable errors.
// RU: xFakeKeys - keychain в памяти с внедряемыми ошибками.
type xFakeKeys struct {
	items  map[string]string
	setErr error
	getErr error
	delErr error
	sets   []string
	dels   []string
}

func newXFakeKeys() *xFakeKeys { return &xFakeKeys{items: map[string]string{}} }

func (k *xFakeKeys) Set(service, account, value string) error {
	if k.setErr != nil {
		return k.setErr
	}
	k.items[service+"/"+account] = value
	k.sets = append(k.sets, service+"/"+account)
	return nil
}

func (k *xFakeKeys) Get(service, account string) (string, error) {
	if k.getErr != nil {
		return "", k.getErr
	}
	v, ok := k.items[service+"/"+account]
	if !ok {
		return "", secrets.ErrNotFound
	}
	return v, nil
}

func (k *xFakeKeys) Delete(service, account string) error {
	k.dels = append(k.dels, service+"/"+account)
	return k.delErr
}

// EN: xFailWriter accepts a number of writes and then fails every write.
// RU: xFailWriter принимает заданное число записей, а затем отклоняет каждую.
type xFailWriter struct {
	okWrites int
}

func (w *xFailWriter) Write(p []byte) (int, error) {
	if w.okWrites <= 0 {
		return 0, errors.New("write refused")
	}
	w.okWrites--
	return len(p), nil
}

// EN: xFixture is a project, a source directory and a Codex directory in a temporary tree with fake outside dependencies.
// RU: xFixture - проект, каталог источника и каталог Codex во временном дереве с поддельными внешними зависимостями.
type xFixture struct {
	root, source, codexCfg string
	out, errOut            *bytes.Buffer
	runner                 *xFakeRunner
	keys                   *xFakeKeys
	paths                  map[string]bool
	vars                   map[string]string
	probe                  func(context.Context, rconfig.SearXNGSettings) backends.Health
	secret                 func() (string, error)
	in                     io.Reader
}

func xNewFixture(t *testing.T) *xFixture {
	t.Helper()
	base := t.TempDir()
	f := &xFixture{
		root:     filepath.Join(base, "project"),
		source:   filepath.Join(base, "source"),
		codexCfg: filepath.Join(base, "codex", "config.toml"),
		out:      &bytes.Buffer{},
		errOut:   &bytes.Buffer{},
		runner:   &xFakeRunner{},
		keys:     newXFakeKeys(),
		paths:    map[string]bool{"docker": true, "claude": true, "codex": true, "gh": true, "clodus": true},
		vars:     map[string]string{},
		in:       strings.NewReader(""),
		probe: func(context.Context, rconfig.SearXNGSettings) backends.Health {
			return backends.Health{Status: backends.StatusOK, Message: "fake"}
		},
	}
	require.NoError(t, os.MkdirAll(f.root, 0o755))
	f.installAgent(t, f.source)
	return f
}

// EN: installAgent copies the researcher definition of the repository into dir/agents/researcher.
// RU: installAgent копирует определение researcher из репозитория в dir/agents/researcher.
func (f *xFixture) installAgent(t *testing.T, dir string) {
	t.Helper()
	target := filepath.Join(dir, "agents", "researcher")
	require.NoError(t, os.MkdirAll(target, 0o755))
	for _, name := range []string{"agent.yaml", "prompt.md"} {
		data, err := os.ReadFile(filepath.Join("..", "..", "agents", "researcher", name))
		require.NoError(t, err)
		require.NoError(t, os.WriteFile(filepath.Join(target, name), data, 0o644))
	}
}

func (f *xFixture) env() setup.Env {
	return setup.Env{
		Root:        f.root,
		Source:      f.source,
		CodexConfig: f.codexCfg,
		LookPath: func(name string) (string, error) {
			if f.paths[name] {
				return "/fake/bin/" + name, nil
			}
			return "", errors.New("not found: " + name)
		},
		LookupEnv: func(name string) (string, bool) {
			v, ok := f.vars[name]
			return v, ok
		},
		Runner:     f.runner,
		Keys:       f.keys,
		Probe:      f.probe,
		ReadSecret: f.secret,
		In:         f.in,
		Out:        f.out,
		Err:        f.errOut,
		Now:        func() time.Time { return time.Date(2026, 10, 16, 12, 0, 0, 0, time.UTC) },
	}
}

func (f *xFixture) configPath() string { return filepath.Join(f.root, ".clodus", "config.yaml") }

func xWriteFile(t *testing.T, path, content string, mode os.FileMode) {
	t.Helper()
	require.NoError(t, os.MkdirAll(filepath.Dir(path), 0o755))
	require.NoError(t, os.WriteFile(path, []byte(content), mode))
}

func xReadFile(t *testing.T, path string) string {
	t.Helper()
	data, err := os.ReadFile(path)
	require.NoError(t, err)
	return string(data)
}

func xAnswers(providers []string, clients ...string) setup.Answers {
	return setup.Answers{Version: setup.AnswersVersion, Providers: providers, Clients: clients}
}

// EN: xRunCmd runs `clodus setup` over the fixture; the paths come from the fixture unless the arguments override them.
// RU: xRunCmd запускает `clodus setup` над окружением fixture; пути берутся из fixture, если аргументы их не переопределяют.
func xRunCmd(t *testing.T, f *xFixture, in string, withSource bool, args ...string) (stdout, stderr string, err error) {
	t.Helper()
	newEnv := func(s setup.Streams) setup.Env {
		e := f.env()
		e.Root, e.Source, e.CodexConfig = "", "", ""
		e.In, e.Out, e.Err = s.In, s.Out, s.Err
		return e
	}
	cmd := setup.NewCommandWithEnv(newEnv).Cmd
	cmd.SilenceUsage = true
	cmd.SilenceErrors = true
	var out, errOut bytes.Buffer
	cmd.SetIn(strings.NewReader(in))
	cmd.SetOut(&out)
	cmd.SetErr(&errOut)
	full := []string{"--root", f.root, "--codex-config", f.codexCfg}
	if withSource {
		full = append(full, "--source", f.source)
	}
	cmd.SetArgs(append(full, args...))
	err = cmd.ExecuteContext(context.Background())
	return out.String(), errOut.String(), err
}

func xAnswersFile(t *testing.T, text string) string {
	t.Helper()
	path := filepath.Join(t.TempDir(), "answers.yaml")
	require.NoError(t, os.WriteFile(path, []byte(text), 0o644))
	return path
}

// EN: DefaultEnv returns working adapters over the process environment.
// RU: DefaultEnv возвращает рабочие адаптеры над окружением процесса.
func TestDefaultEnv_RunnerReturnsStandardOutput(t *testing.T) {
	env := setup.DefaultEnv(setup.Streams{In: strings.NewReader(""), Out: &bytes.Buffer{}, Err: &bytes.Buffer{}})

	out, err := env.Runner.Run(context.Background(), t.TempDir(), "echo", "alpha", "beta")

	require.NoError(t, err)
	assert.Equal(t, "alpha beta\n", string(out))
}

func TestDefaultEnv_RunnerReportsFailureOfProgram(t *testing.T) {
	env := setup.DefaultEnv(setup.Streams{})

	out, err := env.Runner.Run(context.Background(), t.TempDir(), "false")

	require.Error(t, err)
	assert.Contains(t, err.Error(), "run false")
	assert.Empty(t, out)
}

func TestDefaultEnv_RunnerReportsMissingProgram(t *testing.T) {
	env := setup.DefaultEnv(setup.Streams{})

	_, err := env.Runner.Run(context.Background(), t.TempDir(), "clodus-program-that-does-not-exist")

	require.Error(t, err)
	assert.Contains(t, err.Error(), "run clodus-program-that-does-not-exist")
}

func TestDefaultEnv_RunnerRunsInGivenDirectory(t *testing.T) {
	env := setup.DefaultEnv(setup.Streams{})
	dir := t.TempDir()

	out, err := env.Runner.Run(context.Background(), dir, "pwd")

	require.NoError(t, err)
	want, rerr := filepath.EvalSymlinks(dir)
	require.NoError(t, rerr)
	got, rerr := filepath.EvalSymlinks(strings.TrimSpace(string(out)))
	require.NoError(t, rerr)
	assert.Equal(t, want, got)
}

func TestDefaultEnv_ExposesStreamsLookupsAndClock(t *testing.T) {
	in := strings.NewReader("")
	var out, errOut bytes.Buffer
	t.Setenv("CLODUS_X_PROBE_VAR", "value-1")

	env := setup.DefaultEnv(setup.Streams{In: in, Out: &out, Err: &errOut})

	assert.Equal(t, ".", env.Root)
	assert.Same(t, in, env.In)
	assert.Same(t, &out, env.Out)
	assert.Same(t, &errOut, env.Err)
	assert.Nil(t, env.ReadSecret, "a reader that is not a terminal has no secret reader")
	v, ok := env.LookupEnv("CLODUS_X_PROBE_VAR")
	assert.True(t, ok)
	assert.Equal(t, "value-1", v)
	_, ok = env.LookupEnv("CLODUS_X_UNSET_VAR")
	assert.False(t, ok)
	path, err := env.LookPath("echo")
	require.NoError(t, err)
	assert.NotEmpty(t, path)
	_, err = env.LookPath("clodus-program-that-does-not-exist")
	assert.Error(t, err)
	assert.WithinDuration(t, time.Now(), env.Now(), time.Minute)
	assert.NotNil(t, env.Keys)
}

func TestDefaultEnv_RegularFileInputHasNoSecretReader(t *testing.T) {
	file, err := os.Open(os.DevNull)
	require.NoError(t, err)
	t.Cleanup(func() { _ = file.Close() })

	env := setup.DefaultEnv(setup.Streams{In: file})

	assert.Nil(t, env.ReadSecret)
}

func TestDefaultEnv_ProbeAcceptsInstanceWithResults(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = io.WriteString(w, `{"results":[]}`)
	}))
	t.Cleanup(srv.Close)
	env := setup.DefaultEnv(setup.Streams{})

	h := env.Probe(context.Background(), rconfig.SearXNGSettings{BaseURL: srv.URL})

	assert.Equal(t, backends.StatusOK, h.Status, h.Message)
}

func TestDefaultEnv_ProbeRejectsJSONWithoutResults(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = io.WriteString(w, `{"answer":"hello"}`)
	}))
	t.Cleanup(srv.Close)
	env := setup.DefaultEnv(setup.Streams{})

	h := env.Probe(context.Background(), rconfig.SearXNGSettings{BaseURL: srv.URL})

	assert.NotEqual(t, backends.StatusOK, h.Status)
	assert.Equal(t, backends.StatusMisconfigured, h.Status)
	assert.NotEmpty(t, h.Message)
}

func TestDefaultEnv_ProbeReportsClosedPortUnreachable(t *testing.T) {
	srv := httptest.NewServer(http.NotFoundHandler())
	url := srv.URL
	srv.Close()
	env := setup.DefaultEnv(setup.Streams{})

	h := env.Probe(context.Background(), rconfig.SearXNGSettings{BaseURL: url})

	assert.Equal(t, backends.StatusUnreachable, h.Status, h.Message)
}

func TestDefaultEnv_ProbeReportsServerErrorAsError(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusInternalServerError)
	}))
	t.Cleanup(srv.Close)
	env := setup.DefaultEnv(setup.Streams{})

	h := env.Probe(context.Background(), rconfig.SearXNGSettings{BaseURL: srv.URL})

	assert.Equal(t, backends.StatusError, h.Status, h.Message)
}

func TestDefaultEnv_ProbeRejectsMisconfiguredSettings(t *testing.T) {
	env := setup.DefaultEnv(setup.Streams{})

	for name, settings := range map[string]rconfig.SearXNGSettings{
		"empty url":      {},
		"wrong scheme":   {BaseURL: "ftp://127.0.0.1:1"},
		"public address": {BaseURL: "http://8.8.8.8:1"},
		"credentials":    {BaseURL: "http://user:pass@127.0.0.1:1"},
	} {
		t.Run(name, func(t *testing.T) {
			h := env.Probe(context.Background(), settings)

			assert.Equal(t, backends.StatusMisconfigured, h.Status, h.Message)
			assert.NotEmpty(t, h.Message)
		})
	}
}

// EN: The command prints a summary of the changed files and works from the default source directory.
// RU: Команда печатает сводку измененных файлов и работает от каталога источника по умолчанию.
func TestSetupCommand_SummaryListsChangedFilesThenReportsNoChange(t *testing.T) {
	f := xNewFixture(t)
	file := xAnswersFile(t, "version: 1\nproviders: [arxiv]\nclients: [claude]\n")

	out, _, err := xRunCmd(t, f, "", true, "--answers", file, "--yes")
	require.NoError(t, err)
	assert.Contains(t, out, "setup complete: 3 file(s) changed\n")
	assert.Contains(t, out, "  .mcp.json\n")
	assert.Contains(t, out, "  "+filepath.Join(".clodus", "config.yaml")+"\n")

	out, _, err = xRunCmd(t, f, "", true, "--answers", file, "--yes")
	require.NoError(t, err)
	assert.Equal(t, "setup complete: no file changed\n", out)
}

func TestSetupCommand_SummaryWriteFailureIsReported(t *testing.T) {
	f := xNewFixture(t)
	f.out = &bytes.Buffer{}
	newEnv := func(s setup.Streams) setup.Env {
		e := f.env()
		e.Out = &xFailWriter{}
		e.In, e.Err = s.In, s.Err
		return e
	}
	cmd := setup.NewCommandWithEnv(newEnv).Cmd
	cmd.SilenceUsage, cmd.SilenceErrors = true, true
	cmd.SetOut(io.Discard)
	cmd.SetErr(io.Discard)
	file := xAnswersFile(t, "version: 1\nproviders: [arxiv]\nclients: []\n")
	cmd.SetArgs([]string{"--root", f.root, "--source", f.source, "--answers", file, "--yes"})

	err := cmd.ExecuteContext(context.Background())

	require.Error(t, err)
	assert.Contains(t, err.Error(), "write summary")
}

func TestSetupCommand_DefaultSourceIsProjectRootWithAgent(t *testing.T) {
	f := xNewFixture(t)
	f.installAgent(t, f.root)
	file := xAnswersFile(t, "version: 1\nproviders: []\nclients: [claude]\n")

	_, _, err := xRunCmd(t, f, "", false, "--answers", file, "--yes")

	require.NoError(t, err)
	assert.FileExists(t, filepath.Join(f.root, ".claude", "agents", "researcher.md"))
}

func TestSetupCommand_DefaultSourceFallsBackToUserDataDirectory(t *testing.T) {
	tests := []struct {
		name string
		prep func(t *testing.T, f *xFixture, data string)
	}{
		{"xdg data home", func(t *testing.T, f *xFixture, data string) {
			f.vars["XDG_DATA_HOME"] = data
		}},
		{"home local share", func(t *testing.T, _ *xFixture, data string) {
			t.Setenv("HOME", filepath.Dir(filepath.Dir(data)))
		}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			f := xNewFixture(t)
			home := t.TempDir()
			data := filepath.Join(home, ".local", "share")
			f.installAgent(t, filepath.Join(data, "clodus"))
			tt.prep(t, f, data)
			file := xAnswersFile(t, "version: 1\nproviders: []\nclients: [claude]\n")

			_, _, err := xRunCmd(t, f, "", false, "--answers", file, "--yes")

			require.NoError(t, err)
			assert.FileExists(t, filepath.Join(f.root, ".claude", "agents", "researcher.md"))
		})
	}
}

func TestSetupCommand_DefaultSourceWithoutAgentFailsToLoadIt(t *testing.T) {
	tests := []struct {
		name string
		prep func(t *testing.T, f *xFixture)
	}{
		{"no definition anywhere", func(t *testing.T, f *xFixture) { f.vars["XDG_DATA_HOME"] = t.TempDir() }},
		{"home is not defined", func(t *testing.T, _ *xFixture) { t.Setenv("HOME", "") }},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			f := xNewFixture(t)
			tt.prep(t, f)
			file := xAnswersFile(t, "version: 1\nproviders: []\nclients: [claude]\n")

			_, _, err := xRunCmd(t, f, "", false, "--answers", file, "--yes")

			require.Error(t, err)
			assert.Contains(t, err.Error(), "load agent definition")
		})
	}
}

func TestSetupCommand_CheckPrintsTextAndJSONReports(t *testing.T) {
	f := xNewFixture(t)
	file := xAnswersFile(t, "version: 1\nproviders: [arxiv]\nclients: [claude]\n")
	_, _, err := xRunCmd(t, f, "", true, "--answers", file, "--yes")
	require.NoError(t, err)

	out, _, err := xRunCmd(t, f, "", true, "--check", "--clients", "claude")
	require.NoError(t, err)
	assert.Contains(t, out, "binary")
	assert.Contains(t, out, "registered with the researcher form")

	out, _, err = xRunCmd(t, f, "", true, "--check", "--json", "--clients", "claude")
	require.NoError(t, err)
	var report setup.Report
	require.NoError(t, json.Unmarshal([]byte(out), &report))
	assert.True(t, report.OK)
	assert.Equal(t, setup.ReportVersion, report.Version)
}

func TestSetupCommand_CheckFailsWhenComponentIsNotOK(t *testing.T) {
	f := xNewFixture(t)
	f.paths["clodus"] = false

	out, _, err := xRunCmd(t, f, "", true, "--check", "--binary", "clodus-x")

	require.Error(t, err)
	assert.Contains(t, err.Error(), "setup check")
	assert.Contains(t, out, "clodus-x is not on the path")
}

func TestSetupCommand_CheckReportWriteFailureIsReported(t *testing.T) {
	tests := []struct {
		name string
		args []string
	}{
		{"text", []string{"--check"}},
		{"json", []string{"--check", "--json"}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			f := xNewFixture(t)
			newEnv := func(setup.Streams) setup.Env {
				e := f.env()
				e.Out = &xFailWriter{}
				return e
			}
			cmd := setup.NewCommandWithEnv(newEnv).Cmd
			cmd.SilenceUsage, cmd.SilenceErrors = true, true
			cmd.SetArgs(append([]string{"--root", f.root}, tt.args...))

			err := cmd.ExecuteContext(context.Background())

			require.Error(t, err)
			assert.Contains(t, err.Error(), "write check report")
		})
	}
}

func TestSetupCommand_SearXNGFlagValues(t *testing.T) {
	tests := []struct {
		name     string
		value    string
		wantRuns int
		wantURL  string
	}{
		{"none", "NONE", 0, ""},
		{"empty", "", 0, ""},
		{"managed", " Managed ", 2, "http://127.0.0.1:8888"},
		{"external", "http://127.0.0.1:18080", 0, "http://127.0.0.1:18080"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			f := xNewFixture(t)

			_, _, err := xRunCmd(t, f, "", true, "--searxng", tt.value, "--providers", "arxiv", "--clients", "")

			require.NoError(t, err)
			assert.Len(t, f.runner.names(), tt.wantRuns)
			sel, serr := setup.ReadSelection(f.configPath())
			require.NoError(t, serr)
			if tt.wantURL == "" {
				assert.NotContains(t, sel.Providers, setup.SearXNGID)
				return
			}
			assert.Contains(t, sel.Providers, setup.SearXNGID)
			assert.Contains(t, sel.SearXNG.BaseURL, "http://127.0.0.1:")
		})
	}
}

func TestSetupCommand_PublicSearXNGNeedsFlag(t *testing.T) {
	f := xNewFixture(t)

	_, _, err := xRunCmd(t, f, "", true, "--searxng", "http://203.0.113.9:8080", "--providers", "arxiv", "--clients", "")
	require.Error(t, err)
	assert.ErrorIs(t, err, setup.ErrInvalidAnswers)

	_, _, err = xRunCmd(t, f, "", true, "--searxng", "http://203.0.113.9:8080", "--allow-public-searxng", "--providers", "arxiv", "--clients", "")
	require.NoError(t, err)
	sel, serr := setup.ReadSelection(f.configPath())
	require.NoError(t, serr)
	assert.True(t, sel.SearXNG.AllowPublic)
}

func TestSetupCommand_AnswersSourceErrors(t *testing.T) {
	tests := []struct {
		name string
		prep func(t *testing.T) []string
		want string
	}{
		{"missing answers file", func(t *testing.T) []string {
			return []string{"--answers", filepath.Join(t.TempDir(), "absent.yaml"), "--yes"}
		}, "open answers file"},
		{"invalid answers file", func(t *testing.T) []string {
			return []string{"--answers", xAnswersFile(t, "version: [1\n"), "--yes"}
		}, ""},
		{"yes without source", func(*testing.T) []string { return []string{"--yes"} }, "--yes needs an answers source"},
		{"clients missing", func(*testing.T) []string { return []string{"--providers", "arxiv"} }, "missing required answer: clients"},
		{"providers missing", func(*testing.T) []string { return []string{"--clients", "claude"} }, "missing required answer: providers"},
		{"unknown provider", func(*testing.T) []string { return []string{"--providers", "nope", "--clients", ""} }, "providers[0] is not a provider of the catalog"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			f := xNewFixture(t)

			_, _, err := xRunCmd(t, f, "", true, tt.prep(t)...)

			require.Error(t, err)
			assert.Contains(t, err.Error(), tt.want)
		})
	}
}

func TestSetupCommand_InteractiveRunAppliesTypedAnswers(t *testing.T) {
	f := xNewFixture(t)
	in := "none\narxiv\nclaude\n"

	out, _, err := xRunCmd(t, f, in, true)

	require.NoError(t, err)
	assert.Contains(t, out, "Providers to enable")
	sel, serr := setup.ReadSelection(f.configPath())
	require.NoError(t, serr)
	assert.Equal(t, []string{"arxiv"}, sel.Providers)
	assert.FileExists(t, filepath.Join(f.root, ".mcp.json"))
}

func TestSetupCommand_PurgeFlagDeletesKeysOfRemovedProviders(t *testing.T) {
	f := xNewFixture(t)
	first := xAnswersFile(t, "version: 1\nproviders: [context7, arxiv]\nclients: []\n")
	second := xAnswersFile(t, "version: 1\nproviders: [arxiv]\nclients: []\n")
	_, _, err := xRunCmd(t, f, "", true, "--answers", first, "--yes")
	require.NoError(t, err)
	assert.Empty(t, f.keys.dels)

	_, _, err = xRunCmd(t, f, "", true, "--answers", second, "--yes", "--purge-credentials")

	require.NoError(t, err)
	assert.Equal(t, []string{"clodus/context7-api-key"}, f.keys.dels)
}

func TestSetupCommand_BinaryFlagIsWrittenIntoRegistration(t *testing.T) {
	f := xNewFixture(t)
	file := xAnswersFile(t, "version: 1\nproviders: []\nclients: [claude]\n")

	_, _, err := xRunCmd(t, f, "", true, "--answers", file, "--yes", "--binary", "/opt/clodus/bin/clodus")

	require.NoError(t, err)
	assert.Contains(t, xReadFile(t, filepath.Join(f.root, ".mcp.json")), "/opt/clodus/bin/clodus")
}

func TestNewCommand_BuildsSetupCommandOverRealEnvironment(t *testing.T) {
	cmd := setup.NewCommand()

	require.NotNil(t, cmd.Cmd)
	assert.Equal(t, "setup", cmd.Cmd.Name())
	assert.Equal(t, "true", cmd.Cmd.Annotations[cli.AnnotationNoStorage])
}

// EN: ApplyConfig and ReadSelection reject unusable files and keep the user content of usable ones.
// RU: ApplyConfig и ReadSelection отклоняют непригодные файлы и сохраняют пользовательское содержимое пригодных.
func TestApplyConfig_RejectsUnusableFilesWithoutWriting(t *testing.T) {
	change := setup.NewConfigChange([]string{"arxiv"}, nil)
	tests := []struct {
		name    string
		content string
		want    string
	}{
		{"invalid yaml", "research: [unclosed\n", "decode"},
		{"top level sequence", "- a\n- b\n", "the top level is not a mapping"},
		{"research is a string", "research: text\n", "research is not a mapping"},
		{"order is a string", "research:\n  order: text\n", "order is not a mapping"},
		{"limits is a list", "research:\n  limits: [a]\n", "limits is not a mapping"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			path := filepath.Join(t.TempDir(), "config.yaml")
			xWriteFile(t, path, tt.content, 0o644)

			changed, err := setup.ApplyConfig(path, change)

			require.Error(t, err)
			assert.False(t, changed)
			assert.Contains(t, err.Error(), tt.want)
			assert.Equal(t, tt.content, xReadFile(t, path), "the file is not rewritten")
		})
	}
}

func TestApplyConfig_FailsWhenPathCannotBeReadOrCreated(t *testing.T) {
	change := setup.NewConfigChange([]string{"arxiv"}, nil)
	dir := t.TempDir()
	blocker := filepath.Join(dir, "blocker")
	xWriteFile(t, blocker, "plain file", 0o644)
	big := filepath.Join(dir, "big.yaml")
	xWriteFile(t, big, strings.Repeat("# filler line\n", 100000), 0o644)

	tests := []struct {
		name string
		path string
		want string
	}{
		{"parent is a file", filepath.Join(blocker, "sub", "config.yaml"), blocker},
		{"path is a directory", dir, "read"},
		{"file is oversized", big, "larger than"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			changed, err := setup.ApplyConfig(tt.path, change)

			require.Error(t, err)
			assert.False(t, changed)
			assert.Contains(t, err.Error(), tt.want)
		})
	}
	assert.Equal(t, "plain file", xReadFile(t, blocker))
}

func TestApplyConfig_ParentCannotBeCreatedUnderRegularFile(t *testing.T) {
	dir := t.TempDir()
	blocker := filepath.Join(dir, "blocker")
	xWriteFile(t, blocker, "plain file", 0o644)

	changed, err := setup.ApplyConfig(filepath.Join(blocker, "config.yaml"), setup.NewConfigChange(nil, nil))

	require.Error(t, err)
	assert.False(t, changed)
}

func TestApplyConfig_AcceptsEmptyAndNullDocuments(t *testing.T) {
	for name, content := range map[string]string{"empty file": "", "null document": "null\n", "empty research": "research:\n", "comment only": "# nothing here\n"} {
		t.Run(name, func(t *testing.T) {
			path := filepath.Join(t.TempDir(), "config.yaml")
			xWriteFile(t, path, content, 0o644)

			changed, err := setup.ApplyConfig(path, setup.NewConfigChange([]string{"arxiv"}, nil))

			require.NoError(t, err)
			assert.True(t, changed)
			sel, serr := setup.ReadSelection(path)
			require.NoError(t, serr)
			assert.Equal(t, []string{"arxiv"}, sel.Providers)
		})
	}
}

func TestApplyConfig_KeepsCommentsOtherKeysAndModeAndIsIdempotent(t *testing.T) {
	path := filepath.Join(t.TempDir(), "config.yaml")
	xWriteFile(t, path, "# top comment\nstorage:\n  path: data.db # keep\nresearch:\n  # research comment\n  timeout: 5\n  limits:\n    other-id: {rate: 1}\n", 0o600)
	change := setup.NewConfigChange([]string{"arxiv", "context7"}, nil)

	changed, err := setup.ApplyConfig(path, change)
	require.NoError(t, err)
	require.True(t, changed)
	text := xReadFile(t, path)
	assert.Contains(t, text, "# top comment")
	assert.Contains(t, text, "path: data.db # keep")
	assert.Contains(t, text, "# research comment")
	assert.Contains(t, text, "timeout: 5")
	assert.Contains(t, text, "other-id:")
	assert.Contains(t, text, "providers: [arxiv, context7]")
	info, err := os.Stat(path)
	require.NoError(t, err)
	assert.Equal(t, os.FileMode(0o600), info.Mode().Perm(), "the mode of an existing file is kept")

	changed, err = setup.ApplyConfig(path, change)
	require.NoError(t, err)
	assert.False(t, changed, "identical content leaves the file alone")
	assert.Equal(t, text, xReadFile(t, path))
	entries, err := os.ReadDir(filepath.Dir(path))
	require.NoError(t, err)
	assert.Len(t, entries, 1, "no temporary file stays")
}

func TestApplyConfig_ReplacesAndRemovesOwnedEntries(t *testing.T) {
	path := filepath.Join(t.TempDir(), "config.yaml")
	first := setup.NewConfigChange([]string{"arxiv", "deepwiki"}, &rconfig.SearXNGSettings{BaseURL: "http://127.0.0.1:18080"})
	_, err := setup.ApplyConfig(path, first)
	require.NoError(t, err)
	sel, err := setup.ReadSelection(path)
	require.NoError(t, err)
	assert.Equal(t, "http://127.0.0.1:18080", sel.SearXNG.BaseURL)

	second := setup.NewConfigChange([]string{"arxiv"}, &rconfig.SearXNGSettings{BaseURL: "http://127.0.0.1:19090", AllowPublic: true})
	changed, err := setup.ApplyConfig(path, second)
	require.NoError(t, err)
	require.True(t, changed)
	sel, err = setup.ReadSelection(path)
	require.NoError(t, err)
	assert.Equal(t, rconfig.SearXNGSettings{BaseURL: "http://127.0.0.1:19090", AllowPublic: true}, sel.SearXNG)
	assert.Equal(t, []string{"arxiv", "searxng"}, sel.Providers)
	assert.NotContains(t, xReadFile(t, path), "deepwiki: {", "the limit of a removed provider is dropped")

	changed, err = setup.ApplyConfig(path, setup.NewConfigChange(nil, nil))
	require.NoError(t, err)
	require.True(t, changed)
	text := xReadFile(t, path)
	assert.NotContains(t, text, "searxng:")
	assert.NotContains(t, text, "limits:", "an empty limits mapping is removed")
	sel, err = setup.ReadSelection(path)
	require.NoError(t, err)
	assert.Empty(t, sel.Providers)
}

func TestNewConfigChange_OrdersProvidersAndFiltersClasses(t *testing.T) {
	searxng := &rconfig.SearXNGSettings{BaseURL: "http://127.0.0.1:8888"}

	change := setup.NewConfigChange([]string{"github-search", "unknown", "arxiv"}, searxng)

	assert.Equal(t, []string{"arxiv", "github-search", "searxng"}, change.Providers)
	require.NotNil(t, change.SearXNG)
	assert.NotSame(t, searxng, change.SearXNG, "the settings are copied")
	assert.Equal(t, []string{"github-search"}, change.Order["code"])
	assert.Equal(t, []string{"searxng"}, change.Order["web"])
	assert.Equal(t, []string{"arxiv", "searxng"}, change.Order["paper"])
	assert.Equal(t, []string{"searxng"}, change.Order["docs"])
	assert.Contains(t, change.Limits, "arxiv")
	assert.Contains(t, change.Limits, "github-search")
	assert.NotContains(t, change.Limits, "unknown")
}

func TestReadSelection_ReportsMissingBrokenAndOversizedFiles(t *testing.T) {
	dir := t.TempDir()
	broken := filepath.Join(dir, "broken.yaml")
	xWriteFile(t, broken, "research: [unclosed\n", 0o644)
	big := filepath.Join(dir, "big.yaml")
	xWriteFile(t, big, strings.Repeat("# filler line\n", 100000), 0o644)

	sel, err := setup.ReadSelection(filepath.Join(dir, "absent.yaml"))
	require.NoError(t, err)
	assert.Equal(t, setup.Selection{}, sel)

	_, err = setup.ReadSelection(broken)
	require.Error(t, err)
	assert.Contains(t, err.Error(), "decode")

	_, err = setup.ReadSelection(big)
	require.Error(t, err)
	assert.Contains(t, err.Error(), "larger than")

	_, err = setup.ReadSelection(dir)
	require.Error(t, err)
}

// EN: CodexConfigPath picks the override, then CODEX_HOME, then HOME.
// RU: CodexConfigPath выбирает переопределение, затем CODEX_HOME, затем HOME.
func TestCodexConfigPath_Precedence(t *testing.T) {
	lookup := func(vars map[string]string) func(string) (string, bool) {
		return func(name string) (string, bool) {
			v, ok := vars[name]
			return v, ok
		}
	}
	tests := []struct {
		name string
		env  setup.Env
		want string
	}{
		{"override", setup.Env{CodexConfig: "/x/override.toml", LookupEnv: lookup(map[string]string{"CODEX_HOME": "/c"})}, "/x/override.toml"},
		{"codex home", setup.Env{LookupEnv: lookup(map[string]string{"CODEX_HOME": "/c", "HOME": "/h"})}, filepath.Join("/c", "config.toml")},
		{"empty codex home falls to home", setup.Env{LookupEnv: lookup(map[string]string{"CODEX_HOME": "", "HOME": "/h"})}, filepath.Join("/h", ".codex", "config.toml")},
		{"home", setup.Env{LookupEnv: lookup(map[string]string{"HOME": "/h"})}, filepath.Join("/h", ".codex", "config.toml")},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := setup.CodexConfigPath(tt.env)

			require.NoError(t, err)
			assert.Equal(t, tt.want, got)
		})
	}
}

func TestCodexConfigPath_ReadsProcessEnvironmentWhenLookupIsNil(t *testing.T) {
	home := t.TempDir()
	t.Setenv("CODEX_HOME", "")
	t.Setenv("HOME", home)

	got, err := setup.CodexConfigPath(setup.Env{})
	require.NoError(t, err)
	assert.Equal(t, filepath.Join(home, ".codex", "config.toml"), got)

	t.Setenv("CODEX_HOME", filepath.Join(home, "custom"))
	got, err = setup.CodexConfigPath(setup.Env{})
	require.NoError(t, err)
	assert.Equal(t, filepath.Join(home, "custom", "config.toml"), got)
}

func TestCodexConfigPath_FallsBackToUserHomeAndReportsMissingHome(t *testing.T) {
	none := func(string) (string, bool) { return "", false }
	home := t.TempDir()
	t.Setenv("HOME", home)

	got, err := setup.CodexConfigPath(setup.Env{LookupEnv: none})
	require.NoError(t, err)
	assert.Equal(t, filepath.Join(home, ".codex", "config.toml"), got)

	t.Setenv("HOME", "")
	_, err = setup.CodexConfigPath(setup.Env{LookupEnv: none})
	require.Error(t, err)
	assert.Contains(t, err.Error(), "locate codex config")
}

const xClodusTable = "[mcp_servers.clodus]\ncommand = \"clodus\"\nargs = [\"serve\", \"--mcp\"]\n"

func TestMergeCodexTOML_ScannerCases(t *testing.T) {
	entry := setup.DefaultMCPEntry("clodus")
	tests := []struct {
		name string
		old  string
		want string
	}{
		{"empty file", "", xClodusTable},
		{"no trailing newline", "a = 1", "a = 1\n\n" + xClodusTable},
		{
			"multi-line basic string hides header", "[a]\ntext = \"\"\"\n[mcp_servers.clodus]\ncommand = \"x\"\n\"\"\"\n",
			"[a]\ntext = \"\"\"\n[mcp_servers.clodus]\ncommand = \"x\"\n\"\"\"\n\n" + xClodusTable,
		},
		{
			"multi-line literal string hides header", "[a]\ntext = '''\n[mcp_servers.clodus]\n'''\n",
			"[a]\ntext = '''\n[mcp_servers.clodus]\n'''\n\n" + xClodusTable,
		},
		{
			"escaped quotes keep a basic multi-line string open", "a = \"\"\"\nx \\\"\"\" still inside\n[mcp_servers.clodus]\n\"\"\"\n",
			"a = \"\"\"\nx \\\"\"\" still inside\n[mcp_servers.clodus]\n\"\"\"\n\n" + xClodusTable,
		},
		{
			"multi-line array hides nested header", "[a]\nlist = [\n  \"x\",\n  [1, 2],\n]\n[mcp_servers.clodus]\ncommand = \"old\"\n",
			"[a]\nlist = [\n  \"x\",\n  [1, 2],\n]\n" + xClodusTable,
		},
		{
			"inline table with brace in string", "a = { b = [1], c = \"}\" }\n[mcp_servers.clodus]\ncommand = \"old\"\n",
			"a = { b = [1], c = \"}\" }\n" + xClodusTable,
		},
		{
			"string with escaped quote and hash", "a = \"say \\\"[x]\\\" # not a comment\"\n[mcp_servers.clodus]\n",
			"a = \"say \\\"[x]\\\" # not a comment\"\n" + xClodusTable,
		},
		{"comment hides quotes", "# it's \"[x]\n[a]\nb = 'it\"s'\n", "# it's \"[x]\n[a]\nb = 'it\"s'\n\n" + xClodusTable},
		{"quoted header", "[mcp_servers.\"clodus\"]\ncommand = \"old\"\n[other]\nx = 1\n", xClodusTable + "[other]\nx = 1\n"},
		{"literal quoted sub-table", "['mcp_servers'.'clodus'.env]\nK = \"v\"\n", xClodusTable},
		{"spaced header keeps trailing comment lines", "[ mcp_servers . clodus ]\ncommand=\"old\"\n\n# note\n[x]\n", xClodusTable + "\n# note\n[x]\n"},
		{"array of tables header", "[[mcp_servers.clodus]]\ncommand = \"old\"\n", xClodusTable},
		{"header with trailing comment", "[mcp_servers.clodus] # mine\ncommand = \"old\"\n", xClodusTable},
		{"two spans share one replacement", "[mcp_servers.clodus]\na = 1\n[x]\nb = 2\n[mcp_servers.clodus.env]\nC = \"3\"\n", xClodusTable + "[x]\nb = 2\n"},
		{"unterminated quoted header is foreign", "[\"mcp_servers]\nz = 1\n", "[\"mcp_servers]\nz = 1\n\n" + xClodusTable},
		{"invalid escape in quoted header is foreign", "[\"a\\qb\".x]\nz = 1\n", "[\"a\\qb\".x]\nz = 1\n\n" + xClodusTable},
		{"unterminated literal header is foreign", "['mcp_servers]\n", "['mcp_servers]\n\n" + xClodusTable},
		{"empty header is foreign", "[]\nz = 1\n", "[]\nz = 1\n\n" + xClodusTable},
		{"header starting with dot is foreign", "[.x]\n", "[.x]\n\n" + xClodusTable},
		{"other server only", "[mcp_servers.other]\ncommand = \"x\"\n", "[mcp_servers.other]\ncommand = \"x\"\n\n" + xClodusTable},
		{"crlf lines", "[a]\r\nx = 1\r\n[mcp_servers.clodus]\r\ncommand = \"old\"\r\n", "[a]\r\nx = 1\r\n" + xClodusTable},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := setup.MergeCodexTOML([]byte(tt.old), entry)

			require.NoError(t, err)
			assert.Equal(t, tt.want, string(got))
			again, err := setup.MergeCodexTOML(got, entry)
			require.NoError(t, err)
			assert.Equal(t, string(got), string(again), "merging twice changes nothing")
		})
	}
}

func TestMergeCodexTOML_EscapesControlCharacters(t *testing.T) {
	entry := setup.MCPEntry{Command: "a\"b\\c\n\t\r\b\f\x01\x7f", Args: []string{"é", "x\ty"}}

	got, err := setup.MergeCodexTOML(nil, entry)

	require.NoError(t, err)
	assert.Equal(t, "[mcp_servers.clodus]\ncommand = \"a\\\"b\\\\c\\n\\t\\r\\b\\f\\u0001\\u007F\"\nargs = [\"é\", \"x\\ty\"]\n", string(got))
}

func TestMergeCodexTOML_RejectsInvalidUTF8(t *testing.T) {
	tests := map[string]setup.MCPEntry{
		"command":  {Command: "\xff", Args: nil},
		"argument": {Command: "clodus", Args: []string{"ok", "\xfe"}},
	}
	for name, entry := range tests {
		t.Run(name, func(t *testing.T) {
			_, err := setup.MergeCodexTOML([]byte("a = 1\n"), entry)

			require.Error(t, err)
			assert.Contains(t, err.Error(), "encode "+name)
		})
	}
}

// EN: Client registration reports unusable targets and keeps existing files safe.
// RU: Регистрация клиентов сообщает о непригодных целях и сохраняет существующие файлы.
func xLoadDef(t *testing.T, f *xFixture) *agentdef.Definition {
	t.Helper()
	def, err := agentdef.Load(filepath.Join(f.source, "agents", "researcher"))
	require.NoError(t, err)
	return def
}

func TestRegisterCodex_ConfigTargetProblems(t *testing.T) {
	entry := setup.DefaultMCPEntry("clodus")
	tests := []struct {
		name string
		path func(t *testing.T, dir string) string
		want string
	}{
		{"parent is a file", func(t *testing.T, dir string) string {
			xWriteFile(t, filepath.Join(dir, "blocker"), "x", 0o644)
			return filepath.Join(dir, "blocker", "config.toml")
		}, "read codex config"},
		{"config is a directory", func(t *testing.T, dir string) string {
			p := filepath.Join(dir, "config.toml")
			require.NoError(t, os.MkdirAll(p, 0o755))
			return p
		}, "read codex config"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			f := xNewFixture(t)
			f.codexCfg = tt.path(t, t.TempDir())

			changed, err := setup.RegisterCodex(f.env(), xLoadDef(t, f), entry)

			require.Error(t, err)
			assert.Empty(t, changed)
			assert.Contains(t, err.Error(), tt.want)
			assert.NoDirExists(t, filepath.Join(f.root, ".codex"), "the form is not installed after a failed config")
		})
	}
}

func TestRegisterCodex_InvalidEntryIsNotWritten(t *testing.T) {
	f := xNewFixture(t)
	xWriteFile(t, f.codexCfg, "a = 1\n", 0o600)

	_, err := setup.RegisterCodex(f.env(), xLoadDef(t, f), setup.MCPEntry{Command: "\xff"})

	require.Error(t, err)
	assert.Contains(t, err.Error(), "merge codex config")
	assert.Equal(t, "a = 1\n", xReadFile(t, f.codexCfg))
}

func TestRegisterCodex_ExistingBackupIsKeptAndConfigIsUpdated(t *testing.T) {
	f := xNewFixture(t)
	xWriteFile(t, f.codexCfg, "model = \"x\"\n", 0o640)
	xWriteFile(t, f.codexCfg+setup.BackupSuffix, "older backup\n", 0o600)

	changed, err := setup.RegisterCodex(f.env(), xLoadDef(t, f), setup.DefaultMCPEntry("clodus"))

	require.NoError(t, err)
	assert.Contains(t, changed, f.codexCfg)
	assert.Equal(t, "older backup\n", xReadFile(t, f.codexCfg+setup.BackupSuffix))
	assert.Equal(t, "model = \"x\"\n\n"+xClodusTable, xReadFile(t, f.codexCfg))
	info, err := os.Stat(f.codexCfg)
	require.NoError(t, err)
	assert.Equal(t, os.FileMode(0o640), info.Mode().Perm())
}

func TestRegisterCodex_WritesThroughSymlinkedConfig(t *testing.T) {
	f := xNewFixture(t)
	realDir := t.TempDir()
	realCfg := filepath.Join(realDir, "real.toml")
	xWriteFile(t, realCfg, "a = 1\n", 0o600)
	require.NoError(t, os.MkdirAll(filepath.Dir(f.codexCfg), 0o755))
	require.NoError(t, os.Symlink(realCfg, f.codexCfg))

	_, err := setup.RegisterCodex(f.env(), xLoadDef(t, f), setup.DefaultMCPEntry("clodus"))

	require.NoError(t, err)
	info, err := os.Lstat(f.codexCfg)
	require.NoError(t, err)
	assert.NotZero(t, info.Mode()&os.ModeSymlink, "the link stays a link")
	assert.Equal(t, "a = 1\n\n"+xClodusTable, xReadFile(t, realCfg))
	assert.Equal(t, "a = 1\n", xReadFile(t, realCfg+setup.BackupSuffix))
}

func TestRegisterCodex_FormInstallFailureIsReported(t *testing.T) {
	f := xNewFixture(t)
	xWriteFile(t, filepath.Join(f.root, ".codex"), "not a directory", 0o644)

	_, err := setup.RegisterCodex(f.env(), xLoadDef(t, f), setup.DefaultMCPEntry("clodus"))

	require.Error(t, err)
	assert.Contains(t, err.Error(), "install agent for codex")
}

func TestRegisterCodex_UnresolvableConfigPathIsReported(t *testing.T) {
	f := xNewFixture(t)
	f.codexCfg = ""
	t.Setenv("HOME", "")
	env := f.env()
	env.LookupEnv = func(string) (string, bool) { return "", false }

	_, err := setup.RegisterCodex(env, xLoadDef(t, f), setup.DefaultMCPEntry("clodus"))

	require.Error(t, err)
	assert.Contains(t, err.Error(), "locate codex config")
}

func TestRegisterClaude_TargetProblems(t *testing.T) {
	entry := setup.DefaultMCPEntry("clodus")
	tests := []struct {
		name string
		prep func(t *testing.T, root string)
		want string
	}{
		{"mcp file is a directory", func(t *testing.T, root string) {
			require.NoError(t, os.MkdirAll(filepath.Join(root, ".mcp.json"), 0o755))
		}, "read .mcp.json"},
		{"mcp file is not json", func(t *testing.T, root string) {
			xWriteFile(t, filepath.Join(root, ".mcp.json"), "{not json", 0o644)
		}, "parse .mcp.json"},
		{"agent directory is a file", func(t *testing.T, root string) {
			xWriteFile(t, filepath.Join(root, ".claude"), "x", 0o644)
		}, "install agent for claude"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			f := xNewFixture(t)
			tt.prep(t, f.root)

			_, err := setup.RegisterClaude(f.env(), xLoadDef(t, f), entry)

			require.Error(t, err)
			assert.Contains(t, err.Error(), tt.want)
		})
	}
}

func TestRegisterClaude_KeepsModeOfExistingFileAndSecondRunChangesNothing(t *testing.T) {
	f := xNewFixture(t)
	target := filepath.Join(f.root, ".mcp.json")
	xWriteFile(t, target, `{"mcpServers":{"other":{"command":"o"}},"keep":1}`, 0o600)

	changed, err := setup.RegisterClaude(f.env(), xLoadDef(t, f), setup.DefaultMCPEntry("clodus"))
	require.NoError(t, err)
	assert.Equal(t, ".mcp.json", changed[0])
	info, err := os.Stat(target)
	require.NoError(t, err)
	assert.Equal(t, os.FileMode(0o600), info.Mode().Perm())
	assert.Contains(t, xReadFile(t, target), `"other"`)

	changed, err = setup.RegisterClaude(f.env(), xLoadDef(t, f), setup.DefaultMCPEntry("clodus"))
	require.NoError(t, err)
	assert.Empty(t, changed)
}

func TestMergeMCPJSON_RejectsMalformedDocuments(t *testing.T) {
	tests := []struct {
		name string
		old  string
		want string
	}{
		{"trailing data", `{} {}`, "unexpected data"},
		{"top level array", `[]`, "not an object"},
		{"servers not an object", `{"mcpServers":[]}`, "mcpServers is not an object"},
		{"truncated", `{"mcpServers":`, "parse .mcp.json"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := setup.MergeMCPJSON([]byte(tt.old), setup.DefaultMCPEntry("clodus"))

			require.Error(t, err)
			assert.Contains(t, err.Error(), tt.want)
		})
	}
}

func TestMergeMCPJSON_BlankInputGivesStdioEntryWithoutHTMLEscaping(t *testing.T) {
	got, err := setup.MergeMCPJSON([]byte(" \n"), setup.MCPEntry{Command: "c<&>", Args: []string{"a"}})

	require.NoError(t, err)
	assert.Contains(t, string(got), `"command": "c<&>"`)
	assert.Contains(t, string(got), `"type": "stdio"`)
}

func TestDetectClients_UsesProcessPathWhenLookPathIsNil(t *testing.T) {
	t.Setenv("PATH", t.TempDir())

	found := setup.DetectClients(setup.Env{})

	assert.False(t, found[agentdef.ClientClaude])
	assert.False(t, found[agentdef.ClientCodex])
}

// EN: Apply covers its prerequisite, key, registration and purge branches.
// RU: Apply покрывает ветки предусловий, ключей, регистрации и очистки.
func TestApply_FailsWithoutAgentDefinition(t *testing.T) {
	f := xNewFixture(t)
	f.source = t.TempDir()

	_, err := setup.Apply(context.Background(), f.env(), xAnswers([]string{"arxiv"}, "claude"), setup.ApplyOptions{})

	require.Error(t, err)
	assert.Contains(t, err.Error(), "load agent definition")
	assert.NoFileExists(t, f.configPath())
}

func TestApply_RejectsInvalidAnswersAndInstanceURL(t *testing.T) {
	f := xNewFixture(t)

	_, err := setup.Apply(context.Background(), f.env(), xAnswers([]string{"nope"}), setup.ApplyOptions{})
	require.ErrorIs(t, err, setup.ErrInvalidAnswers)

	a := xAnswers([]string{"arxiv"})
	a.SearXNG = setup.SearXNGChoice{Mode: setup.ModeExternal, URL: "ftp://127.0.0.1"}
	_, err = setup.Apply(context.Background(), f.env(), a, setup.ApplyOptions{})
	require.ErrorIs(t, err, setup.ErrInvalidAnswers)
	assert.NoFileExists(t, f.configPath())
}

func TestApply_UnreadableConfigStopsBeforeAnyChange(t *testing.T) {
	f := xNewFixture(t)
	xWriteFile(t, f.configPath(), "research: [unclosed\n", 0o644)

	_, err := setup.Apply(context.Background(), f.env(), xAnswers([]string{"context7"}, "claude"), setup.ApplyOptions{})

	require.Error(t, err)
	assert.NoFileExists(t, filepath.Join(f.root, ".mcp.json"))
	assert.Empty(t, f.keys.sets)
}

func TestApply_ManagedSearXNGPrerequisiteAndStartFailures(t *testing.T) {
	managed := xAnswers([]string{"arxiv"})
	managed.SearXNG = setup.SearXNGChoice{Mode: setup.ModeManaged}
	tests := []struct {
		name string
		prep func(f *xFixture)
		want string
	}{
		{"docker missing", func(f *xFixture) { f.paths["docker"] = false }, "docker is not on the path"},
		{"compose missing", func(f *xFixture) {
			f.runner.handler = func(c xRunCall) ([]byte, error) { return []byte("no such command"), errors.New("exit 1") }
		}, "docker compose is not available"},
		{"start fails with long output", func(f *xFixture) {
			f.runner.handler = func(c xRunCall) ([]byte, error) {
				if strings.Contains(strings.Join(c.Args, " "), "up") {
					return []byte(strings.Repeat("x", 3000)), errors.New("exit 1")
				}
				return nil, nil
			}
		}, "start searxng with docker compose"},
		{"probe says no", func(f *xFixture) {
			f.probe = func(context.Context, rconfig.SearXNGSettings) backends.Health {
				return backends.Health{Status: backends.StatusUnreachable, Message: "down"}
			}
		}, "searxng health check: " + backends.StatusUnreachable + ": down"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			f := xNewFixture(t)
			tt.prep(f)

			_, err := setup.Apply(context.Background(), f.env(), managed, setup.ApplyOptions{})

			require.Error(t, err)
			assert.Contains(t, err.Error(), tt.want)
			assert.NoFileExists(t, f.configPath())
		})
	}
}

func TestApply_StartFailureTruncatesToolOutput(t *testing.T) {
	f := xNewFixture(t)
	f.runner.handler = func(c xRunCall) ([]byte, error) {
		if len(c.Args) > 0 && c.Args[0] == "compose" && len(c.Args) > 1 && c.Args[1] == "-f" {
			return []byte(strings.Repeat("y", 3000)), errors.New("exit 1")
		}
		return nil, nil
	}
	a := xAnswers([]string{"arxiv"})
	a.SearXNG = setup.SearXNGChoice{Mode: setup.ModeManaged}

	_, err := setup.Apply(context.Background(), f.env(), a, setup.ApplyOptions{})

	require.Error(t, err)
	assert.Contains(t, err.Error(), strings.Repeat("y", 2048)+"...")
	assert.NotContains(t, err.Error(), strings.Repeat("y", 2049))
}

func TestApply_KeyModes(t *testing.T) {
	tests := []struct {
		name      string
		creds     map[string]string
		keys      map[string]string
		vars      map[string]string
		paths     map[string]bool
		runner    func(xRunCall) ([]byte, error)
		wantKeys  []string
		wantWarns []string
	}{
		{
			name: "env value is stored", vars: map[string]string{"CLODUS_CONTEXT7_API_KEY": "from-env"},
			wantKeys: []string{"clodus/context7-api-key"},
		},
		{name: "env value missing warns", wantWarns: []string{"no key for context7"}},
		{
			name: "prompt value is stored", creds: map[string]string{"context7": "prompt"}, keys: map[string]string{"context7": "typed"},
			wantKeys: []string{"clodus/context7-api-key"},
		},
		{name: "prompt value missing warns", creds: map[string]string{"context7": "prompt"}, wantWarns: []string{"no key was entered for context7"}},
		{name: "skip stores nothing", creds: map[string]string{"context7": "skip"}},
		{name: "gh token is stored", creds: map[string]string{"github-search": "gh", "context7": "skip"}, wantKeys: []string{"clodus/github-token"}},
		{
			name: "gh missing warns", creds: map[string]string{"github-search": "gh"}, paths: map[string]bool{"gh": false},
			wantWarns: []string{"gh is not on the path"},
		},
		{
			name: "gh failure warns", creds: map[string]string{"github-search": "gh"},
			runner:    func(xRunCall) ([]byte, error) { return nil, errors.New("exit 1") },
			wantWarns: []string{"gh auth token failed"},
		},
		{
			name: "gh empty output warns", creds: map[string]string{"github-search": "gh"},
			runner:    func(xRunCall) ([]byte, error) { return []byte(" \n"), nil },
			wantWarns: []string{"gh auth token printed nothing"},
		},
		{name: "optional token from env is silent", creds: map[string]string{"context7": "skip"}, vars: map[string]string{"CLODUS_GITHUB_TOKEN": "tok"}, wantKeys: []string{"clodus/github-token"}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			f := xNewFixture(t)
			for k, v := range tt.vars {
				f.vars[k] = v
			}
			for k, v := range tt.paths {
				f.paths[k] = v
			}
			if tt.runner != nil {
				f.runner.handler = tt.runner
			} else {
				f.runner.handler = func(xRunCall) ([]byte, error) { return []byte("gh-token\n"), nil }
			}
			a := xAnswers([]string{"context7", "github-search"})
			a.Credentials, a.Keys = tt.creds, tt.keys
			if a.Credentials == nil {
				a.Credentials = map[string]string{}
			}
			if _, ok := a.Credentials["context7"]; !ok {
				a.Credentials["context7"] = "env"
			}
			if _, ok := a.Credentials["github-search"]; !ok {
				a.Credentials["github-search"] = "env"
			}

			res, err := setup.Apply(context.Background(), f.env(), a, setup.ApplyOptions{})

			require.NoError(t, err)
			assert.ElementsMatch(t, tt.wantKeys, f.keys.sets)
			joined := strings.Join(res.Warnings, "\n")
			for _, w := range tt.wantWarns {
				assert.Contains(t, joined, w)
				assert.Contains(t, f.errOut.String(), "warning: ")
			}
			if len(tt.wantWarns) == 0 {
				assert.Empty(t, res.Warnings)
			}
			assert.NotContains(t, f.errOut.String()+f.out.String(), "gh-token", "a key never reaches the output")
		})
	}
}

func TestApply_RefusingKeychainPrintsVariableNameAndContinues(t *testing.T) {
	f := xNewFixture(t)
	f.keys.setErr = errors.New("keychain says secret-value-123")
	f.vars["CLODUS_CONTEXT7_API_KEY"] = "secret-value-123"

	_, err := setup.Apply(context.Background(), f.env(), xAnswers([]string{"context7"}), setup.ApplyOptions{})

	require.NoError(t, err)
	assert.Contains(t, f.errOut.String(), "CLODUS_CONTEXT7_API_KEY")
	assert.NotContains(t, f.errOut.String(), "secret-value-123")
	assert.FileExists(t, f.configPath())
}

func TestApply_WarnsAboutClientsThatAreNotInstalledAndRegistersCodex(t *testing.T) {
	f := xNewFixture(t)
	f.paths["claude"] = false

	res, err := setup.Apply(context.Background(), f.env(), xAnswers(nil, "claude", "codex"), setup.ApplyOptions{Binary: "/opt/clodus"})

	require.NoError(t, err)
	require.Len(t, res.Warnings, 1)
	assert.Contains(t, res.Warnings[0], "client claude is not installed")
	assert.NoFileExists(t, filepath.Join(f.root, ".mcp.json"))
	assert.Contains(t, xReadFile(t, f.codexCfg), "/opt/clodus")
	assert.FileExists(t, filepath.Join(f.root, ".codex", "researcher", "SKILL.md"))
}

func TestApply_ClientRegistrationFailureNamesTheClient(t *testing.T) {
	f := xNewFixture(t)
	xWriteFile(t, filepath.Join(f.root, ".mcp.json"), "{broken", 0o644)

	_, err := setup.Apply(context.Background(), f.env(), xAnswers(nil, "claude"), setup.ApplyOptions{})

	require.Error(t, err)
	assert.Contains(t, err.Error(), "register claude")
	assert.NoFileExists(t, f.configPath(), "the configuration is written last")
}

func TestApply_PurgeDeletesRemovedProviderKeysOnly(t *testing.T) {
	f := xNewFixture(t)
	f.vars["CLODUS_CONTEXT7_API_KEY"] = "k"
	_, err := setup.Apply(context.Background(), f.env(), xAnswers([]string{"context7", "github-search", "arxiv"}), setup.ApplyOptions{})
	require.NoError(t, err)

	_, err = setup.Apply(context.Background(), f.env(), xAnswers([]string{"arxiv"}), setup.ApplyOptions{PurgeCredentials: true})

	require.NoError(t, err)
	assert.ElementsMatch(t, []string{"clodus/context7-api-key", "clodus/github-token"}, f.keys.dels)
}

func TestApply_PurgeFailureIsReportedAfterConfigIsWritten(t *testing.T) {
	f := xNewFixture(t)
	_, err := setup.Apply(context.Background(), f.env(), xAnswers([]string{"context7"}), setup.ApplyOptions{})
	require.NoError(t, err)
	f.keys.delErr = errors.New("keychain locked")

	_, err = setup.Apply(context.Background(), f.env(), xAnswers(nil), setup.ApplyOptions{PurgeCredentials: true})

	require.Error(t, err)
	assert.Contains(t, err.Error(), "delete keychain entry context7-api-key")
}

// EN: StoreKey and PurgeKeys treat missing credentials and keychains.
// RU: StoreKey и PurgeKeys обрабатывают отсутствующие секреты и keychain.
func TestStoreKey_RejectsEntryWithoutCredentialAndEmptyValue(t *testing.T) {
	f := xNewFixture(t)
	var arxiv, context7 setup.Entry
	for _, e := range setup.Catalog() {
		switch e.ID {
		case "arxiv":
			arxiv = e
		case "context7":
			context7 = e
		}
	}

	_, err := setup.StoreKey(f.env(), arxiv, "value")
	require.Error(t, err)
	assert.Contains(t, err.Error(), "no credential")

	_, err = setup.StoreKey(f.env(), context7, "  ")
	require.Error(t, err)
	assert.Contains(t, err.Error(), "the key is empty")
	assert.Empty(t, f.keys.sets)
}

func TestStoreKey_WithoutKeychainPrintsVariableName(t *testing.T) {
	f := xNewFixture(t)
	env := f.env()
	env.Keys = nil
	var context7 setup.Entry
	for _, e := range setup.Catalog() {
		if e.ID == "context7" {
			context7 = e
		}
	}

	res, err := setup.StoreKey(env, context7, "value")

	require.NoError(t, err)
	assert.False(t, res.Stored)
	assert.Equal(t, "CLODUS_CONTEXT7_API_KEY", res.EnvVar)
	assert.Contains(t, f.errOut.String(), "CLODUS_CONTEXT7_API_KEY")
}

func TestPurgeKeys_Branches(t *testing.T) {
	f := xNewFixture(t)
	env := f.env()
	env.Keys = nil
	require.NoError(t, setup.PurgeKeys(env, []string{"context7"}))

	env = f.env()
	require.NoError(t, setup.PurgeKeys(env, []string{"arxiv", "unknown", "github-search"}))
	assert.Equal(t, []string{"clodus/github-token"}, f.keys.dels)

	f.keys.delErr = secrets.ErrNotFound
	require.NoError(t, setup.PurgeKeys(env, []string{"context7"}), "a missing entry is not an error")
}

func TestGitHubToken_TrimsOutput(t *testing.T) {
	f := xNewFixture(t)
	f.runner.handler = func(xRunCall) ([]byte, error) { return []byte("  tok-1 \n"), nil }

	token, err := setup.GitHubToken(context.Background(), f.env())

	require.NoError(t, err)
	assert.Equal(t, "tok-1", token)
}

// EN: ValidateInstance accepts loopback and private hosts and rejects the rest.
// RU: ValidateInstance принимает loopback и частные хосты и отклоняет остальные.
func TestValidateInstance_Cases(t *testing.T) {
	tests := []struct {
		name   string
		raw    string
		public bool
		want   string
	}{
		{"empty", "  ", false, "url is empty"},
		{"scheme", "ftp://127.0.0.1", false, "scheme must be http or https"},
		{"not a url", "http://[::1", false, "not a valid url"},
		{"credentials", "http://u:p@127.0.0.1", false, "must not carry credentials"},
		{"no host", "http://:8080", false, "has no host"},
		{"public ip", "http://203.0.113.9", false, "loopback or private"},
		{"public name", "https://search.example.org", false, "loopback or private"},
		{"public allowed", "https://search.example.org", true, ""},
		{"localhost", "HTTP://LocalHost:8888", false, ""},
		{"loopback v6", "http://[::1]:8888", false, ""},
		{"private v4", "http://10.1.2.3:8888", false, ""},
		{"mapped loopback", "http://[::ffff:127.0.0.1]:8888", false, ""},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := setup.ValidateInstance(tt.raw, tt.public)

			if tt.want != "" {
				require.ErrorIs(t, err, setup.ErrInvalidAnswers)
				assert.Contains(t, err.Error(), tt.want)
				return
			}
			require.NoError(t, err)
			assert.Equal(t, strings.TrimSpace(tt.raw), got.BaseURL)
			assert.Equal(t, tt.public, got.AllowPublic)
		})
	}
}

// EN: The catalog table reports a failing writer at every write.
// RU: Таблица каталога сообщает об отказе записи на каждой записи.
func TestRenderCatalog_ReportsWriterFailure(t *testing.T) {
	for _, tt := range []struct {
		name     string
		okWrites int
	}{
		{"fails at the header", 0},
		{"fails at the first entry", 1},
		{"fails at the second entry", 2},
	} {
		t.Run(tt.name, func(t *testing.T) {
			err := setup.RenderCatalog(&xFailWriter{okWrites: tt.okWrites})

			require.Error(t, err)
			assert.Contains(t, err.Error(), "write catalog")
		})
	}

	var buf bytes.Buffer
	require.NoError(t, setup.RenderCatalog(&buf))
	assert.Equal(t, len(setup.Catalog())+1, strings.Count(buf.String(), "\n"))
}

// EN: Check reports every component with the status that its state calls for.
// RU: Check сообщает каждый компонент со статусом, соответствующим его состоянию.
func xFind(report setup.Report, kind, name string) (setup.Component, bool) {
	for _, c := range report.Components {
		if c.Kind == kind && c.Name == name {
			return c, true
		}
	}
	return setup.Component{}, false
}

func TestCheck_BinaryMissingAndPresent(t *testing.T) {
	f := xNewFixture(t)

	report := setup.Check(context.Background(), f.env(), setup.CheckOptions{})
	c, ok := xFind(report, setup.ComponentKindBinary, "clodus")
	require.True(t, ok)
	assert.Equal(t, setup.StatusOK, c.Status)
	assert.Equal(t, "found at /fake/bin/clodus", c.Message)
	assert.True(t, report.OK)

	f.paths["clodus"] = false
	report = setup.Check(context.Background(), f.env(), setup.CheckOptions{Binary: "clodus"})
	c, _ = xFind(report, setup.ComponentKindBinary, "clodus")
	assert.Equal(t, setup.StatusMissing, c.Status)
	assert.False(t, report.OK)
}

func TestCheck_UnreadableConfigIsAnErrorComponent(t *testing.T) {
	f := xNewFixture(t)
	require.NoError(t, os.MkdirAll(f.configPath(), 0o755))

	report := setup.Check(context.Background(), f.env(), setup.CheckOptions{})

	c, ok := xFind(report, setup.ComponentKindService, "config")
	require.True(t, ok)
	assert.Equal(t, setup.StatusError, c.Status)
	assert.Contains(t, c.Message, "the project configuration cannot be read")
	assert.False(t, report.OK)
}

func TestCheck_SearXNGStatusFollowsProbe(t *testing.T) {
	tests := []struct {
		name       string
		health     backends.Health
		noProbe    bool
		wantStatus string
		wantMsg    string
	}{
		{"ok", backends.Health{Status: backends.StatusOK, Message: "answers"}, false, setup.StatusOK, "answers"},
		{"unreachable is missing", backends.Health{Status: backends.StatusUnreachable, Message: "down"}, false, setup.StatusMissing, "down"},
		{"misconfigured is an error", backends.Health{Status: backends.StatusMisconfigured}, false, setup.StatusError, "status " + backends.StatusMisconfigured},
		{"no probe", backends.Health{}, true, setup.StatusError, "no health probe is configured"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			f := xNewFixture(t)
			xWriteFile(t, f.configPath(), "research:\n  providers: [arxiv, searxng]\n  searxng:\n    base_url: http://127.0.0.1:18080\n", 0o644)
			var seen rconfig.SearXNGSettings
			f.probe = func(_ context.Context, s rconfig.SearXNGSettings) backends.Health {
				seen = s
				return tt.health
			}
			if tt.noProbe {
				f.probe = nil
			}

			report := setup.Check(context.Background(), f.env(), setup.CheckOptions{})

			c, ok := xFind(report, setup.ComponentKindService, setup.SearXNGID)
			require.True(t, ok)
			assert.Equal(t, tt.wantStatus, c.Status)
			assert.Equal(t, tt.wantMsg, c.Message)
			if !tt.noProbe {
				assert.Equal(t, "http://127.0.0.1:18080", seen.BaseURL)
			}
		})
	}
}

func TestCheck_SearXNGWithoutBaseURLUsesDefault(t *testing.T) {
	f := xNewFixture(t)
	xWriteFile(t, f.configPath(), "research:\n  providers: [searxng]\n", 0o644)
	var seen rconfig.SearXNGSettings
	f.probe = func(_ context.Context, s rconfig.SearXNGSettings) backends.Health {
		seen = s
		return backends.Health{Status: backends.StatusOK, Message: "fine"}
	}

	report := setup.Check(context.Background(), f.env(), setup.CheckOptions{})

	assert.Equal(t, rconfig.DefaultSearXNGURL, seen.BaseURL)
	assert.True(t, report.OK)
}

func TestCheck_CredentialStatuses(t *testing.T) {
	tests := []struct {
		name       string
		prep       func(f *xFixture)
		noKeys     bool
		wantStatus string
		wantMsg    string
		credential string
	}{
		{"from environment", func(f *xFixture) { f.vars["CLODUS_CONTEXT7_API_KEY"] = "k" }, false, setup.StatusOK, "set in the environment variable CLODUS_CONTEXT7_API_KEY", "context7-api-key"},
		{"from keychain", func(f *xFixture) { f.keys.items["clodus/context7-api-key"] = "k" }, false, setup.StatusOK, "stored in the keychain", "context7-api-key"},
		{"blank environment value falls through", func(f *xFixture) { f.vars["CLODUS_CONTEXT7_API_KEY"] = "  " }, false, setup.StatusMissing, "no key found: set CLODUS_CONTEXT7_API_KEY", "context7-api-key"},
		{"no keychain object", func(*xFixture) {}, true, setup.StatusMissing, "no key found", "context7-api-key"},
		{"keychain unavailable", func(f *xFixture) { f.keys.getErr = secrets.ErrKeychainUnavailable }, false, setup.StatusMissing, "no key found", "context7-api-key"},
		{"keychain broken", func(f *xFixture) { f.keys.getErr = errors.New("boom") }, false, setup.StatusError, "the keychain cannot be read", "context7-api-key"},
		{"optional token absent", func(*xFixture) {}, false, setup.StatusOK, "no token is set; github-search works under the lower limit", "github-token"},
		{"optional token keychain unavailable", func(f *xFixture) { f.keys.getErr = secrets.ErrKeychainUnavailable }, false, setup.StatusOK, "no token is set", "github-token"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			f := xNewFixture(t)
			xWriteFile(t, f.configPath(), "research:\n  providers: [arxiv, context7, github-search]\n", 0o644)
			tt.prep(f)
			env := f.env()
			if tt.noKeys {
				env.Keys = nil
			}

			report := setup.Check(context.Background(), env, setup.CheckOptions{})

			c, ok := xFind(report, setup.ComponentKindCredential, tt.credential)
			require.True(t, ok)
			assert.Equal(t, tt.wantStatus, c.Status)
			assert.Contains(t, c.Message, tt.wantMsg)
			_, hasArxiv := xFind(report, setup.ComponentKindCredential, "arxiv")
			assert.False(t, hasArxiv, "a keyless provider has no credential component")
		})
	}
}

func TestCheck_ClientStatuses(t *testing.T) {
	f := xNewFixture(t)
	clients := func(names ...string) setup.CheckOptions { return setup.CheckOptions{Clients: names} }

	report := setup.Check(context.Background(), f.env(), clients("claude", "codex"))
	claude, _ := xFind(report, setup.ComponentKindClient, "claude")
	assert.Equal(t, setup.StatusMissing, claude.Status)
	assert.Equal(t, "the clodus server is not registered in claude", claude.Message)

	f.paths["codex"] = false
	report = setup.Check(context.Background(), f.env(), clients("codex"))
	codex, _ := xFind(report, setup.ComponentKindClient, "codex")
	assert.Equal(t, "codex is not on the path", codex.Message)
	f.paths["codex"] = true

	def := xLoadDef(t, f)
	_, err := setup.RegisterClaude(f.env(), def, setup.DefaultMCPEntry("clodus"))
	require.NoError(t, err)
	_, err = setup.RegisterCodex(f.env(), def, setup.DefaultMCPEntry("clodus"))
	require.NoError(t, err)

	report = setup.Check(context.Background(), f.env(), clients())
	claude, ok1 := xFind(report, setup.ComponentKindClient, "claude")
	codex, ok2 := xFind(report, setup.ComponentKindClient, "codex")
	require.True(t, ok1 && ok2, "clients with a registration on disk are checked when none is selected")
	assert.Equal(t, "registered with the researcher form", claude.Message)
	assert.Equal(t, setup.StatusOK, codex.Status)

	require.NoError(t, os.Remove(filepath.Join(f.root, ".claude", "agents", "researcher.md")))
	require.NoError(t, os.RemoveAll(filepath.Join(f.root, ".codex")))
	report = setup.Check(context.Background(), f.env(), clients("claude", "codex"))
	claude, _ = xFind(report, setup.ComponentKindClient, "claude")
	codex, _ = xFind(report, setup.ComponentKindClient, "codex")
	assert.Equal(t, "the researcher form of claude is not installed", claude.Message)
	assert.Equal(t, "the researcher form of codex is not installed", codex.Message)
}

func TestCheck_ClientsAreEmptyWithoutRegistrationAndSelection(t *testing.T) {
	f := xNewFixture(t)
	env := f.env()
	env.CodexConfig = ""
	env.LookupEnv = func(string) (string, bool) { return "", false }
	t.Setenv("HOME", "")

	report := setup.Check(context.Background(), env, setup.CheckOptions{})

	for _, c := range report.Components {
		assert.NotEqual(t, setup.ComponentKindClient, c.Kind)
	}
}

func TestCheck_ClaudeRegistrationNeedsClodusServer(t *testing.T) {
	f := xNewFixture(t)
	for name, content := range map[string]string{"not json": "{broken", "other server": `{"mcpServers":{"other":{}}}`} {
		xWriteFile(t, filepath.Join(f.root, ".mcp.json"), content, 0o644)

		report := setup.Check(context.Background(), f.env(), setup.CheckOptions{Clients: []string{"claude"}})

		c, _ := xFind(report, setup.ComponentKindClient, "claude")
		assert.Equal(t, "the clodus server is not registered in claude", c.Message, name)
	}
}

func TestReportString_OneLinePerComponent(t *testing.T) {
	report := setup.Report{Components: []setup.Component{
		{Kind: "binary", Name: "clodus", Status: "ok", Message: "found"},
		{Kind: "client", Name: "codex", Status: "missing", Message: "absent"},
	}}

	lines := strings.Split(strings.TrimSuffix(report.String(), "\n"), "\n")

	require.Len(t, lines, 2)
	assert.True(t, strings.HasPrefix(lines[0], "ok "))
	assert.Contains(t, lines[0], "binary")
	assert.True(t, strings.HasSuffix(lines[1], "absent"))
}

// EN: Prompt reads the answers line by line and reports bad or missing input.
// RU: Prompt читает ответы построчно и сообщает о неверном или отсутствующем вводе.
func xPrompt(t *testing.T, f *xFixture, in string) (setup.Answers, error) {
	t.Helper()
	f.in = strings.NewReader(in)
	return setup.Prompt(f.env())
}

func TestPrompt_ExternalInstanceAndPublicHostConfirmation(t *testing.T) {
	tests := []struct {
		name       string
		in         string
		wantPublic bool
	}{
		{"private host", "http://127.0.0.1:18080\n\n\n", false},
		{"public host confirmed", "https://search.example.org\nyes\n\n\n", true},
		{"public host short yes", "https://search.example.org\nY\n\n\n", true},
		{"public host declined", "https://search.example.org\nno\n\n\n", false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			f := xNewFixture(t)

			a, err := xPrompt(t, f, tt.in)

			require.NoError(t, err)
			assert.Equal(t, setup.ModeExternal, a.SearXNG.Mode)
			assert.Equal(t, tt.wantPublic, a.SearXNG.AllowPublic)
			assert.Empty(t, a.Providers)
			assert.Contains(t, f.out.String(), "Available providers and services:")
			assert.Contains(t, f.out.String(), "github-search")
		})
	}
}

func TestPrompt_ManagedAndNoneChoices(t *testing.T) {
	f := xNewFixture(t)

	a, err := xPrompt(t, f, "Managed\narxiv, DeepWiki\nCodex,claude")
	require.NoError(t, err)
	assert.Equal(t, setup.ModeManaged, a.SearXNG.Mode)
	assert.Equal(t, []string{"arxiv", "deepwiki"}, a.Providers)
	assert.ElementsMatch(t, []string{"claude", "codex"}, a.Clients)

	a, err = xPrompt(t, xNewFixture(t), "NONE\n\n\n")
	require.NoError(t, err)
	assert.Equal(t, setup.ModeNone, a.SearXNG.Mode)
}

func TestPrompt_RejectsBadInput(t *testing.T) {
	tests := []struct {
		name string
		in   string
		want string
	}{
		{"bad url", "ftp://127.0.0.1\n", "scheme must be http or https"},
		{"unknown provider", "none\nnope\n", "providers[0]"},
		{"unknown credential mode", "none\ncontext7\nmagic\n", "context7"},
		{"unknown client", "none\narxiv\nvim\n", "clients"},
		{"prompt mode for optional token", "none\ngithub-search\nprompt\n", "github-search"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := xPrompt(t, xNewFixture(t), tt.in)

			require.Error(t, err)
			assert.Contains(t, err.Error(), tt.want)
		})
	}
}

func TestPrompt_EndOfInputAtEveryQuestion(t *testing.T) {
	tests := []struct {
		name string
		in   string
		want string
	}{
		{"searxng", "", "searxng"},
		{"public host", "https://search.example.org\n", "searxng.allow_public"},
		{"providers", "none\n", "providers"},
		{"credentials", "none\ncontext7\n", "credentials.context7"},
		{"key", "none\ncontext7\nprompt\n", "key of context7"},
		{"clients", "none\narxiv\n", "clients"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := xPrompt(t, xNewFixture(t), tt.in)

			require.ErrorIs(t, err, io.ErrUnexpectedEOF)
			assert.Contains(t, err.Error(), tt.want)
		})
	}
}

func TestPrompt_KeyEntryThroughSecretReaderOrNextLine(t *testing.T) {
	f := xNewFixture(t)
	f.secret = func() (string, error) { return "  typed-key \n", nil }
	a, err := xPrompt(t, f, "none\ncontext7\nprompt\nclaude\n")
	require.NoError(t, err)
	assert.Equal(t, "typed-key", a.Keys["context7"])
	assert.Equal(t, "prompt", a.Credentials["context7"])
	assert.NotContains(t, f.out.String(), "typed-key")

	f = xNewFixture(t)
	a, err = xPrompt(t, f, "none\ncontext7\nprompt\nline-key\nclaude\n")
	require.NoError(t, err)
	assert.Equal(t, "line-key", a.Keys["context7"])

	f = xNewFixture(t)
	a, err = xPrompt(t, f, "none\ncontext7,github-search\n\ngh\n\n")
	require.NoError(t, err)
	assert.Equal(t, map[string]string{"context7": "env", "github-search": "gh"}, a.Credentials)
	assert.Empty(t, a.Keys)
}

func TestPrompt_SecretReaderFailureAndEmptyKey(t *testing.T) {
	f := xNewFixture(t)
	f.secret = func() (string, error) { return "", errors.New("terminal closed") }
	_, err := xPrompt(t, f, "none\ncontext7\nprompt\n")
	require.Error(t, err)
	assert.Contains(t, err.Error(), "read key of context7")

	f = xNewFixture(t)
	f.secret = func() (string, error) { return "   ", nil }
	_, err = xPrompt(t, f, "none\ncontext7\nprompt\n")
	require.ErrorIs(t, err, setup.ErrInvalidAnswers)
	assert.Contains(t, err.Error(), "the key of context7 is empty")

	f = xNewFixture(t)
	_, err = xPrompt(t, f, "none\ncontext7\nprompt\n\nclaude\n")
	require.ErrorIs(t, err, setup.ErrInvalidAnswers)
}

func TestPrompt_WithoutStreamsUsesEmptyInputAndDiscardsOutput(t *testing.T) {
	_, err := setup.Prompt(setup.Env{})

	require.ErrorIs(t, err, io.ErrUnexpectedEOF)
}

func TestPrompt_OutputWriteFailureIsReported(t *testing.T) {
	tests := []struct {
		name     string
		okWrites int
		in       string
		want     string
	}{
		{"first question", 0, "", "write question about searxng"},
		{"catalog heading", 1, "none\n", "write catalog"},
		{"catalog table", 2, "none\n", "write catalog"},
		{"providers question", 2 + 6, "none\n", "write question about providers"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			f := xNewFixture(t)
			f.in = strings.NewReader(tt.in)
			env := f.env()
			env.Out = &xFailWriter{okWrites: tt.okWrites}

			_, err := setup.Prompt(env)

			require.Error(t, err)
			assert.Contains(t, err.Error(), tt.want)
		})
	}
}

func TestPrompt_SecretQuestionWriteFailureIsReported(t *testing.T) {
	f := xNewFixture(t)
	f.in = strings.NewReader("none\ncontext7\nprompt\n")
	f.secret = func() (string, error) { return "k", nil }
	env := f.env()
	// EN: one write for the question of each stage up to the credential question, the heading and the table (1 + 6) come first.
	// RU: сначала идут записи вопроса каждого этапа до вопроса о секрете, заголовок и таблица (1 + 6).
	env.Out = &xFailWriter{okWrites: 1 + 1 + 6 + 1 + 1}

	_, err := setup.Prompt(env)

	require.Error(t, err)
	assert.Contains(t, err.Error(), "write question about key of context7")
}

func TestPrompt_ReadFailureIsReported(t *testing.T) {
	f := xNewFixture(t)
	f.in = &xBrokenReader{}

	_, err := setup.Prompt(f.env())

	require.Error(t, err)
	assert.NotErrorIs(t, err, io.ErrUnexpectedEOF)
	assert.Contains(t, err.Error(), "read answer about searxng")
}

type xBrokenReader struct{}

func (*xBrokenReader) Read([]byte) (int, error) { return 0, errors.New("input broken") }
