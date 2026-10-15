package backends

import (
	"context"
	"fmt"
	"net"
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
	resolve Resolver
}

// EN: ExtractOption configures a LocalExtract.
// RU: ExtractOption настраивает LocalExtract.
type ExtractOption func(*LocalExtract)

// EN: WithPolicy replaces the address policy applied to the final URL (default fetch.PublicOnly).
// RU: WithPolicy заменяет политику адресов, применяемую к итоговому URL (по умолчанию fetch.PublicOnly).
func WithPolicy(p fetch.Policy) ExtractOption { return func(e *LocalExtract) { e.policy = p } }

// EN: Resolver resolves a host name to its addresses; WithResolver replaces the system resolver used for the final URL check.
// RU: Resolver разрешает имя хоста в адреса; WithResolver заменяет системный резолвер, используемый при проверке итогового URL.
type Resolver func(ctx context.Context, host string) ([]netip.Addr, error)

// EN: WithResolver sets the resolver used to check a final URL that carries a host name.
// RU: WithResolver задает резолвер для проверки итогового URL с именем хоста.
func WithResolver(r Resolver) ExtractOption {
	return func(e *LocalExtract) {
		if r != nil {
			e.resolve = r
		}
	}
}

// EN: systemResolve resolves a host name with the system resolver.
// RU: systemResolve разрешает имя хоста системным резолвером.
func systemResolve(ctx context.Context, host string) ([]netip.Addr, error) {
	addrs, err := net.DefaultResolver.LookupNetIP(ctx, "ip", host)
	if err != nil {
		return nil, fmt.Errorf("lookup %s: %w", host, err)
	}
	return addrs, nil
}

// EN: NewLocalExtract builds a LocalExtract over the fetcher.
// RU: NewLocalExtract строит LocalExtract поверх загрузчика.
func NewLocalExtract(f PageFetcher, opts ...ExtractOption) *LocalExtract {
	e := &LocalExtract{fetcher: f, policy: fetch.PublicOnly{}, resolve: systemResolve}
	for _, opt := range opts {
		opt(e)
	}
	return e
}

// EN: Extract fetches the page and returns it when its final URL passes the policy.
// EN: The final URL is taken from the backend response; a literal address must be allowed, a host name is resolved
// EN: with the configured resolver and every resolved address must be allowed, otherwise fetch.ErrPrivateAddress is returned.
// RU: Extract загружает страницу и возвращает ее, если итоговый URL проходит политику.
// RU: Итоговый URL берется из ответа бэкенда; адрес-литерал должен быть разрешен, имя хоста разрешается настроенным
// RU: резолвером, и каждый полученный адрес должен быть разрешен, иначе возвращается fetch.ErrPrivateAddress.
func (e *LocalExtract) Extract(ctx context.Context, rawURL string) (fetch.Page, error) {
	page, err := e.fetcher.Fetch(ctx, rawURL)
	if err != nil {
		return fetch.Page{}, fmt.Errorf("extract page: %w", err)
	}
	if err := e.checkFinal(ctx, page.FinalURL); err != nil {
		return fetch.Page{}, err
	}
	return page, nil
}

// EN: checkFinal applies the scheme rule and the address policy to the final URL.
// RU: checkFinal применяет правило схемы и политику адресов к итоговому URL.
func (e *LocalExtract) checkFinal(ctx context.Context, final string) error {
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
	if ip, perr := netip.ParseAddr(u.Hostname()); perr == nil {
		if !e.policy.Allow(netip.AddrPortFrom(ip.Unmap(), port)) {
			return fmt.Errorf("final url: %w", fetch.ErrPrivateAddress)
		}
		return nil
	}
	// EN: A host name is resolved here; one disallowed address refuses the URL.
	// RU: Имя хоста разрешается здесь; один неразрешенный адрес отклоняет URL.
	addrs, err := e.resolve(ctx, u.Hostname())
	if err != nil {
		return fmt.Errorf("final url: resolve host: %w", err)
	}
	if len(addrs) == 0 {
		return fmt.Errorf("final url: host has no addresses: %w", fetch.ErrPrivateAddress)
	}
	for _, a := range addrs {
		if !e.policy.Allow(netip.AddrPortFrom(a.Unmap(), port)) {
			return fmt.Errorf("final url: %w", fetch.ErrPrivateAddress)
		}
	}
	return nil
}
