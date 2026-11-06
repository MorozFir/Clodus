package free

import (
	"context"
	"fmt"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"

	"github.com/MorozFir/clodus/internal/research/provider"
)

const (
	wikiID         = "deepwiki"
	wikiEndpoint   = "https://mcp.deepwiki.com/mcp"
	wikiHost       = "deepwiki.com"
	wikiTool       = "ask_wiki_question"
	maxAnswerRunes = 6000
	// EN: wikiTimeout covers a generated answer, which takes 9 to 15 seconds and more on a hard question.
	// RU: wikiTimeout покрывает генерацию ответа, которая занимает от 9 до 15 секунд и дольше на сложном вопросе.
	wikiTimeout = 45 * time.Second
)

// EN: wikiRepository matches the owner/repo form, the only library value the server accepts for a public repository.
// RU: wikiRepository соответствует форме owner/repo, единственному значению library, которое сервер принимает для публичного репозитория.
var wikiRepository = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9_-]*/[A-Za-z0-9._-]+$`)

// EN: DeepWiki is the repository question-answering adapter over MCP.
// RU: DeepWiki - адаптер ответов на вопросы о репозитории через MCP.
type DeepWiki struct{ opts options }

// EN: NewDeepWiki builds the adapter.
// RU: NewDeepWiki строит адаптер.
func NewDeepWiki(opts ...Option) *DeepWiki {
	base := []Option{WithHTTPClient(&http.Client{Timeout: wikiTimeout})}
	return &DeepWiki{opts: apply(wikiEndpoint, append(base, opts...))}
}

// EN: Descriptor returns the static description of the adapter.
// RU: Descriptor возвращает статическое описание адаптера.
func (d *DeepWiki) Descriptor() provider.Descriptor {
	return provider.Descriptor{
		ID:                wikiID,
		Classes:           []provider.Class{provider.ClassDocs, provider.ClassCode},
		Cost:              provider.CostModel{Kind: provider.CostFree},
		MinAttemptTimeout: wikiTimeout,
	}
}

// EN: Search asks the repository identified by Query.Library; without it, or with a value not in owner/repo form, no call
// EN: is made.
// RU: Search задает вопрос репозиторию, указанному в Query.Library; без него или со значением не в форме owner/repo вызов
// RU: не выполняется.
func (d *DeepWiki) Search(ctx context.Context, q provider.Query) (provider.Response, error) {
	q.Library = strings.TrimSpace(q.Library)
	if q.Library == "" {
		return provider.Response{Notes: []string{"deepwiki skipped: no repository (owner/repo) given"}}, nil
	}
	if !wikiRepository.MatchString(q.Library) {
		return provider.Response{Notes: []string{"deepwiki skipped: library is not a repository in owner/repo form"}}, nil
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
	answer, err := session.callTool(ctx, wikiTool, map[string]any{"repoName": q.Library, "question": q.Text})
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
