package cli

import (
	"errors"
	"strings"
)

// EN: Process exit codes of the binary.
// RU: Коды выхода процесса бинарного файла.
const (
	ExitOK    = 0
	ExitError = 1
	ExitUsage = 2
)

// EN: UsageError reports wrong invocation; it maps to ExitUsage.
// RU: UsageError сообщает о неверном вызове; отображается в ExitUsage.
type UsageError struct {
	Msg string
}

// EN: Error returns the usage message.
// RU: Error возвращает сообщение об ошибке вызова.
func (e *UsageError) Error() string { return e.Msg }

// EN: ExitCode maps a command error to the process exit code.
// RU: ExitCode отображает ошибку команды в код выхода процесса.
func ExitCode(err error) int {
	switch {
	case err == nil:
		return ExitOK
	case IsUsage(err):
		return ExitUsage
	default:
		return ExitError
	}
}

// EN: IsUsage reports whether the error comes from wrong invocation, including the errors cobra raises itself.
// RU: IsUsage сообщает, вызвана ли ошибка неверным вызовом, включая ошибки, которые создает сам cobra.
func IsUsage(err error) bool {
	var usage *UsageError
	if errors.As(err, &usage) {
		return true
	}
	msg := err.Error()
	for _, prefix := range []string{"unknown command", "unknown flag", "unknown shorthand flag", "flag needs an argument", "invalid argument", "accepts ", "requires "} {
		if strings.HasPrefix(msg, prefix) {
			return true
		}
	}
	return false
}
