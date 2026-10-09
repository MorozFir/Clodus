package tools

import (
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/mcp"
)

// EN: NewTools builds the five research MCP tools (web, docs, code, paper search and fetch) over the service.
// RU: NewTools строит пять MCP-инструментов исследований (поиск web, docs, code, paper и загрузка) поверх сервиса.
func NewTools(_ *Service) []mcp.Tool { return nil }

// EN: Module is the fx module of the research tools and commands; the implementation registers them here.
// RU: Module - fx-модуль инструментов и команд исследований; реализация регистрирует их здесь.
var Module = fx.Module("research-tools")
