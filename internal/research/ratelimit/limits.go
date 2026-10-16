// EN: Package ratelimit enforces client-side rate limits and daily quotas of the free research APIs and reports their usage.
// RU: Пакет ratelimit применяет клиентские ограничения частоты и дневные квоты бесплатных API исследований и сообщает об их использовании.
package ratelimit

import (
	"errors"
	"fmt"
	"maps"
	"slices"
	"time"

	rconfig "github.com/MorozFir/clodus/internal/research/config"
)

// EN: ErrNotImplemented is kept for the API contract of the tests; no code path returns it.
// RU: ErrNotImplemented сохранен ради контракта API тестов; ни один путь кода его не возвращает.
var ErrNotImplemented = errors.New("not implemented")

// EN: ErrInvalidLimit marks a limit entry of the settings that fails validation.
// RU: ErrInvalidLimit помечает запись ограничения в настройках, не прошедшую проверку.
var ErrInvalidLimit = errors.New("invalid limit")

// EN: DefaultMaxWait is the longest wait for a free slot when the settings give none.
// RU: DefaultMaxWait - наибольшее ожидание свободного слота, когда настройки его не задают.
const DefaultMaxWait = 10 * time.Second

// EN: Upper bounds of the settings; they cap the wait of the decorator and the size of the sliding window.
// RU: Верхние границы настроек; они ограничивают ожидание декоратора и размер скользящего окна.
const (
	maxRate            = 1_000_000
	maxIntervalSeconds = 86400
	maxWaitSeconds     = 86400
)

// EN: Limit is the resolved limit of one provider; Quota 0 means no daily quota, MaxWait 0 means no waiting.
// RU: Limit - итоговое ограничение одного провайдера; Quota 0 означает отсутствие дневной квоты, MaxWait 0 - отсутствие ожидания.
type Limit struct {
	Rate     int
	Interval time.Duration
	MaxWait  time.Duration
	Quota    int
}

// EN: Resolve overlays the limits of the settings over the defaults and validates every entry.
// RU: Resolve накладывает ограничения из настроек на значения по умолчанию и проверяет каждую запись.
func Resolve(settings rconfig.Settings) (map[string]Limit, error) {
	limits := DefaultLimits()
	for _, id := range sortedIDs(settings.Limits) {
		ls := settings.Limits[id]
		if err := validate(id, ls); err != nil {
			return nil, err
		}
		maxWait := time.Duration(ls.MaxWaitSeconds) * time.Second
		if ls.MaxWaitSeconds == 0 {
			maxWait = DefaultMaxWait
		}
		limits[id] = Limit{
			Rate:     ls.Rate,
			Interval: time.Duration(ls.IntervalSeconds) * time.Second,
			MaxWait:  maxWait,
			Quota:    ls.Quota,
		}
	}
	return limits, nil
}

// EN: validate checks one settings entry and names the provider and the key of the first violation.
// RU: validate проверяет одну запись настроек и называет провайдера и ключ первого нарушения.
func validate(id string, ls rconfig.LimitSettings) error {
	switch {
	case ls.Rate <= 0 || ls.Rate > maxRate:
		return fmt.Errorf("limit of provider %q: rate %d must be between 1 and %d: %w", id, ls.Rate, maxRate, ErrInvalidLimit)
	case ls.IntervalSeconds <= 0 || ls.IntervalSeconds > maxIntervalSeconds:
		return fmt.Errorf("limit of provider %q: interval_seconds %d must be between 1 and %d: %w", id, ls.IntervalSeconds, maxIntervalSeconds, ErrInvalidLimit)
	case ls.MaxWaitSeconds < 0 || ls.MaxWaitSeconds > maxWaitSeconds:
		return fmt.Errorf("limit of provider %q: max_wait_seconds %d must be between 0 and %d: %w", id, ls.MaxWaitSeconds, maxWaitSeconds, ErrInvalidLimit)
	case ls.Quota < 0:
		return fmt.Errorf("limit of provider %q: quota %d must not be negative: %w", id, ls.Quota, ErrInvalidLimit)
	}
	return nil
}

// EN: sortedIDs returns the keys of a map in ascending order, so that the first reported error is stable.
// RU: sortedIDs возвращает ключи словаря по возрастанию, чтобы первая сообщаемая ошибка была стабильной.
func sortedIDs[V any](m map[string]V) []string {
	return slices.Sorted(maps.Keys(m))
}
