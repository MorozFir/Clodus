package ratelimit

import (
	"context"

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
type Reporter struct{}

// EN: NewReporter builds a Reporter over the tracker, the resolved limits and the provider registry.
// RU: NewReporter строит Reporter поверх трекера, итоговых ограничений и реестра провайдеров.
func NewReporter(_ *Tracker, _ map[string]Limit, _ *provider.Registry) *Reporter {
	return &Reporter{}
}

// EN: Report returns the usage of the current UTC day and of the session.
// RU: Report возвращает использование за текущие сутки UTC и за сессию.
func (r *Reporter) Report(_ context.Context, _ string) (Report, error) {
	return Report{}, ErrNotImplemented
}
