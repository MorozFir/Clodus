package provider

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/MorozFir/clodus/bench/search/internal/question"
	"github.com/MorozFir/clodus/bench/search/internal/record"
)

const maxItems = 10

var allClasses = []string{question.ClassWeb, question.ClassDocs, question.ClassCode, question.ClassPapers}

// base carries the parts shared by all candidates.
// RU: Общие части всех кандидатов.
type base struct {
	id      string
	classes []string
	env     []string
	cost    float64
	cfg     Config
}

func (b base) ID() string             { return b.id }
func (b base) Classes() []string      { return b.classes }
func (b base) RequiredEnv() []string  { return b.env }
func (b base) CostPerQuery() float64  { return b.cost }
func (b base) ReferenceOnly() bool    { return false }
func (b base) key(name string) string { return b.cfg.getenv(name) }

// call sends a JSON request and returns the reply.
// RU: Отправляет JSON-запрос и возвращает ответ.
func (b base) call(ctx context.Context, method, endpoint string, body any, headers map[string]string) (Reply, error) {
	var raw []byte
	if body != nil {
		var err error
		if raw, err = json.Marshal(body); err != nil {
			return Reply{}, fmt.Errorf("marshal %s request: %w", b.id, err)
		}
	}
	req, err := jsonRequest(ctx, method, endpoint, raw, headers)
	if err != nil {
		return Reply{}, err
	}
	return b.cfg.caller().Do(ctx, req)
}

func response(rep Reply, items []record.Item, answer string) Response {
	if len(items) > maxItems {
		items = items[:maxItems]
	}
	return Response{Items: items, Answer: answer, Raw: rep.Body, Truncated: rep.Truncated, Attempts: rep.Attempts}
}

func decode(id string, rep Reply, v any) error {
	if err := json.Unmarshal(rep.Body, v); err != nil {
		return fmt.Errorf("decode %s response: %w", id, err)
	}
	return nil
}

func bearer(key string) map[string]string { return map[string]string{"Authorization": "Bearer " + key} }

// --- SearXNG ---

type searxng struct{ base }

func newSearXNG(cfg Config) Candidate {
	return searxng{base{id: "searxng", classes: allClasses, cfg: cfg}}
}

// MinInterval implements Throttled; upstream engines of SearXNG suspend themselves under bursts.
// RU: Реализует Throttled; движки, на которые опирается SearXNG, приостанавливаются при всплесках запросов.
func (searxng) MinInterval() time.Duration { return searxPause }

func (s searxng) root() string {
	root := strings.TrimRight(s.key("SEARXNG_URL"), "/")
	if root == "" {
		root = "http://localhost:8080"
	}
	return root
}

func (s searxng) Search(ctx context.Context, q question.Question) (Response, error) {
	items, rep, err := s.query(ctx, q)
	if err != nil {
		return Response{}, err
	}
	return response(rep, items, ""), nil
}

// query runs the SearXNG JSON search for a question.
// RU: Выполняет JSON-поиск SearXNG для вопроса.
func (s searxng) query(ctx context.Context, q question.Question) ([]record.Item, Reply, error) {
	cat := map[string]string{question.ClassCode: "it", question.ClassPapers: "science"}[q.Class]
	if cat == "" {
		cat = "general"
	}
	v := url.Values{"q": {q.Question}, "format": {"json"}, "categories": {cat}}
	rep, err := s.call(ctx, http.MethodGet, s.root()+"/search?"+v.Encode(), nil, nil)
	if err != nil {
		return nil, rep, err
	}
	var out struct {
		Results []struct{ URL, Title, Content string } `json:"results"`
	}
	if err := decode(s.id, rep, &out); err != nil {
		return nil, rep, err
	}
	var items []record.Item
	for _, r := range out.Results {
		items = append(items, record.Item{URL: r.URL, Title: r.Title, Snippet: clip(r.Content, 500)})
	}
	return items, rep, nil
}

// --- Tavily ---

type tavily struct{ base }

func newTavily(cfg Config) Candidate {
	return tavily{base{id: "tavily", classes: []string{"web", "docs", "code", "papers"}, env: []string{"TAVILY_API_KEY"}, cost: 0.008, cfg: cfg}}
}

func (t tavily) Search(ctx context.Context, q question.Question) (Response, error) {
	rep, err := t.call(ctx, http.MethodPost, "https://api.tavily.com/search",
		map[string]any{"query": q.Question, "max_results": maxItems, "search_depth": "basic", "include_answer": true},
		bearer(t.key("TAVILY_API_KEY")))
	if err != nil {
		return Response{}, err
	}
	var out struct {
		Answer  string                                 `json:"answer"`
		Results []struct{ URL, Title, Content string } `json:"results"`
	}
	if err := decode(t.id, rep, &out); err != nil {
		return Response{}, err
	}
	var items []record.Item
	for _, r := range out.Results {
		items = append(items, record.Item{URL: r.URL, Title: r.Title, Snippet: clip(r.Content, 500)})
	}
	return response(rep, items, out.Answer), nil
}

// --- Exa ---

type exa struct{ base }

func newExa(cfg Config) Candidate {
	return exa{base{id: "exa", classes: allClasses, env: []string{"EXA_API_KEY"}, cost: 0.007, cfg: cfg}}
}

func (e exa) Search(ctx context.Context, q question.Question) (Response, error) {
	rep, err := e.call(ctx, http.MethodPost, "https://api.exa.ai/search",
		map[string]any{"query": q.Question, "numResults": maxItems, "contents": map[string]any{"text": map[string]int{"maxCharacters": 1000}}},
		map[string]string{"x-api-key": e.key("EXA_API_KEY")})
	if err != nil {
		return Response{}, err
	}
	var out struct {
		Results []struct {
			URL   string `json:"url"`
			Title string `json:"title"`
			Text  string `json:"text"`
		} `json:"results"`
		CostDollars *struct {
			Total float64 `json:"total"`
		} `json:"costDollars"`
	}
	if err := decode(e.id, rep, &out); err != nil {
		return Response{}, err
	}
	var items []record.Item
	for _, r := range out.Results {
		items = append(items, record.Item{URL: r.URL, Title: r.Title, Snippet: clip(r.Text, 500)})
	}
	resp := response(rep, items, "")
	if out.CostDollars != nil {
		resp.CostUSD = &out.CostDollars.Total
	}
	return resp, nil
}

// --- Brave Search ---

type brave struct{ base }

func newBrave(cfg Config) Candidate {
	return brave{base{id: "brave", classes: allClasses, env: []string{"BRAVE_API_KEY"}, cost: 0.005, cfg: cfg}}
}

func (b brave) Search(ctx context.Context, q question.Question) (Response, error) {
	v := url.Values{"q": {q.Question}, "count": {fmt.Sprint(maxItems)}}
	rep, err := b.call(ctx, http.MethodGet, "https://api.search.brave.com/res/v1/web/search?"+v.Encode(), nil,
		map[string]string{"X-Subscription-Token": b.key("BRAVE_API_KEY")})
	if err != nil {
		return Response{}, err
	}
	var out struct {
		Web struct {
			Results []struct{ URL, Title, Description string } `json:"results"`
		} `json:"web"`
	}
	if err := decode(b.id, rep, &out); err != nil {
		return Response{}, err
	}
	var items []record.Item
	for _, r := range out.Web.Results {
		items = append(items, record.Item{URL: r.URL, Title: r.Title, Snippet: clip(r.Description, 500)})
	}
	return response(rep, items, ""), nil
}

// --- Perplexity Sonar ---

type perplexity struct{ base }

func newPerplexity(cfg Config) Candidate {
	return perplexity{base{id: "perplexity-sonar", classes: allClasses, env: []string{"PERPLEXITY_API_KEY"}, cost: 0.006, cfg: cfg}}
}

func (p perplexity) Search(ctx context.Context, q question.Question) (Response, error) {
	rep, err := p.call(ctx, http.MethodPost, "https://api.perplexity.ai/chat/completions",
		map[string]any{"model": "sonar", "messages": []map[string]string{{"role": "user", "content": q.Question}}},
		bearer(p.key("PERPLEXITY_API_KEY")))
	if err != nil {
		return Response{}, err
	}
	var out struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
		SearchResults []struct{ URL, Title, Snippet string } `json:"search_results"`
		Citations     []string                               `json:"citations"`
		Usage         struct {
			Cost *struct {
				Total float64 `json:"total_cost"`
			} `json:"cost"`
		} `json:"usage"`
	}
	if err := decode(p.id, rep, &out); err != nil {
		return Response{}, err
	}
	var items []record.Item
	seen := map[string]bool{}
	for _, r := range out.SearchResults {
		seen[r.URL] = true
		items = append(items, record.Item{URL: r.URL, Title: r.Title, Snippet: clip(r.Snippet, 500)})
	}
	for _, c := range out.Citations {
		if !seen[c] {
			items = append(items, record.Item{URL: c})
		}
	}
	answer := ""
	if len(out.Choices) > 0 {
		answer = out.Choices[0].Message.Content
	}
	resp := response(rep, items, answer)
	if out.Usage.Cost != nil {
		resp.CostUSD = &out.Usage.Cost.Total
	}
	return resp, nil
}

// --- Serper ---

type serper struct{ base }

func newSerper(cfg Config) Candidate {
	return serper{base{id: "serper", classes: allClasses, env: []string{"SERPER_API_KEY"}, cost: 0.001, cfg: cfg}}
}

func (s serper) Search(ctx context.Context, q question.Question) (Response, error) {
	rep, err := s.call(ctx, http.MethodPost, "https://google.serper.dev/search",
		map[string]any{"q": q.Question, "num": maxItems},
		map[string]string{"X-API-KEY": s.key("SERPER_API_KEY")})
	if err != nil {
		return Response{}, err
	}
	var out struct {
		AnswerBox struct {
			Answer  string `json:"answer"`
			Snippet string `json:"snippet"`
		} `json:"answerBox"`
		Organic []struct{ Link, Title, Snippet string } `json:"organic"`
	}
	if err := decode(s.id, rep, &out); err != nil {
		return Response{}, err
	}
	var items []record.Item
	for _, r := range out.Organic {
		items = append(items, record.Item{URL: r.Link, Title: r.Title, Snippet: clip(r.Snippet, 500)})
	}
	return response(rep, items, firstNonEmpty(out.AnswerBox.Answer, out.AnswerBox.Snippet)), nil
}

// --- Jina (search endpoint of Jina Reader) ---

type jina struct{ base }

func newJina(cfg Config) Candidate {
	return jina{base{id: "jina-reader", classes: []string{"web", "docs"}, env: []string{"JINA_API_KEY"}, cost: 0.001, cfg: cfg}}
}

func (j jina) Search(ctx context.Context, q question.Question) (Response, error) {
	h := bearer(j.key("JINA_API_KEY"))
	h["X-Respond-With"] = "no-content"
	rep, err := j.call(ctx, http.MethodGet, "https://s.jina.ai/?"+url.Values{"q": {q.Question}}.Encode(), nil, h)
	if err != nil {
		return Response{}, err
	}
	var out struct {
		Data []struct{ URL, Title, Description, Content string } `json:"data"`
	}
	if err := decode(j.id, rep, &out); err != nil {
		return Response{}, err
	}
	var items []record.Item
	for _, r := range out.Data {
		items = append(items, record.Item{URL: r.URL, Title: r.Title, Snippet: clip(firstNonEmpty(r.Description, r.Content), 500)})
	}
	return response(rep, items, ""), nil
}

// --- Firecrawl ---

type firecrawl struct{ base }

func newFirecrawl(cfg Config) Candidate {
	return firecrawl{base{id: "firecrawl", classes: []string{"web", "docs"}, env: []string{"FIRECRAWL_URL"}, cfg: cfg}}
}

// Search calls the search endpoint of a self-hosted Firecrawl; the base URL comes from FIRECRAWL_URL.
// RU: Вызывает поиск self-hosted Firecrawl; базовый URL берётся из FIRECRAWL_URL.
// MinInterval implements Throttled; the self-hosted search forwards to SearXNG.
// RU: Реализует Throttled; поиск self-hosted сервиса перенаправляется в SearXNG.
func (firecrawl) MinInterval() time.Duration { return searxPause }

func (f firecrawl) Search(ctx context.Context, q question.Question) (Response, error) {
	root := strings.TrimRight(f.key("FIRECRAWL_URL"), "/")
	rep, err := f.call(ctx, http.MethodPost, root+"/v1/search",
		map[string]any{
			"query": q.Question, "limit": 5, "timeout": 60000,
			"scrapeOptions": map[string]any{"formats": []string{"markdown"}, "onlyMainContent": true},
		}, nil)
	if err != nil {
		return Response{}, err
	}
	var out struct {
		Data []struct {
			URL         string `json:"url"`
			Title       string `json:"title"`
			Description string `json:"description"`
			Markdown    string `json:"markdown"`
		} `json:"data"`
	}
	if err := decode(f.id, rep, &out); err != nil {
		return Response{}, err
	}
	kw := Keywords(q.Question, 12)
	var items []record.Item
	for _, r := range out.Data {
		snippet := r.Description
		if r.Markdown != "" {
			snippet = bestPassage(r.Markdown, kw, 500)
		}
		items = append(items, record.Item{URL: r.URL, Title: r.Title, Snippet: clip(snippet, 500)})
	}
	return response(rep, items, ""), nil
}

// --- GitHub Search ---

type github struct{ base }

func newGitHub(cfg Config) Candidate {
	return github{base{id: "github-search", classes: []string{"docs", "code"}, env: []string{"GITHUB_TOKEN"}, cfg: cfg}}
}

// MinInterval implements Throttled; code search allows 10 requests per minute.
// RU: Реализует Throttled; поиск по коду допускает 10 запросов в минуту.
func (github) MinInterval() time.Duration { return 7 * time.Second }

func (g github) Search(ctx context.Context, q question.Question) (Response, error) {
	h := bearer(g.key("GITHUB_TOKEN"))
	h["Accept"] = "application/vnd.github.text-match+json"
	h["X-GitHub-Api-Version"] = "2022-11-28"
	terms := strings.Join(Keywords(q.Question, 8), " ")
	var items []record.Item
	var raw []byte
	var truncated bool
	attempts := 0
	for _, kind := range []string{"repositories", "code"} {
		rep, err := g.call(ctx, http.MethodGet,
			"https://api.github.com/search/"+kind+"?"+url.Values{"q": {terms}, "per_page": {"5"}}.Encode(), nil, h)
		attempts += rep.Attempts
		if err != nil {
			return Response{}, err
		}
		raw = append(raw, rep.Body...)
		truncated = truncated || rep.Truncated
		var out struct {
			Items []struct {
				HTMLURL     string `json:"html_url"`
				Name        string `json:"name"`
				FullName    string `json:"full_name"`
				Path        string `json:"path"`
				Description string `json:"description"`
				TextMatches []struct {
					Fragment string `json:"fragment"`
				} `json:"text_matches"`
				Repository struct {
					FullName string `json:"full_name"`
				} `json:"repository"`
			} `json:"items"`
		}
		if err := decode(g.id, rep, &out); err != nil {
			return Response{}, err
		}
		for _, r := range out.Items {
			title := firstNonEmpty(r.FullName, r.Repository.FullName+"/"+r.Path)
			snippet := r.Description
			if len(r.TextMatches) > 0 {
				snippet = r.TextMatches[0].Fragment
			}
			items = append(items, record.Item{URL: r.HTMLURL, Title: title, Snippet: clip(snippet, 500)})
		}
	}
	return Response{Items: items, Raw: raw, Truncated: truncated, Attempts: attempts}, nil
}

// --- arXiv ---

type arxiv struct{ base }

func newArXiv(cfg Config) Candidate {
	return arxiv{base{id: "arxiv", classes: []string{"papers"}, cfg: cfg}}
}

// MinInterval implements Throttled; the arXiv API terms ask for one request per three seconds.
// RU: Реализует Throttled; правила API arXiv просят не чаще одного запроса в три секунды.
func (arxiv) MinInterval() time.Duration { return 3 * time.Second }

func (a arxiv) Search(ctx context.Context, q question.Question) (Response, error) {
	terms := Keywords(q.Question, 8)
	v := url.Values{"search_query": {"all:" + strings.Join(terms, " OR all:")}, "max_results": {fmt.Sprint(maxItems)}, "sortBy": {"relevance"}}
	rep, err := a.call(ctx, http.MethodGet, "https://export.arxiv.org/api/query?"+v.Encode(), nil, map[string]string{"Accept": "application/atom+xml"})
	if err != nil {
		return Response{}, err
	}
	items, err := parseArXiv(rep.Body)
	if err != nil {
		return Response{}, err
	}
	return response(rep, items, ""), nil
}

// --- OpenAlex ---

type openalex struct{ base }

func newOpenAlex(cfg Config) Candidate {
	return openalex{base{id: "openalex", classes: []string{"papers"}, cfg: cfg}}
}

// openAlexQuery removes wildcard characters, which the API rejects in stemmed search.
// RU: Удаляет символы подстановки, которые API отклоняет в поиске с основами слов.
func openAlexQuery(s string) string {
	return strings.Join(strings.Fields(strings.NewReplacer("?", " ", "*", " ").Replace(s)), " ")
}

func (o openalex) Search(ctx context.Context, q question.Question) (Response, error) {
	v := url.Values{
		"search":   {openAlexQuery(q.Question)},
		"per-page": {fmt.Sprint(maxItems)},
		"select":   {"id,title,doi,publication_date,abstract_inverted_index"},
	}
	if k := o.key("OPENALEX_API_KEY"); k != "" {
		v.Set("api_key", k)
	}
	rep, err := o.call(ctx, http.MethodGet, "https://api.openalex.org/works?"+v.Encode(), nil, nil)
	if err != nil {
		return Response{}, err
	}
	var out struct {
		Meta struct {
			Cost *float64 `json:"cost_usd"`
		} `json:"meta"`
		Results []struct {
			ID       string           `json:"id"`
			Title    string           `json:"title"`
			DOI      string           `json:"doi"`
			Date     string           `json:"publication_date"`
			Inverted map[string][]int `json:"abstract_inverted_index"`
		} `json:"results"`
	}
	if err := decode(o.id, rep, &out); err != nil {
		return Response{}, err
	}
	var items []record.Item
	for _, r := range out.Results {
		items = append(items, record.Item{
			URL: firstNonEmpty(r.DOI, r.ID), Title: r.Title,
			Snippet: clip(strings.TrimSpace(r.Date+" "+invertedAbstract(r.Inverted)), 500),
		})
	}
	resp := response(rep, items, "")
	resp.CostUSD = out.Meta.Cost
	return resp, nil
}

// --- Semantic Scholar ---

type semanticscholar struct{ base }

func newSemanticScholar(cfg Config) Candidate {
	return semanticscholar{base{id: "semantic-scholar", classes: []string{"papers"}, cfg: cfg}}
}

// MinInterval implements Throttled; the public tier allows about one request per second.
// RU: Реализует Throttled; публичный тариф допускает около одного запроса в секунду.
func (semanticscholar) MinInterval() time.Duration { return 1100 * time.Millisecond }

func (s semanticscholar) Search(ctx context.Context, q question.Question) (Response, error) {
	v := url.Values{"query": {strings.Join(Keywords(q.Question, 10), " ")}, "limit": {fmt.Sprint(maxItems)}, "fields": {"title,abstract,url,year,publicationDate"}}
	h := map[string]string{}
	if k := s.key("SEMANTIC_SCHOLAR_API_KEY"); k != "" {
		h["x-api-key"] = k
	}
	rep, err := s.call(ctx, http.MethodGet, "https://api.semanticscholar.org/graph/v1/paper/search?"+v.Encode(), nil, h)
	if err != nil {
		return Response{}, err
	}
	var out struct {
		Data []struct {
			Title    string `json:"title"`
			URL      string `json:"url"`
			Abstract string `json:"abstract"`
			Date     string `json:"publicationDate"`
		} `json:"data"`
	}
	if err := decode(s.id, rep, &out); err != nil {
		return Response{}, err
	}
	var items []record.Item
	for _, r := range out.Data {
		items = append(items, record.Item{URL: r.URL, Title: r.Title, Snippet: clip(strings.TrimSpace(r.Date+" "+r.Abstract), 500)})
	}
	return response(rep, items, ""), nil
}

func firstNonEmpty(vs ...string) string {
	for _, v := range vs {
		if strings.TrimSpace(v) != "" {
			return v
		}
	}
	return ""
}
