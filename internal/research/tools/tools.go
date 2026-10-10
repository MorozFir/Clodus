package tools

import (
	"context"
	"encoding/json"
	"fmt"

	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/cli"
	"github.com/MorozFir/clodus/internal/mcp"
	"github.com/MorozFir/clodus/internal/research/provider"
)

// EN: Names of the fetch tool and of the schema fragments shared by the tools.
// RU: Имя инструмента загрузки и фрагменты схем, общие для инструментов.
const (
	fetchToolName = "research_fetch"

	searchProperties = `"query":{"type":"string","minLength":1,"description":"Search query text."},` +
		`"limit":{"type":"integer","minimum":1,"maximum":50,"description":"Maximum number of results."}`
	docsProperties = `,"library":{"type":"string","description":"Library or product whose documentation is searched."},` +
		`"version":{"type":"string","description":"Library version; providers without version support ignore it and a note says so."}`

	searchOutputSchema = `{"type":"object","additionalProperties":false,` +
		`"required":["items","served_by","failures","estimated_cost"],"properties":{` +
		`"items":{"type":"array","items":{"type":"object","additionalProperties":false,` +
		`"required":["url","title","snippet","provider","retrieved_at"],"properties":{` +
		`"url":{"type":"string"},"title":{"type":"string"},"snippet":{"type":"string"},"provider":{"type":"string"},` +
		`"retrieved_at":{"type":"string","format":"date-time"}}}},` +
		`"served_by":{"type":"string"},` +
		`"failures":{"type":"array","items":{"type":"object","additionalProperties":false,` +
		`"required":["provider","reason"],"properties":{"provider":{"type":"string"},"reason":{"type":"string"}}}},` +
		`"estimated_cost":{"type":"object","additionalProperties":false,"required":["amount","currency"],` +
		`"properties":{"amount":{"type":"number"},"currency":{"type":"string"}}},` +
		`"notes":{"type":"array","items":{"type":"string"}}}}`

	fetchInputSchema = `{"type":"object","additionalProperties":false,"required":["url"],"properties":{` +
		`"url":{"type":"string","minLength":1,"description":"Address of the page; only http and https are fetched."},` +
		`"session_id":{"type":"string","minLength":1,"description":"Fetch log session; defaults to the session of this connection."}}}`
	fetchOutputSchema = `{"type":"object","additionalProperties":false,` +
		`"required":["url","final_url","title","text","content_hash","content_type","status","truncated","session_id","fetched_at"],` +
		`"properties":{"url":{"type":"string"},"final_url":{"type":"string"},"title":{"type":"string"},"text":{"type":"string"},` +
		`"content_hash":{"type":"string"},"content_type":{"type":"string"},"status":{"type":"string"},"truncated":{"type":"boolean"},` +
		`"session_id":{"type":"string"},"fetched_at":{"type":"string","format":"date-time"}}}`
)

// EN: searchClasses lists the search tools in registration order.
// RU: searchClasses перечисляет инструменты поиска в порядке регистрации.
var searchClasses = []struct {
	class       provider.Class
	description string
}{
	{provider.ClassWeb, "Search the web through the configured providers and return URLs, titles and snippets."},
	{provider.ClassDocs, "Search library documentation through the configured providers; library and version narrow the search."},
	{provider.ClassCode, "Search source code through the configured providers and return URLs, titles and snippets."},
	{provider.ClassPaper, "Search scientific papers through the configured providers and return URLs, titles and snippets."},
}

// EN: serviceGetter returns the service when a tool or command runs.
// RU: serviceGetter возвращает сервис в момент выполнения инструмента или команды.
type serviceGetter func() (*Service, error)

// EN: fixedService returns a getter of an already built service.
// RU: fixedService возвращает получатель уже построенного сервиса.
func fixedService(svc *Service) serviceGetter {
	return func() (*Service, error) { return svc, nil }
}

// EN: NewTools builds the five research MCP tools (web, docs, code, paper search and fetch) over the service.
// RU: NewTools строит пять MCP-инструментов исследований (поиск web, docs, code, paper и загрузка) поверх сервиса.
func NewTools(svc *Service) []mcp.Tool {
	get := fixedService(svc)
	list := make([]mcp.Tool, 0, len(searchClasses)+1)
	for i := range searchClasses {
		list = append(list, searchTool(get, i))
	}
	return append(list, fetchTool(get))
}

// EN: searchTool builds the search tool of the class at index i of searchClasses.
// RU: searchTool строит инструмент поиска класса с индексом i в searchClasses.
func searchTool(get serviceGetter, i int) mcp.Tool {
	class, description := searchClasses[i].class, searchClasses[i].description
	properties := searchProperties
	if class == provider.ClassDocs {
		properties += docsProperties
	}
	return mcp.Tool{
		Name:        "research_" + string(class) + "_search",
		Description: description,
		Input:       json.RawMessage(`{"type":"object","additionalProperties":false,"required":["query"],"properties":{` + properties + `}}`),
		Output:      json.RawMessage(searchOutputSchema),
		Handler: func(ctx context.Context, args json.RawMessage) (any, error) {
			svc, err := get()
			if err != nil {
				return nil, err
			}
			var in SearchInput
			if err := json.Unmarshal(args, &in); err != nil {
				return nil, fmt.Errorf("decode %s arguments: %w", class, err)
			}
			return svc.Search(ctx, class, in)
		},
	}
}

// EN: fetchTool builds the page fetch tool.
// RU: fetchTool строит инструмент загрузки страницы.
func fetchTool(get serviceGetter) mcp.Tool {
	return mcp.Tool{
		Name:        fetchToolName,
		Description: "Fetch an http or https page, return its main text, title, final address and content hash, and record it in the session fetch log.",
		Input:       json.RawMessage(fetchInputSchema),
		Output:      json.RawMessage(fetchOutputSchema),
		Handler: func(ctx context.Context, args json.RawMessage) (any, error) {
			svc, err := get()
			if err != nil {
				return nil, err
			}
			var in FetchInput
			if err := json.Unmarshal(args, &in); err != nil {
				return nil, fmt.Errorf("decode fetch arguments: %w", err)
			}
			return svc.Fetch(ctx, in)
		},
	}
}

// EN: toolOptions registers the five tools into the MCP tool group; each constructor takes the source only, so that
// EN: building the tool list needs neither the storage nor the configuration.
// RU: toolOptions регистрирует пять инструментов в группе MCP-инструментов; каждый конструктор принимает только источник,
// RU: поэтому построение списка инструментов не требует ни хранилища, ни конфигурации.
func toolOptions() []fx.Option {
	opts := make([]fx.Option, 0, len(searchClasses)+1)
	for i := range searchClasses {
		opts = append(opts, mcp.AsTool(func(src *Source) mcp.Tool { return searchTool(src.Service, i) }))
	}
	return append(opts, mcp.AsTool(func(src *Source) mcp.Tool { return fetchTool(src.Service) }))
}

// EN: Module is the fx module of the research tools and commands.
// RU: Module - fx-модуль инструментов и команд исследований.
var Module = fx.Module("research-tools",
	fx.Provide(NewSource, NewServiceFromParams),
	cli.AsCommand(NewCommandFromSource),
	fx.Options(toolOptions()...),
)
