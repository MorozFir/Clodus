package backends

import (
	"context"

	"github.com/MorozFir/clodus/internal/research/fetch"
)

// EN: LocalExtractID is the id of the local extraction backend.
// RU: LocalExtractID - идентификатор локального бэкенда извлечения.
const LocalExtractID = "local-extract"

// EN: PageFetcher downloads a page; *fetch.Fetcher satisfies it.
// RU: PageFetcher загружает страницу; ему удовлетворяет *fetch.Fetcher.
type PageFetcher interface {
	Fetch(ctx context.Context, rawURL string) (fetch.Page, error)
}

// EN: Extractor extracts the text of a page.
// RU: Extractor извлекает текст страницы.
type Extractor interface {
	Extract(ctx context.Context, rawURL string) (fetch.Page, error)
}

// EN: LocalExtract extracts page text through a PageFetcher and checks the final URL against the address policy.
// RU: LocalExtract извлекает текст страницы через PageFetcher и проверяет итоговый URL по политике адресов.
type LocalExtract struct {
	fetcher PageFetcher
	policy  fetch.Policy
}

// EN: ExtractOption configures a LocalExtract.
// RU: ExtractOption настраивает LocalExtract.
type ExtractOption func(*LocalExtract)

// EN: WithPolicy replaces the address policy applied to the final URL (default fetch.PublicOnly).
// RU: WithPolicy заменяет политику адресов, применяемую к итоговому URL (по умолчанию fetch.PublicOnly).
func WithPolicy(p fetch.Policy) ExtractOption { return func(e *LocalExtract) { e.policy = p } }

// EN: NewLocalExtract builds a LocalExtract over the fetcher.
// RU: NewLocalExtract строит LocalExtract поверх загрузчика.
func NewLocalExtract(f PageFetcher, opts ...ExtractOption) *LocalExtract {
	e := &LocalExtract{fetcher: f, policy: fetch.PublicOnly{}}
	for _, opt := range opts {
		opt(e)
	}
	return e
}

// EN: Extract fetches the page and returns it when its final URL passes the policy.
// RU: Extract загружает страницу и возвращает ее, если итоговый URL проходит политику.
func (e *LocalExtract) Extract(_ context.Context, _ string) (fetch.Page, error) {
	return fetch.Page{}, ErrNotImplemented
}
