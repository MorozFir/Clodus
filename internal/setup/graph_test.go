package setup_test

import (
	"bytes"
	"context"
	"os"
	"path/filepath"
	"testing"

	"github.com/spf13/cobra"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/app"
	"github.com/MorozFir/clodus/internal/cli"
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
