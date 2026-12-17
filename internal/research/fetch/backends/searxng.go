// EN: Package backends holds the self-hosted backends selected by the decision report: the SearXNG provider and local page extraction.
// RU: Пакет backends содержит self-hosted бэкенды, выбранные отчетом о решении: провайдер SearXNG и локальное извлечение страниц.
package backends

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/MorozFir/clodus/internal/research/provider"
)

// EN: Sentinel errors of the package.
// RU: Сентинельные ошибки пакета.
var (
	// EN: ErrNotImplemented marks a stub body that the implementation replaces.
	// RU: ErrNotImplemented помечает тело-заглушку, которое заменяется реализацией.
	ErrNotImplemented = errors.New("not implemented")
	// EN: ErrNotLocal reports a base URL that is not a loopback or private-network address.
	// RU: ErrNotLocal сообщает об адресе, не являющемся loopback или частной сетью.
	ErrNotLocal = errors.New("base url is not a loopback or private address")
	// EN: ErrMisconfigured reports invalid settings.
	// RU: ErrMisconfigured сообщает о некорректных настройках.
	ErrMisconfigured = errors.New("backend is misconfigured")
	// EN: ErrBadResponse reports a backend answer that cannot be used.
	// RU: ErrBadResponse сообщает об ответе бэкенда, который нельзя использовать.
	ErrBadResponse = errors.New("bad backend response")
	// EN: ErrResponseTooLarge reports an answer that exceeds the size limit.
	// RU: ErrResponseTooLarge сообщает об ответе, превышающем предел размера.
	ErrResponseTooLarge = errors.New("backend response is too large")
)

// EN: SearXNGID is the provider id of SearXNG.
// RU: SearXNGID - идентификатор провайдера SearXNG.
const SearXNGID = "searxng"

// EN: Health statuses.
// RU: Статусы здоровья.
const (
	StatusOK            = "ok"
	StatusMisconfigured = "misconfigured"
	StatusUnreachable   = "unreachable"
	StatusError         = "error"
)

// EN: Health is the result of a health probe.
// RU: Health - результат проверки здоровья.
type Health struct {
	Status  string
	Message string
}

// EN: SearXNGSettings configure the SearXNG provider.
// RU: SearXNGSettings настраивают провайдера SearXNG.
type SearXNGSettings struct {
	BaseURL        string
	AllowPublic    bool
	TimeoutSeconds int
}

const (
	// EN: defaultTimeout bounds one request when the settings give no timeout.
	// RU: defaultTimeout ограничивает один запрос, когда настройки не задают таймаут.
	defaultTimeout = 10 * time.Second
	// EN: maxBodyBytes caps the size of a SearXNG answer.
	// RU: maxBodyBytes ограничивает размер ответа SearXNG.
	maxBodyBytes = 4 << 20
	// EN: maxRetryAfter caps the delay taken from a Retry-After header.
	// RU: maxRetryAfter ограничивает задержку, взятую из заголовка Retry-After.
	maxRetryAfter = 24 * time.Hour
	// EN: probeText is the query of the health probe.
	// RU: probeText - запрос проверки здоровья.
	probeText = "clodus health probe"
)

// EN: SearXNGOption configures a SearXNG provider.
// RU: SearXNGOption настраивает провайдера SearXNG.
type SearXNGOption func(*SearXNG)

// EN: SearXNG is the provider over a self-hosted SearXNG instance.
// RU: SearXNG - провайдер над собственным экземпляром SearXNG.
type SearXNG struct {
	settings SearXNGSettings
	base     *url.URL
	client   *http.Client
}

// EN: statusError reports an unexpected HTTP status of the backend; it carries no response body.
// RU: statusError сообщает о неожиданном статусе HTTP бэкенда; тело ответа он не содержит.
type statusError struct{ code int }

func (e *statusError) Error() string { return "searxng answered http status " + strconv.Itoa(e.code) }

// EN: NewSearXNG builds the provider; the base URL must be a loopback or private address unless AllowPublic is set.
// RU: NewSearXNG строит провайдера; базовый URL должен быть loopback или частным адресом, если не задан AllowPublic.
func NewSearXNG(settings SearXNGSettings, opts ...SearXNGOption) (*SearXNG, error) {
	raw := strings.TrimSpace(settings.BaseURL)
	if raw == "" {
		return nil, fmt.Errorf("searxng base url is empty: %w", ErrMisconfigured)
	}
	base, err := url.Parse(raw)
	if err != nil {
		return nil, fmt.Errorf("searxng base url is not a valid url: %w", ErrMisconfigured)
	}
	if base.Scheme != "http" && base.Scheme != "https" {
		return nil, fmt.Errorf("searxng base url scheme must be http or https: %w", ErrMisconfigured)
	}
	if base.Hostname() == "" {
		return nil, fmt.Errorf("searxng base url has no host: %w", ErrMisconfigured)
	}
	if base.User != nil {
		return nil, fmt.Errorf("searxng base url must not carry credentials: %w", ErrMisconfigured)
	}
	if ip, perr := netip.ParseAddr(base.Hostname()); perr == nil && !settings.AllowPublic && !isLocal(ip) {
		return nil, fmt.Errorf("searxng base url host %s: %w", ip, ErrNotLocal)
	}
	timeout := defaultTimeout
	if settings.TimeoutSeconds > 0 {
		timeout = time.Duration(settings.TimeoutSeconds) * time.Second
	}
	s := &SearXNG{settings: settings, base: base}
	dialer := &net.Dialer{Timeout: timeout}
	if !settings.AllowPublic {
		dialer.Control = checkLocalDial
	}
	s.client = &http.Client{
		Timeout: timeout,
		Transport: &http.Transport{
			Proxy:               nil,
			DialContext:         dialer.DialContext,
			TLSHandshakeTimeout: timeout,
			DisableKeepAlives:   true,
		},
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}
	for _, opt := range opts {
		opt(s)
	}
	return s, nil
}

// EN: isLocal reports whether the address is loopback or in a private network.
// RU: isLocal сообщает, является ли адрес loopback или адресом частной сети.
func isLocal(ip netip.Addr) bool {
	ip = ip.Unmap()
	return ip.IsLoopback() || ip.IsPrivate()
}

// EN: checkLocalDial refuses a connection to a resolved address that is neither loopback nor private.
// RU: checkLocalDial отклоняет соединение с разрешенным адресом, не являющимся loopback или частным.
func checkLocalDial(_, address string, _ syscall.RawConn) error {
	ap, err := netip.ParseAddrPort(address)
	if err != nil || !isLocal(ap.Addr()) {
		return ErrNotLocal
	}
	return nil
}

// EN: Descriptor returns the static description of the provider.
// RU: Descriptor возвращает статическое описание провайдера.
func (*SearXNG) Descriptor() provider.Descriptor {
	return provider.Descriptor{
		ID:      SearXNGID,
		Classes: []provider.Class{provider.ClassWeb, provider.ClassDocs, provider.ClassPaper},
		Cost:    provider.CostModel{Kind: provider.CostFree},
	}
}

// EN: searxResponse is the part of the SearXNG JSON answer that the provider reads.
// RU: searxResponse - часть ответа SearXNG в формате JSON, которую читает провайдер.
type searxResponse struct {
	Results []struct {
		URL     string `json:"url"`
		Title   string `json:"title"`
		Content string `json:"content"`
	} `json:"results"`
}

// EN: category maps a source class to the SearXNG category; papers use science, other classes use general.
// RU: category сопоставляет класс источников категории SearXNG; статьи используют science, остальные классы - general.
func category(c provider.Class) string {
	if c == provider.ClassPaper {
		return "science"
	}
	return "general"
}

// EN: Search queries SearXNG and maps the results to items.
// RU: Search опрашивает SearXNG и преобразует результаты в элементы.
func (s *SearXNG) Search(ctx context.Context, q provider.Query) (provider.Response, error) {
	out, _, err := s.search(ctx, q)
	return out, err
}

// EN: search runs one query and returns the mapped response together with the raw answer body.
// RU: search выполняет один запрос и возвращает преобразованный ответ вместе с исходным телом ответа.
func (s *SearXNG) search(ctx context.Context, q provider.Query) (provider.Response, []byte, error) {
	target := *s.base
	target.Path = strings.TrimRight(target.Path, "/") + "/search"
	target.RawPath = ""
	target.Fragment = ""
	target.RawQuery = url.Values{"q": {q.Text}, "format": {"json"}, "categories": {category(q.Class)}}.Encode()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, target.String(), http.NoBody)
	if err != nil {
		return provider.Response{}, nil, fmt.Errorf("build searxng request: %w", err)
	}
	req.Header.Set("Accept", "application/json")
	resp, err := s.client.Do(req)
	if err != nil {
		return provider.Response{}, nil, fmt.Errorf("searxng request: %w", err)
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode == http.StatusTooManyRequests {
		return provider.Response{}, nil, &provider.RateLimitError{RetryAfter: retryAfter(resp.Header.Get("Retry-After"))}
	}
	if resp.StatusCode != http.StatusOK {
		return provider.Response{}, nil, &statusError{code: resp.StatusCode}
	}
	data, err := io.ReadAll(io.LimitReader(resp.Body, maxBodyBytes+1))
	if err != nil {
		return provider.Response{}, nil, fmt.Errorf("read searxng response: %w", err)
	}
	if len(data) > maxBodyBytes {
		return provider.Response{}, nil, fmt.Errorf("searxng response exceeds %d bytes: %w", maxBodyBytes, ErrResponseTooLarge)
	}
	var parsed searxResponse
	if err := json.Unmarshal(data, &parsed); err != nil {
		return provider.Response{}, nil, fmt.Errorf("decode searxng response: %w", ErrBadResponse)
	}
	retrieved := time.Now().UTC()
	var out provider.Response
	for _, r := range parsed.Results {
		if q.Limit > 0 && len(out.Items) >= q.Limit {
			break
		}
		u, perr := url.Parse(strings.TrimSpace(r.URL))
		if perr != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Hostname() == "" {
			continue
		}
		out.Items = append(out.Items, provider.Item{
			URL: strings.TrimSpace(r.URL), Title: r.Title, Snippet: r.Content, Provider: SearXNGID, RetrievedAt: retrieved,
		})
	}
	return out, data, nil
}

// EN: retryAfter reads the Retry-After header as seconds; an absent or invalid value is zero.
// RU: retryAfter читает заголовок Retry-After как секунды; отсутствующее или неверное значение дает ноль.
func retryAfter(value string) time.Duration {
	secs, err := strconv.ParseInt(strings.TrimSpace(value), 10, 64)
	if err != nil || secs <= 0 {
		return 0
	}
	if secs > int64(maxRetryAfter/time.Second) {
		return maxRetryAfter
	}
	return time.Duration(secs) * time.Second
}

// EN: Check probes the instance and reports whether JSON output is available.
// RU: Check проверяет экземпляр и сообщает, доступен ли вывод JSON.
func (s *SearXNG) Check(ctx context.Context) Health {
	_, data, err := s.search(ctx, provider.Query{Class: provider.ClassWeb, Text: probeText, Limit: 1})
	if err == nil {
		if !hasResultsArray(data) {
			return Health{Status: StatusMisconfigured, Message: "searxng answered json without a results array: check that the instance is SearXNG with json in search.formats"}
		}
		return Health{Status: StatusOK, Message: "searxng answers json"}
	}
	var st *statusError
	switch {
	case errors.Is(err, ErrBadResponse), errors.As(err, &st) && st.code == http.StatusForbidden:
		return Health{Status: StatusMisconfigured, Message: "searxng does not return json: add json to search.formats in settings.yml of the instance and restart it"}
	case errors.As(err, &st):
		return Health{Status: StatusError, Message: st.Error()}
	default:
		var uerr *url.Error
		if errors.As(err, &uerr) {
			return Health{Status: StatusUnreachable, Message: "searxng is unreachable: " + uerr.Err.Error()}
		}
		return Health{Status: StatusError, Message: err.Error()}
	}
}

// EN: hasResultsArray reports whether the JSON object holds a `results` key whose value is an array.
// RU: hasResultsArray сообщает, содержит ли JSON-объект ключ `results` со значением-массивом.
func hasResultsArray(data []byte) bool {
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(data, &fields); err != nil {
		return false
	}
	raw, ok := fields["results"]
	return ok && strings.HasPrefix(strings.TrimSpace(string(raw)), "[")
}
