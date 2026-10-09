// EN: Package tools exposes the research gateway as MCP tools and CLI commands over one shared service.
// RU: Пакет tools публикует шлюз исследований как MCP-инструменты и команды CLI поверх одного общего сервиса.
package tools

import (
	"context"
	"errors"
	"time"

	"github.com/MorozFir/clodus/internal/audit"
	"github.com/MorozFir/clodus/internal/research/fetch"
	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/router"
)

// EN: ErrNotImplemented marks a stub body that the implementation replaces.
// RU: ErrNotImplemented помечает тело-заглушку, которое заменяет реализация.
var ErrNotImplemented = errors.New("not implemented")

// EN: SearchInput is the input of the search tools; Library and Version are used by the docs tool only.
// RU: SearchInput - вход инструментов поиска; Library и Version используются только инструментом docs.
type SearchInput struct {
	Query   string `json:"query"`
	Limit   int    `json:"limit,omitempty"`
	Library string `json:"library,omitempty"`
	Version string `json:"version,omitempty"`
}

// EN: Item is one search result in the tool output.
// RU: Item - один результат поиска в выводе инструмента.
type Item struct {
	URL         string    `json:"url"`
	Title       string    `json:"title"`
	Snippet     string    `json:"snippet"`
	Provider    string    `json:"provider"`
	RetrievedAt time.Time `json:"retrieved_at"`
}

// EN: Failure names a provider that did not serve the query and why.
// RU: Failure называет провайдера, не обслужившего запрос, и причину.
type Failure struct {
	Provider string `json:"provider"`
	Reason   string `json:"reason"`
}

// EN: Cost is the estimated cost of a call.
// RU: Cost - оценка стоимости вызова.
type Cost struct {
	Amount   float64 `json:"amount"`
	Currency string  `json:"currency"`
}

// EN: SearchOutput is the output of the search tools.
// RU: SearchOutput - вывод инструментов поиска.
type SearchOutput struct {
	Items         []Item    `json:"items"`
	ServedBy      string    `json:"served_by"`
	Failures      []Failure `json:"failures"`
	EstimatedCost Cost      `json:"estimated_cost"`
	Notes         []string  `json:"notes,omitempty"`
}

// EN: FetchInput is the input of the fetch tool.
// RU: FetchInput - вход инструмента загрузки.
type FetchInput struct {
	URL       string `json:"url"`
	SessionID string `json:"session_id,omitempty"`
}

// EN: FetchOutput is the output of the fetch tool.
// RU: FetchOutput - вывод инструмента загрузки.
type FetchOutput struct {
	URL         string    `json:"url"`
	FinalURL    string    `json:"final_url"`
	Title       string    `json:"title"`
	Text        string    `json:"text"`
	ContentHash string    `json:"content_hash"`
	ContentType string    `json:"content_type"`
	Status      string    `json:"status"`
	Truncated   bool      `json:"truncated"`
	SessionID   string    `json:"session_id"`
	FetchedAt   time.Time `json:"fetched_at"`
}

// EN: Service runs searches and fetches for the MCP tools and the CLI commands.
// RU: Service выполняет поиск и загрузку для MCP-инструментов и команд CLI.
type Service struct{}

// EN: Option configures a Service.
// RU: Option настраивает Service.
type Option func(*Service)

// EN: WithSessionID sets the default session id instead of a generated one.
// RU: WithSessionID задает идентификатор сессии по умолчанию вместо сгенерированного.
func WithSessionID(_ string) Option { return nil }

// EN: WithClock replaces the clock used for timestamps.
// RU: WithClock заменяет часы, используемые для отметок времени.
func WithClock(_ func() time.Time) Option { return nil }

// EN: WithPersistTimeout bounds the detached writes of the audit entry and the fetch log row (default 2 s).
// RU: WithPersistTimeout ограничивает отсоединенные записи аудита и строки журнала загрузок (по умолчанию 2 с).
func WithPersistTimeout(_ time.Duration) Option { return nil }

// EN: NewService builds the service over the router, the fetcher, the fetch log and the audit log.
// RU: NewService строит сервис поверх маршрутизатора, загрузчика, журнала загрузок и журнала аудита.
func NewService(_ *router.Router, _ *fetch.Fetcher, _ *fetch.Log, _ *audit.Logger, _ ...Option) *Service {
	return &Service{}
}

// EN: Search routes a search of the given class and writes one audit event.
// RU: Search маршрутизирует поиск заданного класса и пишет одно событие аудита.
func (s *Service) Search(_ context.Context, _ provider.Class, _ SearchInput) (SearchOutput, error) {
	return SearchOutput{}, ErrNotImplemented
}

// EN: Fetch downloads a page, records it in the session fetch log and writes one audit event.
// RU: Fetch загружает страницу, записывает ее в журнал загрузок сессии и пишет одно событие аудита.
func (s *Service) Fetch(_ context.Context, _ FetchInput) (FetchOutput, error) {
	return FetchOutput{}, ErrNotImplemented
}
