package fetch

import (
	"context"
	"database/sql"
	"embed"
	"fmt"
	"io/fs"
	"time"

	"github.com/MorozFir/clodus/internal/state"
)

const (
	// EN: migrationModule is the name of the migration set of the fetch log.
	// RU: migrationModule - имя набора миграций журнала загрузок.
	migrationModule = "research_fetch"
	// EN: migrationDir is the directory of the embedded SQL files.
	// RU: migrationDir - каталог встроенных SQL-файлов.
	migrationDir = "migrations"
)

// EN: migrationFS holds the SQL migrations of the fetch log.
// RU: migrationFS содержит SQL-миграции журнала загрузок.
//
//go:embed migrations/*.sql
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
	Truncated   bool
}

// EN: Log is the per-session fetch log kept in the state database.
// RU: Log - журнал загрузок по сессиям, хранящийся в базе состояния.
type Log struct {
	db *sql.DB
}

// EN: NewLog builds a Log over the state database.
// RU: NewLog строит Log поверх базы состояния.
func NewLog(db *sql.DB) *Log { return &Log{db: db} }

// EN: NewLogFromStore builds a Log over the state store for fx.
// RU: NewLogFromStore строит Log поверх хранилища состояния для fx.
func NewLogFromStore(s *state.Store) *Log { return NewLog(s.DB()) }

// EN: failingFS reports a fixed error for every open; it stands in for a migration directory that cannot be selected.
// RU: failingFS возвращает фиксированную ошибку при любом открытии; заменяет каталог миграций, который нельзя выбрать.
type failingFS struct{ err error }

// EN: Open returns the stored error.
// RU: Open возвращает сохраненную ошибку.
func (f failingFS) Open(string) (fs.File, error) { return nil, f.err }

// EN: Migration returns the migration set of module research_fetch (table fetch_log).
// RU: Migration возвращает набор миграций модуля research_fetch (таблица fetch_log).
func Migration() state.Migration {
	sub, err := fs.Sub(migrationFS, migrationDir)
	if err != nil {
		return state.Migration{Module: migrationModule, FS: failingFS{err: fmt.Errorf("select fetch log migrations: %w", err)}}
	}
	return state.Migration{Module: migrationModule, FS: sub}
}

// EN: Record appends one entry to the log.
// RU: Record добавляет одну запись в журнал.
func (l *Log) Record(ctx context.Context, e Entry) error {
	_, err := l.db.ExecContext(ctx,
		"INSERT INTO fetch_log (session_id, url, final_url, content_hash, status, fetched_at, text, truncated) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
		e.SessionID, e.URL, e.FinalURL, e.ContentHash, e.Status, e.FetchedAt.UTC().Format(time.RFC3339Nano), e.Text, e.Truncated)
	if err != nil {
		return fmt.Errorf("record fetch log entry: %w", err)
	}
	return nil
}

// EN: Entries returns the entries of a session in the order they were recorded.
// RU: Entries возвращает записи сессии в порядке их добавления.
func (l *Log) Entries(ctx context.Context, sessionID string) ([]Entry, error) {
	rows, err := l.db.QueryContext(ctx,
		"SELECT session_id, url, final_url, content_hash, status, fetched_at, text, truncated FROM fetch_log WHERE session_id = ? ORDER BY id",
		sessionID)
	if err != nil {
		return nil, fmt.Errorf("list fetch log entries: %w", err)
	}
	defer func() { _ = rows.Close() }()
	var entries []Entry
	for rows.Next() {
		var e Entry
		var fetchedAt string
		if err := rows.Scan(&e.SessionID, &e.URL, &e.FinalURL, &e.ContentHash, &e.Status, &fetchedAt, &e.Text, &e.Truncated); err != nil {
			return nil, fmt.Errorf("scan fetch log entry: %w", err)
		}
		if e.FetchedAt, err = time.Parse(time.RFC3339Nano, fetchedAt); err != nil {
			return nil, fmt.Errorf("parse fetch log time: %w", err)
		}
		entries = append(entries, e)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list fetch log entries: %w", err)
	}
	return entries, nil
}
