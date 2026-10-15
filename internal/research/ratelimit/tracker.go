package ratelimit

import (
	"context"
	"database/sql"
	"time"

	"github.com/MorozFir/clodus/internal/state"
)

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
type Tracker struct{}

// EN: TrackerOption configures a Tracker.
// RU: TrackerOption настраивает Tracker.
type TrackerOption func(*Tracker)

// EN: WithTrackerClock replaces the clock of the tracker.
// RU: WithTrackerClock заменяет часы трекера.
func WithTrackerClock(_ func() time.Time) TrackerOption { return func(*Tracker) {} }

// EN: WithSessionID sets the session id instead of a generated one.
// RU: WithSessionID задает идентификатор сессии вместо сгенерированного.
func WithSessionID(_ string) TrackerOption { return func(*Tracker) {} }

// EN: NewTracker builds a Tracker over the state database.
// RU: NewTracker строит Tracker поверх базы состояния.
func NewTracker(_ *sql.DB, _ ...TrackerOption) *Tracker { return &Tracker{} }

// EN: NewTrackerFromStore builds a Tracker over the state store for fx.
// RU: NewTrackerFromStore строит Tracker поверх хранилища состояния для fx.
func NewTrackerFromStore(_ *state.Store) *Tracker { return &Tracker{} }

// EN: Migration returns the migration set of module research_ratelimit.
// RU: Migration возвращает набор миграций модуля research_ratelimit.
func Migration() state.Migration { return state.Migration{} }

// EN: SessionID returns the session id of the tracker.
// RU: SessionID возвращает идентификатор сессии трекера.
func (t *Tracker) SessionID() string { return "" }

// EN: Admit counts one request of the provider or rejects it when the daily quota is used up.
// RU: Admit учитывает один запрос провайдера или отклоняет его, когда дневная квота исчерпана.
func (t *Tracker) Admit(_ context.Context, _ string, _ int) error { return ErrNotImplemented }

// EN: RecordFailure stores the failure reason of the provider.
// RU: RecordFailure сохраняет причину сбоя провайдера.
func (t *Tracker) RecordFailure(_ context.Context, _, _ string) error { return ErrNotImplemented }

// EN: Usage returns the counts of every provider with recorded activity.
// RU: Usage возвращает счетчики каждого провайдера с зафиксированной активностью.
func (t *Tracker) Usage(_ context.Context, _ string) ([]ProviderCounts, error) {
	return nil, ErrNotImplemented
}
