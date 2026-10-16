package setup

import (
	"context"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// EN: With a relative Source the docker call must address the compose file once: whatever directory the runner starts in,
// EN: the file it resolves is <Source>/deploy/compose.yaml of the caller's directory, not a doubled path.
// RU: При относительном Source вызов docker должен указывать файл compose один раз: из какого бы каталога ни стартовал
// RU: запуск, разрешенный файл - <Source>/deploy/compose.yaml от каталога вызывающего, а не удвоенный путь.
func TestStartSearXNG_RelativeSourceResolvesComposeOnce(t *testing.T) {
	f := hNewFixture(t)
	env := f.Env()
	env.Source = filepath.Join("rel-src-repro", "checkout")

	require.NoError(t, StartSearXNG(context.Background(), env))

	calls := f.Runner.Calls()
	require.Len(t, calls, 1)
	call := calls[0]
	require.Equal(t, "docker", call.Name)
	idx := -1
	for i, a := range call.Args {
		if a == "-f" {
			idx = i
		}
	}
	require.GreaterOrEqual(t, idx, 0, "the call has a -f argument: %s", call.Line())
	require.Less(t, idx+1, len(call.Args))
	compose := call.Args[idx+1]
	if !filepath.IsAbs(compose) {
		compose = filepath.Join(call.Dir, compose)
	}
	got, err := filepath.Abs(compose)
	require.NoError(t, err)
	want, err := filepath.Abs(filepath.Join(env.Source, "deploy", "compose.yaml"))
	require.NoError(t, err)
	assert.Equal(t, want, got, "dir %q and compose argument %q must resolve to the compose file once", call.Dir, call.Args[idx+1])
}
