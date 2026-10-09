package cli

import "errors"

// EN: ErrNotImplemented marks behavior that is not written yet.
// RU: ErrNotImplemented помечает поведение, которое еще не написано.
var ErrNotImplemented = errors.New("not implemented")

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
