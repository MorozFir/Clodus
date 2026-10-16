// EN: Package setup implements `clodus setup`: choice of self-hosted services and free providers, credentials, registration
// EN: in the clients and the check of the result.
// RU: Пакет setup реализует `clodus setup`: выбор self-hosted сервисов и бесплатных провайдеров, секреты, регистрацию
// RU: в клиентах и проверку результата.
package setup

import (
	"context"
	"errors"
	"io"
	"time"

	rconfig "github.com/MorozFir/clodus/internal/research/config"
	"github.com/MorozFir/clodus/internal/research/fetch/backends"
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
func DefaultEnv(Streams) Env { return Env{} }
