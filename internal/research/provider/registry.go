package provider

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"sort"
	"time"

	"go.uber.org/fx"

	rconfig "github.com/MorozFir/clodus/internal/research/config"
	"github.com/MorozFir/clodus/internal/secrets"
)

// EN: resolveTimeout bounds credential resolution when the registry is built by fx, because a keychain can block.
// RU: resolveTimeout ограничивает получение секретов при сборке реестра через fx, так как хранилище ключей может зависнуть.
const resolveTimeout = 10 * time.Second

// EN: ErrDuplicateID reports two providers registered under one id.
// RU: ErrDuplicateID сообщает о двух провайдерах, зарегистрированных под одним id.
var ErrDuplicateID = errors.New("duplicate provider id")

// EN: Reasons for which a provider is disabled.
// RU: Причины, по которым провайдер отключен.
const (
	ReasonNoCredential = "no-credential" //nolint:gosec // G101: a reason code, not a credential.
	ReasonNotSelected  = "not-selected"
	// EN: ReasonCredentialError marks a keyed provider whose credential lookup failed for a reason other than a missing secret.
	// RU: ReasonCredentialError помечает провайдера с ключом, у которого получение секрета завершилось не отсутствием секрета.
	ReasonCredentialError = "credential-error" //nolint:gosec // G101: a reason code, not a credential.
)

// EN: RegistryOption changes how a registry is built.
// RU: RegistryOption изменяет способ построения реестра.
type RegistryOption func(*Registry)

// EN: WithLogger sets the logger that receives the warnings of the registry; a nil logger is ignored.
// RU: WithLogger задает журнал, в который реестр пишет предупреждения; nil-журнал игнорируется.
func WithLogger(l *slog.Logger) RegistryOption {
	return func(r *Registry) {
		if l != nil {
			r.logger = l
		}
	}
}

// EN: ProvidersGroup is the fx value-group name that collects Provider values.
// RU: ProvidersGroup - имя группы значений fx, которая собирает значения Provider.
const ProvidersGroup = "clodus.research.providers"

// EN: CredentialResolver resolves a credential by its reference name; *secrets.Resolver satisfies it.
// RU: CredentialResolver получает секрет по имени ссылки; ему удовлетворяет *secrets.Resolver.
type CredentialResolver interface {
	Resolve(ctx context.Context, name string) (string, error)
}

// EN: Entry is one registry row: the descriptor, whether the provider is enabled and the reason when it is not.
// RU: Entry - одна строка реестра: описание, признак включения и причина отключения.
type Entry struct {
	Descriptor Descriptor
	Enabled    bool
	Reason     string
}

// EN: RegistryParams are the inputs of NewRegistry.
// RU: RegistryParams - входные данные NewRegistry.
type RegistryParams struct {
	fx.In

	Providers []Provider `group:"clodus.research.providers"`
	Settings  rconfig.Settings
	Resolver  CredentialResolver
	Logger    *slog.Logger `optional:"true"`
}

// EN: Registry holds the registered providers and the enabled set.
// RU: Registry хранит зарегистрированных провайдеров и набор включенных.
type Registry struct {
	entries   []Entry
	providers map[string]Provider
	enabled   map[string]bool
	settings  rconfig.Settings
	logger    *slog.Logger
}

// EN: AsProvider registers a constructor returning a provider into ProvidersGroup.
// RU: AsProvider регистрирует конструктор, возвращающий провайдера, в ProvidersGroup.
func AsProvider(ctor any) fx.Option {
	return fx.Provide(fx.Annotate(ctor, fx.As(new(Provider)), fx.ResultTags(`group:"`+ProvidersGroup+`"`)))
}

// EN: NewRegistry builds the registry from the fx inputs with a bounded background context.
// RU: NewRegistry строит реестр из входных данных fx с ограниченным фоновым контекстом.
func NewRegistry(p RegistryParams) (*Registry, error) {
	ctx, cancel := context.WithTimeout(context.Background(), resolveTimeout)
	defer cancel()
	return NewStaticRegistry(ctx, p.Providers, p.Settings, p.Resolver, WithLogger(p.Logger))
}

// EN: NewStaticRegistry builds the registry from a fixed list of providers: a provider outside research.providers is
// EN: disabled as not-selected, a keyed provider whose credential does not resolve is disabled as no-credential.
// RU: NewStaticRegistry строит реестр из фиксированного списка провайдеров: провайдер вне research.providers отключается
// RU: как not-selected, провайдер с ключом, секрет которого не найден, отключается как no-credential.
// EN: Any other credential error disables the provider as credential-error and is logged as a warning; an order key that
// EN: is not a source class is an error.
// RU: Любая другая ошибка секрета отключает провайдера как credential-error и пишется предупреждением; ключ order,
// RU: не являющийся классом источников, является ошибкой.
func NewStaticRegistry(ctx context.Context, providers []Provider, settings rconfig.Settings, r CredentialResolver, opts ...RegistryOption) (*Registry, error) {
	for key := range settings.Order {
		if !Class(key).Valid() {
			return nil, fmt.Errorf("research.order: unknown source class %q", key)
		}
	}
	selected := make(map[string]bool, len(settings.Providers))
	for _, id := range settings.Providers {
		selected[id] = true
	}
	reg := &Registry{
		providers: make(map[string]Provider, len(providers)),
		enabled:   make(map[string]bool, len(providers)),
		settings:  settings,
		logger:    slog.New(slog.DiscardHandler),
	}
	for _, opt := range opts {
		opt(reg)
	}
	for _, p := range providers {
		desc := p.Descriptor()
		if _, dup := reg.providers[desc.ID]; dup {
			return nil, fmt.Errorf("register provider %s: %w", desc.ID, ErrDuplicateID)
		}
		entry := Entry{Descriptor: desc}
		switch {
		case !selected[desc.ID]:
			entry.Reason = ReasonNotSelected
		case desc.RequiresCredential:
			ok, err := credentialResolves(ctx, r, desc)
			switch {
			case err != nil:
				entry.Reason = ReasonCredentialError
				reg.logger.WarnContext(ctx, "provider disabled: credential lookup failed", "provider", desc.ID, "error", err)
			case !ok:
				entry.Reason = ReasonNoCredential
			default:
				entry.Enabled = true
			}
		default:
			entry.Enabled = true
		}
		reg.providers[desc.ID] = p
		reg.enabled[desc.ID] = entry.Enabled
		reg.entries = append(reg.entries, entry)
	}
	sort.Slice(reg.entries, func(i, j int) bool { return reg.entries[i].Descriptor.ID < reg.entries[j].Descriptor.ID })
	return reg, nil
}

// EN: credentialResolves reports whether the credential of the provider resolves; a missing credential is not an error.
// RU: credentialResolves сообщает, находится ли секрет провайдера; отсутствие секрета не является ошибкой.
func credentialResolves(ctx context.Context, r CredentialResolver, desc Descriptor) (bool, error) {
	if _, err := r.Resolve(ctx, desc.Credential); err != nil {
		if errors.Is(err, secrets.ErrNotFound) {
			return false, nil
		}
		return false, fmt.Errorf("credential of provider %s: %w", desc.ID, err)
	}
	return true, nil
}

// EN: List returns every registered provider sorted by id.
// RU: List возвращает всех зарегистрированных провайдеров, отсортированных по id.
func (r *Registry) List() []Entry {
	return append([]Entry(nil), r.entries...)
}

// EN: Enabled returns the enabled providers that support the class, in routing order: research.order for the class when
// EN: present, otherwise the order of research.providers.
// RU: Enabled возвращает включенных провайдеров, поддерживающих класс, в порядке маршрутизации: research.order для класса,
// RU: если он задан, иначе порядок research.providers.
func (r *Registry) Enabled(class Class) []Provider {
	if !class.Valid() {
		return nil
	}
	ids, ok := r.settings.Order[string(class)]
	if !ok {
		ids = r.settings.Providers
	}
	out := make([]Provider, 0, len(ids))
	seen := make(map[string]bool, len(ids))
	for _, id := range ids {
		p, registered := r.providers[id]
		if !registered || !r.enabled[id] || seen[id] || !supports(p.Descriptor(), class) {
			continue
		}
		seen[id] = true
		out = append(out, p)
	}
	return out
}

// EN: supports reports whether the descriptor lists the class.
// RU: supports сообщает, указан ли класс в описании.
func supports(d Descriptor, class Class) bool {
	for _, c := range d.Classes {
		if c == class {
			return true
		}
	}
	return false
}

// EN: Module is the fx module of the registry.
// RU: Module - fx-модуль реестра.
var Module = fx.Module("research-provider", fx.Provide(NewRegistry))
