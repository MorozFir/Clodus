// EN: Package ratelimit enforces client-side rate limits and daily quotas of the free research APIs and reports their usage.
// RU: Пакет ratelimit применяет клиентские ограничения частоты и дневные квоты бесплатных API исследований и сообщает об их использовании.
package ratelimit

import (
	"errors"
	"time"

	rconfig "github.com/MorozFir/clodus/internal/research/config"
)

// EN: ErrNotImplemented marks a stub body that the implementation replaces.
// RU: ErrNotImplemented помечает тело-заглушку, которое заменяет реализация.
var ErrNotImplemented = errors.New("not implemented")

// EN: DefaultMaxWait is the longest wait for a free slot when the settings give none.
// RU: DefaultMaxWait - наибольшее ожидание свободного слота, когда настройки его не задают.
const DefaultMaxWait = 10 * time.Second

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
func Resolve(_ rconfig.Settings) (map[string]Limit, error) {
	return nil, ErrNotImplemented
}
