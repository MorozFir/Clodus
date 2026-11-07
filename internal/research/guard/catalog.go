package guard

import "errors"

// EN: ErrNotImplemented marks the unavailable shared catalog loader.
// RU: ErrNotImplemented обозначает недоступный загрузчик общего каталога.
var ErrNotImplemented = errors.New("ErrNotImplemented: NotImplementedError")

// EN: LoadRules loads portable secret rules from a versioned JSON catalog.
// RU: LoadRules загружает переносимые правила секретов из версионированного JSON-каталога.
func LoadRules(_ []byte) ([]Rule, error) {
	return nil, ErrNotImplemented
}
