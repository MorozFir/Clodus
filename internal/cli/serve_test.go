package cli_test

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/cli"
	"github.com/MorozFir/clodus/internal/mcp"
)

func serveTool(name string, write bool) mcp.Tool {
	return mcp.Tool{
		Name:        name,
		Description: "test tool " + name,
		Input:       json.RawMessage(`{"type":"object","properties":{}}`),
		Write:       write,
		Handler:     func(context.Context, json.RawMessage) (any, error) { return map[string]string{"ok": "yes"}, nil },
	}
}

func serveRoot(tools ...mcp.Tool) (*bytes.Buffer, func(args ...string) error) {
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	cmd := cli.NewServeCommand(cli.ServeParams{Tools: tools, Logger: logger})
	root := newTestRoot(cmd)
	errOut := &bytes.Buffer{}
	root.SetErr(errOut)
	return errOut, func(args ...string) error {
		root.SetArgs(args)
		return root.Execute()
	}
}

func TestServeCommand_WithoutTransportFlagIsUsageError(t *testing.T) {
	_, exec := serveRoot()

	err := exec("serve")

	require.Error(t, err)
	assert.Equal(t, cli.ExitUsage, cli.ExitCode(err))
	assert.Contains(t, err.Error(), "--mcp")
}

func TestServeCommand_ReadOnlyAloneIsUsageError(t *testing.T) {
	_, exec := serveRoot()

	err := exec("serve", "--read-only")

	require.Error(t, err)
	assert.Equal(t, cli.ExitUsage, cli.ExitCode(err))
}

func TestServeCommand_PositionalArgumentIsUsageError(t *testing.T) {
	_, exec := serveRoot()

	err := exec("serve", "--mcp", "extra")

	require.Error(t, err)
	assert.Equal(t, cli.ExitUsage, cli.ExitCode(err))
}

// EN: serveSession drives the serve command over pipes and returns the tool names from tools/list.
// RU: serveSession управляет командой serve через каналы и возвращает имена инструментов из tools/list.
func serveSession(t *testing.T, args []string, tools ...mcp.Tool) []string {
	t.Helper()
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	root := newTestRoot(cli.NewServeCommand(cli.ServeParams{Tools: tools, Logger: logger}))
	inR, inW := io.Pipe()
	outR, outW := io.Pipe()
	root.SetIn(inR)
	root.SetOut(outW)
	root.SetErr(&bytes.Buffer{})
	root.SetArgs(args)

	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	done := make(chan error, 1)
	go func() {
		err := root.ExecuteContext(ctx)
		_ = outW.Close()
		done <- err
	}()

	reader := bufio.NewReader(outR)
	send := func(msg string) {
		_, err := io.WriteString(inW, msg+"\n")
		require.NoError(t, err)
	}
	readLine := func() string {
		line, err := reader.ReadString('\n')
		require.NoError(t, err)
		return line
	}
	send(`{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"t","version":"0"}}}`)
	_ = readLine()
	send(`{"jsonrpc":"2.0","method":"notifications/initialized"}`)
	send(`{"jsonrpc":"2.0","id":2,"method":"tools/list"}`)
	list := readLine()

	require.NoError(t, inW.Close())
	select {
	case err := <-done:
		require.NoError(t, err, "closing stdin ends the server without an error")
	case <-ctx.Done():
		t.Fatal("serve did not stop after stdin closed")
	}
	var parsed struct {
		Result struct {
			Tools []struct {
				Name string `json:"name"`
			} `json:"tools"`
		} `json:"result"`
	}
	require.NoError(t, json.Unmarshal([]byte(strings.TrimSpace(list)), &parsed))
	names := make([]string, 0, len(parsed.Result.Tools))
	for _, tool := range parsed.Result.Tools {
		names = append(names, tool.Name)
	}
	return names
}

func TestServeCommand_ListsRegisteredTools(t *testing.T) {
	names := serveSession(t, []string{"serve", "--mcp"}, serveTool("reader", false), serveTool("writer", true))

	assert.ElementsMatch(t, []string{"reader", "writer"}, names)
}

func TestServeCommand_ReadOnlyOmitsWriteTools(t *testing.T) {
	names := serveSession(t, []string{"serve", "--mcp", "--read-only"}, serveTool("reader", false), serveTool("writer", true))

	assert.Equal(t, []string{"reader"}, names)
}

func TestServeCommand_EmptyInputEndsWithoutError(t *testing.T) {
	root := newTestRoot(cli.NewServeCommand(cli.ServeParams{Logger: slog.New(slog.NewTextHandler(io.Discard, nil))}))
	root.SetIn(strings.NewReader(""))
	root.SetOut(&bytes.Buffer{})
	root.SetErr(&bytes.Buffer{})
	root.SetArgs([]string{"serve", "--mcp"})

	require.NoError(t, root.Execute())
}
