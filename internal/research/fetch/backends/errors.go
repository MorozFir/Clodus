// EN: Package backends holds the self-hosted backends selected by the decision report: the SearXNG provider and local page extraction.
// RU: Пакет backends содержит self-hosted бэкенды, выбранные отчетом о решении: провайдер SearXNG и локальное извлечение страниц.
package backends

import "errors"

// EN: Sentinel errors of the package.
// RU: Сентинельные ошибки пакета.
var (
	// EN: ErrNotImplemented marks a stub body that the implementation replaces.
	// RU: ErrNotImplemented помечает тело-заглушку, которое заменяется реализацией.
	ErrNotImplemented = errors.New("not implemented")
	// EN: ErrNotLocal reports a base URL that is not a loopback or private-network address.
	// RU: ErrNotLocal сообщает об адресе, не являющемся loopback или частной сетью.
	ErrNotLocal = errors.New("base url is not a loopback or private address")
	// EN: ErrMisconfigured reports invalid settings.
	// RU: ErrMisconfigured сообщает о некорректных настройках.
	ErrMisconfigured = errors.New("backend is misconfigured")
	// EN: ErrBadResponse reports a backend answer that cannot be used.
	// RU: ErrBadResponse сообщает об ответе бэкенда, который нельзя использовать.
	ErrBadResponse = errors.New("bad backend response")
)
