package app_test

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"strings"
	"testing"

	"github.com/spf13/cobra"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/app"
	"github.com/MorozFir/clodus/internal/cli"
)

// EN: run executes app.Run in a temporary working directory and captures both output streams.
// RU: run выполняет app.Run во временном рабочем каталоге и перехватывает оба потока вывода.
func run(t *testing.T, args []string, opts ...fx.Option) (code int, stdout, stderr string) {
	t.Helper()
	t.Chdir(t.TempDir())
	var out, errOut bytes.Buffer
	code = app.Run(context.Background(), args, app.IO{In: bytes.NewReader(nil), Out: &out, Err: &errOut}, opts...)
	return code, out.String(), errOut.String()
}

// EN: contributed builds an fx module that lives outside cmd/clodus and internal/cli and adds one command.
// RU: contributed строит fx-модуль, который находится вне cmd/clodus и internal/cli и добавляет одну команду.
func contributed(group, name string, runE func(*cobra.Command, []string) error) fx.Option {
	return fx.Module("contributed-"+name,
		cli.AsCommand(func() cli.Command {
			return cli.Command{
				Group: group,
				Cmd:   &cobra.Command{Use: name, Short: "contributed by a module", RunE: runE},
			}
		}),
	)
}

func TestRun_ContributedCommandAvailableUnderGroup(t *testing.T) {
	hello := func(cmd *cobra.Command, _ []string) error {
		_, err := fmt.Fprintln(cmd.OutOrStdout(), "hello-from-module")
		return err
	}
	module := contributed("Extras", "hello", hello)

	t.Run("listed under its group in help", func(t *testing.T) {
		code, stdout, _ := run(t, []string{"--help"}, module)

		assert.Equal(t, 0, code)
		groupAt := strings.Index(stdout, "Extras")
		commandAt := strings.Index(stdout, "hello")
		require.GreaterOrEqual(t, groupAt, 0, "the group title is printed:\n%s", stdout)
		require.GreaterOrEqual(t, commandAt, 0, "the command is printed:\n%s", stdout)
		assert.Less(t, groupAt, commandAt, "the command is listed after its group title:\n%s", stdout)
	})
	t.Run("executes", func(t *testing.T) {
		code, stdout, _ := run(t, []string{"hello"}, module)

		assert.Equal(t, 0, code)
		assert.Contains(t, stdout, "hello-from-module")
	})
}

func TestRun_CommandsOfDifferentGroupsAreListedSeparately(t *testing.T) {
	noop := func(*cobra.Command, []string) error { return nil }

	code, stdout, _ := run(t, []string{"--help"},
		contributed("Alpha group", "alpha-cmd", noop),
		contributed("Beta group", "beta-cmd", noop))

	assert.Equal(t, 0, code)
	alphaGroup := strings.Index(stdout, "Alpha group")
	alphaCmd := strings.Index(stdout, "alpha-cmd")
	betaGroup := strings.Index(stdout, "Beta group")
	betaCmd := strings.Index(stdout, "beta-cmd")
	require.True(t, alphaGroup >= 0 && alphaCmd >= 0 && betaGroup >= 0 && betaCmd >= 0, "help:\n%s", stdout)
	assert.Less(t, alphaGroup, alphaCmd)
	assert.Less(t, betaGroup, betaCmd)
	assert.True(t, (alphaCmd < betaGroup) || (betaCmd < alphaGroup), "each command stays under its own group:\n%s", stdout)
}

func TestRun_UnknownSubcommandExitsWithUsageCode(t *testing.T) {
	code, stdout, stderr := run(t, []string{"frobnicate"})

	assert.Equal(t, cli.ExitUsage, code)
	assert.Equal(t, 2, cli.ExitUsage)
	assert.Empty(t, stdout)
	assert.Contains(t, stderr, "frobnicate")
	assert.Contains(t, stderr, "Usage:")
}

func TestRun_ExitCodes(t *testing.T) {
	tests := []struct {
		name       string
		args       []string
		opts       []fx.Option
		wantCode   int
		wantStdout string
		wantStderr string
	}{
		{
			name: "success",
			args: []string{"ok-cmd"},
			opts: []fx.Option{contributed("Extras", "ok-cmd", func(cmd *cobra.Command, _ []string) error {
				_, err := fmt.Fprintln(cmd.OutOrStdout(), "finished-ok")
				return err
			})},
			wantCode:   0,
			wantStdout: "finished-ok",
		},
		{
			name: "plain error",
			args: []string{"fail-cmd"},
			opts: []fx.Option{contributed("Extras", "fail-cmd", func(*cobra.Command, []string) error {
				return errors.New("storage exploded")
			})},
			wantCode:   1,
			wantStderr: "storage exploded",
		},
		{
			name: "usage error from a command",
			args: []string{"usage-cmd"},
			opts: []fx.Option{contributed("Extras", "usage-cmd", func(*cobra.Command, []string) error {
				return &cli.UsageError{Msg: "expected one argument"}
			})},
			wantCode:   2,
			wantStderr: "expected one argument",
		},
		{
			name: "wrapped usage error",
			args: []string{"wrapped-cmd"},
			opts: []fx.Option{contributed("Extras", "wrapped-cmd", func(*cobra.Command, []string) error {
				return fmt.Errorf("parse: %w", &cli.UsageError{Msg: "bad flag combination"})
			})},
			wantCode:   2,
			wantStderr: "bad flag combination",
		},
		{
			name:       "unknown flag",
			args:       []string{"version", "--bogus"},
			wantCode:   2,
			wantStderr: "bogus",
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			code, stdout, stderr := run(t, tt.args, tt.opts...)

			assert.Equal(t, tt.wantCode, code)
			if tt.wantStdout != "" {
				assert.Contains(t, stdout, tt.wantStdout)
			}
			if tt.wantStderr != "" {
				assert.Contains(t, stderr, tt.wantStderr)
			}
		})
	}
}

func TestModule_ProvidesRootCommand(t *testing.T) {
	err := fx.ValidateApp(app.Module, fx.Invoke(func(root *cobra.Command) { _ = root }))

	assert.NoError(t, err)
}
