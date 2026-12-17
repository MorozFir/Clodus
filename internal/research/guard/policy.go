package guard

import (
	"context"
	"net"
	"net/netip"
	"net/url"
	"slices"
	"time"

	"github.com/MorozFir/clodus/internal/research/provider"
)

// EN: resolveTimeout bounds one host name lookup of a base URL.
// RU: resolveTimeout ограничивает одно разрешение имени узла базового URL.
const resolveTimeout = 3 * time.Second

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
type Policy struct {
	settings  Settings
	endpoints EndpointSource
	resolver  Resolver
}

// EN: PolicyOption changes how a Policy is built.
// RU: PolicyOption изменяет способ построения Policy.
type PolicyOption func(*Policy)

// EN: WithResolver replaces the resolver used for host names of base URLs (default net.DefaultResolver).
// RU: WithResolver заменяет резолвер имен узлов базовых URL (по умолчанию net.DefaultResolver).
func WithResolver(r Resolver) PolicyOption {
	return func(p *Policy) {
		if r != nil {
			p.resolver = r
		}
	}
}

// EN: NewPolicy builds a Policy over the settings and the endpoints of the providers.
// RU: NewPolicy строит Policy по настройкам и адресам провайдеров.
func NewPolicy(s Settings, e EndpointSource, opts ...PolicyOption) *Policy {
	if e == nil {
		e = noEndpoints{}
	}
	p := &Policy{settings: s, endpoints: e, resolver: net.DefaultResolver}
	for _, opt := range opts {
		opt(p)
	}
	return p
}

// EN: LocalOnly reports whether local-only mode is on.
// RU: LocalOnly сообщает, включен ли режим local-only.
func (p *Policy) LocalOnly() bool { return p.settings.LocalOnly }

// EN: Allow returns a *Violation when the provider is rejected by local-only mode or by the allow-list.
// RU: Allow возвращает *Violation, когда провайдер отклонен режимом local-only или списком разрешенных.
func (p *Policy) Allow(ctx context.Context, desc provider.Descriptor) error {
	if p.settings.LocalOnly && !p.IsLocal(ctx, desc) {
		return &Violation{Reason: ReasonLocalOnly}
	}
	if len(p.settings.ProviderAllowlist) > 0 && !slices.Contains(p.settings.ProviderAllowlist, desc.ID) {
		return &Violation{Reason: ReasonNotAllowed}
	}
	return nil
}

// EN: IsLocal reports whether the provider runs on the machine or in the closed network. An explicit local_providers
// EN: list (also an empty one) decides alone; otherwise the base URL of the adapter decides.
// RU: IsLocal сообщает, работает ли провайдер на машине или в закрытой сети. Явный список local_providers (в том числе
// RU: пустой) решает сам; иначе решает базовый URL адаптера.
func (p *Policy) IsLocal(ctx context.Context, desc provider.Descriptor) bool {
	if p.settings.LocalProviders != nil {
		return slices.Contains(p.settings.LocalProviders, desc.ID)
	}
	raw, ok := p.endpoints.BaseURL(desc.ID)
	if !ok || raw == "" {
		return false
	}
	u, err := url.Parse(raw)
	if err != nil || u.Hostname() == "" {
		return false
	}
	return p.hostIsLocal(ctx, u.Hostname())
}

// EN: hostIsLocal classifies a literal address directly and resolves a name; any non-local address, an empty answer or a
// EN: failed lookup means "not local".
// RU: hostIsLocal классифицирует литеральный адрес напрямую и разрешает имя; любой нелокальный адрес, пустой ответ или
// RU: сбой разрешения означают "не локальный".
func (p *Policy) hostIsLocal(ctx context.Context, host string) bool {
	if addr, err := netip.ParseAddr(host); err == nil {
		return isLocalAddr(addr)
	}
	lookupCtx, cancel := context.WithTimeout(ctx, resolveTimeout)
	defer cancel()
	addrs, err := p.resolver.LookupNetIP(lookupCtx, "ip", host)
	if err != nil || len(addrs) == 0 {
		return false
	}
	for _, addr := range addrs {
		if !isLocalAddr(addr) {
			return false
		}
	}
	return true
}

// EN: isLocalAddr reports whether the address is loopback, private-network (unique-local included) or link-local.
// RU: isLocalAddr сообщает, является ли адрес loopback, частным (включая unique-local) или link-local.
func isLocalAddr(addr netip.Addr) bool {
	addr = addr.Unmap()
	return addr.IsLoopback() || addr.IsPrivate() || addr.IsLinkLocalUnicast()
}

// EN: noEndpoints knows no provider.
// RU: noEndpoints не знает ни одного провайдера.
type noEndpoints struct{}

// EN: BaseURL implements EndpointSource.
// RU: BaseURL реализует EndpointSource.
func (noEndpoints) BaseURL(string) (string, bool) { return "", false }

// EN: baseURLer is the optional method of adapters that talk to a configured service.
// RU: baseURLer - необязательный метод адаптеров, работающих с настроенным сервисом.
type baseURLer interface{ BaseURL() string }

// EN: registryEndpoints asks the enabled providers of a registry for their base URL.
// RU: registryEndpoints запрашивает у включенных провайдеров реестра их базовый URL.
type registryEndpoints struct {
	providers map[string]provider.Provider
}

// EN: BaseURL implements EndpointSource.
// RU: BaseURL реализует EndpointSource.
func (r registryEndpoints) BaseURL(id string) (string, bool) {
	p, ok := r.providers[id]
	if !ok {
		return "", false
	}
	b, ok := p.(baseURLer)
	if !ok {
		return "", false
	}
	raw := b.BaseURL()
	return raw, raw != ""
}

// EN: NewRegistryEndpoints asks the enabled providers of the registry for the optional method `BaseURL() string`.
// RU: NewRegistryEndpoints запрашивает у включенных провайдеров реестра необязательный метод `BaseURL() string`.
func NewRegistryEndpoints(reg *provider.Registry) EndpointSource {
	if reg == nil {
		return noEndpoints{}
	}
	providers := map[string]provider.Provider{}
	for _, class := range []provider.Class{provider.ClassWeb, provider.ClassDocs, provider.ClassCode, provider.ClassPaper} {
		for _, p := range reg.Enabled(class) {
			providers[p.Descriptor().ID] = p
		}
	}
	return registryEndpoints{providers: providers}
}
