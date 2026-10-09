package fetch

import (
	"context"
	"database/sql"
	"embed"
	"time"

	"github.com/MorozFir/clodus/internal/state"
)

// EN: migrationFS holds the SQL migrations of the fetch log; the implementation embeds `migrations/*.sql` here.
// RU: migrationFS содержит SQL-миграции журнала загрузок; реализация встраивает сюда `migrations/*.sql`.
var migrationFS embed.FS

// EN: Entry is one row of the fetch log.
// RU: Entry - одна строка журнала загрузок.
type Entry struct {
	SessionID   string
	URL         string
	FinalURL    string
	ContentHash string
	Status      string
	FetchedAt   time.Time
	Text        string
}

// EN: Log is the per-session fetch log kept in the state database.
// RU: Log - журнал загрузок по сессиям, хранящийся в базе состояния.
type Log struct{}

// EN: NewLog builds a Log over the state database.
// RU: NewLog строит Log поверх базы состояния.
func NewLog(_ *sql.DB) *Log { return &Log{} }

// EN: NewLogFromStore builds a Log over the state store for fx.
// RU: NewLogFromStore строит Log поверх хранилища состояния для fx.
func NewLogFromStore(_ *state.Store) *Log { return &Log{} }

// EN: Migration returns the migration set of module research_fetch (table fetch_log).
// RU: Migration возвращает набор миграций модуля research_fetch (таблица fetch_log).
func Migration() state.Migration {
	return state.Migration{Module: "research_fetch", FS: migrationFS}
}

// EN: Record appends one entry to the log.
// RU: Record добавляет одну запись в журнал.
func (l *Log) Record(_ context.Context, _ Entry) error { return ErrNotImplemented }

// EN: Entries returns the entries of a session in the order they were recorded.
// RU: Entries возвращает записи сессии в порядке их добавления.
func (l *Log) Entries(_ context.Context, _ string) ([]Entry, error) {
	return nil, ErrNotImplemented
}
