package ratelimit

import (
	"context"
	"fmt"
	"maps"
	"slices"
	"time"

	"github.com/MorozFir/clodus/internal/research/provider"
)

// EN: RateInfo is the configured rate of a provider.
// RU: RateInfo - настроенная частота запросов провайдера.
type RateInfo struct {
	Requests        int `json:"requests"`
	IntervalSeconds int `json:"interval_seconds"`
}

// EN: ProviderUsage is the usage of one provider in the report.
// RU: ProviderUsage - использование одного провайдера в отчете.
type ProviderUsage struct {
	Provider        string    `json:"provider"`
	RequestsToday   int       `json:"requests_today"`
	RequestsSession int       `json:"requests_session"`
	Rate            *RateInfo `json:"rate"`
	Quota           int       `json:"quota"`
	LastFailure     *Failure  `json:"last_failure"`
}

// EN: Report is the provider usage report.
// RU: Report - отчет об использовании провайдеров.
type Report struct {
	Day       string          `json:"day"`
	Session   string          `json:"session"`
	Providers []ProviderUsage `json:"providers"`
}

// EN: Reporter builds the usage report.
// RU: Reporter строит отчет об использовании.
type Reporter struct {
	tracker  *Tracker
	limits   map[string]Limit
	registry *provider.Registry
}

// EN: NewReporter builds a Reporter over the tracker, the resolved limits and the provider registry.
// RU: NewReporter строит Reporter поверх трекера, итоговых ограничений и реестра провайдеров.
func NewReporter(t *Tracker, limits map[string]Limit, reg *provider.Registry) *Reporter {
	return &Reporter{tracker: t, limits: maps.Clone(limits), registry: reg}
}

// EN: Report returns the usage of the current UTC day and of the session. The providers are the union of the registry
// EN: entries, the configured limits and the recorded activity, sorted by id.
// RU: Report возвращает использование за текущие сутки UTC и за сессию. Провайдеры - объединение записей реестра,
// RU: настроенных ограничений и зафиксированной активности, отсортированное по id.
func (r *Reporter) Report(ctx context.Context, session string) (Report, error) {
	if err := ctx.Err(); err != nil {
		return Report{}, fmt.Errorf("build usage report: %w", err)
	}
	counts, err := r.tracker.Usage(ctx, session)
	if err != nil {
		return Report{}, fmt.Errorf("build usage report: %w", err)
	}
	rows := map[string]ProviderUsage{}
	if r.registry != nil {
		for _, e := range r.registry.List() {
			rows[e.Descriptor.ID] = ProviderUsage{Provider: e.Descriptor.ID}
		}
	}
	for id := range r.limits {
		rows[id] = ProviderUsage{Provider: id}
	}
	for _, c := range counts {
		rows[c.Provider] = ProviderUsage{
			Provider:        c.Provider,
			RequestsToday:   c.RequestsToday,
			RequestsSession: c.RequestsSession,
			LastFailure:     c.LastFailure,
		}
	}
	report := Report{Day: r.tracker.day(), Session: session, Providers: make([]ProviderUsage, 0, len(rows))}
	for _, id := range slices.Sorted(maps.Keys(rows)) {
		row := rows[id]
		if limit, ok := r.limits[id]; ok {
			row.Rate = &RateInfo{Requests: limit.Rate, IntervalSeconds: int(limit.Interval / time.Second)}
			row.Quota = limit.Quota
		}
		report.Providers = append(report.Providers, row)
	}
	return report, nil
}
