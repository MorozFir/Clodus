// EN: Command clodus is the entry point of the clodus binary; it only composes the application.
// RU: Команда clodus - точка входа бинарного файла clodus; она только собирает приложение.
package main

import (
	"context"
	"os"

	"github.com/MorozFir/clodus/internal/app"
)

// EN: main hands the process arguments and standard streams to app.Run and exits with its code.
// RU: main передает аргументы процесса и стандартные потоки в app.Run и завершается с его кодом.
func main() {
	os.Exit(app.Run(context.Background(), os.Args[1:], app.IO{In: os.Stdin, Out: os.Stdout, Err: os.Stderr}))
}
