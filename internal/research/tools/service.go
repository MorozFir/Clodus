// EN: Package tools exposes the research gateway as MCP tools and CLI commands over one shared service.
// RU: Пакет tools публикует шлюз исследований как MCP-инструменты и команды CLI поверх одного общего сервиса.
package tools

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"sync"
	"time"

	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/audit"
	"github.com/MorozFir/clodus/internal/mcp"
	"github.com/MorozFir/clodus/internal/research/fetch"
	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/router"
)

const (
	// EN: defaultPersistTimeout bounds the audit and fetch log writes that run after the request context ended.
	// RU: defaultPersistTimeout ограничивает записи аудита и журнала загрузок, выполняемые после завершения контекста запроса.
	defaultPersistTimeout = 2 * time.Second
	// EN: sessionIDBytes is the number of random bytes of a generated session id.
	// RU: sessionIDBytes - число случайных байт сгенерированного идентификатора сессии.
	sessionIDBytes = 16
	// EN: Audit statuses.
	// RU: Статусы аудита.
	statusOK        = "ok"
	statusError     = "error"
	statusCancelled = "cancelled"
)

// EN: ErrNotReady reports a research call made before the service was built.
// RU: ErrNotReady сообщает о вызове исследований до построения сервиса.
var ErrNotReady = errors.New("research service is not ready")

// EN: SearchInput is the input of the search tools; Library is used by the docs and code tools, Version by the docs tool only.
// RU: SearchInput - вход инструментов поиска; Library используется инструментами docs и code, Version только инструментом docs.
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
type Service struct {
	router         *router.Router
	fetcher        *fetch.Fetcher
	log            *fetch.Log
	audit          *audit.Logger
	fetchGuard     FetchGuard
	sessionID      string
	persistTimeout time.Duration
	now            func() time.Time
}

// EN: Option configures a Service.
// RU: Option настраивает Service.
type Option func(*Service)

// EN: WithSessionID sets the default session id instead of a generated one.
// RU: WithSessionID задает идентификатор сессии по умолчанию вместо сгенерированного.
func WithSessionID(id string) Option { return func(s *Service) { s.sessionID = id } }

// EN: WithClock replaces the clock that stamps fetches which carry no time of their own.
// RU: WithClock заменяет часы, которыми помечаются загрузки, не несущие собственного времени.
func WithClock(now func() time.Time) Option { return func(s *Service) { s.now = now } }

// EN: WithPersistTimeout bounds the detached writes of the audit entry and the fetch log row (default 2 s).
// RU: WithPersistTimeout ограничивает отсоединенные записи аудита и строки журнала загрузок (по умолчанию 2 с).
func WithPersistTimeout(d time.Duration) Option { return func(s *Service) { s.persistTimeout = d } }

// EN: NewService builds the service over the router, the fetcher, the fetch log and the audit log.
// RU: NewService строит сервис поверх маршрутизатора, загрузчика, журнала загрузок и журнала аудита.
func NewService(r *router.Router, f *fetch.Fetcher, l *fetch.Log, a *audit.Logger, opts ...Option) *Service {
	s := &Service{
		router:         r,
		fetcher:        f,
		log:            l,
		audit:          a,
		persistTimeout: defaultPersistTimeout,
		now:            time.Now,
	}
	for _, opt := range opts {
		opt(s)
	}
	if s.sessionID == "" {
		s.sessionID = newSessionID()
	}
	return s
}

// EN: newSessionID returns a random session id; the reader of random bytes does not fail on supported platforms.
// RU: newSessionID возвращает случайный идентификатор сессии; источник случайных байт не дает сбоев на поддерживаемых платформах.
func newSessionID() string {
	raw := make([]byte, sessionIDBytes)
	_, _ = rand.Read(raw)
	return hex.EncodeToString(raw)
}

// EN: Source hands the service to tools and commands that are built before the storage exists; the service is bound
// EN: when fx constructs it, which happens only for invocations that open the storage.
// RU: Source передает сервис инструментам и командам, которые строятся до появления хранилища; сервис привязывается,
// RU: когда fx его создает, а это происходит только для запусков, открывающих хранилище.
type Source struct {
	mu  sync.Mutex
	svc *Service
}

// EN: NewSource builds an empty source.
// RU: NewSource строит пустой источник.
func NewSource() *Source { return &Source{} }

// EN: Service returns the bound service or ErrNotReady.
// RU: Service возвращает привязанный сервис или ErrNotReady.
func (s *Source) Service() (*Service, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.svc == nil {
		return nil, ErrNotReady
	}
	return s.svc, nil
}

// EN: bind stores the service.
// RU: bind сохраняет сервис.
func (s *Source) bind(svc *Service) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.svc = svc
}

// EN: ServiceParams are the fx inputs of NewServiceFromParams.
// RU: ServiceParams - входные данные fx для NewServiceFromParams.
type ServiceParams struct {
	fx.In

	Router  *router.Router
	Fetcher *fetch.Fetcher
	Log     *fetch.Log
	Audit   *audit.Logger
	Source  *Source

	FetchGuard FetchGuard `optional:"true"`

	// EN: Session is the session id of the application graph; a generated one is used when it is absent.
	// RU: Session - идентификатор сессии графа приложения; при отсутствии используется сгенерированный.
	Session SessionID `optional:"true"`
}

// EN: NewServiceFromParams builds the service from the fx inputs and binds it to the source.
// RU: NewServiceFromParams строит сервис из входных данных fx и привязывает его к источнику.
func NewServiceFromParams(p ServiceParams) *Service {
	var opts []Option
	if p.FetchGuard != nil {
		opts = append(opts, WithFetchGuard(p.FetchGuard))
	}
	if p.Session != "" {
		opts = append(opts, WithSessionID(string(p.Session)))
	}
	svc := NewService(p.Router, p.Fetcher, p.Log, p.Audit, opts...)
	p.Source.bind(svc)
	return svc
}

// EN: Search routes a search of the given class and writes one audit event.
// RU: Search маршрутизирует поиск заданного класса и пишет одно событие аудита.
func (s *Service) Search(ctx context.Context, class provider.Class, in SearchInput) (SearchOutput, error) {
	tool := "research_" + string(class) + "_search"
	out, err := s.search(ctx, class, in)
	hash := audit.HashArgs([]byte(fmt.Sprintf("%s\x00%q\x00%d\x00%q\x00%q", tool, in.Query, in.Limit, in.Library, in.Version)))
	if err = s.finish(ctx, tool, hash, err); err != nil {
		return SearchOutput{}, err
	}
	return out, nil
}

// EN: search routes the query and converts the routing result into the tool output.
// RU: search маршрутизирует запрос и преобразует результат маршрутизации в вывод инструмента.
func (s *Service) search(ctx context.Context, class provider.Class, in SearchInput) (SearchOutput, error) {
	res, err := s.router.Route(ctx, provider.Query{Class: class, Text: in.Query, Limit: in.Limit, Library: in.Library, Version: in.Version})
	if errors.Is(err, router.ErrAllFailed) || errors.Is(err, router.ErrNoProvider) {
		return SearchOutput{}, mcp.NewToolError(err.Error())
	}
	if err != nil {
		return SearchOutput{}, fmt.Errorf("route %s search: %w", class, err)
	}
	if cerr := ctx.Err(); cerr != nil {
		return SearchOutput{}, fmt.Errorf("route %s search: %w", class, cerr)
	}
	out := SearchOutput{
		Items:         make([]Item, 0, len(res.Items)),
		ServedBy:      res.ServedBy,
		Failures:      make([]Failure, 0, len(res.Failures)),
		EstimatedCost: Cost{Amount: res.Cost.Amount, Currency: res.Cost.Currency},
		Notes:         res.Notes,
	}
	for _, item := range res.Items {
		out.Items = append(out.Items, Item{URL: item.URL, Title: item.Title, Snippet: item.Snippet, Provider: item.Provider, RetrievedAt: item.RetrievedAt})
	}
	for _, f := range res.Failures {
		out.Failures = append(out.Failures, Failure{Provider: f.Provider, Reason: f.Reason})
	}
	return out, nil
}

// EN: Fetch downloads a page, records it in the session fetch log and writes one audit event.
// RU: Fetch загружает страницу, записывает ее в журнал загрузок сессии и пишет одно событие аудита.
func (s *Service) Fetch(ctx context.Context, in FetchInput) (FetchOutput, error) {
	const tool = "research_fetch"
	session := in.SessionID
	if session == "" {
		session = s.sessionID
	}
	var out FetchOutput
	err := s.checkFetch(ctx, in.URL)
	if err == nil {
		out, err = s.fetch(ctx, in.URL, session)
	}
	hash := audit.HashArgs([]byte(fmt.Sprintf("%s\x00%q\x00%q", tool, in.URL, in.SessionID)))
	if err = s.finish(ctx, tool, hash, err); err != nil {
		return FetchOutput{}, err
	}
	return out, nil
}

// EN: checkFetch asks the fetch guard, when set, about the URL. A rejection that names its reason is a client-facing
// EN: error; any other guard error stays internal.
// RU: checkFetch спрашивает охранника загрузки, если он задан, про URL. Отклонение с названной причиной - ошибка для
// RU: клиента; прочие ошибки охранника остаются внутренними.
func (s *Service) checkFetch(ctx context.Context, rawURL string) error {
	if s.fetchGuard == nil {
		return nil
	}
	err := s.fetchGuard.CheckFetch(ctx, rawURL)
	if err == nil {
		return nil
	}
	var reasoned interface{ FailureReason() string }
	if errors.As(err, &reasoned) && reasoned.FailureReason() != "" {
		return mcp.NewToolError("fetch rejected: " + reasoned.FailureReason())
	}
	return fmt.Errorf("check fetch url: %w", err)
}

// EN: fetch downloads the page and stores a completely read body in the fetch log even when the request ended meanwhile.
// RU: fetch загружает страницу и сохраняет полностью прочитанное тело в журнале загрузок, даже если запрос тем временем завершился.
func (s *Service) fetch(ctx context.Context, rawURL, session string) (FetchOutput, error) {
	page, err := s.fetcher.Fetch(ctx, rawURL)
	if page.Complete {
		if page.FetchedAt.IsZero() {
			page.FetchedAt = s.now()
		}
		if rerr := s.recordPage(ctx, session, page); rerr != nil {
			return FetchOutput{}, rerr
		}
	}
	if err != nil {
		return FetchOutput{}, fetchError(err)
	}
	if cerr := ctx.Err(); cerr != nil {
		return FetchOutput{}, fmt.Errorf("fetch page: %w", cerr)
	}
	return FetchOutput{
		URL:         page.URL,
		FinalURL:    page.FinalURL,
		Title:       page.Title,
		Text:        page.Text,
		ContentHash: page.ContentHash,
		ContentType: page.ContentType,
		Status:      page.Status,
		Truncated:   page.Truncated,
		SessionID:   session,
		FetchedAt:   page.FetchedAt,
	}, nil
}

// EN: recordPage writes the fetched page to the fetch log on a context detached from the request.
// RU: recordPage записывает загруженную страницу в журнал загрузок в контексте, отсоединенном от запроса.
func (s *Service) recordPage(ctx context.Context, session string, page fetch.Page) error {
	persist, cancel := s.persistContext(ctx)
	defer cancel()
	err := s.log.Record(persist, fetch.Entry{
		SessionID:   session,
		URL:         page.URL,
		FinalURL:    page.FinalURL,
		ContentHash: page.ContentHash,
		Status:      page.Status,
		FetchedAt:   page.FetchedAt,
		Text:        page.Text,
		Truncated:   page.Truncated,
	})
	if err != nil {
		return fmt.Errorf("record fetched page: %w", err)
	}
	return nil
}

// EN: fetchError turns a fetch rejection into a client-facing error naming the reason code; other errors stay internal.
// RU: fetchError превращает отклонение загрузки в ошибку для клиента с кодом причины; прочие ошибки остаются внутренними.
func fetchError(err error) error {
	switch {
	case errors.Is(err, fetch.ErrScheme):
		return mcp.NewToolError("fetch rejected: scheme")
	case errors.Is(err, fetch.ErrPrivateAddress):
		return mcp.NewToolError("fetch rejected: private-address")
	case errors.Is(err, fetch.ErrTooManyRedirects):
		return mcp.NewToolError("fetch rejected: redirects")
	case errors.Is(err, fetch.ErrHTTPStatus):
		return mcp.NewToolError("fetch rejected: http-status")
	default:
		return fmt.Errorf("fetch page: %w", err)
	}
}

// EN: finish writes the audit event of a call and merges an audit failure with the call error. A client-facing error is
// EN: dropped when the audit write fails too, so that the failure is reported (and logged) as an internal one.
// RU: finish пишет событие аудита вызова и объединяет сбой аудита с ошибкой вызова. Ошибка для клиента отбрасывается,
// RU: если запись аудита тоже не удалась, чтобы сбой сообщался (и журналировался) как внутренний.
func (s *Service) finish(ctx context.Context, tool, argsHash string, callErr error) error {
	status := statusOK
	switch {
	case ctx.Err() != nil:
		status = statusCancelled
	case callErr != nil:
		status = statusError
	}
	persist, cancel := s.persistContext(ctx)
	defer cancel()
	auditErr := s.audit.Write(persist, audit.Event{Tool: tool, ArgsHash: argsHash, Status: status})
	if auditErr == nil {
		return callErr
	}
	var clientFacing *mcp.ToolError
	if errors.As(callErr, &clientFacing) {
		callErr = nil
	}
	return errors.Join(fmt.Errorf("write audit event of %s: %w", tool, auditErr), callErr)
}

// EN: persistContext returns a context bounded by the persist timeout that is not cancelled with the request.
// RU: persistContext возвращает контекст с ограничением по времени записи, который не отменяется вместе с запросом.
func (s *Service) persistContext(ctx context.Context) (context.Context, context.CancelFunc) {
	return context.WithTimeout(context.WithoutCancel(ctx), s.persistTimeout)
}
