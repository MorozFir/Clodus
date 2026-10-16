package mcp_test

import (
	"context"
	"encoding/json"
	"testing"
	"time"

	sdk "github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/mcp"
)

// EN: A handler that ignores cancellation must not keep Serve alive after the client closed the transport.
// RU: Обработчик, игнорирующий отмену, не должен удерживать Serve после закрытия транспорта клиентом.
func TestServe_ReturnsWithinDrainBoundWhenHandlerIgnoresCancellation(t *testing.T) {
	entered := make(chan struct{})
	release := make(chan struct{})
	t.Cleanup(func() { close(release) })
	stuck := plainTool("stuck", func(context.Context, json.RawMessage) (any, error) {
		close(entered)
		<-release
		return map[string]int{"n": 1}, nil
	})
	srv := mcp.NewServer([]mcp.Tool{stuck}, mcp.Options{Logger: discardLogger()})
	serverSide, clientSide := sdk.NewInMemoryTransports()
	ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
	defer cancel()
	served := make(chan error, 1)
	go func() { served <- mcp.Serve(ctx, srv, serverSide) }()

	client := sdk.NewClient(&sdk.Implementation{Name: "test-client", Version: "0"}, nil)
	session, err := client.Connect(ctx, clientSide, nil)
	require.NoError(t, err)
	go func() {
		_, _ = session.CallTool(ctx, &sdk.CallToolParams{Name: "stuck", Arguments: map[string]any{}})
	}()
	select {
	case <-entered:
	case <-time.After(5 * time.Second):
		t.Fatal("the handler was not entered")
	}

	require.NoError(t, session.Close())

	// EN: The bound is the drain timeout of Serve; the test allows a few seconds, not forever.
	// RU: Граница - таймаут дренажа Serve; тест допускает несколько секунд, но не бесконечность.
	select {
	case serveErr := <-served:
		assert.NoError(t, serveErr)
	case <-time.After(3 * time.Second):
		t.Fatal("Serve did not return within the drain bound after the client closed the transport")
	}
}
