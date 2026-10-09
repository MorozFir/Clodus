// EN: Package mcp exposes registered tools through an MCP server on stdio.
// RU: Пакет mcp публикует зарегистрированные инструменты через MCP-сервер на stdio.
package mcp

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"

	"go.uber.org/fx"
)

// EN: ErrNotImplemented marks behavior that is not written yet.
// RU: ErrNotImplemented помечает поведение, которое еще не написано.
var ErrNotImplemented = errors.New("not implemented")

// EN: ToolsGroup is the fx value-group name that collects Tool values.
// RU: ToolsGroup - имя группы значений fx, которая собирает значения Tool.
const ToolsGroup = "clodus.mcp.tools"

// EN: Tool describes one MCP tool: JSON Schemas of input and output, write flag and handler.
// RU: Tool описывает один MCP-инструмент: JSON-схемы входа и выхода, признак записи и обработчик.
type Tool struct {
	Name        string
	Description string
	Input       json.RawMessage
	Output      json.RawMessage
	Write       bool
	Handler     func(ctx context.Context, args json.RawMessage) (any, error)
}

// EN: Options configure NewServer.
// RU: Options настраивают NewServer.
type Options struct {
	ReadOnly bool
	Logger   *slog.Logger
}

// EN: Module is the fx module of the mcp package.
// RU: Module - fx-модуль пакета mcp.
var Module = fx.Module("mcp")

// EN: AsTool registers a constructor returning a Tool into ToolsGroup.
// RU: AsTool регистрирует конструктор, возвращающий Tool, в ToolsGroup.
func AsTool(ctor any) fx.Option {
	_ = ctor
	return fx.Options()
}
