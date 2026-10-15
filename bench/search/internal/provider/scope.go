package provider

// EN: Exclusion reasons of candidates outside the free scope (developer decisions of 2026-10-10).
// RU: Причины исключения кандидатов вне бесплатного набора (решения разработчика от 2026-10-10).
const (
	ReasonPaid      = "out-of-scope-paid"
	ReasonDeveloper = "excluded-by-developer"
	ReasonUnknown   = "not-in-free-candidate-set"
)

var (
	eligible = map[string]bool{
		"searxng": true, "crawl4ai": true, "firecrawl": true, "local-extract": true,
		"arxiv": true, "openalex": true, "crossref": true, "github-search": true,
		"deepwiki": true, "context7": true,
	}
	excluded = map[string]string{
		"tavily": ReasonPaid, "exa": ReasonPaid, "brave": ReasonPaid, "perplexity-sonar": ReasonPaid,
		"serper": ReasonPaid, "jina-reader": ReasonPaid,
		"semantic-scholar": ReasonDeveloper,
	}
)

// Eligible reports whether c may be run; the reason explains a refusal. Reference-only
// captures stay runnable so that they appear in reports.
// RU: Сообщает, можно ли запускать c; причина объясняет отказ. Справочные захваты
// остаются запускаемыми, чтобы попадать в отчёты.
func Eligible(c Candidate) (bool, string) {
	if c.ReferenceOnly() || eligible[c.ID()] {
		return true, ""
	}
	if r, ok := excluded[c.ID()]; ok {
		return false, r
	}
	return false, ReasonUnknown
}
