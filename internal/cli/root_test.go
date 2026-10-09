package cli_test

import (
	"bytes"
	"errors"
	"testing"

	"github.com/spf13/cobra"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/cli"
	"github.com/MorozFir/clodus/internal/secrets"
)

// EN: failingWriter rejects every write.
// RU: failingWriter отклоняет любую запись.
type failingWriter struct{}

func (failingWriter) Write([]byte) (int, error) { return 0, errors.New("sink closed") }

// EN: stubChecker is a credential checker with a fixed report.
// RU: stubChecker - проверка секретов с фиксированным отчетом.
type stubChecker struct{ status string }

func (s stubChecker) Check() secrets.Report { return secrets.Report{Keychain: s.status} }

func newTestRoot(commands ...cli.Command) *cobra.Command {
	return cli.NewRoot(cli.RootParams{Commands: commands})
}

func noopCommand(group, name string) cli.Command {
	return cli.Command{Group: group, Cmd: &cobra.Command{Use: name, Short: name + " command", RunE: func(*cobra.Command, []string) error { return nil }}}
}

func TestNewRoot_WithoutArgumentsPrintsHelpAndSucceeds(t *testing.T) {
	root := newTestRoot(noopCommand("", "alpha"))
	var out bytes.Buffer
	root.SetOut(&out)
	root.SetErr(&bytes.Buffer{})
	root.SetArgs(nil)

	err := root.Execute()

	require.NoError(t, err)
	assert.Contains(t, out.String(), "alpha")
	assert.Contains(t, out.String(), "Available Commands")
}

func TestNewRoot_UnknownArgumentIsUsageError(t *testing.T) {
	root := newTestRoot(noopCommand("", "alpha"))
	root.SetOut(&bytes.Buffer{})
	root.SetErr(&bytes.Buffer{})
	root.SetArgs([]string{"nope"})

	err := root.Execute()

	require.Error(t, err)
	assert.Equal(t, cli.ExitUsage, cli.ExitCode(err))
	assert.Contains(t, err.Error(), "nope")
}

func TestNewRoot_UnknownFlagIsUsageError(t *testing.T) {
	root := newTestRoot(noopCommand("", "alpha"))
	root.SetOut(&bytes.Buffer{})
	root.SetErr(&bytes.Buffer{})
	root.SetArgs([]string{"--bogus"})

	err := root.Execute()

	require.Error(t, err)
	var usage *cli.UsageError
	require.ErrorAs(t, err, &usage)
	assert.Contains(t, err.Error(), "bogus")
	assert.Equal(t, cli.ExitUsage, cli.ExitCode(err))
}

func TestNewRoot_GroupsAreListedByTitleAndUngroupedStayPlain(t *testing.T) {
	root := newTestRoot(noopCommand("Zeta", "zc"), noopCommand("Alpha", "ac"), noopCommand("Alpha", "ac2"), noopCommand("", "plain"))

	assert.Len(t, root.Groups(), 2)
	assert.True(t, root.ContainsGroup("Alpha"))
	assert.True(t, root.ContainsGroup("Zeta"))
	byName := map[string]string{}
	for _, c := range root.Commands() {
		byName[c.Name()] = c.GroupID
	}
	assert.Equal(t, "Alpha", byName["ac"])
	assert.Equal(t, "Alpha", byName["ac2"])
	assert.Equal(t, "Zeta", byName["zc"])
	assert.Empty(t, byName["plain"])
	assert.Equal(t, "Alpha", root.Groups()[0].Title, "groups are ordered alphabetically")
}

func TestNewRoot_SubcommandErrorsStaySilentForTheCaller(t *testing.T) {
	boom := errors.New("boom")
	cmd := cli.Command{Cmd: &cobra.Command{Use: "fail", RunE: func(*cobra.Command, []string) error { return boom }}}
	root := newTestRoot(cmd)
	var out, errOut bytes.Buffer
	root.SetOut(&out)
	root.SetErr(&errOut)
	root.SetArgs([]string{"fail"})

	err := root.Execute()

	require.ErrorIs(t, err, boom)
	assert.Empty(t, out.String(), "the root does not print usage or the error itself")
	assert.Empty(t, errOut.String())
}

func TestConfigCommand_WithoutCheckIsUsageError(t *testing.T) {
	cmd := cli.NewConfigCommand(stubChecker{status: secrets.StatusKeychainAvailable})
	root := newTestRoot(cmd)
	root.SetOut(&bytes.Buffer{})
	root.SetErr(&bytes.Buffer{})
	root.SetArgs([]string{"config"})

	err := root.Execute()

	require.Error(t, err)
	assert.Equal(t, cli.ExitUsage, cli.ExitCode(err))
	assert.Contains(t, err.Error(), "--check")
}

func TestConfigCommand_ReportsStatusAsTextAndJSON(t *testing.T) {
	cases := []struct {
		name string
		args []string
		want string
	}{
		{name: "text", args: []string{"config", "--check"}, want: "keychain: keychain-available\n"},
		{name: "json", args: []string{"config", "--check", "--json"}, want: "{\"keychain\":\"keychain-available\"}\n"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			root := newTestRoot(cli.NewConfigCommand(stubChecker{status: secrets.StatusKeychainAvailable}))
			var out bytes.Buffer
			root.SetOut(&out)
			root.SetErr(&bytes.Buffer{})
			root.SetArgs(tc.args)

			require.NoError(t, root.Execute())

			assert.Equal(t, tc.want, out.String())
		})
	}
}

func TestConfigCommand_OutputFailureIsExitError(t *testing.T) {
	for _, args := range [][]string{{"config", "--check"}, {"config", "--check", "--json"}} {
		root := newTestRoot(cli.NewConfigCommand(stubChecker{status: secrets.StatusKeychainUnavailable}))
		root.SetOut(failingWriter{})
		root.SetErr(&bytes.Buffer{})
		root.SetArgs(args)

		err := root.Execute()

		require.Error(t, err, "%v", args)
		assert.Equal(t, cli.ExitError, cli.ExitCode(err), "%v", args)
	}
}

func TestConfigCommand_ExtraArgumentIsUsageError(t *testing.T) {
	root := newTestRoot(cli.NewConfigCommand(stubChecker{status: "x"}))
	root.SetOut(&bytes.Buffer{})
	root.SetErr(&bytes.Buffer{})
	root.SetArgs([]string{"config", "--check", "extra"})

	err := root.Execute()

	require.Error(t, err)
	assert.Equal(t, cli.ExitUsage, cli.ExitCode(err))
}

func TestVersionCommand_OutputFailureIsExitError(t *testing.T) {
	for _, args := range [][]string{{"version"}, {"version", "--json"}} {
		root := newTestRoot(cli.NewVersionCommand())
		root.SetOut(failingWriter{})
		root.SetErr(&bytes.Buffer{})
		root.SetArgs(args)

		err := root.Execute()

		require.Error(t, err, "%v", args)
		assert.Equal(t, cli.ExitError, cli.ExitCode(err), "%v", args)
		assert.Contains(t, err.Error(), "sink closed")
	}
}
