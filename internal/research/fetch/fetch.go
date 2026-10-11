// EN: Package fetch downloads pages under an address policy, extracts clean text and keeps a per-session fetch log.
// RU: Пакет fetch загружает страницы под политикой адресов, извлекает чистый текст и ведет журнал загрузок по сессиям.
package fetch

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"strings"
	"syscall"
	"time"
	"unicode/utf8"

	"go.uber.org/fx"
	"golang.org/x/net/html/charset"

	rconfig "github.com/MorozFir/clodus/internal/research/config"
	"github.com/MorozFir/clodus/internal/state"
)

// EN: Sentinel errors of the package.
// RU: Сентинельные ошибки пакета.
var (
	ErrScheme           = errors.New("url scheme is not allowed")
	ErrPrivateAddress   = errors.New("address is not public")
	ErrTooManyRedirects = errors.New("too many redirects")
	ErrHTTPStatus       = errors.New("http status error")
)

// EN: Page statuses.
// RU: Статусы страницы.
const (
	StatusOK                 = "ok"
	StatusUnsupportedContent = "unsupported-content"
)

const (
	// EN: Defaults used when the limits give no value.
	// RU: Значения по умолчанию, когда ограничения не задают значения.
	defaultMaxBytes = 2 * 1024 * 1024
	defaultTimeout  = 15 * time.Second
	// EN: dialTimeout bounds one connection attempt; handshakeTimeout bounds the TLS handshake.
	// RU: dialTimeout ограничивает одну попытку соединения; handshakeTimeout ограничивает TLS-рукопожатие.
	dialTimeout      = 10 * time.Second
	handshakeTimeout = 10 * time.Second
	// EN: userAgent and accept are the request headers of every fetch.
	// RU: userAgent и accept - заголовки запроса каждой загрузки.
	userAgent = "clodus-research/1.0"
	accept    = "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.1"
	// EN: sniffLimit is the number of bytes the content type is guessed from when the response names none.
	// RU: sniffLimit - число байт, по которым определяется тип содержимого, когда ответ его не указывает.
	sniffLimit = 512
)

// EN: Page is the result of a fetch.
// RU: Page - результат загрузки.
type Page struct {
	URL         string
	FinalURL    string
	Title       string
	Text        string
	ContentHash string
	ContentType string
	Status      string
	Truncated   bool
	FetchedAt   time.Time
	Complete    bool
}

// EN: Fetcher downloads pages.
// RU: Fetcher загружает страницы.
type Fetcher struct {
	client       *http.Client
	policy       Policy
	transport    http.RoundTripper
	maxBytes     int
	timeout      time.Duration
	maxRedirects int
	now          func() time.Time
}

// EN: Option configures a Fetcher.
// RU: Option настраивает Fetcher.
type Option func(*Fetcher)

// EN: WithPolicy replaces the address policy (tests allow one loopback address with it).
// RU: WithPolicy заменяет политику адресов (тесты разрешают с ее помощью один адрес loopback).
func WithPolicy(p Policy) Option { return func(f *Fetcher) { f.policy = p } }

// EN: WithClock replaces the clock that stamps fetches.
// RU: WithClock заменяет часы, которыми проставляется время загрузки.
func WithClock(now func() time.Time) Option { return func(f *Fetcher) { f.now = now } }

// EN: WithTransport replaces the HTTP transport (tests only); the default transport dials through the policy.
// RU: WithTransport заменяет HTTP-транспорт (только для тестов); транспорт по умолчанию подключается через политику.
func WithTransport(rt http.RoundTripper) Option { return func(f *Fetcher) { f.transport = rt } }

// EN: New builds a Fetcher with the given limits.
// RU: New строит Fetcher с заданными ограничениями.
func New(settings rconfig.FetchSettings, opts ...Option) *Fetcher {
	f := &Fetcher{
		policy:       PublicOnly{},
		maxBytes:     defaultMaxBytes,
		timeout:      defaultTimeout,
		maxRedirects: max(settings.MaxRedirects, 0),
		now:          time.Now,
	}
	if settings.MaxBytes > 0 {
		f.maxBytes = settings.MaxBytes
	}
	if settings.TimeoutSeconds > 0 {
		f.timeout = time.Duration(settings.TimeoutSeconds) * time.Second
	}
	for _, opt := range opts {
		opt(f)
	}
	if f.transport == nil {
		f.transport = f.guardedTransport()
	}
	f.client = &http.Client{Transport: f.transport, CheckRedirect: f.checkRedirect}
	return f
}

// EN: NewFetcher builds a Fetcher from the research settings for fx.
// RU: NewFetcher строит Fetcher из настроек исследований для fx.
func NewFetcher(settings rconfig.Settings) *Fetcher { return New(settings.Fetch) }

// EN: guardedTransport builds the default transport: it ignores proxy variables and checks the address of every
// EN: connection against the policy at dial time, so a name that resolves to an internal address is refused as well.
// RU: guardedTransport строит транспорт по умолчанию: он игнорирует переменные прокси и проверяет адрес каждого
// RU: соединения по политике в момент подключения, поэтому имя, разрешающееся во внутренний адрес, тоже отклоняется.
func (f *Fetcher) guardedTransport() http.RoundTripper {
	dialer := &net.Dialer{Timeout: dialTimeout, Control: f.checkDialed}
	return &http.Transport{
		Proxy:               nil,
		DialContext:         dialer.DialContext,
		TLSHandshakeTimeout: handshakeTimeout,
		DisableKeepAlives:   true,
	}
}

// EN: checkDialed refuses a connection to an address that the policy does not allow.
// RU: checkDialed отклоняет соединение с адресом, который политика не разрешает.
func (f *Fetcher) checkDialed(_, address string, _ syscall.RawConn) error {
	addr, err := netip.ParseAddrPort(address)
	if err != nil || !f.policy.Allow(netip.AddrPortFrom(addr.Addr().Unmap(), addr.Port())) {
		return ErrPrivateAddress
	}
	return nil
}

// EN: checkRedirect applies the scheme and hop limits to every redirect.
// RU: checkRedirect применяет проверку схемы и лимит переходов к каждому редиректу.
func (f *Fetcher) checkRedirect(req *http.Request, via []*http.Request) error {
	if !allowedURL(req.URL) {
		return ErrScheme
	}
	if len(via) > f.maxRedirects {
		return ErrTooManyRedirects
	}
	return nil
}

// EN: allowedURL reports whether the URL is an http or https URL with a host.
// RU: allowedURL сообщает, является ли URL адресом http или https с хостом.
func allowedURL(u *url.URL) bool {
	return (u.Scheme == "http" || u.Scheme == "https") && u.Hostname() != ""
}

// EN: Fetch downloads the page, follows redirects under the policy and extracts its text.
// RU: Fetch загружает страницу, следует редиректам под политикой и извлекает ее текст.
func (f *Fetcher) Fetch(ctx context.Context, rawURL string) (Page, error) {
	target, err := url.Parse(rawURL)
	if err != nil || !allowedURL(target) {
		return Page{}, ErrScheme
	}
	ctx, cancel := context.WithTimeout(ctx, f.timeout)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, target.String(), http.NoBody)
	if err != nil {
		return Page{}, fmt.Errorf("build request: %w", err)
	}
	req.Header.Set("User-Agent", userAgent)
	req.Header.Set("Accept", accept)
	resp, err := f.client.Do(req)
	if err != nil {
		return Page{}, fmt.Errorf("request page: %w", withoutURL(err))
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode < http.StatusOK || resp.StatusCode >= http.StatusMultipleChoices {
		return Page{}, fmt.Errorf("status %d: %w", resp.StatusCode, ErrHTTPStatus)
	}
	final := target
	if resp.Request != nil && resp.Request.URL != nil {
		final = resp.Request.URL
	}
	page := Page{URL: rawURL, FinalURL: final.String(), Status: StatusOK, Complete: true}
	return f.readPage(resp, page)
}

// EN: withoutURL drops the URL that net/http puts into its errors, so that addresses with credentials stay out of messages.
// RU: withoutURL убирает URL, который net/http помещает в свои ошибки, чтобы адреса с учетными данными не попадали в сообщения.
func withoutURL(err error) error {
	var urlErr *url.Error
	if errors.As(err, &urlErr) {
		return urlErr.Err
	}
	return err
}

// EN: readPage reads at most the size limit of the decoded body and builds the page from it.
// RU: readPage читает не более лимита размера декодированного тела и строит из него страницу.
func (f *Fetcher) readPage(resp *http.Response, page Page) (Page, error) {
	kind := mediaType(resp.Header.Get("Content-Type"))
	if kind != "" && !supportedType(kind) {
		page.Status, page.ContentType, page.FetchedAt = StatusUnsupportedContent, kind, f.now()
		return page, nil
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, int64(f.maxBytes)+1))
	if err != nil {
		return Page{Complete: false}, fmt.Errorf("read page body: %w", err)
	}
	fetchedAt := f.now()
	truncated := len(body) > f.maxBytes
	if truncated {
		body = cutRune(body[:f.maxBytes])
	}
	if kind == "" {
		kind = mediaType(http.DetectContentType(body[:min(len(body), sniffLimit)]))
	}
	body = toUTF8(body, resp.Header.Get("Content-Type"), truncated)
	title, text, err := Extract(body, kind, page.FinalURL)
	if errors.Is(err, ErrUnsupportedContent) {
		page.Status, page.ContentType, page.FetchedAt = StatusUnsupportedContent, kind, fetchedAt
		return page, nil
	}
	if err != nil {
		return Page{}, fmt.Errorf("extract page text: %w", err)
	}
	if len(text) > f.maxBytes {
		// EN: Text that grew by decoding is capped without marking the page truncated: the body itself fit the limit.
		// RU: Текст, выросший при декодировании, обрезается без пометки усечения: само тело уложилось в лимит.
		text = string(cutRune([]byte(text[:f.maxBytes])))
	}
	sum := sha256.Sum256([]byte(text))
	page.Title, page.Text, page.ContentType, page.Truncated, page.FetchedAt = title, text, kind, truncated, fetchedAt
	page.ContentHash = hex.EncodeToString(sum[:])
	return page, nil
}

// EN: toUTF8 converts the body to UTF-8 using the charset of the Content-Type header, a byte order mark or a meta
// EN: declaration. Invalid UTF-8 is dropped after decoding, not replaced earlier: a replacement character is longer than
// EN: the byte it stands for. When the body was cut at the limit, a trailing replacement left by a split character is removed.
// RU: toUTF8 преобразует тело в UTF-8 по кодировке из заголовка Content-Type, метке порядка байт или объявлению meta.
// RU: Невалидный UTF-8 отбрасывается после декодирования, а не заменяется раньше: символ замены длиннее байта, который
// RU: он заменяет. Если тело обрезано по лимиту, завершающий символ замены от разрезанного символа удаляется.
func toUTF8(body []byte, contentType string, cut bool) []byte {
	enc, name, _ := charset.DetermineEncoding(body[:min(len(body), 1024)], contentType)
	if name != "utf-8" {
		if decoded, err := enc.NewDecoder().Bytes(body); err == nil {
			body = decoded
			if cut {
				body = []byte(strings.TrimSuffix(string(body), "\uFFFD"))
			}
		}
	}
	body = []byte(strings.ToValidUTF8(string(body), ""))
	return []byte(strings.TrimPrefix(string(body), "\uFEFF"))
}

// EN: supportedType reports whether the extractor handles the media type.
// RU: supportedType сообщает, обрабатывает ли извлекатель тип носителя.
func supportedType(kind string) bool {
	switch kind {
	case "text/html", "application/xhtml+xml", "text/plain":
		return true
	default:
		return false
	}
}

// EN: cutRune drops an incomplete rune at the end of b.
// RU: cutRune отбрасывает неполную руну в конце b.
func cutRune(b []byte) []byte {
	for i := len(b) - 1; i >= 0 && i >= len(b)-utf8.UTFMax; i-- {
		if utf8.RuneStart(b[i]) {
			if !utf8.FullRune(b[i:]) {
				return b[:i]
			}
			break
		}
	}
	return b
}

// EN: Module is the fx module of the fetcher and the fetch log; it registers the log migration.
// RU: Module - fx-модуль загрузчика и журнала загрузок; он регистрирует миграцию журнала.
var Module = fx.Module("research-fetch",
	fx.Provide(NewFetcher, NewLogFromStore),
	state.AsMigration(Migration),
)
