// EN: Package audit writes the append-only JSON-lines audit log without argument content.
// RU: Пакет audit пишет журнал аудита в формате JSON-строк без содержимого аргументов.
package audit

import (
	"context"
	"errors"

	"go.uber.org/fx"
)

// EN: ErrNotImplemented marks behavior that is not written yet.
// RU: ErrNotImplemented помечает поведение, которое еще не написано.
var ErrNotImplemented = errors.New("not implemented")

// EN: Module is the fx module of the audit package.
// RU: Module - fx-модуль пакета audit.
var Module = fx.Module("audit")

// EN: Event is one audit record; ArgsHash is the hex SHA-256 of the arguments.
// RU: Event - одна запись аудита; ArgsHash - hex SHA-256 аргументов.
type Event struct {
	Tool     string
	ArgsHash string
	Status   string
}

// EN: Logger appends events to `<dir>/audit.log`.
// RU: Logger дописывает события в `<dir>/audit.log`.
type Logger struct{}

// EN: Open prepares the log in dir, creating the directory when missing.
// RU: Open подготавливает журнал в каталоге dir, создавая каталог при отсутствии.
func Open(dir string) (*Logger, error) {
	_ = dir
	return nil, ErrNotImplemented
}

// EN: Write appends one JSON line for the event.
// RU: Write дописывает одну JSON-строку для события.
func (l *Logger) Write(ctx context.Context, ev Event) error {
	_, _ = ctx, ev
	return ErrNotImplemented
}

// EN: Close releases the log file.
// RU: Close освобождает файл журнала.
func (l *Logger) Close() error { return ErrNotImplemented }

// EN: HashArgs returns the hex SHA-256 of the raw arguments.
// RU: HashArgs возвращает hex SHA-256 исходных аргументов.
func HashArgs(raw []byte) string {
	_ = raw
	return ""
}
