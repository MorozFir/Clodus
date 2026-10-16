// EN: Package free holds the keyless and free-tier search provider adapters: arxiv, deepwiki, context7 and github-search.
// RU: Пакет free содержит адаптеры бесплатных поисковых провайдеров без ключа и с бесплатным ключом: arxiv, deepwiki, context7 и github-search.
package free

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/MorozFir/clodus/internal/research/provider"
)

// EN: Sentinel errors of the adapters; the causes behind them are dropped on purpose, because third-party error texts can
// EN: echo the request, and the request carries the query.
// RU: Сентинельные ошибки адаптеров; причины за ними намеренно отбрасываются, так как тексты ошибок сторонних сервисов
// RU: могут повторять запрос, а запрос содержит текст поиска.
var (
	ErrTransport     = errors.New("transport failure")
	ErrDecode        = errors.New("undecodable response")
	ErrTool          = errors.New("tool reported an error")
	ErrResponseLarge = errors.New("response too large")
	ErrEmptyQuery    = errors.New("empty query text")
)

// EN: isWebURL reports whether raw is an absolute http or https URL with a non-empty host.
// RU: isWebURL сообщает, является ли raw абсолютным http- или https-URL с непустым хостом.
func isWebURL(raw string) bool {
	u, err := url.Parse(raw)
	if err != nil {
		return false
	}
	return (u.Scheme == "http" || u.Scheme == "https") && u.Hostname() != ""
}

// EN: StatusError reports a non-success HTTP status of a provider.
// RU: StatusError сообщает о неуспешном HTTP-статусе провайдера.
type StatusError struct {
	Provider string
	Code     int
}

// EN: Error returns the error text with the provider id and the status only.
// RU: Error возвращает текст ошибки только с id провайдера и статусом.
func (e *StatusError) Error() string {
	return e.Provider + ": unexpected status " + strconv.Itoa(e.Code)
}

// EN: Limits and defaults shared by the adapters.
// RU: Ограничения и значения по умолчанию, общие для адаптеров.
const (
	maxBodyBytes   = 4 << 20
	defaultLimit   = 10
	defaultTimeout = 30 * time.Second
	retryWait      = time.Second
	maxSnippetRune = 1500
	userAgent      = "clodus-research/1"
)

// EN: SleepFunc waits for the duration or until the context ends and returns the context error in that case.
// RU: SleepFunc ждет заданное время или завершения контекста и в этом случае возвращает ошибку контекста.
type SleepFunc func(ctx context.Context, d time.Duration) error

type options struct {
	baseURL string
	client  *http.Client
	logger  *slog.Logger
	sleep   SleepFunc
}

// EN: Option changes how an adapter is built.
// RU: Option изменяет способ построения адаптера.
type Option func(*options)

// EN: WithBaseURL sets the base URL of an HTTP API (arxiv, github-search); tests point it at a local server.
// RU: WithBaseURL задает базовый URL HTTP API (arxiv, github-search); тесты направляют его на локальный сервер.
func WithBaseURL(u string) Option { return func(o *options) { o.baseURL = u } }

// EN: WithEndpoint sets the streamable HTTP endpoint of an MCP adapter (deepwiki, context7).
// RU: WithEndpoint задает streamable HTTP-адрес MCP-адаптера (deepwiki, context7).
func WithEndpoint(u string) Option { return func(o *options) { o.baseURL = u } }

// EN: WithHTTPClient sets the HTTP client used for every request.
// RU: WithHTTPClient задает HTTP-клиент для всех запросов.
func WithHTTPClient(c *http.Client) Option { return func(o *options) { o.client = c } }

// EN: WithLogger sets the logger that receives provider failures.
// RU: WithLogger задает журнал, в который попадают сбои провайдера.
func WithLogger(l *slog.Logger) Option { return func(o *options) { o.logger = l } }

// EN: WithSleep replaces the wait used between a failed call and its retry.
// RU: WithSleep заменяет ожидание между неудачным вызовом и его повтором.
func WithSleep(s SleepFunc) Option { return func(o *options) { o.sleep = s } }

// EN: apply builds the options over the defaults of one adapter.
// RU: apply строит параметры поверх значений по умолчанию одного адаптера.
func apply(defaultBase string, opts []Option) options {
	o := options{baseURL: defaultBase}
	for _, opt := range opts {
		opt(&o)
	}
	if o.client == nil {
		o.client = &http.Client{Timeout: defaultTimeout}
	}
	if o.logger == nil {
		o.logger = slog.New(slog.DiscardHandler)
	}
	if o.sleep == nil {
		o.sleep = sleepContext
	}
	return o
}

// EN: sleepContext waits for the duration or until the context ends.
// RU: sleepContext ждет заданное время или завершения контекста.
func sleepContext(ctx context.Context, d time.Duration) error {
	t := time.NewTimer(d)
	defer t.Stop()
	select {
	case <-ctx.Done():
		return fmt.Errorf("wait: %w", ctx.Err())
	case <-t.C:
		return nil
	}
}

// EN: transportError turns a failure of the network layer into an error that keeps the context error when the context
// EN: ended and never carries a URL.
// RU: transportError превращает сбой сетевого уровня в ошибку, которая сохраняет ошибку контекста, если контекст
// RU: завершился, и никогда не содержит URL.
func transportError(ctx context.Context, id string, err error) error {
	if cerr := ctx.Err(); cerr != nil {
		return fmt.Errorf("%s: %w", id, cerr)
	}
	switch {
	case errors.Is(err, context.Canceled):
		return fmt.Errorf("%s: %w", id, context.Canceled)
	case errors.Is(err, context.DeadlineExceeded):
		return fmt.Errorf("%s: %w", id, context.DeadlineExceeded)
	}
	var ue *url.Error
	if errors.As(err, &ue) {
		err = ue.Err
	}
	return fmt.Errorf("%s: %w: %s", id, ErrTransport, err.Error())
}

// EN: failureKind classifies an error for the log record.
// RU: failureKind классифицирует ошибку для записи журнала.
func failureKind(err error) (kind string, status int) {
	var se *StatusError
	switch {
	case errors.Is(err, context.Canceled):
		return "canceled", 0
	case errors.Is(err, context.DeadlineExceeded):
		return "deadline", 0
	case errors.Is(err, provider.ErrRateLimited):
		return "rate-limited", 0
	case errors.As(err, &se):
		return "status", se.Code
	case errors.Is(err, ErrDecode):
		return "decode", 0
	case errors.Is(err, ErrEmptyQuery):
		return "invalid-query", 0
	case errors.Is(err, ErrTool):
		return "tool", 0
	case errors.Is(err, ErrResponseLarge):
		return "too-large", 0
	default:
		return "transport", 0
	}
}

// EN: logFailure writes one record with the provider id, class, error kind and status; the query, library and URL never
// EN: reach the record.
// RU: logFailure пишет одну запись с id провайдера, классом, видом ошибки и статусом; запрос, библиотека и URL в запись не попадают.
func (o *options) logFailure(ctx context.Context, id string, class provider.Class, err error) {
	kind, status := failureKind(err)
	attrs := []any{"provider", id, "class", string(class), "kind", kind}
	if status != 0 {
		attrs = append(attrs, "status", status)
	}
	o.logger.WarnContext(ctx, "provider call failed", attrs...)
}

// EN: httpReply is a fully read HTTP answer.
// RU: httpReply - полностью прочитанный HTTP-ответ.
type httpReply struct {
	status int
	header http.Header
	body   []byte
}

// EN: get performs a GET request and reads at most maxBodyBytes of the body; the body is always closed.
// RU: get выполняет GET-запрос и читает не более maxBodyBytes тела; тело всегда закрывается.
func (o *options) get(ctx context.Context, id, target string, headers map[string]string) (httpReply, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, target, http.NoBody)
	if err != nil {
		return httpReply{}, fmt.Errorf("%s: build request: %w", id, ErrTransport)
	}
	req.Header.Set("User-Agent", userAgent)
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	resp, err := o.client.Do(req)
	if err != nil {
		return httpReply{}, transportError(ctx, id, err)
	}
	defer func() { _ = resp.Body.Close() }()
	body, err := io.ReadAll(io.LimitReader(resp.Body, maxBodyBytes+1))
	if err != nil {
		return httpReply{}, transportError(ctx, id, err)
	}
	if len(body) > maxBodyBytes {
		return httpReply{}, fmt.Errorf("%s: %w", id, ErrResponseLarge)
	}
	return httpReply{status: resp.StatusCode, header: resp.Header, body: body}, nil
}

// EN: endpointURL joins the base address and a path and sets the query values.
// RU: endpointURL соединяет базовый адрес и путь и задает значения запроса.
func endpointURL(id, base, path string, values url.Values) (string, error) {
	u, err := url.Parse(base)
	if err != nil || u.Host == "" {
		return "", fmt.Errorf("%s: invalid base address: %w", id, ErrTransport)
	}
	u.Path = strings.TrimRight(u.Path, "/") + path
	u.RawQuery = values.Encode()
	return u.String(), nil
}

// EN: collapse folds runs of whitespace into single spaces and trims the text.
// RU: collapse сворачивает последовательности пробельных символов в один пробел и обрезает текст.
func collapse(s string) string { return strings.Join(strings.Fields(s), " ") }

// EN: truncateRunes cuts the text to at most n runes without splitting a rune.
// RU: truncateRunes обрезает текст до n рун, не разрывая руну.
func truncateRunes(s string, n int) string {
	if utf8.RuneCountInString(s) <= n {
		return s
	}
	return string([]rune(s)[:n])
}

// EN: capItems cuts the items to a positive limit.
// RU: capItems обрезает элементы до положительного лимита.
func capItems(items []provider.Item, limit int) []provider.Item {
	if limit > 0 && len(items) > limit {
		return items[:limit]
	}
	return items
}

// EN: effectiveLimit is the page size requested from a provider.
// RU: effectiveLimit - размер страницы, запрашиваемый у провайдера.
func effectiveLimit(limit int) int {
	if limit > 0 {
		return limit
	}
	return defaultLimit
}
