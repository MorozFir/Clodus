// EN: Package secrets resolves credentials from environment variables and the OS keychain.
// RU: Пакет secrets получает секреты из переменных окружения и системного хранилища ключей.
package secrets

import (
	"context"
	"errors"

	"go.uber.org/fx"
)

// EN: Sentinel errors of the package.
// RU: Сентинельные ошибки пакета.
var (
	ErrNotImplemented      = errors.New("not implemented")
	ErrNotFound            = errors.New("credential not found")
	ErrKeychainUnavailable = errors.New("keychain unavailable")
)

// EN: Keychain statuses reported by Check.
// RU: Статусы хранилища ключей, которые сообщает Check.
const (
	StatusKeychainAvailable   = "keychain-available"
	StatusKeychainUnavailable = "keychain-unavailable"
)

// EN: Module is the fx module of the secrets package.
// RU: Module - fx-модуль пакета secrets.
var Module = fx.Module("secrets")

// EN: Keyring reads one secret from the OS keychain.
// RU: Keyring читает один секрет из системного хранилища ключей.
type Keyring interface {
	Get(service, account string) (string, error)
}

// EN: Report is the result of Check.
// RU: Report - результат Check.
type Report struct {
	Keychain string `json:"keychain"`
}

// EN: Resolver finds a credential value by its reference name.
// RU: Resolver находит значение секрета по имени ссылки.
type Resolver struct{}

// EN: New builds a Resolver over an environment lookup and a keyring.
// RU: New строит Resolver поверх поиска в окружении и хранилища ключей.
func New(lookupEnv func(string) (string, bool), kr Keyring) *Resolver {
	_, _ = lookupEnv, kr
	return &Resolver{}
}

// EN: Resolve returns the value of CLODUS_<NAME> or, when unset, the keychain entry of service clodus.
// RU: Resolve возвращает значение CLODUS_<NAME> или, если оно не задано, запись хранилища ключей сервиса clodus.
func (r *Resolver) Resolve(ctx context.Context, name string) (string, error) {
	_, _ = ctx, name
	return "", ErrNotImplemented
}

// EN: Check reports whether the keychain can be used.
// RU: Check сообщает, можно ли использовать хранилище ключей.
func (r *Resolver) Check() Report { return Report{} }
