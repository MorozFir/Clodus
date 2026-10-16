package cli_test

import (
	"bytes"
	"context"
	"encoding/json"
	"runtime"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/app"
)

// EN: runApp executes the application in-process and returns the exit code with both streams.
// RU: runApp выполняет приложение внутри процесса и возвращает код выхода с обоими потоками.
func runApp(t *testing.T, args ...string) (code int, stdout, stderr string) {
	t.Helper()
	t.Chdir(t.TempDir())
	var out, errOut bytes.Buffer
	code = app.Run(context.Background(), args, app.IO{In: bytes.NewReader(nil), Out: &out, Err: &errOut})
	return code, out.String(), errOut.String()
}

func TestVersion_JSON(t *testing.T) {
	code, stdout, _ := runApp(t, "version", "--json")

	assert.Equal(t, 0, code)
	var info map[string]string
	require.NoError(t, json.Unmarshal([]byte(stdout), &info), "stdout must be a single JSON document: %q", stdout)
	assert.Len(t, info, 3, "exactly version, commit and go_version")
	assert.NotEmpty(t, info["version"])
	assert.NotEmpty(t, info["commit"])
	assert.Equal(t, runtime.Version(), info["go_version"])
}

func TestVersion_PlainTextMentionsGoVersion(t *testing.T) {
	code, stdout, _ := runApp(t, "version")

	assert.Equal(t, 0, code)
	assert.Contains(t, stdout, runtime.Version())
	assert.False(t, json.Valid([]byte(stdout)), "plain output is not JSON")
}
