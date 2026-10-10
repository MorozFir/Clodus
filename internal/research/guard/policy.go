package guard

import (
	"context"
	"net/netip"

	"github.com/MorozFir/clodus/internal/research/provider"
)

// EN: EndpointSource reports the base URL of a self-hosted provider.
// RU: EndpointSource сообщает базовый URL самостоятельно размещенного провайдера.
type EndpointSource interface {
	BaseURL(providerID string) (string, bool)
}

// EN: Resolver resolves a host name to addresses; *net.Resolver satisfies it.
// RU: Resolver разрешает имя узла в адреса; ему удовлетворяет *net.Resolver.
type Resolver interface {
	LookupNetIP(ctx context.Context, network, host string) ([]netip.Addr, error)
}

// EN: Policy decides whether a provider may be called: local-only mode, then the allow-list.
// RU: Policy решает, можно ли вызывать провайдера: режим local-only, затем список разрешенных.
type Policy struct{}

// EN: PolicyOption changes how a Policy is built.
// RU: PolicyOption изменяет способ построения Policy.
type PolicyOption func(*Policy)

// EN: WithResolver replaces the resolver used for host names of base URLs (default net.DefaultResolver).
// RU: WithResolver заменяет резолвер имен узлов базовых URL (по умолчанию net.DefaultResolver).
func WithResolver(_ Resolver) PolicyOption { return func(*Policy) {} }

// EN: NewPolicy builds a Policy over the settings and the endpoints of the providers.
// RU: NewPolicy строит Policy по настройкам и адресам провайдеров.
func NewPolicy(_ Settings, _ EndpointSource, _ ...PolicyOption) *Policy { return &Policy{} }

// EN: Allow returns a *Violation when the provider is rejected by local-only mode or by the allow-list.
// RU: Allow возвращает *Violation, когда провайдер отклонен режимом local-only или списком разрешенных.
func (p *Policy) Allow(_ context.Context, _ provider.Descriptor) error { return ErrNotImplemented }

// EN: IsLocal reports whether the provider runs on the machine or in the closed network.
// RU: IsLocal сообщает, работает ли провайдер на машине или в закрытой сети.
func (p *Policy) IsLocal(_ context.Context, _ provider.Descriptor) bool { return false }

// EN: noEndpoints knows no provider.
// RU: noEndpoints не знает ни одного провайдера.
type noEndpoints struct{}

// EN: BaseURL implements EndpointSource.
// RU: BaseURL реализует EndpointSource.
func (noEndpoints) BaseURL(string) (string, bool) { return "", false }

// EN: NewRegistryEndpoints asks the enabled providers of the registry for the optional method `BaseURL() string`.
// RU: NewRegistryEndpoints запрашивает у включенных провайдеров реестра необязательный метод `BaseURL() string`.
func NewRegistryEndpoints(_ *provider.Registry) EndpointSource { return noEndpoints{} }
