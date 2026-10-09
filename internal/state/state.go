// EN: Package state owns the SQLite state database and its per-module migrations.
// RU: Пакет state владеет базой состояния SQLite и миграциями отдельных модулей.
package state

import (
	"context"
	"database/sql"
	"errors"
	"io/fs"

	"go.uber.org/fx"
)

// EN: ErrNotImplemented marks behavior that is not written yet.
// RU: ErrNotImplemented помечает поведение, которое еще не написано.
var ErrNotImplemented = errors.New("not implemented")

// EN: Module is the fx module of the state package.
// RU: Module - fx-модуль пакета state.
var Module = fx.Module("state")

// EN: Migration is the set of SQL migrations of one module; the files lie in the root of FS.
// RU: Migration - набор SQL-миграций одного модуля; файлы лежат в корне FS.
type Migration struct {
	Module string
	FS     fs.FS
}

// EN: Store is the opened state database.
// RU: Store - открытая база состояния.
type Store struct{}

// EN: Open opens `<dir>/state.db`, creating it and applying pending migrations.
// RU: Open открывает `<dir>/state.db`, создавая его и применяя ожидающие миграции.
func Open(ctx context.Context, dir string, migrations ...Migration) (*Store, error) {
	_, _, _ = ctx, dir, migrations
	return nil, ErrNotImplemented
}

// EN: DB returns the database handle.
// RU: DB возвращает дескриптор базы данных.
func (s *Store) DB() *sql.DB { return nil }

// EN: Applied lists the applied migration versions of a module in ascending order.
// RU: Applied перечисляет применённые версии миграций модуля по возрастанию.
func (s *Store) Applied(ctx context.Context, module string) ([]int64, error) {
	_, _ = ctx, module
	return nil, ErrNotImplemented
}

// EN: Close closes the database.
// RU: Close закрывает базу данных.
func (s *Store) Close() error { return ErrNotImplemented }
