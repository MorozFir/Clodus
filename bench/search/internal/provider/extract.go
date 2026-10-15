package provider

import (
	"context"
	"encoding/json"
	"fmt"
	"html"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"

	"github.com/MorozFir/clodus/bench/search/internal/question"
	"github.com/MorozFir/clodus/bench/search/internal/record"
)

const (
	extractURLs    = 5
	passageRunes   = 500
	crossrefRoot   = "https://api.crossref.org/works"
	crossrefSelect = "DOI,title,abstract,issued,URL"
	searxPause     = 6 * time.Second
	crawlMaxBody   = 32 << 20
)

var (
	dropBlockRe = regexp.MustCompile(`(?is)<(script|style|noscript|svg|nav|footer|header)\b.*?</\s*(script|style|noscript|svg|nav|footer|header)\s*>`)
	tagRe       = regexp.MustCompile(`(?s)<[^>]*>`)
	jatsRe      = regexp.MustCompile(`(?s)</?jats:[^>]*>`)
)

// htmlText converts a page to plain text without scripts, styles and markup.
// RU: Преобразует страницу в простой текст без скриптов, стилей и разметки.
func htmlText(doc string) string {
	doc = dropBlockRe.ReplaceAllString(doc, " ")
	doc = tagRe.ReplaceAllString(doc, " ")
	return strings.Join(strings.Fields(html.UnescapeString(doc)), " ")
}

// bestPassage returns the window of at most n runes that contains most of the keywords.
// RU: Возвращает окно не длиннее n рун с наибольшим числом ключевых слов.
func bestPassage(text string, keywords []string, n int) string {
	r := []rune(strings.Join(strings.Fields(text), " "))
	if len(r) <= n {
		return string(r)
	}
	low := make([]string, len(keywords))
	for i, k := range keywords {
		low[i] = strings.ToLower(k)
	}
	step := max(n/4, 1)
	bestAt, bestScore := 0, -1
	for at := 0; at < len(r); at += step {
		win := strings.ToLower(string(r[at:min(at+n, len(r))]))
		sc := 0
		for _, k := range low {
			if strings.Contains(win, k) {
				sc++
			}
		}
		if sc > bestScore {
			bestAt, bestScore = at, sc
		}
	}
	return string(r[bestAt:min(bestAt+n, len(r))])
}

// --- Local extraction: SearXNG URLs fetched and reduced to text in-process ---

type localExtract struct {
	base
	search searxng
}

func newLocalExtract(cfg Config) Candidate {
	return localExtract{
		base:   base{id: "local-extract", classes: []string{"web", "docs"}, env: []string{"SEARXNG_URL"}, cfg: cfg},
		search: searxng{base{id: "searxng", cfg: cfg}},
	}
}

// MinInterval implements Throttled; every question issues a SearXNG query.
// RU: Реализует Throttled; каждый вопрос выполняет запрос к SearXNG.
func (localExtract) MinInterval() time.Duration { return searxPause }

// Search takes URLs from SearXNG, fetches each page directly and keeps the best passage of its text.
// RU: Берёт URL из SearXNG, скачивает каждую страницу напрямую и оставляет лучший фрагмент текста.
func (l localExtract) Search(ctx context.Context, q question.Question) (Response, error) {
	found, rep, err := l.search.query(ctx, q)
	if err != nil {
		return Response{}, err
	}
	kw := Keywords(q.Question, 12)
	raw := append([]byte{}, rep.Body...)
	var items []record.Item
	for i, it := range found {
		if i == extractURLs {
			break
		}
		if text, body, ferr := l.fetch(ctx, it.URL); ferr == nil && text != "" {
			it.Snippet = bestPassage(text, kw, passageRunes)
			raw = append(raw, body...)
		}
		items = append(items, it)
	}
	rep.Body = raw
	return response(rep, items, ""), nil
}

func (l localExtract) fetch(ctx context.Context, u string) (string, []byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, u, nil)
	if err != nil {
		return "", nil, fmt.Errorf("build request: %w", err)
	}
	req.Header.Set("Accept", "text/html,application/xhtml+xml")
	req.Header.Set("User-Agent", "Mozilla/5.0 (compatible; clodus-bench/1.0)")
	cctx, cancel := context.WithTimeout(ctx, 15*time.Second)
	defer cancel()
	rep, err := l.cfg.caller().Do(cctx, req)
	if err != nil {
		return "", nil, err
	}
	return htmlText(string(rep.Body)), rep.Body, nil
}

// --- Crawl4AI: SearXNG URLs extracted by a self-hosted Crawl4AI service ---

type crawl4ai struct {
	base
	search searxng
}

func newCrawl4AI(cfg Config) Candidate {
	return crawl4ai{
		base:   base{id: "crawl4ai", classes: []string{"web", "docs"}, env: []string{"CRAWL4AI_URL", "SEARXNG_URL"}, cfg: cfg},
		search: searxng{base{id: "searxng", cfg: cfg}},
	}
}

// MinInterval implements Throttled; every question issues a SearXNG query.
// RU: Реализует Throttled; каждый вопрос выполняет запрос к SearXNG.
func (crawl4ai) MinInterval() time.Duration { return searxPause }

// Search takes URLs from SearXNG, extracts them through POST /crawl and keeps the best passage of the markdown.
// RU: Берёт URL из SearXNG, извлекает их через POST /crawl и оставляет лучший фрагмент markdown.
func (c crawl4ai) Search(ctx context.Context, q question.Question) (Response, error) {
	found, srep, err := c.search.query(ctx, q)
	if err != nil {
		return Response{}, err
	}
	if len(found) > extractURLs {
		found = found[:extractURLs]
	}
	if len(found) == 0 {
		return response(srep, nil, ""), nil
	}
	urls := make([]string, len(found))
	for i, it := range found {
		urls[i] = it.URL
	}
	root := strings.TrimRight(c.key("CRAWL4AI_URL"), "/")
	// EN: The crawl reply carries full page HTML, which exceeds the default response limit.
	// RU: Ответ crawl содержит полный HTML страниц и превышает стандартный предел размера ответа.
	c.cfg.MaxBodySize = crawlMaxBody
	var hdr map[string]string
	if t := c.key("CRAWL4AI_API_TOKEN"); t != "" {
		hdr = map[string]string{"Authorization": "Bearer " + t}
	}
	rep, err := c.call(ctx, http.MethodPost, root+"/crawl", map[string]any{
		"urls":           urls,
		"browser_config": map[string]any{"type": "BrowserConfig", "params": map[string]any{"headless": true}},
		"crawler_config": map[string]any{"type": "CrawlerRunConfig", "params": map[string]any{"cache_mode": "bypass"}},
	}, hdr)
	if err != nil {
		return Response{Items: found, Raw: srep.Body}, err
	}
	pages, err := parseCrawl4AI(rep.Body)
	if err != nil {
		return Response{}, err
	}
	kw := Keywords(q.Question, 12)
	var items []record.Item
	for _, it := range found {
		if md := pages[it.URL]; md != "" {
			it.Snippet = bestPassage(md, kw, passageRunes)
		}
		items = append(items, it)
	}
	rep.Body = append(append([]byte{}, srep.Body...), rep.Body...)
	return response(rep, items, ""), nil
}

// parseCrawl4AI maps crawled URLs to markdown; the markdown field is a string or an object.
// RU: Сопоставляет URL и markdown; поле markdown бывает строкой или объектом.
func parseCrawl4AI(body []byte) (map[string]string, error) {
	var out struct {
		Results []struct {
			URL      string          `json:"url"`
			Success  bool            `json:"success"`
			Markdown json.RawMessage `json:"markdown"`
		} `json:"results"`
	}
	if err := json.Unmarshal(body, &out); err != nil {
		return nil, fmt.Errorf("decode crawl4ai response: %w", err)
	}
	pages := map[string]string{}
	for _, r := range out.Results {
		if !r.Success {
			continue
		}
		var s string
		if json.Unmarshal(r.Markdown, &s) == nil {
			pages[r.URL] = s
			continue
		}
		var obj struct {
			Raw string `json:"raw_markdown"`
			Fit string `json:"fit_markdown"`
		}
		if json.Unmarshal(r.Markdown, &obj) == nil {
			pages[r.URL] = firstNonEmpty(obj.Fit, obj.Raw)
		}
	}
	return pages, nil
}

// --- Crossref ---

type crossref struct{ base }

func newCrossref(cfg Config) Candidate {
	return crossref{base{id: "crossref", classes: []string{"papers"}, cfg: cfg}}
}

// MinInterval implements Throttled; the public pool answers 429 to bursts.
// RU: Реализует Throttled; публичный пул отвечает 429 на всплески запросов.
func (crossref) MinInterval() time.Duration { return 2 * time.Second }

func (c crossref) Search(ctx context.Context, q question.Question) (Response, error) {
	v := url.Values{
		"query.bibliographic": {strings.Join(Keywords(q.Question, 10), " ")},
		"rows":                {fmt.Sprint(maxItems)}, "select": {crossrefSelect},
	}
	if m := c.key("CROSSREF_MAILTO"); m != "" {
		v.Set("mailto", m)
	}
	rep, err := c.call(ctx, http.MethodGet, crossrefRoot+"?"+v.Encode(), nil, nil)
	if err != nil {
		return Response{}, err
	}
	var out struct {
		Message struct {
			Items []struct {
				DOI      string   `json:"DOI"`
				URL      string   `json:"URL"`
				Title    []string `json:"title"`
				Abstract string   `json:"abstract"`
				Issued   struct {
					Parts [][]int `json:"date-parts"`
				} `json:"issued"`
			} `json:"items"`
		} `json:"message"`
	}
	if err := decode(c.id, rep, &out); err != nil {
		return Response{}, err
	}
	var items []record.Item
	for _, r := range out.Message.Items {
		title := ""
		if len(r.Title) > 0 {
			title = r.Title[0]
		}
		date := ""
		if len(r.Issued.Parts) > 0 && len(r.Issued.Parts[0]) > 0 {
			date = fmt.Sprint(r.Issued.Parts[0][0])
		}
		abstract := strings.TrimSpace(htmlText(jatsRe.ReplaceAllString(r.Abstract, " ")))
		items = append(items, record.Item{
			URL: firstNonEmpty(r.URL, "https://doi.org/"+r.DOI), Title: clip(title, 300),
			Snippet: clip(strings.TrimSpace(date+" "+abstract), 500),
		})
	}
	return response(rep, items, ""), nil
}
