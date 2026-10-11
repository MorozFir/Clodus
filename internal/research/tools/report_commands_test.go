package tools_test

import (
	"bytes"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/spf13/cobra"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/cli"
	"github.com/MorozFir/clodus/internal/research/report"
	"github.com/MorozFir/clodus/internal/research/testutil"
	"github.com/MorozFir/clodus/internal/research/tools"
)

// EN: runReportCLI executes `clodus research <args>` with the given standard input.
// RU: runReportCLI выполняет `clodus research <args>` с заданным стандартным вводом.
func runReportCLI(t *testing.T, h *harness, stdin string, args ...string) (stdout, stderr string, err error) {
	t.Helper()
	command := tools.NewCommand(h.svc)
	root := &cobra.Command{Use: "clodus", SilenceUsage: true, SilenceErrors: true}
	root.AddCommand(command.Cmd)
	var out, errOut bytes.Buffer
	root.SetOut(&out)
	root.SetErr(&errOut)
	root.SetIn(strings.NewReader(stdin))
	root.SetArgs(append([]string{"research"}, args...))
	err = root.ExecuteContext(bgCtx(t))
	return out.String(), errOut.String(), err
}

// EN: requireCLIFailure asserts a real command failure: an error that is not the not-implemented sentinel.
// RU: requireCLIFailure проверяет настоящий отказ команды: ошибку, не равную заглушке not-implemented.
func requireCLIFailure(t *testing.T, err error) {
	t.Helper()
	require.Error(t, err)
	require.NotErrorIs(t, err, tools.ErrNotImplemented, "the behavior is not implemented yet")
}

// EN: writeReportFile stores the document as a JSON file and returns its path.
// RU: writeReportFile сохраняет документ как JSON-файл и возвращает его путь.
func writeReportFile(t *testing.T, d doc) string {
	t.Helper()
	path := filepath.Join(t.TempDir(), "report.json")
	require.NoError(t, os.WriteFile(path, []byte(jsonOf(t, d)), 0o600))
	return path
}

// EN: failingDoc is reportDoc whose page citation points at a URL that was never fetched.
// RU: failingDoc - reportDoc, чья цитата страницы указывает на URL, который не загружался.
func failingDoc() doc {
	d := reportDoc()
	citation, _ := d["findings"].([]any)[0].(doc)["citations"].([]any)[0].(doc)
	citation["url"] = "https://never-fetched.example.test/page"
	return d
}

func TestReportCLI_ValidateReadsFileAndStdin(t *testing.T) {
	t.Run("file", func(t *testing.T) {
		e := newReportEnv(t)

		stdout, stderr, err := runReportCLI(t, e.h, "", "validate", writeReportFile(t, reportDoc()))

		require.NoError(t, err)
		assert.Empty(t, stderr)
		assert.Contains(t, stdout, "valid")
		assert.NotContains(t, stdout, "invalid")
	})
	t.Run("stdin", func(t *testing.T) {
		e := newReportEnv(t)

		stdout, _, err := runReportCLI(t, e.h, jsonOf(t, reportDoc()), "validate", "-")

		require.NoError(t, err)
		assert.Contains(t, stdout, "valid")
		assert.NotContains(t, stdout, "invalid")
	})
}

func TestReportCLI_ValidateNamesUncitedFindingAndExitsWithCode1(t *testing.T) {
	t.Run("text output", func(t *testing.T) {
		e := newReportEnv(t)

		stdout, _, err := runReportCLI(t, e.h, "", "validate", writeReportFile(t, uncitedDoc()))

		requireCLIFailure(t, err)
		assert.Equal(t, cli.ExitError, cli.ExitCode(err), "an invalid report exits with code 1")
		assert.Contains(t, stdout, "findings[1]")
		assert.Contains(t, stdout, "The notes file records the marker.")
	})
	t.Run("json output", func(t *testing.T) {
		e := newReportEnv(t)

		stdout, _, err := runReportCLI(t, e.h, jsonOf(t, uncitedDoc()), "validate", "--json", "-")

		requireCLIFailure(t, err)
		assert.Equal(t, cli.ExitError, cli.ExitCode(err))
		var out map[string]any
		require.NoError(t, json.Unmarshal([]byte(stdout), &out))
		assert.Equal(t, false, out["valid"])
		violationFor(t, out, "findings[1]")
	})
}

func TestReportCLI_ValidateReportsMalformedJSONAsInvalidReport(t *testing.T) {
	e := newReportEnv(t)

	stdout, _, err := runReportCLI(t, e.h, "this is not json", "validate", "--json", "-")

	requireCLIFailure(t, err)
	assert.Equal(t, cli.ExitError, cli.ExitCode(err))
	var out map[string]any
	require.NoError(t, json.Unmarshal([]byte(stdout), &out), "stdout: %q", stdout)
	assert.Equal(t, false, out["valid"])
	assert.NotEmpty(t, asList(t, out, "violations"))
}

func TestReportCLI_ValidateJSONEqualsMCPResult(t *testing.T) {
	compare := func(t *testing.T, d doc, cliFlags []string, mcpArgs doc, wantFailure bool) {
		t.Helper()
		e := newReportEnv(t)
		mcpArgs["report"] = d
		want := jsonOf(t, structured(t, e.validate(t, mcpArgs)))

		stdout, _, err := runReportCLI(t, e.h, jsonOf(t, d), append(append([]string{"validate", "--json"}, cliFlags...), "-")...)

		if wantFailure {
			requireCLIFailure(t, err)
			assert.Equal(t, cli.ExitError, cli.ExitCode(err))
		} else {
			require.NoError(t, err)
		}
		assert.JSONEq(t, want, stdout, "the CLI prints the MCP structured result")
		assert.Equal(t, 1, strings.Count(stdout, "\n"), "one line on stdout")
		assert.True(t, strings.HasSuffix(stdout, "\n"))
	}
	t.Run("valid report", func(t *testing.T) { compare(t, reportDoc(), nil, doc{}, false) })
	t.Run("invalid report", func(t *testing.T) { compare(t, uncitedDoc(), nil, doc{}, true) })
	t.Run("verified report", func(t *testing.T) { compare(t, reportDoc(), []string{"--verify"}, doc{"verify": true}, false) })
	t.Run("verification failures", func(t *testing.T) {
		compare(t, failingDoc(), []string{"--verify"}, doc{"verify": true}, true)
	})
	t.Run("fixed report", func(t *testing.T) {
		compare(t, failingDoc(), []string{"--verify", "--fix"}, doc{"verify": true, "fix": true}, false)
	})
}

func TestReportCLI_VerifyFailuresExitWithCode1AndFixRepairs(t *testing.T) {
	t.Run("failures are listed", func(t *testing.T) {
		e := newReportEnv(t)

		stdout, _, err := runReportCLI(t, e.h, "", "validate", "--verify", writeReportFile(t, failingDoc()))

		requireCLIFailure(t, err)
		assert.Equal(t, cli.ExitError, cli.ExitCode(err))
		assert.Contains(t, stdout, "not-fetched")
	})
	t.Run("fix repairs the report", func(t *testing.T) {
		e := newReportEnv(t)

		stdout, _, err := runReportCLI(t, e.h, "", "validate", "--verify", "--fix", "--json", writeReportFile(t, failingDoc()))

		require.NoError(t, err, "the repaired report is valid")
		var out map[string]any
		require.NoError(t, json.Unmarshal([]byte(stdout), &out))
		assert.Equal(t, true, out["valid"])
		assert.Len(t, asList(t, out, "failures"), 1)
		fixed, _ := out["report"].(map[string]any)
		first, _ := asList(t, fixed, "findings")[0].(map[string]any)
		assert.Equal(t, true, first["unverified"])
	})
	t.Run("session flag selects the fetch log session", func(t *testing.T) {
		e := newReportEnv(t)
		recordPage(t, e.h, "s-cli", "https://cli.example.test/p", "a page of the cli session")
		d := reportDoc()
		citation, _ := d["findings"].([]any)[0].(doc)["citations"].([]any)[0].(doc)
		citation["url"] = "https://cli.example.test/p"
		citation["quote"] = "page of the CLI session"
		path := writeReportFile(t, d)

		_, _, errOther := runReportCLI(t, e.h, "", "validate", "--verify", "--session", "s-cli", path)
		_, _, errDefault := runReportCLI(t, e.h, "", "validate", "--verify", path)

		require.NoError(t, errOther)
		requireCLIFailure(t, errDefault)
		assert.Equal(t, cli.ExitError, cli.ExitCode(errDefault))
	})
}

func TestReportCLI_SaveWritesTheReport(t *testing.T) {
	t.Run("file with explicit slug", func(t *testing.T) {
		e := newReportEnv(t)

		stdout, stderr, err := runReportCLI(t, e.h, "", "save", "--slug", "cli-report", writeReportFile(t, reportDoc()))

		require.NoError(t, err)
		assert.Empty(t, stderr)
		assert.Contains(t, stdout, "memory-bank/research/cli-report.md")
		loaded, loadErr := report.Load(filepath.Join(e.work, "memory-bank", "research", "cli-report.md"))
		require.NoError(t, loadErr)
		require.NoError(t, report.ValidateReport(loaded))
	})
	t.Run("stdin with derived slug", func(t *testing.T) {
		e := newReportEnv(t)

		stdout, _, err := runReportCLI(t, e.h, jsonOf(t, reportDoc()), "save", "-")

		require.NoError(t, err)
		assert.Contains(t, stdout, "memory-bank/research/how-does-context-cancellation-propagate.md")
		assert.FileExists(t, filepath.Join(e.work, "memory-bank", "research", "how-does-context-cancellation-propagate.md"))
	})
	t.Run("existing file gets a suffix", func(t *testing.T) {
		e := newReportEnv(t)
		path := writeReportFile(t, reportDoc())
		_, _, err := runReportCLI(t, e.h, "", "save", "--slug", "twice", path)
		require.NoError(t, err)

		stdout, _, err := runReportCLI(t, e.h, "", "save", "--slug", "twice", path)

		require.NoError(t, err)
		assert.Contains(t, stdout, "memory-bank/research/twice-2.md")
	})
	t.Run("overwrite replaces the file", func(t *testing.T) {
		e := newReportEnv(t)
		_, _, err := runReportCLI(t, e.h, "", "save", "--slug", "replace", writeReportFile(t, reportDoc()))
		require.NoError(t, err)
		d := reportDoc()
		d["short_answer"] = "The replacement answer."

		stdout, _, err := runReportCLI(t, e.h, "", "save", "--slug", "replace", "--overwrite", writeReportFile(t, d))

		require.NoError(t, err)
		assert.Contains(t, stdout, "memory-bank/research/replace.md")
		assert.NotContains(t, stdout, "replace-2")
		loaded, loadErr := report.Load(filepath.Join(e.work, "memory-bank", "research", "replace.md"))
		require.NoError(t, loadErr)
		assert.Equal(t, "The replacement answer.", loaded.ShortAnswer)
	})
}

func TestReportCLI_SaveJSONEqualsMCPResult(t *testing.T) {
	e := newReportEnv(t)
	want := jsonOf(t, structured(t, e.save(t, doc{"report": reportDoc(), "slug": "same", "overwrite": true})))

	stdout, _, err := runReportCLI(t, e.h, jsonOf(t, reportDoc()), "save", "--json", "--slug", "same", "--overwrite", "-")

	require.NoError(t, err)
	assert.JSONEq(t, want, stdout, "the CLI prints the MCP structured result")
	assert.Equal(t, 1, strings.Count(stdout, "\n"))
}

func TestReportCLI_SaveRefusesInvalidReport(t *testing.T) {
	e := newReportEnv(t)

	stdout, _, err := runReportCLI(t, e.h, "", "save", writeReportFile(t, uncitedDoc()))

	requireCLIFailure(t, err)
	assert.Equal(t, cli.ExitError, cli.ExitCode(err))
	assert.Contains(t, err.Error(), "findings[1]")
	assert.Empty(t, stdout)
	assert.NoDirExists(t, filepath.Join(e.work, "memory-bank"))
}

func TestReportCLI_SaveRefusesMalformedJSON(t *testing.T) {
	e := newReportEnv(t)

	stdout, _, err := runReportCLI(t, e.h, "{not json", "save", "-")

	requireCLIFailure(t, err)
	assert.Equal(t, cli.ExitError, cli.ExitCode(err))
	assert.Empty(t, stdout)
	assert.NoDirExists(t, filepath.Join(e.work, "memory-bank"))
}

func TestReportCLI_UsageErrorsExitWithCode2(t *testing.T) {
	check := func(t *testing.T, args ...string) {
		t.Helper()
		e := newReportEnv(t)

		stdout, _, err := runReportCLI(t, e.h, jsonOf(t, reportDoc()), args...)

		requireCLIFailure(t, err)
		assert.NotContains(t, err.Error(), "unknown flag", "the subcommand and its flags exist")
		assert.NotContains(t, err.Error(), "unknown command", "the subcommand exists")
		assert.Equal(t, cli.ExitUsage, cli.ExitCode(err), "usage errors exit with code 2, got %v", err)
		assert.Empty(t, stdout)
		assert.NoDirExists(t, filepath.Join(e.work, "memory-bank"))
	}
	t.Run("validate without a file", func(t *testing.T) { check(t, "validate") })
	t.Run("validate with two files", func(t *testing.T) { check(t, "validate", "a.json", "b.json") })
	t.Run("validate with empty session", func(t *testing.T) { check(t, "validate", "--verify", "--session", "", "-") })
	t.Run("save without a file", func(t *testing.T) { check(t, "save") })
	t.Run("save with two files", func(t *testing.T) { check(t, "save", "a.json", "b.json") })
	t.Run("save with slug that has a path separator", func(t *testing.T) { check(t, "save", "--slug", "../evil", "-") })
	t.Run("save with uppercase slug", func(t *testing.T) { check(t, "save", "--slug", "Report", "-") })
	t.Run("save with empty slug", func(t *testing.T) { check(t, "save", "--slug", "", "-") })
}

func TestReportCLI_UnreadableInputExitsWithCode1(t *testing.T) {
	t.Run("validate missing file", func(t *testing.T) {
		e := newReportEnv(t)
		missing := filepath.Join(t.TempDir(), "absent.json")

		stdout, _, err := runReportCLI(t, e.h, "", "validate", missing)

		requireCLIFailure(t, err)
		assert.Equal(t, cli.ExitError, cli.ExitCode(err))
		assert.Contains(t, err.Error(), missing)
		assert.Empty(t, stdout)
	})
	t.Run("save missing file", func(t *testing.T) {
		e := newReportEnv(t)
		missing := filepath.Join(t.TempDir(), "absent.json")

		stdout, _, err := runReportCLI(t, e.h, "", "save", missing)

		requireCLIFailure(t, err)
		assert.Equal(t, cli.ExitError, cli.ExitCode(err))
		assert.Contains(t, err.Error(), missing)
		assert.Empty(t, stdout)
		assert.NoDirExists(t, filepath.Join(e.work, "memory-bank"))
	})
	t.Run("directory instead of file", func(t *testing.T) {
		e := newReportEnv(t)

		_, _, err := runReportCLI(t, e.h, "", "validate", t.TempDir())

		requireCLIFailure(t, err)
		assert.Equal(t, cli.ExitError, cli.ExitCode(err))
	})
}

func TestReportCLI_EveryCallWritesOneAuditEventWithoutReportContent(t *testing.T) {
	e := newReportEnv(t)

	_, _, err := runReportCLI(t, e.h, jsonOf(t, reportDoc()), "validate", "-")
	require.NoError(t, err)
	_, _, err = runReportCLI(t, e.h, jsonOf(t, reportDoc()), "save", "--slug", "cli-audited", "-")
	require.NoError(t, err)

	records := testutil.ReadAudit(t, e.h.auditDir)
	require.Len(t, records, 2)
	assert.Equal(t, "research_validate_report", records[0].Tool)
	assert.Equal(t, "research_save_report", records[1].Tool)
	for _, rec := range records {
		assert.Equal(t, "ok", rec.Status)
		assert.Regexp(t, sha256Hex, rec.ArgsHash)
	}
	text := testutil.ReadAuditText(t, e.h.auditDir)
	for _, content := range []string{"How does context cancellation", "Cancelling a parent", reportURL, reportQuote, "cli-audited"} {
		assert.NotContains(t, text, content, "the audit log holds no report content")
	}
}
