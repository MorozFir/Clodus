package setup

import (
	"io"

	"github.com/MorozFir/clodus/internal/research/provider"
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

// EN: Catalog returns the entries in presentation order: arxiv, deepwiki, context7, github-search, searxng.
// RU: Catalog возвращает записи в порядке показа: arxiv, deepwiki, context7, github-search, searxng.
func Catalog() []Entry { return nil }

// EN: RenderCatalog writes one line per entry: id, classes, credential kind, published limit and benchmark summary.
// RU: RenderCatalog пишет по строке на запись: id, классы, вид секрета, опубликованное ограничение и сводку замеров.
func RenderCatalog(w io.Writer) error { return ErrNotImplemented }
