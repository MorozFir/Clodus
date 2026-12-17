package tools_test

import (
	"bytes"
	"encoding/json"
	"errors"
	"strings"
	"testing"

	"github.com/spf13/cobra"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/cli"
	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/testutil"
	"github.com/MorozFir/clodus/internal/research/tools"
)

// EN: runCLI executes `clodus research <args>` over the commands of the harness service.
// RU: runCLI выполняет `clodus research <args>` поверх команд сервиса harness.
func runCLI(t *testing.T, h *harness, args ...string) (stdout, stderr string, err error) {
	t.Helper()
	command := tools.NewCommand(h.svc)
	root := &cobra.Command{Use: "clodus", SilenceUsage: true, SilenceErrors: true}
	root.AddCommand(command.Cmd)
	var out, errOut bytes.Buffer
	root.SetOut(&out)
	root.SetErr(&errOut)
	root.SetIn(strings.NewReader(""))
	root.SetArgs(append([]string{"research"}, args...))
	err = root.ExecuteContext(bgCtx(t))
	return out.String(), errOut.String(), err
}

func searchHarness(t *testing.T) (*harness, *testutil.Fake, *testutil.Fake) {
	t.Helper()
	failing := fakeFor("a").Do(testutil.Fail(errors.New("down")))
	serving := fakeFor("b").Describe(func(d *provider.Descriptor) {
		d.Cost = provider.CostModel{Kind: provider.CostPerCall, PerCallUSD: 0.002}
	})
	return newHarness(t, harnessOptions{providers: asProviders(failing, serving)}), failing, serving
}

func TestCLI_JSONEqualsMCPResult(t *testing.T) {
	article := articleServer(t)
	tests := []struct {
		name    string
		cliArgs []string
		tool    string
		args    map[string]any
	}{
		{"web-search", []string{"web-search", "--json", "--limit", "3", "golang context"}, "research_web_search", map[string]any{"query": "golang context", "limit": 3}},
		{"docs-search", []string{"docs-search", "--json", "--library", "gin", "--version", "1.9", "routing"}, "research_docs_search", map[string]any{"query": "routing", "library": "gin", "version": "1.9"}},
		{"code-search", []string{"code-search", "--json", "errgroup usage"}, "research_code_search", map[string]any{"query": "errgroup usage"}},
		{"paper-search", []string{"paper-search", "--json", "--limit", "10", "queue theory"}, "research_paper_search", map[string]any{"query": "queue theory", "limit": 10}},
		{"fetch", []string{"fetch", "--json", "--session", "s-cli", article.URL + "/articles/queues"}, "research_fetch", map[string]any{"url": article.URL + "/articles/queues", "session_id": "s-cli"}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			failing := fakeFor("a").Do(testutil.Fail(errors.New("down")))
			serving := fakeFor("b").Describe(func(d *provider.Descriptor) {
				d.Cost = provider.CostModel{Kind: provider.CostPerCall, PerCallUSD: 0.002}
			})
			h := newHarness(t, harnessOptions{providers: asProviders(failing, serving), policy: testutil.AllowServers(article)})
			session := h.connect(t)

			stdout, _, err := runCLI(t, h, tt.cliArgs...)
			require.NoError(t, err)
			res := callTool(t, session, tt.tool, tt.args)

			mcpJSON, marshalErr := json.Marshal(structured(t, res))
			require.NoError(t, marshalErr)
			assert.JSONEq(t, string(mcpJSON), stdout, "the CLI prints the MCP structured result")
			assert.True(t, strings.HasSuffix(stdout, "\n"))
			assert.Equal(t, 1, strings.Count(stdout, "\n"), "one line on stdout")
		})
	}
}

func TestCLI_PassesFlagsToProviders(t *testing.T) {
	aware := fakeFor("aware").Describe(func(d *provider.Descriptor) { d.SupportsVersions = true })
	h := newHarness(t, harnessOptions{providers: asProviders(aware)})

	_, _, err := runCLI(t, h, "docs-search", "--json", "--limit", "7", "--library", "gin", "--version", "1.9", "routing")

	require.NoError(t, err)
	require.Equal(t, 1, aware.Calls())
	assert.Equal(t, provider.Query{Class: provider.ClassDocs, Text: "routing", Limit: 7, Library: "gin", Version: "1.9"}, aware.Queries()[0])
}

func TestCLI_TextOutput(t *testing.T) {
	t.Run("search", func(t *testing.T) {
		h, _, serving := searchHarness(t)

		stdout, stderr, err := runCLI(t, h, "web-search", "golang context")

		require.NoError(t, err)
		assert.Empty(t, stderr)
		assert.False(t, json.Valid([]byte(stdout)), "without --json the output is a listing, not JSON: %q", stdout)
		assert.Contains(t, stdout, "b", "the serving provider is named")
		assert.Contains(t, stdout, "https://b.example.test/result-1")
		assert.Contains(t, stdout, "b result 1")
		assert.Contains(t, stdout, "b result 2")
		assert.Equal(t, 1, serving.Calls())
	})
	t.Run("fetch", func(t *testing.T) {
		srv := articleServer(t)
		h := newHarness(t, harnessOptions{policy: testutil.AllowServers(srv)})

		stdout, stderr, err := runCLI(t, h, "fetch", srv.URL+"/articles/queues")

		require.NoError(t, err)
		assert.Empty(t, stderr)
		assert.Contains(t, stdout, "Designing Resilient Queues")
		assert.Contains(t, stdout, srv.URL+"/articles/queues")
	})
}

func TestCLI_ErrorGoesToStderrWithExitCode1(t *testing.T) {
	tests := []struct {
		name string
		args []string
		want string
	}{
		{"all providers failed", []string{"web-search", "x"}, "all providers failed: a: error"},
		{"no provider for the class", []string{"paper-search", "--json", "x"}, "no provider for class paper"},
		{"rejected fetch", []string{"fetch", "http://10.0.0.1/secret"}, "private-address"},
		{"rejected scheme", []string{"fetch", "--json", "file:///etc/passwd"}, "scheme"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			h := newHarness(t, harnessOptions{providers: asProviders(
				testutil.NewFake("a", provider.ClassWeb).Do(testutil.Fail(errors.New("down"))),
				testutil.NewFake("web-only", provider.ClassWeb).Do(testutil.Fail(errors.New("down"))),
			)})

			stdout, _, err := runCLI(t, h, tt.args...)

			require.Error(t, err)
			assert.Equal(t, cli.ExitError, cli.ExitCode(err), "failures exit with code 1")
			assert.Contains(t, err.Error(), tt.want)
			assert.Empty(t, stdout, "nothing is printed on stdout when the call fails")
		})
	}
}

// EN: code-search passes the repository of --library to the providers.
// RU: code-search передает провайдерам репозиторий из --library.
func TestCLI_CodeSearchPassesLibrary(t *testing.T) {
	aware := fakeFor("a")
	h := newHarness(t, harnessOptions{providers: asProviders(aware)})

	_, _, err := runCLI(t, h, "code-search", "--json", "--library", "golang/go", "routing")

	require.NoError(t, err)
	require.Len(t, aware.Queries(), 1)
	assert.Equal(t, "golang/go", aware.Queries()[0].Library)
}

func TestCLI_UsageErrorsExitWithCode2(t *testing.T) {
	tests := [][]string{
		{"web-search"},
		{"web-search", "one", "two"},
		{"web-search", "--bogus", "query"},
		{"web-search", "--limit", "many", "query"},
		{"web-search", "--library", "gin", "query"},
		{"code-search", "--version", "1", "query"},
		{"fetch"},
		{"fetch", "--limit", "3", "https://example.test/"},
	}
	for _, args := range tests {
		t.Run(strings.Join(args, " "), func(t *testing.T) {
			h := newHarness(t, harnessOptions{providers: asProviders(fakeFor("a"))})

			stdout, _, err := runCLI(t, h, args...)

			require.Error(t, err)
			assert.Equal(t, cli.ExitUsage, cli.ExitCode(err), "usage errors exit with code 2, got %v", err)
			assert.Empty(t, stdout)
		})
	}
}

func TestCLI_CommandGroupAndSubcommands(t *testing.T) {
	h := newHarness(t, harnessOptions{})

	command := tools.NewCommand(h.svc)

	assert.Equal(t, "research", command.Group)
	require.NotNil(t, command.Cmd)
	assert.Equal(t, "research", command.Cmd.Name())
	names := []string{}
	for _, sub := range command.Cmd.Commands() {
		names = append(names, sub.Name())
	}
	assert.ElementsMatch(t, []string{"web-search", "docs-search", "code-search", "paper-search", "fetch", "validate", "save"}, names)
	assert.NotEqual(t, "true", command.Cmd.Annotations[cli.AnnotationNoStorage], "research commands need the state store and the audit log")
}
