package free

import (
	"context"
	"encoding/xml"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"

	"github.com/MorozFir/clodus/internal/research/provider"
)

const (
	arxivID   = "arxiv"
	arxivBase = "https://export.arxiv.org"
)

// EN: Arxiv is the arXiv paper search adapter.
// RU: Arxiv - адаптер поиска статей arXiv.
type Arxiv struct{ opts options }

// EN: NewArxiv builds the adapter.
// RU: NewArxiv строит адаптер.
func NewArxiv(opts ...Option) *Arxiv { return &Arxiv{opts: apply(arxivBase, opts)} }

// EN: Descriptor returns the static description of the adapter.
// RU: Descriptor возвращает статическое описание адаптера.
func (a *Arxiv) Descriptor() provider.Descriptor {
	return provider.Descriptor{
		ID:      arxivID,
		Classes: []provider.Class{provider.ClassPaper},
		Cost:    provider.CostModel{Kind: provider.CostFree},
	}
}

type atomFeed struct {
	Entries []atomEntry `xml:"entry"`
}

type atomEntry struct {
	ID      string     `xml:"id"`
	Title   string     `xml:"title"`
	Summary string     `xml:"summary"`
	Links   []atomLink `xml:"link"`
}

type atomLink struct {
	Href string `xml:"href,attr"`
	Rel  string `xml:"rel,attr"`
}

// EN: Search queries the arXiv Atom API and returns one item per entry.
// RU: Search запрашивает Atom API arXiv и возвращает по элементу на запись.
func (a *Arxiv) Search(ctx context.Context, q provider.Query) (provider.Response, error) {
	resp, err := a.search(ctx, q)
	if err != nil {
		a.opts.logFailure(ctx, arxivID, q.Class, err)
		return provider.Response{}, err
	}
	return resp, nil
}

func (a *Arxiv) search(ctx context.Context, q provider.Query) (provider.Response, error) {
	if err := ctx.Err(); err != nil {
		return provider.Response{}, fmt.Errorf("%s: %w", arxivID, err)
	}
	if strings.TrimSpace(q.Text) == "" {
		return provider.Response{}, fmt.Errorf("%s: %w", arxivID, ErrEmptyQuery)
	}
	target, err := endpointURL(arxivID, a.opts.baseURL, "/api/query", url.Values{
		"search_query": {"all:" + q.Text},
		"start":        {"0"},
		"max_results":  {strconv.Itoa(effectiveLimit(q.Limit))},
	})
	if err != nil {
		return provider.Response{}, err
	}
	reply, err := a.opts.get(ctx, arxivID, target, map[string]string{"Accept": "application/atom+xml"})
	if err != nil {
		return provider.Response{}, err
	}
	if reply.status != http.StatusOK {
		return provider.Response{}, &StatusError{Provider: arxivID, Code: reply.status}
	}
	var feed atomFeed
	if err := xml.Unmarshal(reply.body, &feed); err != nil {
		return provider.Response{}, fmt.Errorf("%s: %w", arxivID, ErrDecode)
	}
	items := make([]provider.Item, 0, len(feed.Entries))
	for _, e := range feed.Entries {
		if isErrorEntry(e) {
			return provider.Response{}, fmt.Errorf("%s: %w", arxivID, ErrTool)
		}
		u := entryURL(e)
		if u == "" {
			continue
		}
		items = append(items, provider.Item{
			URL:      u,
			Title:    collapse(e.Title),
			Snippet:  truncateRunes(collapse(e.Summary), maxSnippetRune),
			Provider: arxivID,
		})
	}
	return provider.Response{Items: capItems(items, q.Limit)}, nil
}

// EN: entryURL picks the abstract page of an entry: the alternate link, else the entry id.
// RU: entryURL выбирает страницу аннотации записи: ссылку alternate, иначе id записи.
func entryURL(e atomEntry) string {
	for _, l := range e.Links {
		if (l.Rel == "alternate" || l.Rel == "") && isWebURL(l.Href) {
			return l.Href
		}
	}
	id := strings.TrimSpace(e.ID)
	if strings.HasPrefix(id, "http://arxiv.org/") {
		return "https://" + strings.TrimPrefix(id, "http://")
	}
	if strings.HasPrefix(id, "https://") && isWebURL(id) {
		return id
	}
	return ""
}

// EN: isErrorEntry detects the entry arXiv returns with status 200 to report a malformed request.
// RU: isErrorEntry обнаруживает запись, которой arXiv со статусом 200 сообщает о некорректном запросе.
func isErrorEntry(e atomEntry) bool {
	refs := []string{strings.TrimSpace(e.ID)}
	for _, l := range e.Links {
		refs = append(refs, strings.TrimSpace(l.Href))
	}
	for _, r := range refs {
		if strings.HasPrefix(r, "http://arxiv.org/api/errors") || strings.HasPrefix(r, "https://arxiv.org/api/errors") {
			return true
		}
	}
	return false
}
