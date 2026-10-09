package score

import (
	"context"
	"fmt"
	"html"
	"io"
	"net/http"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/MorozFir/clodus/bench/search/internal/harness"
	"github.com/MorozFir/clodus/bench/search/internal/question"
	"github.com/MorozFir/clodus/bench/search/internal/record"
)

// EN: Citation check parameters.
// RU: Параметры проверки цитат.
const (
	// MaxCitations is the number of returned URLs checked per result.
	// RU: Число проверяемых возвращённых URL на результат.
	MaxCitations = 5
	// SupportRatio is the share of evidence terms a page must contain to support the answer.
	// RU: Доля опорных терминов, которую страница должна содержать, чтобы подтверждать ответ.
	SupportRatio = 0.5
	maxPageBytes = 4 << 20
)

// Fetcher downloads a page and returns its text.
// RU: Загружает страницу и возвращает её текст.
type Fetcher interface {
	Fetch(ctx context.Context, url string) (text string, err error)
}

// Citation is the check of one returned URL.
// RU: Проверка одного возвращённого URL.
type Citation struct {
	URL          string  `json:"url"`
	Fetched      bool    `json:"fetched"`
	Error        string  `json:"error,omitempty"`
	TermsRatio   float64 `json:"terms_ratio"`
	SnippetFound bool    `json:"snippet_found"`
	Supports     bool    `json:"supports"`
}

var (
	scriptRe = regexp.MustCompile(`(?is)<(script|style)[^>]*>.*?</(script|style)>`)
	tagRe    = regexp.MustCompile(`(?s)<[^>]*>`)
	blobRe   = regexp.MustCompile(`^https://github\.com/([^/]+/[^/]+)/blob/(.+)$`)
)

// Normalize lowercases text, decodes entities and collapses whitespace.
// RU: Приводит текст к нижнему регистру, декодирует сущности и схлопывает пробелы.
func Normalize(s string) string {
	return strings.ToLower(strings.Join(strings.Fields(html.UnescapeString(s)), " "))
}

// PageText strips markup from an HTML document and normalizes it.
// RU: Удаляет разметку HTML-документа и нормализует текст.
func PageText(doc string) string {
	return Normalize(tagRe.ReplaceAllString(scriptRe.ReplaceAllString(doc, " "), " "))
}

// CitationRecord is the citation check of one result.
// RU: Проверка цитат одного результата.
type CitationRecord struct {
	ItemID    string     `json:"item_id"`
	Citations []Citation `json:"citations"`
}

// CheckRun checks the citations of every successful result of a run and writes citations.jsonl.
// RU: Проверяет цитаты каждого успешного результата запуска и пишет citations.jsonl.
func CheckRun(ctx context.Context, f Fetcher, runDir string, qs []question.Question) (int, error) {
	results, err := record.ReadAll[record.Result](filepath.Join(runDir, harness.ResultsFile))
	if err != nil {
		return 0, fmt.Errorf("read results: %w", err)
	}
	idx := question.Index(qs)
	w, err := record.NewWriter(filepath.Join(runDir, CitationsFile))
	if err != nil {
		return 0, fmt.Errorf("open citations: %w", err)
	}
	defer func() { _ = w.Close() }()
	n := 0
	for _, r := range results {
		q, ok := idx[r.QuestionID]
		if !ok || r.Status != record.StatusOK || len(r.Items) == 0 {
			continue
		}
		rec := CitationRecord{ItemID: ItemID(r.Candidate, r.QuestionID), Citations: CheckCitations(ctx, f, q, r)}
		if err := w.Write(rec); err != nil {
			return n, fmt.Errorf("write citations: %w", err)
		}
		n++
	}
	return n, nil
}

// CheckCitations fetches the first MaxCitations URLs of res and checks them against q.
// RU: Загружает первые MaxCitations URL результата res и проверяет их по вопросу q.
func CheckCitations(ctx context.Context, f Fetcher, q question.Question, res record.Result) []Citation {
	var out []Citation
	seen := map[string]bool{}
	for _, it := range res.Items {
		if it.URL == "" || seen[it.URL] {
			continue
		}
		seen[it.URL] = true
		out = append(out, checkOne(ctx, f, q, it))
		if len(out) == MaxCitations {
			break
		}
	}
	return out
}

// termsFor returns the evidence terms for url: those of a matching reference source if it has its own,
// otherwise the item-level terms.
// RU: Возвращает опорные термины для url: термины совпавшего эталонного источника, если они заданы,
// иначе термины уровня вопроса.
func termsFor(q question.Question, url string) []string {
	for _, s := range q.ReferenceSources {
		if s.URL == url && len(s.EvidenceTerms) > 0 {
			return s.EvidenceTerms
		}
	}
	return q.EvidenceTerms
}

func checkOne(ctx context.Context, f Fetcher, q question.Question, it record.Item) Citation {
	c := Citation{URL: it.URL}
	text, err := f.Fetch(ctx, it.URL)
	if err != nil {
		c.Error = err.Error()
		return c
	}
	c.Fetched = true
	page := PageText(text)
	terms := termsFor(q, it.URL)
	if len(terms) > 0 {
		found := 0
		for _, t := range terms {
			if strings.Contains(page, Normalize(t)) {
				found++
			}
		}
		c.TermsRatio = float64(found) / float64(len(terms))
	}
	if sn := Normalize(strings.TrimSuffix(strings.TrimSpace(it.Snippet), "...")); len(sn) >= 20 {
		c.SnippetFound = strings.Contains(page, sn[:min(len(sn), 80)])
	}
	c.Supports = c.TermsRatio >= SupportRatio
	return c
}

// Correctness is the share of supporting URLs among the checked ones; zero without URLs.
// RU: Доля подтверждающих URL среди проверенных; ноль, если URL нет.
func Correctness(cs []Citation) float64 {
	if len(cs) == 0 {
		return 0
	}
	n := 0
	for _, c := range cs {
		if c.Supports {
			n++
		}
	}
	return float64(n) / float64(len(cs))
}

// HTTPFetcher fetches pages over HTTP; GitHub blob URLs are rewritten to raw file URLs.
// RU: Загружает страницы по HTTP; URL blob на GitHub заменяются на URL сырых файлов.
type HTTPFetcher struct {
	Client *http.Client
}

// Fetch implements Fetcher.
// RU: Реализует Fetcher.
func (h HTTPFetcher) Fetch(ctx context.Context, url string) (string, error) {
	if m := blobRe.FindStringSubmatch(url); m != nil {
		url = "https://raw.githubusercontent.com/" + m[1] + "/" + m[2]
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return "", fmt.Errorf("build fetch request: %w", err)
	}
	req.Header.Set("User-Agent", "search-bench/0 (citation check)")
	resp, err := h.Client.Do(req) //nolint:gosec // URLs come from candidate results, fetched read-only by design
	if err != nil {
		return "", fmt.Errorf("fetch %s: %w", url, err)
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode/100 != 2 {
		return "", fmt.Errorf("fetch %s: status %d", url, resp.StatusCode)
	}
	b, err := io.ReadAll(io.LimitReader(resp.Body, maxPageBytes))
	if err != nil {
		return "", fmt.Errorf("read %s: %w", url, err)
	}
	return string(b), nil
}
