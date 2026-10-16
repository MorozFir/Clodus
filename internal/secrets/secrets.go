// EN: Package secrets resolves credentials from environment variables and the OS keychain.
// RU: Пакет secrets получает секреты из переменных окружения и системного хранилища ключей.
package secrets

import (
	"context"
	"errors"
	"fmt"
	"os"
	"strings"
	"time"

	"github.com/zalando/go-keyring"
	"go.uber.org/fx"
)

// EN: Sentinel errors of the package.
// RU: Сентинельные ошибки пакета.
var (
	ErrNotFound            = errors.New("credential not found")
	ErrKeychainUnavailable = errors.New("keychain unavailable")
	ErrEmptyName           = errors.New("credential name is empty")
)

// EN: Keychain statuses reported by Check.
// RU: Статусы хранилища ключей, которые сообщает Check.
const (
	StatusKeychainAvailable   = "keychain-available"
	StatusKeychainUnavailable = "keychain-unavailable"
)

const (
	// EN: keychainService is the service name of every keychain entry owned by clodus.
	// RU: keychainService - имя сервиса для всех записей хранилища ключей, принадлежащих clodus.
	keychainService = "clodus"
	// EN: envPrefix is the prefix of the environment variables that hold credentials.
	// RU: envPrefix - префикс переменных окружения, в которых хранятся секреты.
	envPrefix = "CLODUS_"
	// EN: probeAccount is the account looked up by Check to learn whether the keychain answers.
	// RU: probeAccount - запись, которую запрашивает Check, чтобы узнать, отвечает ли хранилище ключей.
	probeAccount = "keychain-probe"
	// EN: checkTimeout bounds the keychain probe of Check.
	// RU: checkTimeout ограничивает обращение Check к хранилищу ключей.
	checkTimeout = 2 * time.Second
)

// EN: Module is the fx module of the secrets package.
// RU: Module - fx-модуль пакета secrets.
var Module = fx.Module("secrets", fx.Provide(NewDefault))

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
type Resolver struct {
	lookupEnv func(string) (string, bool)
	keyring   Keyring
}

// EN: New builds a Resolver over an environment lookup and a keyring; a nil keyring means no keychain.
// RU: New строит Resolver поверх поиска в окружении и хранилища ключей; nil вместо хранилища означает его отсутствие.
func New(lookupEnv func(string) (string, bool), kr Keyring) *Resolver {
	if lookupEnv == nil {
		lookupEnv = func(string) (string, bool) { return "", false }
	}
	return &Resolver{lookupEnv: lookupEnv, keyring: kr}
}

// EN: NewDefault builds a Resolver over the process environment and the OS keychain.
// RU: NewDefault строит Resolver поверх окружения процесса и системного хранилища ключей.
func NewDefault() *Resolver {
	return New(os.LookupEnv, systemKeyring{})
}

// EN: EnvName returns the environment variable that holds the credential with the given reference name.
// RU: EnvName возвращает переменную окружения, в которой хранится секрет с заданным именем ссылки.
func EnvName(name string) string {
	return envPrefix + strings.ToUpper(strings.ReplaceAll(name, "-", "_"))
}

// EN: Resolve returns the value of CLODUS_<NAME> or, when unset, the keychain entry of service clodus.
// RU: Resolve возвращает значение CLODUS_<NAME> или, если оно не задано, запись хранилища ключей сервиса clodus.
func (r *Resolver) Resolve(ctx context.Context, name string) (string, error) {
	if name == "" {
		return "", fmt.Errorf("resolve credential: %w", ErrEmptyName)
	}
	if err := ctx.Err(); err != nil {
		return "", fmt.Errorf("resolve credential %s: %w", name, err)
	}
	if value, ok := r.lookupEnv(EnvName(name)); ok && value != "" {
		return value, nil
	}
	if r.keyring == nil {
		return "", fmt.Errorf("resolve credential %s: %w", name, ErrNotFound)
	}
	value, err := r.getBounded(ctx, name)
	switch {
	case ctx.Err() != nil && errors.Is(err, ctx.Err()):
		return "", fmt.Errorf("read keychain entry %s: %w", name, err)
	case err == nil:
		return value, nil
	case errors.Is(err, ErrNotFound), errors.Is(err, ErrKeychainUnavailable):
		return "", fmt.Errorf("resolve credential %s: %w", name, ErrNotFound)
	default:
		return "", fmt.Errorf("read keychain entry %s: %w", name, err)
	}
}

// EN: getBounded runs the keychain lookup so that it returns once ctx ends, even if the keychain keeps blocking.
// RU: getBounded выполняет поиск в хранилище ключей так, чтобы вернуться по завершении ctx, даже если хранилище продолжает блокироваться.
func (r *Resolver) getBounded(ctx context.Context, name string) (string, error) {
	type result struct {
		value string
		err   error
	}
	done := make(chan result, 1)
	go func() {
		value, err := r.keyring.Get(keychainService, name)
		done <- result{value, err}
	}()
	select {
	case res := <-done:
		return res.value, res.err
	case <-ctx.Done():
		return "", ctx.Err() //nolint:wrapcheck // the caller wraps the context error with the entry name.
	}
}

// EN: Check reports whether the keychain can be used; it probes the keychain once and waits for it at most checkTimeout.
// RU: Check сообщает, можно ли использовать хранилище ключей; он обращается к хранилищу один раз и ждет не дольше checkTimeout.
func (r *Resolver) Check() Report {
	if r.keyring == nil {
		return Report{Keychain: StatusKeychainUnavailable}
	}
	ctx, cancel := context.WithTimeout(context.Background(), checkTimeout)
	defer cancel()
	if _, err := r.getBounded(ctx, probeAccount); err != nil && (errors.Is(err, ErrKeychainUnavailable) || ctx.Err() != nil) {
		return Report{Keychain: StatusKeychainUnavailable}
	}
	return Report{Keychain: StatusKeychainAvailable}
}

// EN: systemKeyring adapts the OS keychain library to the Keyring interface.
// RU: systemKeyring приводит библиотеку системного хранилища ключей к интерфейсу Keyring.
type systemKeyring struct{}

// EN: Get reads the entry; a missing entry maps to ErrNotFound and every other failure to ErrKeychainUnavailable.
// RU: Get читает запись; отсутствие записи отображается в ErrNotFound, любой другой сбой - в ErrKeychainUnavailable.
func (systemKeyring) Get(service, account string) (string, error) {
	value, err := keyring.Get(service, account)
	if err == nil {
		return value, nil
	}
	if errors.Is(err, keyring.ErrNotFound) {
		return "", ErrNotFound
	}
	return "", fmt.Errorf("%w: %w", ErrKeychainUnavailable, err)
}
