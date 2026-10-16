// EN: Package app composes the fx graph of all clodus modules and runs the command line.
// RU: Пакет app собирает fx-граф всех модулей clodus и запускает командную строку.
package app

import (
	"context"
	"fmt"
	"io"
	"log/slog"
	"os"
	"time"

	"github.com/spf13/cobra"
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/agentdef"
	"github.com/MorozFir/clodus/internal/audit"
	"github.com/MorozFir/clodus/internal/cli"
	"github.com/MorozFir/clodus/internal/config"
	"github.com/MorozFir/clodus/internal/mcp"
	"github.com/MorozFir/clodus/internal/research"
	"github.com/MorozFir/clodus/internal/research/tools"
	"github.com/MorozFir/clodus/internal/secrets"
	"github.com/MorozFir/clodus/internal/setup"
	"github.com/MorozFir/clodus/internal/state"
)

// EN: stopTimeout bounds the shutdown of the fx application.
// RU: stopTimeout ограничивает остановку приложения fx.
const stopTimeout = 10 * time.Second

// EN: IO carries the standard streams of one run so that tests can capture them.
// RU: IO содержит стандартные потоки одного запуска, чтобы тесты могли их перехватывать.
type IO struct {
	In  io.Reader
	Out io.Writer
	Err io.Writer
}

// EN: loggerParams are the inputs of newLogger; the streams are optional so that the graph validates without a run.
// RU: loggerParams - входные данные newLogger; потоки необязательны, чтобы граф проверялся без запуска.
type loggerParams struct {
	fx.In

	Streams IO `optional:"true"`
}

// EN: newLogger builds the logger that writes to the error stream only.
// RU: newLogger строит логгер, который пишет только в поток ошибок.
func newLogger(p loggerParams) *slog.Logger {
	var w io.Writer = os.Stderr
	if p.Streams.Err != nil {
		w = p.Streams.Err
	}
	return slog.New(slog.NewTextHandler(w, nil))
}

// EN: Module composes the modules of every clodus package.
// RU: Module собирает модули всех пакетов clodus.
var Module = fx.Module("app",
	fx.Provide(newLogger),
	config.Module,
	secrets.Module,
	audit.Module,
	state.Module,
	mcp.Module,
	cli.Module,
	research.Module,
	agentdef.Module,
	setup.Module,
)

// EN: openStorage forces construction of the state store, the audit log and the research service so that startup creates
// EN: both files, reports an unusable path and binds the service that the research tools and commands call.
// RU: openStorage вынуждает создать хранилище состояния, журнал аудита и сервис исследований, чтобы запуск создавал оба
// RU: файла, сообщал о непригодном пути и привязывал сервис, который вызывают инструменты и команды исследований.
func openStorage(*state.Store, *audit.Logger, *tools.Service) {}

// EN: Run builds the graph, executes the root command and maps the outcome to an exit code (0, 1, 2).
// RU: Run строит граф, выполняет корневую команду и переводит результат в код выхода (0, 1, 2).
func Run(ctx context.Context, args []string, streams IO, opts ...fx.Option) int {
	var root *cobra.Command
	build := func(withStorage bool) *fx.App {
		extra := []fx.Option{}
		if withStorage {
			extra = append(extra, fx.Invoke(openStorage))
		}
		return fx.New(
			fx.NopLogger,
			fx.Supply(streams),
			Module,
			fx.Options(opts...),
			fx.Options(extra...),
			fx.Populate(&root),
		)
	}
	// EN: the streams are set before the default commands are created because they capture the output writer.
	// RU: потоки задаются до создания стандартных команд, так как те запоминают выходной поток.
	attach := func() {
		root.SetIn(streams.In)
		root.SetOut(streams.Out)
		root.SetErr(streams.Err)
	}
	application := build(false)
	if application.Err() == nil {
		attach()
		if cli.NeedsStorage(root, args) {
			application = build(true)
		}
	}
	if err := application.Err(); err != nil {
		return fail(streams, err)
	}
	if err := application.Start(ctx); err != nil {
		return fail(streams, err)
	}
	defer func() {
		stopCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), stopTimeout)
		defer cancel()
		if err := application.Stop(stopCtx); err != nil {
			_, _ = fmt.Fprintf(streams.Err, "error: %v\n", err)
		}
	}()

	attach()
	root.SetArgs(args)
	executed, err := root.ExecuteContextC(ctx)
	if err == nil {
		return cli.ExitOK
	}
	code := cli.ExitCode(err)
	_, _ = fmt.Fprintf(streams.Err, "error: %v\n", err)
	if code == cli.ExitUsage {
		_, _ = fmt.Fprint(streams.Err, executed.UsageString())
	}
	return code
}

// EN: fail reports a startup error and returns the generic error exit code.
// RU: fail сообщает об ошибке запуска и возвращает общий код ошибки.
func fail(streams IO, err error) int {
	_, _ = fmt.Fprintf(streams.Err, "error: %v\n", err)
	return cli.ExitError
}
