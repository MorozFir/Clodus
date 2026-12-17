package ratelimit

import (
	"context"
	"crypto/rand"
	"database/sql"
	"embed"
	"encoding/hex"
	"fmt"
	"io/fs"
	"time"

	"github.com/MorozFir/clodus/internal/state"
)

const (
	// EN: migrationModule is the name of the migration set of the usage tables.
	// RU: migrationModule - имя набора миграций таблиц использования.
	migrationModule = "research_ratelimit"
	// EN: migrationDir is the directory of the embedded SQL files.
	// RU: migrationDir - каталог встроенных SQL-файлов.
	migrationDir = "migrations"
	// EN: dayLayout is the layout of the UTC day key.
	// RU: dayLayout - формат ключа суток UTC.
	dayLayout = "2006-01-02"
	// EN: sessionIDBytes is the number of random bytes of a generated session id.
	// RU: sessionIDBytes - число случайных байт сгенерированного идентификатора сессии.
	sessionIDBytes = 8
)

// EN: migrationFS holds the SQL migrations of the usage tables.
// RU: migrationFS содержит SQL-миграции таблиц использования.
//
//go:embed migrations/*.sql
var migrationFS embed.FS

// EN: failingFS reports a fixed error for every open; it stands in for a migration directory that cannot be selected.
// RU: failingFS возвращает фиксированную ошибку при любом открытии; заменяет каталог миграций, который нельзя выбрать.
type failingFS struct{ err error }

// EN: Open returns the stored error.
// RU: Open возвращает сохраненную ошибку.
func (f failingFS) Open(string) (fs.File, error) { return nil, f.err }

// EN: Failure is the last failure of a provider.
// RU: Failure - последний сбой провайдера.
type Failure struct {
	Reason string    `json:"reason"`
	At     time.Time `json:"at"`
}

// EN: ProviderCounts are the stored counts of one provider.
// RU: ProviderCounts - сохраненные счетчики одного провайдера.
type ProviderCounts struct {
	Provider        string
	RequestsToday   int
	RequestsSession int
	LastFailure     *Failure
}

// EN: Tracker keeps the request counts and failures in the state database.
// RU: Tracker хранит счетчики запросов и сбои в базе состояния.
type Tracker struct {
	db      *sql.DB
	now     func() time.Time
	session string
}

// EN: TrackerOption configures a Tracker.
// RU: TrackerOption настраивает Tracker.
type TrackerOption func(*Tracker)

// EN: WithTrackerClock replaces the clock of the tracker.
// RU: WithTrackerClock заменяет часы трекера.
func WithTrackerClock(now func() time.Time) TrackerOption {
	return func(t *Tracker) {
		if now != nil {
			t.now = now
		}
	}
}

// EN: WithSessionID sets the session id instead of a generated one.
// RU: WithSessionID задает идентификатор сессии вместо сгенерированного.
func WithSessionID(id string) TrackerOption { return func(t *Tracker) { t.session = id } }

// EN: NewTracker builds a Tracker over the state database.
// RU: NewTracker строит Tracker поверх базы состояния.
func NewTracker(db *sql.DB, opts ...TrackerOption) *Tracker {
	t := &Tracker{db: db, now: time.Now}
	for _, opt := range opts {
		opt(t)
	}
	if t.session == "" {
		t.session = newSessionID()
	}
	return t
}

// EN: NewTrackerFromStore builds a Tracker over the state store for fx.
// RU: NewTrackerFromStore строит Tracker поверх хранилища состояния для fx.
func NewTrackerFromStore(s *state.Store) *Tracker { return NewTracker(s.DB()) }

// EN: newSessionID returns a random session id; the reader of random bytes does not fail on supported platforms.
// RU: newSessionID возвращает случайный идентификатор сессии; источник случайных байт не дает сбоев на поддерживаемых платформах.
func newSessionID() string {
	raw := make([]byte, sessionIDBytes)
	_, _ = rand.Read(raw)
	return hex.EncodeToString(raw)
}

// EN: Migration returns the migration set of module research_ratelimit (tables usage_daily, usage_session, usage_failure).
// RU: Migration возвращает набор миграций модуля research_ratelimit (таблицы usage_daily, usage_session, usage_failure).
func Migration() state.Migration {
	sub, err := fs.Sub(migrationFS, migrationDir)
	if err != nil {
		return state.Migration{Module: migrationModule, FS: failingFS{err: fmt.Errorf("select usage migrations: %w", err)}}
	}
	return state.Migration{Module: migrationModule, FS: sub}
}

// EN: SessionID returns the session id of the tracker.
// RU: SessionID возвращает идентификатор сессии трекера.
func (t *Tracker) SessionID() string { return t.session }

// EN: day returns the key of the current UTC day.
// RU: day возвращает ключ текущих суток UTC.
func (t *Tracker) day() string { return t.now().UTC().Format(dayLayout) }

// EN: Admit counts one request of the provider or rejects it when the daily quota is used up. The daily count is
// EN: changed by one upsert whose conflict branch fires only below the quota, so concurrent processes cannot exceed it;
// EN: a quota of 0 or less means no daily quota. A database error rejects the request (fail closed).
// RU: Admit учитывает один запрос провайдера или отклоняет его, когда дневная квота исчерпана. Дневной счетчик меняется
// RU: одним upsert, ветка конфликта которого срабатывает только ниже квоты, поэтому параллельные процессы не превысят ее;
// RU: квота 0 или меньше означает отсутствие дневной квоты. Ошибка базы отклоняет запрос (отказ в безопасную сторону).
func (t *Tracker) Admit(ctx context.Context, providerID string, quota int) error {
	tx, err := t.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("begin usage update: %w", err)
	}
	day := t.day()
	res, err := tx.ExecContext(ctx,
		`INSERT INTO usage_daily (day, provider, requests) VALUES (?, ?, 1)
		 ON CONFLICT (day, provider) DO UPDATE SET requests = usage_daily.requests + 1
		 WHERE ? <= 0 OR usage_daily.requests < ?`,
		day, providerID, quota, quota)
	if err != nil {
		_ = tx.Rollback()
		return fmt.Errorf("count daily request: %w", err)
	}
	changed, err := res.RowsAffected()
	if err != nil {
		_ = tx.Rollback()
		return fmt.Errorf("read daily request count: %w", err)
	}
	if changed == 0 {
		if err := tx.Rollback(); err != nil {
			return fmt.Errorf("end usage update: %w", err)
		}
		return &Rejection{Reason: ReasonQuota}
	}
	if _, err := tx.ExecContext(ctx,
		`INSERT INTO usage_session (session_id, day, provider, requests) VALUES (?, ?, ?, 1)
		 ON CONFLICT (session_id, day, provider) DO UPDATE SET requests = usage_session.requests + 1`,
		t.session, day, providerID); err != nil {
		_ = tx.Rollback()
		return fmt.Errorf("count session request: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("commit usage update: %w", err)
	}
	return nil
}

// EN: RecordFailure stores the failure reason of the provider; the latest failure replaces the previous one.
// RU: RecordFailure сохраняет причину сбоя провайдера; последний сбой заменяет предыдущий.
func (t *Tracker) RecordFailure(ctx context.Context, providerID, reason string) error {
	_, err := t.db.ExecContext(ctx,
		`INSERT INTO usage_failure (provider, reason, at) VALUES (?, ?, ?)
		 ON CONFLICT (provider) DO UPDATE SET reason = excluded.reason, at = excluded.at`,
		providerID, reason, t.now().UTC().Format(time.RFC3339Nano))
	if err != nil {
		return fmt.Errorf("record failure: %w", err)
	}
	return nil
}

// EN: Usage returns the counts of every provider with activity today, in the session or with a recorded failure.
// RU: Usage возвращает счетчики каждого провайдера с активностью за сегодня, в сессии или с записанным сбоем.
func (t *Tracker) Usage(ctx context.Context, session string) ([]ProviderCounts, error) {
	_, counts, err := t.usageOfDay(ctx, session)
	return counts, err
}

// EN: usageOfDay returns the counts together with the day they were read for, so a report names the day of its counts.
// RU: usageOfDay возвращает счетчики вместе с днем, за который они прочитаны, чтобы отчет называл день своих счетчиков.
func (t *Tracker) usageOfDay(ctx context.Context, session string) (string, []ProviderCounts, error) {
	byID := map[string]*ProviderCounts{}
	entry := func(id string) *ProviderCounts {
		c, ok := byID[id]
		if !ok {
			c = &ProviderCounts{Provider: id}
			byID[id] = c
		}
		return c
	}
	day := t.day()
	if err := t.scanCounts(ctx, `SELECT provider, requests FROM usage_daily WHERE day = ?`, []any{day},
		func(id string, n int) { entry(id).RequestsToday = n }); err != nil {
		return "", nil, fmt.Errorf("read daily usage: %w", err)
	}
	if err := t.scanCounts(ctx, `SELECT provider, SUM(requests) FROM usage_session WHERE session_id = ? GROUP BY provider`, []any{session},
		func(id string, n int) { entry(id).RequestsSession = n }); err != nil {
		return "", nil, fmt.Errorf("read session usage: %w", err)
	}
	if err := t.scanFailures(ctx, entry); err != nil {
		return "", nil, fmt.Errorf("read failures: %w", err)
	}
	out := make([]ProviderCounts, 0, len(byID))
	for _, c := range byID {
		out = append(out, *c)
	}
	return day, out, nil
}

// EN: scanCounts runs a query of (provider, count) rows and hands each row to apply.
// RU: scanCounts выполняет запрос строк (провайдер, счетчик) и передает каждую строку в apply.
func (t *Tracker) scanCounts(ctx context.Context, query string, args []any, apply func(string, int)) error {
	rows, err := t.db.QueryContext(ctx, query, args...)
	if err != nil {
		return fmt.Errorf("query: %w", err)
	}
	defer func() { _ = rows.Close() }()
	for rows.Next() {
		var (
			id string
			n  int
		)
		if err := rows.Scan(&id, &n); err != nil {
			return fmt.Errorf("scan row: %w", err)
		}
		apply(id, n)
	}
	if err := rows.Err(); err != nil {
		return fmt.Errorf("iterate rows: %w", err)
	}
	return nil
}

// EN: scanFailures reads the last failure of every provider.
// RU: scanFailures читает последний сбой каждого провайдера.
func (t *Tracker) scanFailures(ctx context.Context, entry func(string) *ProviderCounts) error {
	rows, err := t.db.QueryContext(ctx, `SELECT provider, reason, at FROM usage_failure`)
	if err != nil {
		return fmt.Errorf("query: %w", err)
	}
	defer func() { _ = rows.Close() }()
	for rows.Next() {
		var id, reason, at string
		if err := rows.Scan(&id, &reason, &at); err != nil {
			return fmt.Errorf("scan row: %w", err)
		}
		when, err := time.Parse(time.RFC3339Nano, at)
		if err != nil {
			return fmt.Errorf("failure time of provider %q: %w", id, err)
		}
		entry(id).LastFailure = &Failure{Reason: reason, At: when.UTC()}
	}
	if err := rows.Err(); err != nil {
		return fmt.Errorf("iterate rows: %w", err)
	}
	return nil
}
