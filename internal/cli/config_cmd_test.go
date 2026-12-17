package cli_test

import (
	"bytes"
	"context"
	"encoding/json"
	"testing"

	"github.com/spf13/cobra"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/cli"
	"github.com/MorozFir/clodus/internal/secrets"
)

type unavailableKeyring struct{}

func (unavailableKeyring) Get(string, string) (string, error) {
	return "", secrets.ErrKeychainUnavailable
}

// EN: runConfig runs `config <args>` on a root that holds only the config command.
// RU: runConfig выполняет `config <args>` на корне, содержащем только команду config.
func runConfig(t *testing.T, checker cli.CredentialChecker, args ...string) (stdout string, err error) {
	t.Helper()
	t.Chdir(t.TempDir())
	root := &cobra.Command{Use: "clodus", SilenceUsage: true, SilenceErrors: true}
	root.AddCommand(cli.NewConfigCommand(checker).Cmd)
	var out bytes.Buffer
	root.SetOut(&out)
	root.SetErr(&out)
	root.SetArgs(append([]string{"config"}, args...))
	err = root.ExecuteContext(context.Background())
	return out.String(), err
}

func TestConfigCheck_ReportsKeychainUnavailable(t *testing.T) {
	resolver := secrets.New(func(string) (string, bool) { return "", false }, unavailableKeyring{})

	t.Run("text", func(t *testing.T) {
		stdout, err := runConfig(t, resolver, "--check")

		require.NoError(t, err)
		assert.Contains(t, stdout, "keychain-unavailable")
	})
	t.Run("json", func(t *testing.T) {
		stdout, err := runConfig(t, resolver, "--check", "--json")

		require.NoError(t, err)
		var report map[string]any
		require.NoError(t, json.Unmarshal([]byte(stdout), &report), "stdout must be a single JSON document: %q", stdout)
		assert.Equal(t, "keychain-unavailable", report["keychain"])
	})
}
