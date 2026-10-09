package provider

import (
	"context"
	"errors"

	"go.uber.org/fx"

	rconfig "github.com/MorozFir/clodus/internal/research/config"
)

// EN: ErrNotImplemented marks a stub body that the implementation replaces.
// RU: ErrNotImplemented помечает тело-заглушку, которое заменяет реализация.
var ErrNotImplemented = errors.New("not implemented")

// EN: ErrDuplicateID reports two providers registered under one id.
// RU: ErrDuplicateID сообщает о двух провайдерах, зарегистрированных под одним id.
var ErrDuplicateID = errors.New("duplicate provider id")

// EN: Reasons for which a provider is disabled.
// RU: Причины, по которым провайдер отключен.
const (
	ReasonNoCredential = "no-credential" //nolint:gosec // G101: a reason code, not a credential.
	ReasonNotSelected  = "not-selected"
)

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
}

// EN: Registry holds the registered providers and the enabled set.
// RU: Registry хранит зарегистрированных провайдеров и набор включенных.
type Registry struct{}

// EN: AsProvider registers a constructor returning a provider into ProvidersGroup.
// RU: AsProvider регистрирует конструктор, возвращающий провайдера, в ProvidersGroup.
func AsProvider(_ any) fx.Option { return fx.Options() }

// EN: NewRegistry builds the registry from the fx inputs.
// RU: NewRegistry строит реестр из входных данных fx.
func NewRegistry(_ RegistryParams) (*Registry, error) {
	return nil, ErrNotImplemented
}

// EN: NewStaticRegistry builds the registry from a fixed list of providers.
// RU: NewStaticRegistry строит реестр из фиксированного списка провайдеров.
func NewStaticRegistry(_ context.Context, _ []Provider, _ rconfig.Settings, _ CredentialResolver) (*Registry, error) {
	return nil, ErrNotImplemented
}

// EN: List returns every registered provider sorted by id.
// RU: List возвращает всех зарегистрированных провайдеров, отсортированных по id.
func (r *Registry) List() []Entry { return nil }

// EN: Enabled returns the enabled providers that support the class, in routing order.
// RU: Enabled возвращает включенных провайдеров, поддерживающих класс, в порядке маршрутизации.
func (r *Registry) Enabled(_ Class) []Provider { return nil }

// EN: Module is the fx module of the registry; the implementation registers NewRegistry here.
// RU: Module - fx-модуль реестра; реализация регистрирует здесь NewRegistry.
var Module = fx.Module("research-provider")
