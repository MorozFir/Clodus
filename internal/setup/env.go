// EN: Package setup implements `clodus setup`: choice of self-hosted services and free providers, credentials, registration
// EN: in the clients and the check of the result.
// RU: Пакет setup реализует `clodus setup`: выбор self-hosted сервисов и бесплатных провайдеров, секреты, регистрацию
// RU: в клиентах и проверку результата.
package setup

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"time"

	"github.com/zalando/go-keyring"
	"golang.org/x/term"

	rconfig "github.com/MorozFir/clodus/internal/research/config"
	"github.com/MorozFir/clodus/internal/research/fetch/backends"
	"github.com/MorozFir/clodus/internal/secrets"
)

// EN: ErrNotImplemented marks a stub body that the implementation replaces.
// RU: ErrNotImplemented помечает тело-заглушку, которое заменяется реализацией.
var ErrNotImplemented = errors.New("not implemented")

// EN: Runner runs an external program with an argument list (no shell) in a directory and returns its standard output.
// RU: Runner запускает внешнюю программу со списком аргументов (без shell) в каталоге и возвращает ее стандартный вывод.
type Runner interface {
	Run(ctx context.Context, dir, name string, args ...string) ([]byte, error)
}

// EN: KeyStore stores credentials in the OS keychain.
// RU: KeyStore хранит секреты в системном хранилище ключей.
type KeyStore interface {
	Set(service, account, value string) error
	Get(service, account string) (string, error)
	Delete(service, account string) error
}

// EN: Env carries every dependency of setup on the outside world so that tests replace them with fakes.
// EN: Root is the project root (holds .clodus, .mcp.json, .claude, .codex), Source holds agents/ and deploy/,
// EN: CodexConfig is the path of the Codex config.toml (empty means $CODEX_HOME/config.toml or ~/.codex/config.toml).
// RU: Env содержит все внешние зависимости setup, чтобы тесты подменяли их заглушками.
// RU: Root - корень проекта (содержит .clodus, .mcp.json, .claude, .codex), Source содержит agents/ и deploy/,
// RU: CodexConfig - путь config.toml Codex (пусто означает $CODEX_HOME/config.toml или ~/.codex/config.toml).
type Env struct {
	Root        string
	Source      string
	CodexConfig string
	LookPath    func(string) (string, error)
	LookupEnv   func(string) (string, bool)
	Runner      Runner
	Keys        KeyStore
	Probe       func(ctx context.Context, s rconfig.SearXNGSettings) backends.Health
	// EN: ReadSecret reads one line from the input without echo; nil means the plain line reader of In.
	// RU: ReadSecret читает одну строку ввода без эха; nil означает обычное чтение строки из In.
	ReadSecret func() (string, error)
	In         io.Reader
	Out, Err   io.Writer
	Now        func() time.Time
}

// EN: Streams are the standard streams of one run.
// RU: Streams - стандартные потоки одного запуска.
type Streams struct {
	In       io.Reader
	Out, Err io.Writer
}

// EN: DefaultEnv returns the Env over the real program environment: exec, the OS keychain, os.LookupEnv.
// RU: DefaultEnv возвращает Env над реальным окружением программы: exec, системное хранилище ключей, os.LookupEnv.
func DefaultEnv(s Streams) Env {
	env := Env{
		Root:      ".",
		LookPath:  exec.LookPath,
		LookupEnv: os.LookupEnv,
		Runner:    execRunner{},
		Keys:      systemKeys{},
		Probe:     probeSearXNG,
		In:        s.In,
		Out:       s.Out,
		Err:       s.Err,
		Now:       time.Now,
	}
	if f, ok := s.In.(*os.File); ok && term.IsTerminal(int(f.Fd())) {
		fd := int(f.Fd())
		env.ReadSecret = func() (string, error) {
			b, err := term.ReadPassword(fd)
			if err != nil {
				return "", fmt.Errorf("read key without echo: %w", err)
			}
			return string(b), nil
		}
	}
	return env
}

// EN: execRunner runs programs with os/exec: an argument list, no shell, the environment of the process.
// RU: execRunner запускает программы через os/exec: список аргументов, без shell, окружение процесса.
type execRunner struct{}

// EN: Run returns the standard output; when the program fails the returned bytes also hold its standard error.
// RU: Run возвращает стандартный вывод; если программа завершилась с ошибкой, возвращенные байты содержат и стандартный вывод ошибок.
func (execRunner) Run(ctx context.Context, dir, name string, args ...string) ([]byte, error) {
	cmd := exec.CommandContext(ctx, name, args...) //nolint:gosec // G204: the callers pass fixed program names and argument lists.
	cmd.Dir = dir
	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr
	if err := cmd.Run(); err != nil {
		return append(stdout.Bytes(), stderr.Bytes()...), fmt.Errorf("run %s: %w", name, err)
	}
	return stdout.Bytes(), nil
}

// EN: systemKeys adapts the OS keychain library to KeyStore with the error semantics of the secrets package.
// RU: systemKeys приводит библиотеку системного хранилища ключей к KeyStore с семантикой ошибок пакета secrets.
type systemKeys struct{}

// EN: Set stores a secret; a failure maps to secrets.ErrKeychainUnavailable.
// RU: Set сохраняет секрет; сбой отображается в secrets.ErrKeychainUnavailable.
func (systemKeys) Set(service, account, value string) error {
	if err := keyring.Set(service, account, value); err != nil {
		return fmt.Errorf("%w: %w", secrets.ErrKeychainUnavailable, err)
	}
	return nil
}

// EN: Get reads a secret; a missing entry maps to secrets.ErrNotFound and every other failure to secrets.ErrKeychainUnavailable.
// RU: Get читает секрет; отсутствие записи отображается в secrets.ErrNotFound, любой другой сбой - в secrets.ErrKeychainUnavailable.
func (systemKeys) Get(service, account string) (string, error) {
	v, err := keyring.Get(service, account)
	return v, mapKeyringError(err)
}

// EN: Delete removes a secret with the same error mapping as Get.
// RU: Delete удаляет секрет с тем же отображением ошибок, что и Get.
func (systemKeys) Delete(service, account string) error {
	return mapKeyringError(keyring.Delete(service, account))
}

// EN: mapKeyringError maps a library error to the sentinels of the secrets package.
// RU: mapKeyringError отображает ошибку библиотеки в сентинельные ошибки пакета secrets.
func mapKeyringError(err error) error {
	switch {
	case err == nil:
		return nil
	case errors.Is(err, keyring.ErrNotFound):
		return secrets.ErrNotFound
	default:
		return fmt.Errorf("%w: %w", secrets.ErrKeychainUnavailable, err)
	}
}

// EN: probeSearXNG checks an instance with the health check of the SearXNG provider.
// RU: probeSearXNG проверяет экземпляр проверкой здоровья провайдера SearXNG.
func probeSearXNG(ctx context.Context, s rconfig.SearXNGSettings) backends.Health {
	p, err := backends.NewSearXNG(backends.SearXNGSettings{BaseURL: s.BaseURL, AllowPublic: s.AllowPublic, TimeoutSeconds: s.TimeoutSeconds})
	if err != nil {
		return backends.Health{Status: backends.StatusMisconfigured, Message: err.Error()}
	}
	return p.Check(ctx)
}
