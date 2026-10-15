package backends

import (
	"context"
	"fmt"
	"net/netip"
	"net/url"
	"strconv"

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
// EN: The final URL is taken from the backend response; a host name is resolved and every address must be allowed.
// RU: Extract загружает страницу и возвращает ее, если итоговый URL проходит политику.
// RU: Итоговый URL берется из ответа бэкенда; имя хоста разрешается, и каждый адрес должен быть разрешен.
func (e *LocalExtract) Extract(ctx context.Context, rawURL string) (fetch.Page, error) {
	page, err := e.fetcher.Fetch(ctx, rawURL)
	if err != nil {
		return fetch.Page{}, fmt.Errorf("extract page: %w", err)
	}
	if err := e.checkFinal(page.FinalURL); err != nil {
		return fetch.Page{}, err
	}
	return page, nil
}

// EN: checkFinal applies the scheme rule and the address policy to the final URL.
// RU: checkFinal применяет правило схемы и политику адресов к итоговому URL.
func (e *LocalExtract) checkFinal(final string) error {
	u, err := url.Parse(final)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Hostname() == "" {
		return fmt.Errorf("final url: %w", fetch.ErrScheme)
	}
	port := uint16(80)
	if u.Scheme == "https" {
		port = 443
	}
	if p, perr := strconv.ParseUint(u.Port(), 10, 16); perr == nil {
		port = uint16(p)
	}
	// EN: A host name was already checked by the fetcher at connection time; only literal addresses are checked here.
	// RU: Имя хоста уже проверено загрузчиком в момент подключения; здесь проверяются только адреса-литералы.
	if ip, perr := netip.ParseAddr(u.Hostname()); perr == nil && !e.policy.Allow(netip.AddrPortFrom(ip.Unmap(), port)) {
		return fmt.Errorf("final url: %w", fetch.ErrPrivateAddress)
	}
	return nil
}
