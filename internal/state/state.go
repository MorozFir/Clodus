// EN: Package state owns the SQLite state database and its per-module migrations.
// RU: Пакет state владеет базой состояния SQLite и миграциями отдельных модулей.
package state

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"

	"github.com/pressly/goose/v3"
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/config"

	// EN: The driver registers itself with database/sql.
	// RU: Драйвер регистрируется в database/sql.
	_ "github.com/ncruces/go-sqlite3/driver"
)

// EN: Sentinel errors of the package.
// RU: Сентинельные ошибки пакета.
var (
	ErrInvalidModule = errors.New("invalid migration module name")
	ErrUnknownModule = errors.New("unknown migration module")
)

const (
	// EN: fileName is the database file inside the state directory.
	// RU: fileName - файл базы данных внутри каталога состояния.
	fileName = "state.db"
	// EN: lockFileName is the file whose write lock serialises migrations between openers of one database.
	// RU: lockFileName - файл, чья блокировка записи упорядочивает миграции между открывающими одну базу.
	lockFileName = "state.lock"
	// EN: MigrationsGroup is the fx value-group name that collects Migration values.
	// RU: MigrationsGroup - имя группы значений fx, которая собирает значения Migration.
	MigrationsGroup = "clodus.state.migrations"
	// EN: dirMode is the mode of the state directory.
	// RU: dirMode - права каталога состояния.
	dirMode os.FileMode = 0o700
	// EN: busyTimeoutMillis is how long a writer waits for a lock held by another process.
	// RU: busyTimeoutMillis - сколько писатель ждет блокировку, удерживаемую другим процессом.
	busyTimeoutMillis = 10000
)

// EN: moduleName restricts module names to a form that is safe inside a table name.
// RU: moduleName ограничивает имена модулей формой, безопасной внутри имени таблицы.
var moduleName = regexp.MustCompile(`^[a-z][a-z0-9_]*$`)

// EN: Module is the fx module of the state package.
// RU: Module - fx-модуль пакета state.
var Module = fx.Module("state", fx.Provide(New))

// EN: AsMigration registers a constructor returning a Migration into MigrationsGroup.
// RU: AsMigration регистрирует конструктор, возвращающий Migration, в MigrationsGroup.
func AsMigration(ctor any) fx.Option {
	return fx.Provide(fx.Annotate(ctor, fx.ResultTags(`group:"`+MigrationsGroup+`"`)))
}

// EN: Migration is the set of SQL migrations of one module; the files lie in the root of FS.
// RU: Migration - набор SQL-миграций одного модуля; файлы лежат в корне FS.
type Migration struct {
	Module string
	FS     fs.FS
}

// EN: Params are the inputs of New.
// RU: Params - входные данные New.
type Params struct {
	fx.In

	Lifecycle  fx.Lifecycle
	Dir        config.Dir
	Migrations []Migration `group:"clodus.state.migrations"`
}

// EN: Store is the opened state database.
// RU: Store - открытая база состояния.
type Store struct {
	db     *sql.DB
	tables map[string]string
}

// EN: New opens the store with the migrations of every module and closes it when the application stops.
// RU: New открывает хранилище с миграциями всех модулей и закрывает его при остановке приложения.
func New(p Params) (*Store, error) {
	s, err := Open(context.Background(), string(p.Dir), p.Migrations...)
	if err != nil {
		return nil, err
	}
	p.Lifecycle.Append(fx.StopHook(s.Close))
	return s, nil
}

// EN: Open opens `<dir>/state.db`, creating it and applying pending migrations.
// RU: Open открывает `<dir>/state.db`, создавая его и применяя ожидающие миграции.
func Open(ctx context.Context, dir string, migrations ...Migration) (store *Store, err error) {
	if err := config.RefuseSymlink(dir); err != nil {
		return nil, fmt.Errorf("state directory: %w", err)
	}
	if err := os.MkdirAll(dir, dirMode); err != nil {
		return nil, fmt.Errorf("create state directory %s: %w", dir, err)
	}
	path := filepath.Join(dir, fileName)
	// EN: Every file SQLite may create or open must not be a link, so nothing is written through it.
	// RU: Ни один файл, который SQLite может создать или открыть, не должен быть ссылкой, чтобы запись не шла через неё.
	for _, name := range []string{fileName, lockFileName, fileName + "-wal", fileName + "-shm", lockFileName + "-wal", lockFileName + "-shm", lockFileName + "-journal", fileName + "-journal"} {
		if err := config.RefuseSymlink(filepath.Join(dir, name)); err != nil {
			return nil, fmt.Errorf("state file: %w", err)
		}
	}
	// EN: The lock covers the first open (journal mode switch) and the migrations, so concurrent openers run one after another.
	// RU: Блокировка охватывает первое открытие (смену режима журнала) и миграции, поэтому одновременные открывающие работают по очереди.
	release, err := acquireLock(ctx, dir)
	if err != nil {
		return nil, fmt.Errorf("state database %s: %w", path, err)
	}
	defer func() {
		if rerr := release(); rerr != nil && err == nil {
			if store != nil {
				_ = store.Close()
			}
			store, err = nil, fmt.Errorf("state database %s: %w", path, rerr)
		}
	}()
	dsn := fmt.Sprintf("file:%s?_pragma=busy_timeout(%d)&_pragma=journal_mode(wal)&_pragma=synchronous(normal)&_txlock=immediate",
		filepath.ToSlash(path), busyTimeoutMillis)
	db, err := sql.Open("sqlite3", dsn)
	if err != nil {
		return nil, fmt.Errorf("open state database %s: %w", path, err)
	}
	if err := db.PingContext(ctx); err != nil {
		_ = db.Close()
		return nil, fmt.Errorf("open state database %s: %w", path, err)
	}
	s := &Store{db: db, tables: make(map[string]string, len(migrations))}
	for _, m := range migrations {
		if err := s.migrate(ctx, m); err != nil {
			_ = db.Close()
			return nil, fmt.Errorf("state database %s: %w", path, err)
		}
	}
	return s, nil
}

// EN: acquireLock takes the write lock of the separate lock database and returns the function that releases it.
// RU: acquireLock берет блокировку записи отдельной базы-замка и возвращает функцию ее освобождения.
func acquireLock(ctx context.Context, dir string) (func() error, error) {
	path := filepath.Join(dir, lockFileName)
	dsn := fmt.Sprintf("file:%s?_pragma=busy_timeout(%d)", filepath.ToSlash(path), busyTimeoutMillis)
	db, err := sql.Open("sqlite3", dsn)
	if err != nil {
		return nil, fmt.Errorf("open migration lock %s: %w", path, err)
	}
	conn, err := db.Conn(ctx)
	if err != nil {
		_ = db.Close()
		return nil, fmt.Errorf("open migration lock %s: %w", path, err)
	}
	if _, err := conn.ExecContext(ctx, "BEGIN IMMEDIATE"); err != nil {
		_ = conn.Close()
		_ = db.Close()
		return nil, fmt.Errorf("acquire migration lock %s: %w", path, err)
	}
	return func() error {
		_, rollbackErr := conn.ExecContext(context.WithoutCancel(ctx), "ROLLBACK")
		closeErr := errors.Join(conn.Close(), db.Close())
		if err := errors.Join(rollbackErr, closeErr); err != nil {
			return fmt.Errorf("release migration lock %s: %w", path, err)
		}
		return nil
	}, nil
}

// EN: migrate applies the pending migrations of one module, keeping its versions in its own table.
// RU: migrate применяет ожидающие миграции одного модуля, храня его версии в отдельной таблице.
func (s *Store) migrate(ctx context.Context, m Migration) error {
	if !moduleName.MatchString(m.Module) {
		return fmt.Errorf("module %q: %w", m.Module, ErrInvalidModule)
	}
	table := "goose_" + m.Module
	provider, err := goose.NewProvider(goose.DialectSQLite3, s.db, m.FS, goose.WithTableName(table))
	if errors.Is(err, goose.ErrNoMigrations) {
		s.tables[m.Module] = ""
		return nil
	}
	if err != nil {
		return fmt.Errorf("migrations of module %s: %w", m.Module, err)
	}
	if _, err := provider.Up(ctx); err != nil {
		return fmt.Errorf("apply migrations of module %s: %w", m.Module, err)
	}
	s.tables[m.Module] = table
	return nil
}

// EN: DB returns the database handle.
// RU: DB возвращает дескриптор базы данных.
func (s *Store) DB() *sql.DB { return s.db }

// EN: Applied lists the applied migration versions of a module in ascending order.
// RU: Applied перечисляет применённые версии миграций модуля по возрастанию.
func (s *Store) Applied(ctx context.Context, module string) ([]int64, error) {
	table, ok := s.tables[module]
	if !ok {
		return nil, fmt.Errorf("module %q: %w", module, ErrUnknownModule)
	}
	if table == "" {
		return nil, nil
	}
	// EN: The table name is built from a validated module name, so the concatenation is safe.
	// RU: Имя таблицы строится из проверенного имени модуля, поэтому конкатенация безопасна.
	query := "SELECT version_id FROM " + table + " WHERE is_applied = 1 AND version_id > 0 ORDER BY version_id" //nolint:gosec // G202: validated identifier.
	rows, err := s.db.QueryContext(ctx, query)
	if err != nil {
		return nil, fmt.Errorf("list applied migrations of module %s: %w", module, err)
	}
	defer func() { _ = rows.Close() }()
	var versions []int64
	for rows.Next() {
		var v int64
		if err := rows.Scan(&v); err != nil {
			return nil, fmt.Errorf("scan applied migration of module %s: %w", module, err)
		}
		versions = append(versions, v)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list applied migrations of module %s: %w", module, err)
	}
	return versions, nil
}

// EN: Close closes the database.
// RU: Close закрывает базу данных.
func (s *Store) Close() error {
	if err := s.db.Close(); err != nil {
		return fmt.Errorf("close state database: %w", err)
	}
	return nil
}
