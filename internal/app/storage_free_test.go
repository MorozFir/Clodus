package app_test

import (
	"bytes"
	"context"
	"os"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/app"
	"github.com/MorozFir/clodus/internal/secrets"
)

// EN: runHermetic runs app.Run with a resolver without keychain so that no test talks to the OS keychain.
// RU: runHermetic запускает app.Run с резолвером без хранилища ключей, чтобы тесты не обращались к системному хранилищу.
func runHermetic(t *testing.T, args ...string) (code int, stdout, stderr string) {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	var out, errOut bytes.Buffer
	code = app.Run(ctx, args, app.IO{In: bytes.NewReader(nil), Out: &out, Err: &errOut},
		fx.Decorate(func(*secrets.Resolver) *secrets.Resolver { return secrets.New(nil, nil) }))
	return code, out.String(), errOut.String()
}

// EN: Commands that need no storage must work when .clodus cannot be created and must not create it.
// RU: Команды без хранилища должны работать, когда .clodus создать нельзя, и не должны его создавать.
func TestRun_StorageFreeCommandsSucceedWhenStateDirectoryIsBlocked(t *testing.T) {
	cases := map[string][]string{
		"version":    {"version"},
		"help-flag":  {"--help"},
		"help":       {"help"},
		"completion": {"completion", "bash"},
		"config":     {"config", "--check"},
	}
	for name, args := range cases {
		t.Run(name, func(t *testing.T) {
			t.Chdir(t.TempDir())
			require.NoError(t, os.WriteFile(".clodus", []byte("x"), 0o600))

			code, stdout, stderr := runHermetic(t, args...)

			assert.Equal(t, 0, code, stderr)
			assert.NotEmpty(t, stdout)
			info, err := os.Stat(".clodus")
			require.NoError(t, err)
			assert.False(t, info.IsDir(), "the blocking file must stay a regular file")
		})
	}

	t.Run("serve-still-fails-naming-path", func(t *testing.T) {
		t.Chdir(t.TempDir())
		require.NoError(t, os.WriteFile(".clodus", []byte("x"), 0o600))

		code, _, stderr := runHermetic(t, "serve", "--mcp")

		assert.Equal(t, 1, code)
		assert.Contains(t, stderr, ".clodus")
	})
}

func TestRun_StorageFreeCommandsDoNotCreateStateDirectory(t *testing.T) {
	for _, args := range [][]string{{"version"}, {"--help"}, {"completion", "bash"}, {"config", "--check"}} {
		t.Run(args[0], func(t *testing.T) {
			t.Chdir(t.TempDir())

			code, _, stderr := runHermetic(t, args...)

			assert.Equal(t, 0, code, stderr)
			_, err := os.Stat(".clodus")
			assert.ErrorIs(t, err, os.ErrNotExist, "a storage-free command must not create .clodus")
		})
	}
}
