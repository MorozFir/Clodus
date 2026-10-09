// EN: Package app composes the fx graph of all clodus modules and runs the command line.
// RU: Пакет app собирает fx-граф всех модулей clodus и запускает командную строку.
package app

import (
	"context"
	"io"

	"go.uber.org/fx"
)

// EN: IO carries the standard streams of one run so that tests can capture them.
// RU: IO содержит стандартные потоки одного запуска, чтобы тесты могли их перехватывать.
type IO struct {
	In  io.Reader
	Out io.Writer
	Err io.Writer
}

// EN: Module composes the modules of every clodus package.
// RU: Module собирает модули всех пакетов clodus.
var Module = fx.Module("app")

// EN: Run builds the graph, executes the root command and maps the outcome to an exit code (0, 1, 2).
// RU: Run строит граф, выполняет корневую команду и переводит результат в код выхода (0, 1, 2).
func Run(ctx context.Context, args []string, streams IO, opts ...fx.Option) int {
	_, _, _, _ = ctx, args, streams, opts
	return 0
}
