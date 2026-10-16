package free

import (
	"context"
	"fmt"
	"net/url"
	"strings"

	"github.com/MorozFir/clodus/internal/research/provider"
)

const (
	wikiID         = "deepwiki"
	wikiEndpoint   = "https://mcp.deepwiki.com/mcp"
	wikiHost       = "deepwiki.com"
	maxAnswerRunes = 6000
)

// EN: DeepWiki is the repository question-answering adapter over MCP.
// RU: DeepWiki - адаптер ответов на вопросы о репозитории через MCP.
type DeepWiki struct{ opts options }

// EN: NewDeepWiki builds the adapter.
// RU: NewDeepWiki строит адаптер.
func NewDeepWiki(opts ...Option) *DeepWiki { return &DeepWiki{opts: apply(wikiEndpoint, opts)} }

// EN: Descriptor returns the static description of the adapter.
// RU: Descriptor возвращает статическое описание адаптера.
func (d *DeepWiki) Descriptor() provider.Descriptor {
	return provider.Descriptor{
		ID:      wikiID,
		Classes: []provider.Class{provider.ClassDocs, provider.ClassCode},
		Cost:    provider.CostModel{Kind: provider.CostFree},
	}
}

// EN: Search asks the repository identified by Query.Library; without it no call is made.
// RU: Search задает вопрос репозиторию, указанному в Query.Library; без него вызов не выполняется.
func (d *DeepWiki) Search(ctx context.Context, q provider.Query) (provider.Response, error) {
	if strings.TrimSpace(q.Library) == "" {
		return provider.Response{Notes: []string{"deepwiki skipped: no repository (owner/repo) given"}}, nil
	}
	resp, err := d.search(ctx, q)
	if err != nil {
		d.opts.logFailure(ctx, wikiID, q.Class, err)
		return provider.Response{}, err
	}
	return resp, nil
}

func (d *DeepWiki) search(ctx context.Context, q provider.Query) (provider.Response, error) {
	if err := ctx.Err(); err != nil {
		return provider.Response{}, fmt.Errorf("%s: %w", wikiID, err)
	}
	session, err := d.opts.connectMCP(ctx, wikiID, "")
	if err != nil {
		return provider.Response{}, err
	}
	defer session.close()
	answer, err := session.callTool(ctx, "ask_question", map[string]any{"repoName": q.Library, "question": q.Text})
	if err != nil {
		return provider.Response{}, err
	}
	answer = strings.TrimSpace(answer)
	if answer == "" {
		return provider.Response{}, nil
	}
	page := url.URL{Scheme: "https", Host: wikiHost, Path: "/" + strings.Trim(q.Library, "/")}
	return provider.Response{Items: []provider.Item{{
		URL:      page.String(),
		Title:    "DeepWiki: " + q.Library,
		Snippet:  truncateRunes(strings.TrimSpace(answer), maxAnswerRunes),
		Provider: wikiID,
	}}}, nil
}
