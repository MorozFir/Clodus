package tools_test

import (
	"bytes"
	"context"
	"testing"

	"github.com/spf13/cobra"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/cli"
	"github.com/MorozFir/clodus/internal/research/tools"
)

type commandGroup struct {
	fx.In

	Commands []cli.Command `group:"clodus.commands"`
}

func subcommandNames(t *testing.T, group commandGroup) []string {
	t.Helper()
	for _, c := range group.Commands {
		if c.Cmd.Name() == "research" {
			names := make([]string, 0, len(c.Cmd.Commands()))
			for _, sub := range c.Cmd.Commands() {
				names = append(names, sub.Name())
			}
			return names
		}
	}
	require.Fail(t, "the research command is not registered")
	return nil
}

func TestResearchCommand_AddsSubcommandsOfGroup(t *testing.T) {
	base := []string{"web-search", "docs-search", "code-search", "paper-search", "fetch", "validate", "save"}
	var plain commandGroup
	plainApp := fx.New(fx.NopLogger, fx.Provide(tools.NewSource), cli.AsCommand(tools.NewCommandFromSource), fx.Populate(&plain))
	require.NoError(t, plainApp.Err(), "the command group is optional")
	assert.ElementsMatch(t, base, subcommandNames(t, plain), "without registered subcommands only the built-in commands exist")

	var withExtras commandGroup
	var gotSource *tools.Source
	app := fx.New(
		fx.NopLogger,
		fx.Provide(tools.NewSource),
		cli.AsCommand(tools.NewCommandFromSource),
		tools.AsSubcommand(func(src *tools.Source) *cobra.Command {
			gotSource = src
			return &cobra.Command{Use: "extra-one", RunE: func(cmd *cobra.Command, _ []string) error {
				_, err := cmd.OutOrStdout().Write([]byte("ran one\n"))
				return err
			}}
		}),
		tools.AsSubcommand(func() *cobra.Command { return &cobra.Command{Use: "extra-two", Run: func(*cobra.Command, []string) {}} }),
		fx.Populate(&withExtras),
	)
	require.NoError(t, app.Err())

	assert.Equal(t, "clodus.research.subcommands", tools.SubcommandsGroup)
	assert.ElementsMatch(t, append(append([]string{}, base...), "extra-one", "extra-two"), subcommandNames(t, withExtras))
	assert.NotNil(t, gotSource, "a subcommand constructor receives its dependencies")
	root := cli.NewRoot(cli.RootParams{Commands: withExtras.Commands})
	var out bytes.Buffer
	root.SetOut(&out)
	root.SetArgs([]string{"research", "extra-one"})
	require.NoError(t, root.ExecuteContext(context.Background()))
	assert.Equal(t, "ran one\n", out.String(), "the subcommand runs under the research group")
}
