package setup

import (
	"fmt"
	"io"
	"strings"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/ratelimit"
)

// EN: Entry kinds and credential kinds of the catalog.
// RU: Виды записей и виды секретов каталога.
const (
	KindProvider            = "provider"
	KindService             = "service"
	CredentialKeyless       = "keyless"
	CredentialFreeKey       = "free-key"
	CredentialOptionalToken = "optional-token"
)

// EN: SearXNGID is the id of the self-hosted search service in the catalog and in the configuration.
// RU: SearXNGID - id self-hosted сервиса поиска в каталоге и в конфигурации.
const SearXNGID = "searxng"

// EN: Entry is one provider or self-hosted service that setup can enable.
// RU: Entry - один провайдер или self-hosted сервис, который setup может включить.
type Entry struct {
	ID             string
	Kind           string
	Classes        []provider.Class
	Credential     string
	CredentialName string
	Limit          string
	Benchmark      string
}

// EN: classOrder lists the source classes in the order in which the configuration writes them.
// RU: classOrder перечисляет классы источников в порядке, в котором их пишет конфигурация.
var classOrder = []provider.Class{provider.ClassWeb, provider.ClassDocs, provider.ClassCode, provider.ClassPaper}

// EN: defaultOrder is the provider order per class of the decision report (section 9, provider order table).
// RU: defaultOrder - порядок провайдеров по классам из отчета о выборе (раздел 9, таблица порядка провайдеров).
var defaultOrder = map[provider.Class][]string{
	provider.ClassWeb:   {SearXNGID},
	provider.ClassDocs:  {"deepwiki", "context7", SearXNGID},
	provider.ClassCode:  {"deepwiki", "github-search"},
	provider.ClassPaper: {"arxiv", SearXNGID},
}

// EN: Catalog returns the entries in presentation order: arxiv, deepwiki, context7, github-search, searxng.
// RU: Catalog возвращает записи в порядке показа: arxiv, deepwiki, context7, github-search, searxng.
func Catalog() []Entry {
	limits := ratelimit.DefaultLimits()
	limitOf := func(id string) string {
		l, ok := limits[id]
		if !ok {
			return "none (self-hosted)"
		}
		text := fmt.Sprintf("%d per %ds", l.Rate, int(l.Interval.Seconds()))
		if l.Quota > 0 {
			text += fmt.Sprintf(", %d per day", l.Quota)
		}
		return text
	}
	entries := []Entry{
		{
			ID: "arxiv", Kind: KindProvider, Classes: []provider.Class{provider.ClassPaper}, Credential: CredentialKeyless,
			Benchmark: "paper 33.3 pp 10/10",
		},
		{
			ID: "deepwiki", Kind: KindProvider, Classes: []provider.Class{provider.ClassDocs, provider.ClassCode}, Credential: CredentialKeyless,
			Benchmark: "docs 91.7 pp 8/10; code 55.6 pp 9/9",
		},
		{ //nolint:gosec // G101: CredentialName is the name of a keychain entry, not a credential.
			ID: "context7", Kind: KindProvider, Classes: []provider.Class{provider.ClassDocs}, Credential: CredentialFreeKey,
			CredentialName: "context7-api-key", Benchmark: "docs 57.1 pp 7/10",
		},
		{
			ID: "github-search", Kind: KindProvider, Classes: []provider.Class{provider.ClassCode}, Credential: CredentialOptionalToken,
			CredentialName: "github-token", Benchmark: "code 3.7 pp 9/9",
		},
		{
			ID: SearXNGID, Kind: KindService, Classes: []provider.Class{provider.ClassWeb, provider.ClassDocs, provider.ClassPaper},
			Credential: CredentialKeyless, Benchmark: "web 66.7 pp 10/10; docs 60.0 pp 10/10; paper 13.3 pp 10/10",
		},
	}
	for i := range entries {
		entries[i].Limit = limitOf(entries[i].ID)
	}
	return entries
}

// EN: providerEntries returns the provider entries of the catalog by id; the SearXNG service is not among them.
// RU: providerEntries возвращает записи провайдеров каталога по id; сервиса SearXNG среди них нет.
func providerEntries() map[string]Entry {
	out := map[string]Entry{}
	for _, e := range Catalog() {
		if e.Kind == KindProvider {
			out[e.ID] = e
		}
	}
	return out
}

// EN: RenderCatalog writes one line per entry: id, classes, credential kind, published limit and benchmark summary.
// RU: RenderCatalog пишет по строке на запись: id, классы, вид секрета, опубликованное ограничение и сводку замеров.
func RenderCatalog(w io.Writer) error {
	if _, err := fmt.Fprintf(w, "%-14s %-16s %-15s %-26s %s\n", "ID", "CLASSES", "CREDENTIAL", "LIMIT", "BENCHMARK (accuracy, coverage)"); err != nil {
		return fmt.Errorf("write catalog: %w", err)
	}
	for _, e := range Catalog() {
		classes := make([]string, len(e.Classes))
		for i, c := range e.Classes {
			classes[i] = string(c)
		}
		line := fmt.Sprintf("%-14s %-16s %-15s %-26s %s", e.ID, strings.Join(classes, ","), e.Credential, e.Limit, e.Benchmark)
		if _, err := fmt.Fprintln(w, line); err != nil {
			return fmt.Errorf("write catalog: %w", err)
		}
	}
	return nil
}
