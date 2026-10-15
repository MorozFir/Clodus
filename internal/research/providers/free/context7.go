package free

import (
	"context"
	"fmt"
	"strings"

	"github.com/MorozFir/clodus/internal/research/provider"
)

const (
	context7ID         = "context7"
	context7Endpoint   = "https://mcp.context7.com/mcp"
	context7Credential = "context7-api-key" //nolint:gosec // G101: a credential reference name, not a credential.
	context7Separator  = "\n--------------------------------\n"
	context7LibraryTag = "Context7-compatible library ID:"
	context7SourceTag  = "Source:"
)

// EN: Context7 is the library documentation adapter over MCP; it needs a free API key.
// RU: Context7 - адаптер документации библиотек через MCP; требует бесплатный ключ API.
type Context7 struct {
	resolver provider.CredentialResolver
	opts     options
}

// EN: NewContext7 builds the adapter; the resolver supplies the API key at call time.
// RU: NewContext7 строит адаптер; резолвер выдает ключ API в момент вызова.
func NewContext7(r provider.CredentialResolver, opts ...Option) *Context7 {
	return &Context7{resolver: r, opts: apply(context7Endpoint, opts)}
}

// EN: Descriptor returns the static description of the adapter.
// RU: Descriptor возвращает статическое описание адаптера.
func (c *Context7) Descriptor() provider.Descriptor {
	return provider.Descriptor{
		ID:                 context7ID,
		Classes:            []provider.Class{provider.ClassDocs},
		RequiresCredential: true,
		Credential:         context7Credential,
		Cost:               provider.CostModel{Kind: provider.CostFree},
	}
}

// EN: Search resolves Query.Library to a library id and returns one item per documentation snippet; an unknown library or
// EN: an answer without documentation is an empty response.
// RU: Search определяет id библиотеки по Query.Library и возвращает по элементу на фрагмент документации; неизвестная
// RU: библиотека или ответ без документации дают пустой результат.
func (c *Context7) Search(ctx context.Context, q provider.Query) (provider.Response, error) {
	if strings.TrimSpace(q.Library) == "" {
		return provider.Response{Notes: []string{"context7 skipped: no library name given"}}, nil
	}
	resp, err := c.search(ctx, q)
	if err != nil {
		c.opts.logFailure(ctx, context7ID, q.Class, err)
		return provider.Response{}, err
	}
	return resp, nil
}

func (c *Context7) search(ctx context.Context, q provider.Query) (provider.Response, error) {
	if err := ctx.Err(); err != nil {
		return provider.Response{}, fmt.Errorf("%s: %w", context7ID, err)
	}
	key, err := c.resolver.Resolve(ctx, context7Credential)
	if err != nil {
		return provider.Response{}, fmt.Errorf("%s: credential %s: %w", context7ID, context7Credential, err)
	}
	session, err := c.opts.connectMCP(ctx, context7ID, key)
	if err != nil {
		return provider.Response{}, err
	}
	defer session.close()
	resolved, err := session.callTool(ctx, "resolve-library-id", map[string]any{"query": q.Text, "libraryName": q.Library})
	if err != nil {
		return provider.Response{}, err
	}
	libraryID := parseLibraryID(resolved)
	if libraryID == "" {
		return provider.Response{Notes: []string{"context7: library not found"}}, nil
	}
	docs, err := session.callTool(ctx, "query-docs", map[string]any{"libraryId": libraryID, "query": q.Text})
	if err != nil {
		return provider.Response{}, err
	}
	return provider.Response{Items: capItems(parseSnippets(docs), q.Limit)}, nil
}

// EN: parseLibraryID returns the first library id of a resolve answer, or an empty string.
// RU: parseLibraryID возвращает первый id библиотеки из ответа resolve или пустую строку.
func parseLibraryID(text string) string {
	for _, line := range strings.Split(text, "\n") {
		if _, rest, ok := strings.Cut(line, context7LibraryTag); ok {
			if id := strings.TrimSpace(rest); strings.HasPrefix(id, "/") {
				return id
			}
		}
	}
	return ""
}

// EN: parseSnippets splits a documentation answer into items; a section without a source URL is dropped.
// RU: parseSnippets делит ответ с документацией на элементы; раздел без URL источника отбрасывается.
func parseSnippets(text string) []provider.Item {
	var items []provider.Item
	for _, section := range strings.Split(text, context7Separator) {
		title, source, body := "", "", []string{}
		for _, line := range strings.Split(strings.TrimSpace(section), "\n") {
			switch {
			case title == "" && strings.HasPrefix(line, "#"):
				title = strings.TrimSpace(strings.TrimLeft(line, "#"))
			case source == "" && strings.HasPrefix(line, context7SourceTag):
				source = strings.TrimSpace(strings.TrimPrefix(line, context7SourceTag))
			default:
				body = append(body, line)
			}
		}
		if !strings.HasPrefix(source, "http") {
			continue
		}
		if title == "" {
			title = source
		}
		items = append(items, provider.Item{
			URL:      source,
			Title:    title,
			Snippet:  truncateRunes(strings.TrimSpace(strings.Join(body, "\n")), maxSnippetRune),
			Provider: context7ID,
		})
	}
	return items
}
