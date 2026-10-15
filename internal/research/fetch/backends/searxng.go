package backends

import (
	"context"

	"github.com/MorozFir/clodus/internal/research/provider"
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

// EN: SearXNGOption configures a SearXNG provider.
// RU: SearXNGOption настраивает провайдера SearXNG.
type SearXNGOption func(*SearXNG)

// EN: SearXNG is the provider over a self-hosted SearXNG instance.
// RU: SearXNG - провайдер над собственным экземпляром SearXNG.
type SearXNG struct {
	settings SearXNGSettings
}

// EN: NewSearXNG builds the provider; the base URL must be a loopback or private address unless AllowPublic is set.
// RU: NewSearXNG строит провайдера; базовый URL должен быть loopback или частным адресом, если не задан AllowPublic.
func NewSearXNG(_ SearXNGSettings, _ ...SearXNGOption) (*SearXNG, error) {
	return nil, ErrNotImplemented
}

// EN: Descriptor returns the static description of the provider.
// RU: Descriptor возвращает статическое описание провайдера.
func (*SearXNG) Descriptor() provider.Descriptor { return provider.Descriptor{} }

// EN: Search queries SearXNG and maps the results to items.
// RU: Search опрашивает SearXNG и преобразует результаты в элементы.
func (*SearXNG) Search(_ context.Context, _ provider.Query) (provider.Response, error) {
	return provider.Response{}, ErrNotImplemented
}

// EN: Check probes the instance and reports whether JSON output is available.
// RU: Check проверяет экземпляр и сообщает, доступен ли вывод JSON.
func (*SearXNG) Check(_ context.Context) Health {
	return Health{Status: StatusError, Message: ErrNotImplemented.Error()}
}
