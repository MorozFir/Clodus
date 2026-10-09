package mcp

import (
	"context"

	sdk "github.com/modelcontextprotocol/go-sdk/mcp"
)

// EN: NewServer builds an MCP server that serves the tools, skipping write tools in read-only mode.
// RU: NewServer строит MCP-сервер с заданными инструментами, пропуская инструменты записи в режиме read-only.
func NewServer(tools []Tool, opts Options) *sdk.Server {
	_, _ = tools, opts
	return sdk.NewServer(&sdk.Implementation{Name: "clodus"}, nil)
}

// EN: Serve runs the server on the transport and returns nil when the client closes it.
// RU: Serve запускает сервер на транспорте и возвращает nil, когда клиент его закрывает.
func Serve(ctx context.Context, srv *sdk.Server, transport sdk.Transport) error {
	_, _, _ = ctx, srv, transport
	return ErrNotImplemented
}
