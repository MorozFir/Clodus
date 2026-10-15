// EN: Package free holds the keyless and free-tier search provider adapters: arxiv, deepwiki, context7 and github-search.
// RU: Пакет free содержит адаптеры бесплатных поисковых провайдеров без ключа и с бесплатным ключом: arxiv, deepwiki, context7 и github-search.
package free

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"time"
)

// EN: ErrNotImplemented is returned by adapters whose logic is not written yet.
// RU: ErrNotImplemented возвращают адаптеры, логика которых еще не написана.
var ErrNotImplemented = errors.New("not implemented")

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

func apply(opts []Option) options {
	var o options
	for _, opt := range opts {
		opt(&o)
	}
	return o
}
