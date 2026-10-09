package main_test

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

const (
	e2eVersion = "v9.9.9-e2e"
	e2eCommit  = "abc1234def"
)

var (
	binaryDir  string
	buildOnce  sync.Once
	binaryPath string
	buildErr   error
	buildLog   string
)

// EN: TestMain owns the temporary directory that holds the binary built for the end-to-end tests.
// RU: TestMain владеет временным каталогом с бинарным файлом, собранным для сквозных тестов.
func TestMain(m *testing.M) {
	dir, err := os.MkdirTemp("", "clodus-e2e-")
	if err != nil {
		panic(err)
	}
	binaryDir = dir
	code := m.Run()
	_ = os.RemoveAll(dir)
	os.Exit(code)
}

// EN: buildBinary compiles cmd/clodus once with version information injected through -ldflags.
// RU: buildBinary один раз компилирует cmd/clodus, передавая сведения о версии через -ldflags.
func buildBinary(t *testing.T) string {
	t.Helper()
	buildOnce.Do(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
		defer cancel()
		binaryPath = filepath.Join(binaryDir, "clodus")
		ldflags := "-X github.com/MorozFir/clodus/internal/cli.Version=" + e2eVersion +
			" -X github.com/MorozFir/clodus/internal/cli.Commit=" + e2eCommit
		cmd := exec.CommandContext(ctx, "go", "build", "-ldflags", ldflags, "-o", binaryPath, ".")
		out, err := cmd.CombinedOutput()
		buildLog = string(out)
		buildErr = err
	})
	require.NoError(t, buildErr, "go build failed:\n%s", buildLog)
	return binaryPath
}

// EN: runBinary starts the binary in an empty working directory and waits for it with a deadline.
// RU: runBinary запускает бинарный файл в пустом рабочем каталоге и ждет его с ограничением по времени.
func runBinary(t *testing.T, args ...string) (exitCode int, stdout, stderr string) {
	t.Helper()
	bin := buildBinary(t)
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, bin, args...)
	work := t.TempDir()
	cmd.Dir = work
	cmd.Env = append(os.Environ(), "HOME="+work, "XDG_CONFIG_HOME="+work)
	var out, errOut bytes.Buffer
	cmd.Stdout = &out
	cmd.Stderr = &errOut
	err := cmd.Run()
	require.NoError(t, ctx.Err(), "the binary did not finish in time")
	exitCode = 0
	if err != nil {
		var exitErr *exec.ExitError
		require.ErrorAs(t, err, &exitErr)
		exitCode = exitErr.ExitCode()
	}
	return exitCode, out.String(), errOut.String()
}

func TestE2E_VersionJSON(t *testing.T) {
	code, stdout, _ := runBinary(t, "version", "--json")

	assert.Equal(t, 0, code)
	var info map[string]string
	require.NoError(t, json.Unmarshal([]byte(stdout), &info), "stdout: %q", stdout)
	assert.Equal(t, e2eVersion, info["version"])
	assert.Equal(t, e2eCommit, info["commit"])
	assert.True(t, strings.HasPrefix(info["go_version"], "go1."), "go_version: %q", info["go_version"])
}

func TestE2E_UnknownSubcommand(t *testing.T) {
	code, stdout, stderr := runBinary(t, "frobnicate")

	assert.Equal(t, 2, code)
	assert.Empty(t, stdout)
	assert.Contains(t, stderr, "frobnicate")
	assert.Contains(t, stderr, "Usage:")
}

// EN: readLineWithin reads one line from r or fails the test after the deadline.
// RU: readLineWithin читает одну строку из r или проваливает тест по истечении срока.
func readLineWithin(t *testing.T, r *bufio.Reader, d time.Duration) string {
	t.Helper()
	type result struct {
		line string
		err  error
	}
	ch := make(chan result, 1)
	go func() {
		line, err := r.ReadString('\n')
		ch <- result{line, err}
	}()
	select {
	case res := <-ch:
		require.NoError(t, res.err, "no response line from the server")
		return res.line
	case <-time.After(d):
		t.Fatal("no response line from the server before the deadline")
		return ""
	}
}

func TestE2E_ServeMCPExitsZeroOnStdinClose(t *testing.T) {
	bin := buildBinary(t)
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()
	work := t.TempDir()
	cmd := exec.CommandContext(ctx, bin, "serve", "--mcp")
	cmd.Dir = work
	cmd.Env = append(os.Environ(), "HOME="+work, "XDG_CONFIG_HOME="+work)
	stdin, err := cmd.StdinPipe()
	require.NoError(t, err)
	stdoutPipe, err := cmd.StdoutPipe()
	require.NoError(t, err)
	var stderr bytes.Buffer
	cmd.Stderr = &stderr
	require.NoError(t, cmd.Start())
	t.Cleanup(cancel)
	stdout := bufio.NewReader(stdoutPipe)

	initialize := `{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"e2e","version":"0"}}}` + "\n"
	_, err = io.WriteString(stdin, initialize)
	require.NoError(t, err)
	line := readLineWithin(t, stdout, 20*time.Second)
	var resp struct {
		ID     int             `json:"id"`
		Result json.RawMessage `json:"result"`
	}
	require.NoError(t, json.Unmarshal([]byte(line), &resp), "response: %q", line)
	assert.Equal(t, 1, resp.ID)
	assert.NotEmpty(t, resp.Result, "initialize must succeed: %q", line)
	_, err = io.WriteString(stdin, `{"jsonrpc":"2.0","method":"notifications/initialized"}`+"\n")
	require.NoError(t, err)

	// EN: Closing stdin is the client disconnect; the server must finish with exit code 0.
	// RU: Закрытие stdin означает отключение клиента; сервер должен завершиться с кодом 0.
	require.NoError(t, stdin.Close())
	waited := make(chan error, 1)
	go func() { waited <- cmd.Wait() }()
	select {
	case waitErr := <-waited:
		var exitErr *exec.ExitError
		if errors.As(waitErr, &exitErr) {
			t.Fatalf("exit code %d, stderr:\n%s", exitErr.ExitCode(), stderr.String())
		}
		require.NoError(t, waitErr)
	case <-time.After(30 * time.Second):
		t.Fatalf("the server did not exit after stdin was closed, stderr:\n%s", stderr.String())
	}
}
